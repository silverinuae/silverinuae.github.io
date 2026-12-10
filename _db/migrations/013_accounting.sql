-- 013: دمج نظام حسابات سيلفرين في لوحة التحكم
--   • فواتير يدوية (طلبات واتساب / إنستجرام / المحل) + فواتير الموقع التلقائية = سلسلة ترقيم وحدة INV-سنة-رقم
--   • تكلفة كل سطر تنحفظ وقت الفاتورة (الربح ما يتغير لو تغيّرت التكلفة بعدين)
--   • الحسابات: الإيراد، تكلفة المنتجات، رسوم المندوب (القلعة)، رسوم رابط الدفع، الإعلانات، المصاريف الثابتة، المصروفات، صافي الربح، إقفال الشهر
--   • كشف المندوب: الكاش المحصّل − الرسوم − المبالغ المستلمة
--   • استيراد فواتير وإعدادات النظام القديم (مرة وحدة، ويتكرر بأمان)

-- ===================== الصلاحيات =====================
insert into permissions(id, name_ar) values ('finance.edit', 'تعديل الحسابات والمصروفات'), ('invoices.create', 'إنشاء وتعديل الفواتير اليدوية')
  on conflict (id) do nothing;
insert into role_permissions(role_id, perm_id) values ('manager', 'finance.edit'), ('manager', 'invoices.create'), ('sales', 'invoices.create')
  on conflict do nothing;

-- ===================== أعمدة الطلب/الفاتورة =====================
alter table orders add column if not exists kind text not null default 'web';
alter table orders add column if not exists inv_date date;
alter table orders add column if not exists paid numeric(10,2) not null default 0;
alter table orders add column if not exists pay_ref text;
alter table orders add column if not exists cogs numeric(10,2);
alter table orders add column if not exists cogs_unknown int not null default 0;
alter table orders add column if not exists costs jsonb;          -- تكلفة الوحدة لكل سطر (بنفس ترتيب أسطر الفاتورة) — للمالية فقط، مو داخل pricing
alter table orders add column if not exists stock_out boolean not null default false;
do $$ begin
  alter table orders add constraint orders_kind_chk check (kind in ('web','manual','legacy'));
exception when duplicate_object then null; end $$;
update orders set inv_date = (created_at at time zone 'Asia/Dubai')::date where inv_date is null;
create index if not exists orders_inv_date_idx on orders(inv_date);
create index if not exists orders_kind_idx on orders(kind, inv_date desc);

-- ===================== إعدادات الحسابات =====================
insert into settings(key, value) values ('acc', '{
  "courier": [{"f": "2000-01-01", "a": 30}, {"f": "2026-11-01", "a": 25}],
  "usd": 3.6725, "ads_usd": 110, "ads_start": "2026-10-11", "fix_start": "2026-10-11",
  "fixed": [{"n": "إيجار استاند (القلعة)", "a": 500}, {"n": "إيجار سكن", "a": 8000}, {"n": "مشاوير وبترول ومصاريف أخرى", "a": 2000}],
  "fix_mode": "auto", "zp": 0, "zf": 0, "ret_courier": false, "vat_on": false, "vat": 5, "goal": 0, "zina_link": "", "low": 10
}') on conflict (key) do nothing;

create or replace function acc_cfg() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select value from settings where key = 'acc'), '{}');
$$;
-- رسوم المندوب في تاريخ معيّن (الطلبات القديمة بسعرها القديم)
create or replace function acc_courier_at(p_day date) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (x->>'a')::numeric from jsonb_array_elements(acc_cfg()->'courier') x where (x->>'f')::date <= p_day order by (x->>'f')::date desc limit 1), 0);
$$;
create or replace function dubai_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Dubai')::date $$;

-- ===================== جداول الحسابات =====================
create table if not exists acc_expenses (
  id bigserial primary key, day date not null, category text not null, amount numeric(10,2) not null check (amount >= 0),
  vat numeric(10,2) not null default 0, note text, legacy_id text unique, staff_id uuid, created_at timestamptz not null default now()
);
create index if not exists acc_expenses_day on acc_expenses(day);
create table if not exists acc_ads_days (day date primary key, usd numeric(12,4) not null check (usd >= 0));
create table if not exists acc_fixed_days (day date not null, name text not null, amount numeric(10,2) not null check (amount >= 0), primary key (day, name));
create table if not exists acc_remits (
  id bigserial primary key, day date not null, amount numeric(10,2) not null, note text, legacy_id text unique, staff_id uuid, created_at timestamptz not null default now()
);
create table if not exists acc_closes (month text primary key check (month ~ '^\d{4}-\d{2}$'), report jsonb not null, closed_at timestamptz not null default now(), staff_id uuid);
create table if not exists invoice_counters (year int primary key, last int not null default 0);
-- آخر رقم في نظام الحسابات القديم 2026 = 371 → الفواتير الجديدة تكمل من بعده
insert into invoice_counters(year, last) values (2026, 371) on conflict (year) do update set last = greatest(invoice_counters.last, 371);

do $$ declare t text; begin
  foreach t in array array['acc_expenses','acc_ads_days','acc_fixed_days','acc_remits','acc_closes','invoice_counters'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('drop policy if exists fin_read on %I', t);
    execute format('create policy fin_read on %I for select using (has_perm(''finance.view''))', t);
    execute format('grant select on %I to authenticated', t);
  end loop;
end $$;
revoke all on sequence acc_expenses_id_seq, acc_remits_id_seq from public, anon, authenticated;

create or replace function month_closed(p_day date) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from acc_closes where month = to_char(p_day, 'YYYY-MM'));
$$;

