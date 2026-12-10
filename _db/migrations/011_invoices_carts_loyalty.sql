-- 011: الفواتير التلقائية • السلات المتروكة • نقاط الولاء • طابور الإشعارات
-- كل شي يتنفذ داخل القاعدة (ذرّي) — الواجهة ما تقدر تغيّر أي رقم

-- ===================== طابور الإشعارات (بريد للإدارة فقط) =====================
create table if not exists notify_queue (
  id bigserial primary key,
  kind text not null check (kind in ('order','ticket','stock','cart','system')),
  ref text,                                  -- رقم الطلب / الشكوى / SKU
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts int not null default 0, last_error text,
  created_at timestamptz not null default now(), sent_at timestamptz
);
create index if not exists notify_pending on notify_queue(status, created_at) where status = 'pending';
alter table notify_queue enable row level security;
revoke all on notify_queue from public, anon, authenticated;

create or replace function notify_enqueue(p_kind text, p_ref text, p_payload jsonb) returns void language sql security definer set search_path = public as $$
  insert into notify_queue(kind, ref, payload) values (p_kind, p_ref, coalesce(p_payload, '{}'));
$$;

-- الخادم يسحب الإشعارات المعلّقة ويعلّمها بعد الإرسال
create or replace function notify_due(p_limit int default 20) returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'ref', ref, 'payload', payload, 'attempts', attempts) order by id), '[]')
  from (select * from notify_queue where status = 'pending' and attempts < 5 order by id limit p_limit) q;
$$;
create or replace function notify_mark(p_id bigint, p_ok boolean, p_error text default null) returns void language sql security definer set search_path = public as $$
  update notify_queue set attempts = attempts + 1,
    status = case when p_ok then 'sent' when attempts + 1 >= 5 then 'failed' else 'pending' end,
    sent_at = case when p_ok then now() end, last_error = left(p_error, 300) where id = p_id;
$$;

-- ===================== الفواتير =====================
create sequence if not exists invoice_seq;
create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text unique not null,
  order_id uuid unique not null references orders(id) on delete cascade,
  token text unique not null,                -- رابط خاص للعميل (عشوائي، ما ينخمن)
  snapshot jsonb not null,                   -- نسخة ثابتة من الطلب وقت الإصدار
  issued_at timestamptz not null default now()
);
alter table invoices enable row level security;
drop policy if exists staff_read_invoices on invoices;
create policy staff_read_invoices on invoices for select using (has_perm('orders.view'));
revoke all on invoices from public, anon, authenticated;
grant select on invoices to authenticated;

create or replace function rand_token(n int) returns text language plpgsql as $$
declare a text := 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; s text := ''; i int;
begin
  for i in 1..n loop s := s || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
  return s;
end $$;

-- ===================== نقاط الولاء =====================
-- القواعد المعتمدة (تتقرا من الإعدادات — تقدر تعدلها الإدارة):
--   كسب: نقطة لكل 1 درهم من قيمة المنتجات المدفوعة (بدون التوصيل) — تنضاف بعد التسليم فقط
--   قيمة: 100 نقطة = 5 درهم  (يعني 5% ترجع للعميل)
--   استبدال: من 200 نقطة • بمضاعفات 100 • لحد 30% من قيمة المنتجات • ما يتجمع مع كود VIP50
--   صلاحية: النقاط تنتهي لو ما فيه طلب مُسلَّم لمدة 12 شهر
--   الإلغاء/الإرجاع: النقاط المكتسبة تنسحب، والنقاط المستخدمة ترجع للعميل
insert into settings(key, value) values ('loyalty', '{"on": true, "earn_per_aed": 1, "aed_per_100": 5, "min_redeem": 200, "step": 100, "max_pct": 30, "expiry_days": 365}')
  on conflict (key) do nothing;