-- ===================== التكلفة =====================
create or replace function item_unit_cost(p_id text, p_bundle boolean) returns numeric language sql stable security definer set search_path = public as $$
  select case when p_bundle then
      (select case when count(*) > 0 and bool_and(p.cost is not null) then sum(p.cost * bi.qty) end
         from bundle_items bi join products p on p.id = bi.product_id where bi.bundle_id = p_id)
    else (select cost from products where id = p_id) end;
$$;

-- قبل الحفظ: تاريخ الفاتورة + تكلفة كل سطر (تنحفظ داخل السطر) + المدفوع
create or replace function orders_before_write() returns trigger language plpgsql security definer set search_path = public as $$
declare inv jsonb; outv jsonb := '[]'; cs jsonb := '[]'; ln jsonb; it jsonb; c numeric; tot numeric := 0; unk int := 0; i int; n int;
begin
  if new.inv_date is null then new.inv_date := (coalesce(new.created_at, now()) at time zone 'Asia/Dubai')::date; end if;
  if tg_op = 'INSERT' or new.cogs is null or new.pricing is distinct from old.pricing or new.items is distinct from old.items then
    inv := coalesce(new.pricing->'inv', '[]'); n := jsonb_array_length(inv);
    if n = 0 then
      for it in select * from jsonb_array_elements(coalesce(new.items, '[]')) loop
        c := item_unit_cost(it->>'id', coalesce((it->>'bundle')::boolean, false));
        if c is null then unk := unk + 1; else tot := tot + c * (it->>'qty')::numeric; end if;
        cs := cs || jsonb_build_array(c);
      end loop;
    else
      for i in 0 .. n - 1 loop
        ln := inv->i; c := null;
        if ln ? 'c' and jsonb_typeof(ln->'c') = 'number' then c := (ln->>'c')::numeric;
        elsif tg_op = 'UPDATE' and old.costs is not null and jsonb_typeof(old.costs->i) = 'number' and coalesce(old.pricing->'inv'->i->>'d', '') = coalesce(ln->>'d', '')
              and coalesce(ln->>'pid', '') = '' then c := (old.costs->>i)::numeric;
        elsif coalesce(ln->>'pid', '') <> '' then c := item_unit_cost(ln->>'pid', coalesce((ln->>'b')::boolean, false));
        elsif new.kind = 'web' and i < jsonb_array_length(coalesce(new.items, '[]')) then
          it := new.items->i; c := item_unit_cost(it->>'id', coalesce((it->>'bundle')::boolean, false));
        end if;
        if c is null then unk := unk + 1; else tot := tot + c * coalesce((ln->>'q')::numeric, 0); end if;
        cs := cs || jsonb_build_array(c);
        outv := outv || jsonb_build_array(ln - 'c');     -- التكلفة ما تنحفظ داخل بيانات الفاتورة
      end loop;
      new.pricing := jsonb_set(new.pricing, '{inv}', outv);
    end if;
    new.cogs := round(tot, 2); new.cogs_unknown := unk; new.costs := cs;
  end if;
  if new.payment_status = 'paid' and new.paid < new.total and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid') then new.paid := new.total; end if;
  if tg_op = 'UPDATE' and new.payment_status = 'unpaid' and old.payment_status = 'paid' and new.paid >= new.total and new.kind = 'web' then new.paid := 0; end if;
  return new;
end $$;
drop trigger if exists orders_bw on orders;
create trigger orders_bw before insert or update on orders for each row execute function orders_before_write();
-- إعادة حساب تكلفة الطلبات الموجودة
update orders set pricing = pricing where cogs is null;

-- ===================== الترقيم الموحّد =====================
create or replace function next_invoice_no(p_day date) returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from coalesce(p_day, dubai_today()))::int; n int;
begin
  insert into invoice_counters(year, last) values (y, 1) on conflict (year) do update set last = invoice_counters.last + 1 returning last into n;
  return 'INV-' || y || '-' || lpad(n::text, 3, '0');
end $$;

create or replace function invoice_snapshot(o orders) returns jsonb language sql stable as $$
  select jsonb_build_object('order_no', o.order_no, 'name', o.customer_name, 'phone', o.phone, 'emirate', o.emirate,
    'address', o.address, 'payment', o.payment_method, 'items', o.items, 'pricing', o.pricing, 'subtotal', o.subtotal, 'discount', o.discount,
    'shipping', o.shipping, 'total', o.total, 'code', o.code, 'lang', o.lang, 'note', o.customer_note, 'kind', o.kind, 'source', o.source,
    'gift', o.gift is not null and coalesce((o.gift->>'on')::boolean, false), 'created_at', o.created_at, 'inv_date', o.inv_date);
$$;

create or replace function orders_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare pts int := coalesce((new.pricing->>'pts')::int, 0); bal int; inv text;
begin
  if current_setting('slv.import', true) = 'on' then return new; end if;   -- الاستيراد يكتب فاتورته برقمها الأصلي
  if pts > 0 then
    perform 1 from customers where phone = new.phone for update;
    bal := loyalty_balance(new.phone);
    if bal < pts then raise exception 'loyalty_insufficient' using errcode = 'P0001'; end if;
    insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'redeem', -pts, new.order_no);
  end if;
  inv := next_invoice_no(new.inv_date);
  insert into invoices(invoice_no, order_id, token, snapshot) values (inv, new.id, rand_token(28), invoice_snapshot(new));
  if new.kind = 'web' then
    update carts set converted_order = new.id, updated_at = now() where phone = new.phone and converted_order is null and updated_at > now() - interval '3 days';
    perform notify_enqueue('order', new.order_no, jsonb_build_object('name', new.customer_name, 'phone', new.phone, 'emirate', new.emirate, 'total', new.total,
            'payment', new.payment_method, 'items', new.items, 'invoice_no', inv, 'is_test', new.is_test, 'pts', pts));
  end if;
  return new;
end $$;

create or replace function orders_after_status() returns trigger language plpgsql security definer set search_path = public as $$
declare cfg jsonb := loyalty_cfg(); earn int; used int;
begin
  if new.status = old.status or new.is_test or current_setting('slv.import', true) = 'on' then return new; end if;
  if new.status = 'delivered' and coalesce((cfg->>'on')::boolean, false) then
    earn := floor(greatest(new.total - new.shipping, 0) * coalesce((cfg->>'earn_per_aed')::numeric, 1))::int;
    if earn > 0 then
      insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'earn', earn, new.order_no) on conflict do nothing;
    end if;
  elsif new.status in ('cancelled','returned') then
    select points into earn from loyalty_ledger where order_id = new.id and kind = 'earn';
    if found then insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'reverse_earn', -earn, new.order_no) on conflict do nothing; end if;
    select -points into used from loyalty_ledger where order_id = new.id and kind = 'redeem';
    if found then insert into loyalty_ledger(phone, order_id, kind, points, note) values (new.phone, new.id, 'refund_redeem', used, new.order_no) on conflict do nothing; end if;
  end if;
  return new;
end $$;

create or replace function invoice_by_token(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'invoice_no', i.invoice_no, 'issued_at', i.issued_at, 'snapshot', i.snapshot, 'status', o.status,
      'payment_status', o.payment_status, 'note', o.customer_note, 'paid', o.paid, 'pay_ref', o.pay_ref, 'kind', o.kind)
    from invoices i join orders o on o.id = i.order_id where i.token = p_token and length(p_token) >= 20), jsonb_build_object('ok', false));
$$;

-- ===================== أدوات مساعدة =====================
create or replace function norm_phone(p text) returns text language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if d like '00971%' then d := substr(d, 3); end if;
  if d ~ '^05\d{8}$' then return '971' || substr(d, 2); end if;
  if d ~ '^5\d{8}$' then return '971' || d; end if;
  return d;
end $$;
create or replace function inv_status(s text) returns order_status language sql immutable as $$
  select case s when 'p' then 'preparing' when 's' then 'shipped' when 'd' then 'delivered' when 'r' then 'returned' when 'x' then 'cancelled'
    else s end::order_status;
$$;
create or replace function inv_active(s order_status) returns boolean language sql immutable as $$
  select s in ('confirmed','preparing','ready','shipped','delivered');
$$;

-- يتأكد إن المخزون المتتبع يكفي قبل الخصم
create or replace function check_stock(p_items jsonb) returns void language plpgsql stable security definer set search_path = public as $$
declare r record; avail int;
begin
  for r in select * from order_skus(p_items) loop
    select on_hand - reserved into avail from stock_items where sku = r.sku and track;
    if found and avail < r.qty then raise exception 'out_of_stock:%', r.sku using errcode = 'P0001'; end if;
  end loop;
end $$;