create table if not exists loyalty_ledger (
  id bigserial primary key,
  phone text not null,
  order_id uuid references orders(id) on delete set null,
  kind text not null check (kind in ('earn','redeem','reverse_earn','refund_redeem','expire','adjust')),
  points int not null,                         -- موجب = إضافة • سالب = خصم
  note text, staff_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_phone on loyalty_ledger(phone, created_at desc);
create unique index if not exists loyalty_once on loyalty_ledger(order_id, kind) where order_id is not null and kind <> 'adjust';
alter table loyalty_ledger enable row level security;
drop policy if exists staff_read_loyalty on loyalty_ledger;
create policy staff_read_loyalty on loyalty_ledger for select using (has_perm('customers.view'));
revoke all on loyalty_ledger from public, anon, authenticated;
grant select on loyalty_ledger to authenticated;

create or replace function loyalty_cfg() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select value from settings where key = 'loyalty'), '{"on": false}');
$$;
create or replace function loyalty_balance(p_phone text) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from loyalty_ledger where phone = p_phone;
$$;

-- استعلام العميل: الجوال + رقم طلب سابق له (عشان ما حد يشوف أو يستخدم نقاط غيره)
create or replace function loyalty_check(p_phone text, p_order_no text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := loyalty_cfg(); bal int;
begin
  if not coalesce((cfg->>'on')::boolean, false) then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  if not exists (select 1 from orders where order_no = upper(trim(p_order_no)) and phone = p_phone and not is_test) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  bal := loyalty_balance(p_phone);
  return jsonb_build_object('ok', true, 'points', bal, 'aed_per_100', (cfg->>'aed_per_100')::numeric,
    'min_redeem', (cfg->>'min_redeem')::int, 'step', (cfg->>'step')::int, 'max_pct', (cfg->>'max_pct')::numeric,
    'expires_at', (select max(created_at) + ((cfg->>'expiry_days')::int || ' days')::interval from loyalty_ledger where phone = p_phone and kind = 'earn'));
end $$;

-- تعديل يدوي من الإدارة (مع السبب + سجل)
create or replace function loyalty_adjust(p_phone text, p_points int, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('promotions.edit');
  if p_points = 0 or abs(p_points) > 100000 then raise exception 'bad_points' using errcode = 'P0001'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'note_required' using errcode = 'P0001'; end if;
  insert into loyalty_ledger(phone, kind, points, note, staff_id) values (p_phone, 'adjust', p_points, p_note, auth.uid());
  perform log_audit('loyalty.adjust', 'customer', p_phone, null, jsonb_build_object('points', p_points, 'note', p_note));
  return jsonb_build_object('balance', loyalty_balance(p_phone));
end $$;

-- انتهاء الصلاحية (يشغّله الخادم مع المهام الدورية)
create or replace function loyalty_expire() returns int language plpgsql security definer set search_path = public as $$
declare cfg jsonb := loyalty_cfg(); r record; n int := 0;
begin
  for r in select phone, sum(points)::int bal, max(created_at) filter (where kind = 'earn') last_earn from loyalty_ledger group by phone loop
    if r.bal > 0 and r.last_earn < now() - ((cfg->>'expiry_days')::int || ' days')::interval then
      insert into loyalty_ledger(phone, kind, points, note) values (r.phone, 'expire', -r.bal, 'انتهاء الصلاحية'); n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ===================== السلات المتروكة =====================
create table if not exists carts (
  id uuid primary key default gen_random_uuid(),
  cart_key text unique not null,
  phone text not null, name text, emirate text, lang text not null default 'ar',
  items jsonb not null, total numeric(10,2) not null,
  ip_hash text,
  converted_order uuid references orders(id) on delete set null,
  notified_at timestamptz, contacted_at timestamptz, contacted_by uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists carts_open on carts(updated_at) where converted_order is null;
alter table carts enable row level security;
drop policy if exists staff_read_carts on carts;
create policy staff_read_carts on carts for select using (has_perm('customers.view'));
revoke all on carts from public, anon, authenticated;
grant select on carts to authenticated;

-- يحفظها الخادم بعد ما العميل يكتب اسمه وجواله في السلة (مع إشعار واضح في الصفحة)
create or replace function save_cart(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  select count(*) into recent from carts where ip_hash = p->>'ip_hash' and updated_at > now() - interval '1 hour';
  if recent >= 20 then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  insert into carts(cart_key, phone, name, emirate, lang, items, total, ip_hash)
  values (p->>'cart_key', p->>'phone', p->>'name', p->>'emirate', coalesce(p->>'lang','ar'), p->'items', (p->>'total')::numeric, p->>'ip_hash')
  on conflict (cart_key) do update set phone = excluded.phone, name = excluded.name, emirate = excluded.emirate, lang = excluded.lang,
    items = excluded.items, total = excluded.total, updated_at = now()
    where carts.converted_order is null;
  return jsonb_build_object('ok', true);
end $$;

-- بعد 45 دقيقة بدون طلب: إشعار واحد للإدارة فقط (بدون أي رسالة للعميل)
create or replace function carts_flag_abandoned() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  delete from carts where updated_at < now() - interval '30 days';     -- مدة الحفظ المعلنة في سياسة الخصوصية
  for r in select * from carts where converted_order is null and notified_at is null
             and updated_at < now() - interval '45 minutes' and updated_at > now() - interval '3 days' for update skip locked loop
    -- لو نفس الجوال طلب بعدها، ما تعتبر متروكة
    if exists (select 1 from orders where phone = r.phone and created_at > r.created_at - interval '5 minutes') then
      update carts set converted_order = (select id from orders where phone = r.phone and created_at > r.created_at - interval '5 minutes' order by created_at limit 1) where id = r.id;
      continue;
    end if;
    update carts set notified_at = now() where id = r.id;
    perform notify_enqueue('cart', r.phone, jsonb_build_object('name', r.name, 'phone', r.phone, 'emirate', r.emirate, 'total', r.total, 'items', r.items, 'lang', r.lang));
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function cart_mark_contacted(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('customers.view');
  update carts set contacted_at = now(), contacted_by = auth.uid() where id = p_id;
  perform log_audit('cart.contacted', 'cart', p_id::text, null, null);
end $$;

-- ===================== مشغّلات الطلب: فاتورة + نقاط + سلة + إشعار =====================
create or replace function orders_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare pts int := coalesce((new.pricing->>'pts')::int, 0); bal int; inv text;
begin
  -- 1) استخدام النقاط (ذرّي: لو الرصيد ما يكفي يتلغى الطلب كله)
  if pts > 0 then
    perform 1 from customers where phone = new.phone for update;
    bal := loyalty_balance(new.phone);
    if bal < pts then raise exception 'loyalty_insufficient' using errcode = 'P0001'; end if;
    insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'redeem', -pts, new.order_no);
  end if;
  -- 2) الفاتورة (رقم تسلسلي + رابط خاص)
  inv := 'INV-' || to_char(now() at time zone 'Asia/Dubai', 'YYYY') || '-' || lpad(nextval('invoice_seq')::text, 5, '0');
  insert into invoices(invoice_no, order_id, token, snapshot)
  values (inv, new.id, rand_token(28), jsonb_build_object('order_no', new.order_no, 'name', new.customer_name, 'phone', new.phone, 'emirate', new.emirate,
          'address', new.address, 'payment', new.payment_method, 'items', new.items, 'pricing', new.pricing, 'subtotal', new.subtotal, 'discount', new.discount,
          'shipping', new.shipping, 'total', new.total, 'code', new.code, 'lang', new.lang, 'gift', new.gift is not null and coalesce((new.gift->>'on')::boolean, false),
          'created_at', new.created_at));
  -- 3) السلة صارت طلب
  update carts set converted_order = new.id, updated_at = now() where phone = new.phone and converted_order is null and updated_at > now() - interval '3 days';
  -- 4) إشعار للإدارة
  perform notify_enqueue('order', new.order_no, jsonb_build_object('name', new.customer_name, 'phone', new.phone, 'emirate', new.emirate, 'total', new.total,
          'payment', new.payment_method, 'items', new.items, 'invoice_no', inv, 'is_test', new.is_test, 'pts', pts));
  return new;