-- ===================== الفاتورة اليدوية (إنشاء / تعديل) =====================
create or replace function save_manual_invoice(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; old orders; c customers; v_lines jsonb := '[]'; v_items jsonb := '[]'; ln jsonb; q numeric; u numeric; sub numeric := 0;
        disc numeric; ship numeric; tot numeric; d date; st order_status; pid text; isb boolean; pd numeric; ps text; oid uuid := nullif(p->>'id', '')::uuid;
        ph text; pr jsonb; no text; tries int := 0; em text; inv invoices; cfg jsonb := loyalty_cfg(); earn int; dl text;
begin
  perform require_perm('invoices.create');
  d := coalesce(nullif(p->>'date', '')::date, dubai_today());
  if month_closed(d) then raise exception 'month_closed' using errcode = 'P0001'; end if;
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'name_required' using errcode = 'P0001'; end if;
  ph := norm_phone(p->>'phone');
  if length(ph) < 7 then raise exception 'bad_phone' using errcode = 'P0001'; end if;
  for ln in select * from jsonb_array_elements(coalesce(p->'lines', '[]')) loop
    q := coalesce(nullif(ln->>'q', '')::numeric, 0); u := coalesce(nullif(ln->>'u', '')::numeric, 0);
    if coalesce(trim(ln->>'d'), '') = '' and u = 0 then continue; end if;
    if q <= 0 or u < 0 or coalesce(trim(ln->>'d'), '') = '' then raise exception 'bad_line' using errcode = 'P0001'; end if;
    pid := nullif(ln->>'pid', ''); isb := coalesce((ln->>'b')::boolean, false);
    if pid is not null and ((isb and not exists (select 1 from bundles where id = pid)) or (not isb and not exists (select 1 from products where id = pid))) then pid := null; end if;
    sub := sub + q * u;
    v_lines := v_lines || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('d', left(trim(ln->>'d'), 200), 'q', q, 'u', u, 't', round(q * u, 2),
              'pid', pid, 'b', case when isb and pid is not null then true end, 'opt', nullif(ln->>'opt', ''),
              'c', case when jsonb_typeof(ln->'c') = 'number' then (ln->>'c')::numeric end)));
    if pid is not null and q = trunc(q) then
      v_items := v_items || jsonb_build_array(jsonb_build_object('id', pid, 'opt', coalesce(ln->>'opt', ''), 'qty', q::int, 'bundle', isb));
    end if;
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'lines_required' using errcode = 'P0001'; end if;
  disc := greatest(coalesce(nullif(p->>'disc', '')::numeric, 0), 0);
  dl := case when p->>'disc_type' = 'p' and disc > 0 then 'خصم ' || trim_scale(least(disc, 100))::text || '%' else 'خصم' end;
  if p->>'disc_type' = 'p' then disc := round(sub * least(disc, 100) / 100, 2); end if;
  disc := least(disc, sub);
  ship := greatest(coalesce(nullif(p->>'ship', '')::numeric, 0), 0);
  tot := round(sub - disc + ship, 2);
  pd := least(greatest(coalesce(nullif(p->>'paid', '')::numeric, 0), 0), tot);
  ps := case when tot > 0 and pd >= tot then 'paid' else 'unpaid' end;
  st := inv_status(coalesce(nullif(p->>'status', ''), 'preparing'));
  if st not in ('preparing','shipped','delivered','returned','cancelled') then raise exception 'bad_status' using errcode = 'P0001'; end if;
  if coalesce(p->>'payment', '') not in ('cod','bank','link') then raise exception 'bad_payment' using errcode = 'P0001'; end if;
  em := coalesce(nullif(trim(p->>'emirate'), ''), 'غير محدد');
  pr := jsonb_build_object('sub', sub, 'disc', disc, 'ship', ship, 'total', tot, 'inv', v_lines,
        'lines', case when disc > 0 then jsonb_build_array(jsonb_build_object('t', dl, 'v', disc)) else '[]'::jsonb end);
  insert into customers(phone, name, emirate) values (ph, trim(p->>'name'), em)
    on conflict (phone) do update set name = excluded.name, emirate = excluded.emirate returning * into c;

  if oid is null then
    loop
      no := gen_order_no(); tries := tries + 1;
      begin
        insert into orders(order_no, status, source, kind, customer_id, customer_name, phone, emirate, address, payment_method, payment_status, paid, pay_ref,
                           items, pricing, subtotal, discount, shipping, total, customer_note, inv_date, lang, channel, created_at)
        values (no, st, coalesce(nullif(p->>'source', ''), 'whatsapp'), 'manual', c.id, trim(p->>'name'), ph, em, coalesce(trim(p->>'address'), ''), p->>'payment', ps, pd,
                nullif(trim(p->>'pay_ref'), ''), v_items, pr, sub, disc, ship, tot, nullif(trim(p->>'note'), ''), d, 'ar', coalesce(nullif(p->>'source', ''), 'whatsapp'),
                case when d = dubai_today() then now() else (d + time '12:00') at time zone 'Asia/Dubai' end)
        returning * into o;
        exit;
      exception when unique_violation then if tries > 5 then raise; end if;
      end;
    end loop;
    insert into order_events(order_id, kind, name, to_status, staff_id) values (o.id, 'status', 'created', st, auth.uid());
    if st = 'delivered' and coalesce((cfg->>'on')::boolean, false) then
      earn := floor(greatest(tot - ship, 0) * coalesce((cfg->>'earn_per_aed')::numeric, 1))::int;
      if earn > 0 then insert into loyalty_ledger(phone, order_id, kind, points, note) values (ph, o.id, 'earn', earn, o.order_no) on conflict do nothing; end if;
    end if;
  else
    select * into old from orders where id = oid for update;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
    if old.kind = 'web' then raise exception 'web_invoice_readonly' using errcode = 'P0001'; end if;
    if month_closed(old.inv_date) then raise exception 'month_closed' using errcode = 'P0001'; end if;
    if old.stock_out then perform stock_move(old.id, 'invoice_edit', 1, 0); update orders set stock_out = false where id = old.id; end if;
    update orders set status = st, source = coalesce(nullif(p->>'source', ''), source), customer_id = c.id, customer_name = trim(p->>'name'), phone = ph, emirate = em,
      address = coalesce(trim(p->>'address'), ''), payment_method = p->>'payment', payment_status = ps, paid = pd, pay_ref = nullif(trim(p->>'pay_ref'), ''),
      items = v_items, pricing = pr, subtotal = sub, discount = disc, shipping = ship, total = tot, customer_note = nullif(trim(p->>'note'), ''), inv_date = d, updated_at = now()
    where id = oid returning * into o;
    if old.status is distinct from st then
      insert into order_events(order_id, kind, name, from_status, to_status, staff_id) values (o.id, 'status', st::text, old.status, st, auth.uid());
    end if;
    update invoices set snapshot = invoice_snapshot(o) where order_id = o.id;
  end if;
  -- المخزون: الأصناف المربوطة بمنتجات الموقع تنخصم لما الفاتورة نشطة
  if inv_active(st) and jsonb_array_length(v_items) > 0 then
    perform check_stock(v_items);
    perform stock_move(o.id, 'manual_invoice', -1, 0);
    update orders set stock_out = true where id = o.id;
  end if;
  select * into inv from invoices where order_id = o.id;
  perform log_audit(case when oid is null then 'invoice.create' else 'invoice.update' end, 'order', o.id::text,
          case when oid is null then null else jsonb_build_object('total', old.total, 'status', old.status) end, jsonb_build_object('invoice_no', inv.invoice_no, 'total', tot, 'status', st));
  return jsonb_build_object('id', o.id, 'order_no', o.order_no, 'invoice_no', inv.invoice_no, 'token', inv.token, 'total', tot);
end $$;

-- تغيير حالة الفاتورة اليدوية/القديمة بحرية (زي النظام القديم) مع أثر المخزون
create or replace function set_invoice_status(p_id uuid, p_status text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; st order_status := inv_status(p_status);
begin
  perform require_perm('orders.update');
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.kind = 'web' then return set_order_status(p_id, st, null); end if;
  if st not in ('preparing','shipped','delivered','returned','cancelled') then raise exception 'bad_status' using errcode = 'P0001'; end if;
  if o.status = st then return jsonb_build_object('status', st, 'unchanged', true); end if;
  if inv_active(st) and not o.stock_out and o.kind = 'manual' and jsonb_array_length(o.items) > 0 then
    perform check_stock(o.items); perform stock_move(o.id, 'manual_invoice', -1, 0); update orders set stock_out = true where id = o.id;
  elsif not inv_active(st) and o.stock_out then
    perform stock_move(o.id, case when st = 'returned' then 'order_return' else 'order_cancel' end, 1, 0); update orders set stock_out = false where id = o.id;
  end if;
  update orders set status = st, updated_at = now() where id = p_id;
  insert into order_events(order_id, kind, name, from_status, to_status, staff_id) values (p_id, 'status', st::text, o.status, st, auth.uid());
  perform log_audit('order.status', 'order', p_id::text, jsonb_build_object('status', o.status), jsonb_build_object('status', st));
  return jsonb_build_object('status', st);
end $$;

-- ===================== تقرير الحسابات =====================
create or replace function acc_report(p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := acc_cfg(); today date := dubai_today(); res jsonb; vr numeric; zp numeric; zf numeric; rate numeric; dflt numeric; ret boolean;
begin
  perform require_perm('finance.view');
  vr := case when coalesce((cfg->>'vat_on')::boolean, false) then coalesce((cfg->>'vat')::numeric, 0) else 0 end;
  zp := coalesce((cfg->>'zp')::numeric, 0); zf := coalesce((cfg->>'zf')::numeric, 0);
  rate := coalesce((cfg->>'usd')::numeric, 3.6725); dflt := coalesce((cfg->>'ads_usd')::numeric, 0);
  ret := coalesce((cfg->>'ret_courier')::boolean, false);
  with o as (
    select x.*, case when x.status in ('new','pending') then 'n' when x.status in ('confirmed','preparing','ready') then 'p' when x.status = 'shipped' then 's'
                     when x.status = 'delivered' then 'd' when x.status = 'returned' then 'r' else 'x' end as b
    from orders x where not x.is_test and x.inv_date between p_from and p_to
  ), ol as (
    select o.*, (o.b in ('p','s','d')) as live,
      case when o.b in ('s','d') then acc_courier_at(o.inv_date) when o.b = 'r' and ret then acc_courier_at(o.inv_date) else 0 end as fee,
      case when o.b in ('p','s','d') and o.payment_method = 'link' then o.total * zp / 100 + zf else 0 end as payfee,
      case when o.b in ('p','s','d') and vr > 0 then o.total * vr / (100 + vr) else 0 end as vat
    from o
  ), per as (
    select ol.*, case when live then total - vat - coalesce(cogs, 0) - fee - payfee else -fee end as profit from ol
  ), days as (select generate_series(p_from, p_to, interval '1 day')::date as d),
  ads as (
    select d.d, case when a.usd is not null then a.usd * rate
                     when exists (select 1 from ad_spend s where s.day = d.d) then (select sum(amount) from ad_spend s where s.day = d.d)
                     else dflt * rate end as aed,
           a.usd is not null as custom
    from days d left join acc_ads_days a on a.day = d.d
    where d.d >= coalesce((cfg->>'ads_start')::date, p_from) and d.d <= today
  ), fx as (
    select d.d, f->>'n' as n,
      coalesce(fd.amount, case when cfg->>'fix_mode' = 'manual' then 0 else coalesce((f->>'a')::numeric, 0) / extract(day from (date_trunc('month', d.d) + interval '1 month - 1 day'))::numeric end) as amt
    from days d cross join jsonb_array_elements(coalesce(cfg->'fixed', '[]')) f left join acc_fixed_days fd on fd.day = d.d and fd.name = f->>'n'
    where d.d >= coalesce((cfg->>'fix_start')::date, p_from) and d.d <= today
  ), ex as (select day as d, category as n, amount - vat as amt, vat from acc_expenses where day between p_from and p_to),
  lines as (
    select ln->>'d' as n, (ln->>'q')::numeric as q,
      (ln->>'t')::numeric * case when per.subtotal > 0 then (per.subtotal - per.discount) / per.subtotal else 1 end * case when vr > 0 then 100 / (100 + vr) else 1 end as rev,
      case when jsonb_typeof(per.costs->(k.ord::int - 1)) = 'number' then (ln->>'q')::numeric * (per.costs->>(k.ord::int - 1))::numeric end as cost
    from per cross join lateral jsonb_array_elements(coalesce(per.pricing->'inv', '[]')) with ordinality k(ln, ord) where per.live
  ), daytot as (
    select d.d,
      coalesce((select count(*) from per where inv_date = d.d and live), 0) as orders,
      coalesce((select sum(total) from per where inv_date = d.d and live), 0) as gross,
      coalesce((select sum(vat) from per where inv_date = d.d), 0) as vat,
      coalesce((select sum(cogs) from per where inv_date = d.d and live), 0) as cogs,
      coalesce((select sum(fee) from per where inv_date = d.d), 0) as fee,
      coalesce((select sum(payfee) from per where inv_date = d.d), 0) as pay,
      coalesce((select sum(aed) from ads where ads.d = d.d), 0) as ads,
      coalesce((select sum(amt) from fx where fx.d = d.d), 0) as fix,
      coalesce((select sum(amt) from ex where ex.d = d.d), 0) as oth
    from days d
  ), dayp as (select *, gross - vat - cogs - fee - pay - ads - fix - oth as profit from daytot)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'T', (select jsonb_build_object('orders', sum(orders), 'gross', round(sum(gross), 2), 'vat', round(sum(vat), 2), 'net', round(sum(gross - vat), 2),
            'cogs', round(sum(cogs), 2), 'fee', round(sum(fee), 2), 'pay', round(sum(pay), 2), 'ads', round(sum(ads), 2), 'fix', round(sum(fix), 2),
            'oth', round(sum(oth), 2), 'profit', round(sum(profit), 2),
            'ret', (select count(*) from per where b = 'r'), 'open', (select count(*) from per where b in ('p','s')),
            'cash', (select coalesce(sum(total), 0) from per where live and payment_method = 'cod'),
            'online', (select coalesce(sum(total), 0) from per where live and payment_method <> 'cod'),
            'unconfirmed', (select count(*) from per where b = 'n'),
            'cogs_unknown', (select coalesce(sum(cogs_unknown), 0) from per where live),
            'first', (select min(i.invoice_no) from invoices i join per on per.id = i.order_id),
            'last', (select max(i.invoice_no) from invoices i join per on per.id = i.order_id)) from dayp),
    'bys', (select coalesce(jsonb_object_agg(b, jsonb_build_object('n', n, 'g', g)), '{}') from (select b, count(*) n, round(sum(total), 2) g from per group by b) z),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'orders', orders, 'gross', round(gross, 2), 'cogs', round(cogs, 2), 'fee', round(fee + pay, 2),
            'ads', round(ads, 2), 'fix', round(fix, 2), 'oth', round(oth, 2), 'profit', round(profit, 2)) order by d desc), '[]')
            from dayp where orders > 0 or ads > 0 or oth > 0 or fix > 0),
    'prods', (select coalesce(jsonb_agg(jsonb_build_object('n', n, 'q', q, 'rev', round(rev, 2), 'cost', round(cost, 2), 'known', known) order by rev desc), '[]')
            from (select n, sum(q) q, sum(rev) rev, coalesce(sum(cost), 0) cost, bool_and(cost is not null) known from lines group by n) z),
    'ex', (select coalesce(jsonb_object_agg(n, round(amt, 2)), '{}') from (select n, sum(amt) amt from (
            select 'تكلفة المنتجات' n, sum(cogs) amt from dayp union all select 'رسوم المندوب', sum(fee) from dayp
            union all select 'رسوم الدفع الإلكتروني', sum(pay) from dayp union all select 'الإعلانات', sum(ads) from dayp
            union all select n, sum(amt) from fx group by n union all select n, sum(amt) from ex group by n) u group by n) z where amt > 0),
    'ads', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'aed', round(aed, 2), 'custom', custom) order by d desc), '[]') from ads)
  ) into res;
  return res;