end $$;
drop trigger if exists orders_ai on orders;
create trigger orders_ai after insert on orders for each row execute function orders_after_insert();

-- نقاط عند التسليم • سحب/إرجاع عند الإلغاء أو الإرجاع
create or replace function orders_after_status() returns trigger language plpgsql security definer set search_path = public as $$
declare cfg jsonb := loyalty_cfg(); earn int; used int;
begin
  if new.status = old.status or new.is_test then return new; end if;
  if new.status = 'delivered' and coalesce((cfg->>'on')::boolean, false) then
    earn := floor(greatest(new.total - new.shipping, 0) * coalesce((cfg->>'earn_per_aed')::numeric, 1))::int;
    if earn > 0 then
      insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'earn', earn, new.order_no) on conflict do nothing;
    end if;
  elsif new.status in ('cancelled','returned') then
    -- النقاط المكتسبة من الطلب تنسحب
    select points into earn from loyalty_ledger where order_id = new.id and kind = 'earn';
    if found then insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'reverse_earn', -earn, new.order_no) on conflict do nothing; end if;
    -- النقاط اللي استخدمها العميل ترجع له
    select -points into used from loyalty_ledger where order_id = new.id and kind = 'redeem';
    if found then insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'refund_redeem', used, new.order_no) on conflict do nothing; end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_au_status on orders;