end $$;

-- كشف المندوب (كل الفترات): الكاش اللي حصّله المندوب − رسومه − المبالغ اللي استلمتها منه
create or replace function acc_ledger() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ret boolean := coalesce((acc_cfg()->>'ret_courier')::boolean, false); r jsonb;
begin
  perform require_perm('finance.view');
  select jsonb_build_object(
    'exp', coalesce(sum(case when status = 'delivered' and payment_method = 'cod' then total end), 0),
    'fees', coalesce(sum(case when status in ('shipped','delivered') or (status = 'returned' and ret) then acc_courier_at(inv_date) end), 0),
    'out_cash', coalesce(sum(case when status = 'shipped' and payment_method = 'cod' then total end), 0),
    'rec', (select coalesce(sum(amount), 0) from acc_remits))
  into r from orders where not is_test;
  return r || jsonb_build_object('bal', (r->>'exp')::numeric - (r->>'fees')::numeric - (r->>'rec')::numeric);
end $$;

-- ===================== التعديلات المالية =====================
create or replace function acc_save_settings(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cur jsonb := acc_cfg(); k text; allowed text[] := array['usd','ads_usd','ads_start','fix_start','fixed','fix_mode','zp','zf','ret_courier','vat_on','vat','goal','zina_link','low'];
begin
  perform require_perm('finance.edit');
  for k in select jsonb_object_keys(p) loop
    if k = any(allowed) then cur := jsonb_set(cur, array[k], p->k); end if;
  end loop;
  update settings set value = cur, updated_at = now() where key = 'acc';
  perform log_audit('acc.settings', 'settings', 'acc', null, p);
  return cur;
end $$;
-- رسوم المندوب الجديدة تبدأ من اليوم، والقديم يظل بسعره
create or replace function acc_set_courier(p_amount numeric) returns jsonb language plpgsql security definer set search_path = public as $$
declare cur jsonb := acc_cfg(); h jsonb;
begin
  perform require_perm('finance.edit');
  if p_amount is null or p_amount < 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(x), '[]') into h from jsonb_array_elements(coalesce(cur->'courier', '[]')) x where x->>'f' <> dubai_today()::text;
  h := h || jsonb_build_array(jsonb_build_object('f', dubai_today(), 'a', p_amount));
  update settings set value = jsonb_set(cur, '{courier}', h), updated_at = now() where key = 'acc';
  perform log_audit('acc.courier', 'settings', 'acc', null, jsonb_build_object('amount', p_amount));
  return h;
end $$;
create or replace function acc_add_expense(p_day date, p_category text, p_amount numeric, p_note text) returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  perform require_perm('finance.edit');
  if month_closed(p_day) then raise exception 'month_closed' using errcode = 'P0001'; end if;
  if coalesce(trim(p_category), '') = '' or p_amount is null or p_amount <= 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  insert into acc_expenses(day, category, amount, note, staff_id) values (p_day, trim(p_category), p_amount, nullif(trim(p_note), ''), auth.uid()) returning id into i;
  perform log_audit('acc.expense', 'expense', i::text, null, jsonb_build_object('day', p_day, 'category', p_category, 'amount', p_amount));
  return i;
end $$;
create or replace function acc_del_expense(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare e acc_expenses;
begin
  perform require_perm('finance.edit');
  select * into e from acc_expenses where id = p_id; if not found then return; end if;
  if month_closed(e.day) then raise exception 'month_closed' using errcode = 'P0001'; end if;
  delete from acc_expenses where id = p_id;
  perform log_audit('acc.expense.delete', 'expense', p_id::text, to_jsonb(e), null);
end $$;
create or replace function acc_set_ads(p_day date, p_usd numeric) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('finance.edit');
  if month_closed(p_day) then raise exception 'month_closed' using errcode = 'P0001'; end if;
  if p_usd is null then delete from acc_ads_days where day = p_day;
  else insert into acc_ads_days(day, usd) values (p_day, greatest(p_usd, 0)) on conflict (day) do update set usd = excluded.usd; end if;
end $$;
create or replace function acc_add_remit(p_day date, p_amount numeric, p_note text) returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  perform require_perm('finance.edit');
  if p_amount is null or p_amount = 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  insert into acc_remits(day, amount, note, staff_id) values (p_day, p_amount, nullif(trim(p_note), ''), auth.uid()) returning id into i;
  perform log_audit('acc.remit', 'remit', i::text, null, jsonb_build_object('day', p_day, 'amount', p_amount));
  return i;
end $$;
create or replace function acc_del_remit(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare r acc_remits;
begin
  perform require_perm('finance.edit');
  select * into r from acc_remits where id = p_id; if not found then return; end if;
  delete from acc_remits where id = p_id;
  perform log_audit('acc.remit.delete', 'remit', p_id::text, to_jsonb(r), null);
end $$;
create or replace function acc_close_month(p_month text) returns jsonb language plpgsql security definer set search_path = public as $$
declare f date; r jsonb;
begin
  perform require_perm('finance.edit');
  if p_month !~ '^\d{4}-\d{2}$' then raise exception 'bad_month' using errcode = 'P0001'; end if;
  f := (p_month || '-01')::date;
  if f >= date_trunc('month', dubai_today())::date then raise exception 'month_not_ended' using errcode = 'P0001'; end if;
  r := acc_report(f, (f + interval '1 month - 1 day')::date);
  insert into acc_closes(month, report, staff_id) values (p_month, r, auth.uid()) on conflict (month) do nothing;
  perform log_audit('acc.close', 'month', p_month, null, r->'T');
  return r;
end $$;
create or replace function acc_reopen_month(p_month text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('settings.manage');
  delete from acc_closes where month = p_month;
  perform log_audit('acc.reopen', 'month', p_month, null, null);
end $$;
create or replace function set_product_cost(p_id text, p_cost numeric) returns void language plpgsql security definer set search_path = public as $$
declare b numeric;
begin
  perform require_perm('finance.edit');
  select cost into b from products where id = p_id; if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  update products set cost = p_cost, updated_at = now() where id = p_id;
  perform log_audit('product.cost', 'product', p_id, jsonb_build_object('cost', b), jsonb_build_object('cost', p_cost));
end $$;

-- ===================== الاستيراد من النظام القديم (يتكرر بأمان) =====================
-- p = {settings?, ads:[{d,usd}], fixed:[{d,n,a}], remits:[{id,d,a,n}], expenses:[{id,d,c,a,v,n}], closes:[{m,report}], costs:[{pid,cost}],
--      invoices:[{no,date,name,phone,emirate,address,note,payment,pay_ref,paid,status,disc,disc_label,ship,lines:[{d,q,u,c}],up}]}
create or replace function legacy_import(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; o orders; c customers; ins int := 0; upd int := 0; same int := 0; conflicts jsonb := '[]'; sub numeric; disc numeric; ship numeric; tot numeric;
        pd numeric; pr jsonb; ph text; st order_status; d date; y int; n int; cur jsonb; k text;
begin
  perform require_perm('settings.manage');
  perform set_config('slv.import', 'on', true);
  if p ? 'settings' then
    cur := acc_cfg();
    for k in select jsonb_object_keys(p->'settings') loop cur := jsonb_set(cur, array[k], p->'settings'->k); end loop;
    update settings set value = cur, updated_at = now() where key = 'acc';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p->'ads', '[]')) loop
    insert into acc_ads_days(day, usd) values ((x->>'d')::date, (x->>'usd')::numeric) on conflict (day) do update set usd = excluded.usd;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'fixed', '[]')) loop
    insert into acc_fixed_days(day, name, amount) values ((x->>'d')::date, x->>'n', (x->>'a')::numeric) on conflict (day, name) do update set amount = excluded.amount;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'remits', '[]')) loop
    insert into acc_remits(day, amount, note, legacy_id) values ((x->>'d')::date, (x->>'a')::numeric, nullif(x->>'n', ''), x->>'id') on conflict (legacy_id) do nothing;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'expenses', '[]')) loop
    insert into acc_expenses(day, category, amount, vat, note, legacy_id) values ((x->>'d')::date, coalesce(nullif(x->>'c', ''), 'أخرى'), (x->>'a')::numeric,
      coalesce((x->>'v')::numeric, 0), nullif(x->>'n', ''), x->>'id') on conflict (legacy_id) do nothing;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'closes', '[]')) loop
    insert into acc_closes(month, report, closed_at) values (x->>'m', x->'report', coalesce((x->>'at')::timestamptz, now())) on conflict (month) do nothing;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'costs', '[]')) loop
    update products set cost = (x->>'cost')::numeric where id = x->>'pid' and cost is null;
  end loop;

  for x in select * from jsonb_array_elements(coalesce(p->'invoices', '[]')) loop
    d := (x->>'date')::date; ph := norm_phone(x->>'phone'); st := inv_status(coalesce(x->>'status', 'd'));
    select coalesce(sum((l->>'q')::numeric * (l->>'u')::numeric), 0) into sub from jsonb_array_elements(coalesce(x->'lines', '[]')) l;
    disc := least(greatest(coalesce((x->>'disc')::numeric, 0), 0), sub); ship := greatest(coalesce((x->>'ship')::numeric, 0), 0);
    tot := round(sub - disc + ship, 2); pd := least(greatest(coalesce((x->>'paid')::numeric, 0), 0), tot);
    pr := jsonb_build_object('sub', sub, 'disc', disc, 'ship', ship, 'total', tot, 'legacy_up', x->>'up',
      'lines', case when disc > 0 then jsonb_build_array(jsonb_build_object('t', coalesce(nullif(x->>'disc_label', ''), 'خصم'), 'v', disc)) else '[]'::jsonb end,
      'inv', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('d', l->>'d', 'q', (l->>'q')::numeric, 'u', (l->>'u')::numeric,
              't', round((l->>'q')::numeric * (l->>'u')::numeric, 2), 'c', case when jsonb_typeof(l->'c') = 'number' then (l->>'c')::numeric end))), '[]')
              from jsonb_array_elements(coalesce(x->'lines', '[]')) l));
    select * into o from orders where order_no = x->>'no';
    if found then
      if o.kind <> 'legacy' then conflicts := conflicts || to_jsonb(x->>'no'); continue; end if;
      if coalesce(o.pricing->>'legacy_up', '') >= coalesce(x->>'up', '') then same := same + 1; continue; end if;
      update orders set status = st, customer_name = coalesce(nullif(x->>'name', ''), 'بدون اسم'), phone = ph, emirate = coalesce(nullif(x->>'emirate', ''), 'غير محدد'),
        address = coalesce(x->>'address', ''), payment_method = x->>'payment', paid = pd, payment_status = case when tot > 0 and pd >= tot then 'paid' else 'unpaid' end,
        pay_ref = nullif(x->>'pay_ref', ''), pricing = pr, subtotal = sub, discount = disc, shipping = ship, total = tot, customer_note = nullif(x->>'note', ''),
        inv_date = d, updated_at = now() where id = o.id returning * into o;
      update invoices set snapshot = invoice_snapshot(o) where order_id = o.id;
      upd := upd + 1; continue;
    end if;
    if exists (select 1 from invoices where invoice_no = x->>'no') then conflicts := conflicts || to_jsonb(x->>'no'); continue; end if;
    c := null;
    if length(ph) >= 7 then
      insert into customers(phone, name, emirate) values (ph, nullif(x->>'name', ''), nullif(x->>'emirate', ''))
        on conflict (phone) do update set name = coalesce(customers.name, excluded.name) returning * into c;
    end if;
    insert into orders(order_no, idempotency_key, status, source, kind, customer_id, customer_name, phone, emirate, address, payment_method, payment_status, paid, pay_ref,
                       items, pricing, subtotal, discount, shipping, total, customer_note, inv_date, lang, channel, created_at, updated_at)
    values (x->>'no', 'legacy:' || (x->>'no'), st, 'legacy', 'legacy', c.id, coalesce(nullif(x->>'name', ''), 'بدون اسم'), ph, coalesce(nullif(x->>'emirate', ''), 'غير محدد'),
            coalesce(x->>'address', ''), x->>'payment', case when tot > 0 and pd >= tot then 'paid' else 'unpaid' end, pd, nullif(x->>'pay_ref', ''),
            '[]', pr, sub, disc, ship, tot, nullif(x->>'note', ''), d, 'ar', 'legacy', (d + time '12:00') at time zone 'Asia/Dubai', coalesce((x->>'up')::timestamptz, now()))
    returning * into o;
    insert into invoices(invoice_no, order_id, token, snapshot, issued_at) values (x->>'no', o.id, rand_token(28), invoice_snapshot(o), (d + time '12:00') at time zone 'Asia/Dubai');
    insert into order_events(order_id, kind, name, to_status, note) values (o.id, 'status', 'imported', st, 'استيراد من نظام الحسابات القديم');
    ins := ins + 1;
    if x->>'no' ~ '^INV-\d{4}-\d+$' then
      y := split_part(x->>'no', '-', 2)::int; n := split_part(x->>'no', '-', 3)::int;
      insert into invoice_counters(year, last) values (y, n) on conflict (year) do update set last = greatest(invoice_counters.last, n);
    end if;
  end loop;
  perform log_audit('legacy.import', 'system', 'legacy', null, jsonb_build_object('inserted', ins, 'updated', upd, 'conflicts', conflicts));
  return jsonb_build_object('inserted', ins, 'updated', upd, 'unchanged', same, 'conflicts', conflicts);