create trigger orders_au_status after update of status on orders for each row execute function orders_after_status();

-- إشعار الشكاوى الجديدة
create or replace function tickets_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify_enqueue('ticket', new.ref, jsonb_build_object('kind', new.kind, 'name', new.name, 'phone', new.phone, 'order_no', new.order_no, 'message', left(new.message, 600)));
  return new;
end $$;
drop trigger if exists tickets_ai on tickets;
create trigger tickets_ai after insert on tickets for each row execute function tickets_after_insert();

-- تنبيه المخزون: مرة وحدة لما المتاح ينزل تحت الحد (للأصناف المتتبعة)
create or replace function stock_after_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.track and (new.on_hand - new.reserved) <= new.low_threshold and (old.on_hand - old.reserved) > old.low_threshold then
    perform notify_enqueue('stock', new.sku, jsonb_build_object('sku', new.sku, 'available', new.on_hand - new.reserved, 'threshold', new.low_threshold));
  end if;
  return new;
end $$;
drop trigger if exists stock_au on stock_items;
create trigger stock_au after update on stock_items for each row execute function stock_after_update();

-- ===================== قراءة الفاتورة برابطها (الخادم فقط) =====================
create or replace function invoice_by_token(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'invoice_no', i.invoice_no, 'issued_at', i.issued_at, 'snapshot', i.snapshot, 'status', o.status, 'payment_status', o.payment_status)
    from invoices i join orders o on o.id = i.order_id where i.token = p_token and length(p_token) >= 20), jsonb_build_object('ok', false));
$$;

-- رد الطلب للموقع يحمل رابط الفاتورة
create or replace function order_invoice_token(p_no text) returns text language sql stable security definer set search_path = public as $$
  select i.token from invoices i join orders o on o.id = i.order_id where o.order_no = p_no;
$$;

-- ===================== الصلاحيات =====================
revoke execute on function notify_enqueue(text, text, jsonb), notify_due(int), notify_mark(bigint, boolean, text), loyalty_check(text, text), loyalty_expire(),
  save_cart(jsonb), carts_flag_abandoned(), invoice_by_token(text), order_invoice_token(text), loyalty_balance(text), rand_token(int) from public, anon, authenticated;
grant execute on function notify_due(int), notify_mark(bigint, boolean, text), loyalty_check(text, text), loyalty_expire(), save_cart(jsonb),
  carts_flag_abandoned(), invoice_by_token(text), order_invoice_token(text), loyalty_balance(text) to service_role;
revoke execute on function loyalty_adjust(text, int, text), cart_mark_contacted(uuid) from public, anon;
grant execute on function loyalty_adjust(text, int, text), cart_mark_contacted(uuid) to authenticated;
revoke execute on function loyalty_cfg() from public, anon;
grant execute on function loyalty_cfg() to authenticated, service_role;
revoke all on sequence invoice_seq from public, anon, authenticated;