end $$;

-- الموظف يقرأ أعمدة الفاتورة الجديدة — التكلفة لا (تظهر للمالية من تقرير الحسابات فقط)
grant select (kind, inv_date, paid, pay_ref, stock_out) on orders to authenticated;

-- ===================== صلاحيات الدوال =====================
revoke execute on function acc_cfg(), acc_courier_at(date), month_closed(date), item_unit_cost(text, boolean), next_invoice_no(date), invoice_snapshot(orders),
  norm_phone(text), check_stock(jsonb), dubai_today() from public, anon, authenticated;
grant execute on function save_manual_invoice(jsonb), set_invoice_status(uuid, text), acc_report(date, date), acc_ledger(), acc_save_settings(jsonb),
  acc_set_courier(numeric), acc_add_expense(date, text, numeric, text), acc_del_expense(bigint), acc_set_ads(date, numeric), acc_add_remit(date, numeric, text),
  acc_del_remit(bigint), acc_close_month(text), acc_reopen_month(text), set_product_cost(text, numeric), legacy_import(jsonb), acc_cfg() to authenticated;
revoke execute on function save_manual_invoice(jsonb), set_invoice_status(uuid, text), acc_report(date, date), acc_ledger(), legacy_import(jsonb) from anon, public;
grant execute on function invoice_by_token(text) to service_role;
revoke execute on function invoice_by_token(text) from public, anon, authenticated;
