-- ===== الصلاحيات =====
create or replace function has_perm(p text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from staff s
    where s.id = auth.uid() and s.active
      and not (p = any(s.denied_perms))
      and (s.role_id = 'owner'
           or p = any(s.extra_perms)
           or exists (select 1 from role_permissions rp where rp.role_id = s.role_id and rp.perm_id = p))
  );
$$;
create or replace function require_perm(p text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not has_perm(p) then raise exception 'forbidden: %', p using errcode = '42501'; end if;
end $$;

create or replace function log_audit(p_action text, p_entity text, p_id text, p_before jsonb, p_after jsonb) returns void
language sql security definer set search_path = public as $$
  insert into audit_log(staff_id, action, entity, entity_id, before, after) values (auth.uid(), p_action, p_entity, p_id, p_before, p_after);
$$;

-- ===== تحويل عناصر الطلب إلى وحدات مخزون (العروض تنفك لمكوّناتها) =====
create or replace function order_skus(p_items jsonb) returns table(sku text, qty int) language sql stable set search_path = public as $$
  with it as (
    select x->>'id' as id, coalesce(x->>'opt','') as opt, (x->>'qty')::int as qty, coalesce((x->>'bundle')::boolean, false) as is_bundle
    from jsonb_array_elements(p_items) x
  ), expanded as (
    select case when it.opt <> '' then it.id || ':' || it.opt else it.id end as sku, it.qty
      from it where not it.is_bundle
    union all
    select bi.product_id as sku, it.qty * bi.qty from it join bundle_items bi on bi.bundle_id = it.id where it.is_bundle
  )
  select sku, sum(qty)::int from expanded group by sku;
$$;

create or replace function stock_move(p_order uuid, p_reason text, p_onhand_sign int, p_reserved_sign int) returns void
language plpgsql security definer set search_path = public as $$
declare r record; o orders;
begin
  select * into o from orders where id = p_order;
  for r in select * from order_skus(o.items) loop
    if not exists (select 1 from stock_items where sku = r.sku) then continue; end if;
    if p_onhand_sign <> 0 then
      update stock_items set on_hand = on_hand + p_onhand_sign * r.qty, updated_at = now() where sku = r.sku;
      insert into stock_ledger(sku, field, delta, reason, order_id, staff_id) values (r.sku, 'on_hand', p_onhand_sign * r.qty, p_reason, p_order, auth.uid());
    end if;
    if p_reserved_sign <> 0 then
      update stock_items set reserved = greatest(0, reserved + p_reserved_sign * r.qty), updated_at = now() where sku = r.sku;
      insert into stock_ledger(sku, field, delta, reason, order_id, staff_id) values (r.sku, 'reserved', p_reserved_sign * r.qty, p_reason, p_order, auth.uid());
    end if;
  end loop;
end $$;

-- ينفّذ الأثر مرة وحدة فقط (لو تكرر الطلب أو الـ Webhook ما يتكرر)
create or replace function effect_once(p_order uuid, p_name text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into order_events(order_id, kind, name, staff_id) values (p_order, 'effect', p_name, auth.uid());
  return true;
exception when unique_violation then return false;
end $$;

-- ===== إنشاء طلب من الموقع (يُستدعى من الخادم فقط، بعد حساب السعر على الخادم) =====
create or replace function gen_order_no() returns text language plpgsql as $$
declare a text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; s text := ''; i int;
begin
  for i in 1..4 loop s := s || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
  return 'SLV-' || to_char(now() at time zone 'Asia/Dubai', 'YYMMDD') || '-' || s;
end $$;

create or replace function create_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; c customers; r record; avail int; no text; tries int := 0;
begin
  if p->>'idempotency_key' is not null then
    select * into o from orders where idempotency_key = p->>'idempotency_key';
    if found then return jsonb_build_object('order_no', o.order_no, 'id', o.id, 'total', o.total, 'duplicate', true); end if;
  end if;
  -- التحقق من المخزون (للوحدات المتتبعة فقط)
  for r in select * from order_skus(p->'items') loop
    select on_hand - reserved into avail from stock_items where sku = r.sku and track;
    if found and avail < r.qty then
      raise exception 'out_of_stock:%', r.sku using errcode = 'P0001';
    end if;
  end loop;
  insert into customers(phone, name, emirate, marketing_consent, consent_at)
    values (p->>'phone', p->>'name', p->>'emirate', coalesce((p->>'consent')::boolean, false), case when (p->>'consent')::boolean then now() end)
    on conflict (phone) do update set name = excluded.name, emirate = excluded.emirate,
      marketing_consent = customers.marketing_consent or excluded.marketing_consent,
      consent_at = coalesce(customers.consent_at, excluded.consent_at)
    returning * into c;
  loop
    no := gen_order_no(); tries := tries + 1;
    begin
      insert into orders(order_no, idempotency_key, status, source, customer_id, customer_name, phone, emirate, address, payment_method,
                         items, pricing, subtotal, discount, shipping, total, code, gift, utm, lang, customer_note)
      values (no, p->>'idempotency_key', 'pending', coalesce(p->>'source','website'), c.id, p->>'name', p->>'phone', p->>'emirate', p->>'address', p->>'payment',
              p->'items', p->'pricing', (p->'pricing'->>'sub')::numeric, (p->'pricing'->>'disc')::numeric, (p->'pricing'->>'ship')::numeric, (p->'pricing'->>'total')::numeric,
              nullif(p->>'code',''), p->'gift', p->'utm', coalesce(p->>'lang','ar'), p->>'note')
      returning * into o;
      exit;
    exception when unique_violation then
      if tries > 5 then raise; end if;
      -- لو التعارض بسبب مفتاح التكرار نرجّع الطلب الموجود
      select * into o from orders where idempotency_key = p->>'idempotency_key';
      if found then return jsonb_build_object('order_no', o.order_no, 'id', o.id, 'total', o.total, 'duplicate', true); end if;
    end;
  end loop;
  insert into order_events(order_id, kind, name, to_status) values (o.id, 'status', 'created', 'pending');
  if effect_once(o.id, 'effect:reserve') then perform stock_move(o.id, 'order_reserve', 0, 1); end if;
  return jsonb_build_object('order_no', o.order_no, 'id', o.id, 'total', o.total, 'duplicate', false);
end $$;

-- ===== تغيير حالة الطلب (من لوحة الإدارة) =====
create or replace function allowed_next(s order_status) returns order_status[] language sql immutable as $$
  select case s
    when 'new' then array['pending','confirmed','cancelled']::order_status[]
    when 'pending' then array['confirmed','cancelled']::order_status[]
    when 'confirmed' then array['preparing','cancelled']::order_status[]
    when 'preparing' then array['ready','cancelled']::order_status[]
    when 'ready' then array['shipped','cancelled']::order_status[]
    when 'shipped' then array['delivered','returned','cancelled']::order_status[]
    when 'delivered' then array['returned']::order_status[]
    else array[]::order_status[] end;
$$;

create or replace function set_order_status(p_order uuid, p_status order_status, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; restock boolean;
begin
  perform require_perm('orders.update');
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if o.status = p_status then return jsonb_build_object('status', o.status, 'unchanged', true); end if;
  if not (p_status = any(allowed_next(o.status))) then
    raise exception 'bad_transition:%->%', o.status, p_status using errcode = 'P0001';
  end if;
  update orders set status = p_status, updated_at = now(), staff_note = coalesce(p_note, staff_note) where id = p_order;
  insert into order_events(order_id, kind, name, from_status, to_status, staff_id, note) values (p_order, 'status', p_status::text, o.status, p_status, auth.uid(), p_note);

  -- آثار المخزون (كل أثر مرة وحدة)
  if p_status = 'confirmed' and effect_once(p_order, 'effect:deduct') then
    perform stock_move(p_order, 'order_confirm', -1, -1);
  elsif p_status = 'cancelled' then
    if exists (select 1 from order_events where order_id = p_order and name = 'effect:deduct') then
      if effect_once(p_order, 'effect:restock') then perform stock_move(p_order, 'order_cancel', 1, 0); end if;
    elsif effect_once(p_order, 'effect:release') then
      perform stock_move(p_order, 'order_cancel', 0, -1);
    end if;
  elsif p_status = 'returned' then
    restock := coalesce((select (value->>'restock_on_return')::boolean from settings where key = 'inventory'), true);
    if restock and effect_once(p_order, 'effect:restock') then perform stock_move(p_order, 'order_return', 1, 0); end if;
  end if;
  -- أثر الحدث الإعلاني يتسجل مرة وحدة عند التأكيد (يرسله الخادم لـ Meta CAPI)
  if p_status = 'confirmed' then perform effect_once(p_order, 'effect:capi_purchase_pending'); end if;
  perform log_audit('order.status', 'order', p_order::text, jsonb_build_object('status', o.status), jsonb_build_object('status', p_status, 'note', p_note));
  return jsonb_build_object('status', p_status);
end $$;

-- ===== المخزون: تعديل يدوي مع السبب =====
create or replace function adjust_stock(p_sku text, p_delta int, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare b stock_items; a stock_items;
begin
  perform require_perm('inventory.adjust');
  if coalesce(trim(p_note), '') = '' then raise exception 'note_required' using errcode = 'P0001'; end if;
  select * into b from stock_items where sku = p_sku for update;
  if not found then raise exception 'not_found'; end if;
  if b.on_hand + p_delta < 0 then raise exception 'negative_stock' using errcode = 'P0001'; end if;
  update stock_items set on_hand = on_hand + p_delta, track = true, updated_at = now() where sku = p_sku returning * into a;
  insert into stock_ledger(sku, field, delta, reason, staff_id, note) values (p_sku, 'on_hand', p_delta, 'manual', auth.uid(), p_note);
  perform log_audit('stock.adjust', 'stock', p_sku, to_jsonb(b), to_jsonb(a));
  return to_jsonb(a);
end $$;

-- ===== المنتجات: تعديل السعر والظهور (مع سجل) =====
create or replace function update_product(p_id text, p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare b products; a products;
begin
  select * into b from products where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if (p ? 'price' or p ? 'compare_at_price') then perform require_perm('prices.edit'); end if;
  if (p ? 'cost') then perform require_perm('finance.view'); end if;
  if (p ? 'name_ar' or p ? 'name_en' or p ? 'content' or p ? 'active' or p ? 'featured' or p ? 'sort') then perform require_perm('products.edit'); end if;
  update products set
    price = coalesce((p->>'price')::numeric, price),
    compare_at_price = case when p ? 'compare_at_price' then (p->>'compare_at_price')::numeric else compare_at_price end,
    cost = case when p ? 'cost' then (p->>'cost')::numeric else cost end,
    name_ar = coalesce(p->>'name_ar', name_ar), name_en = coalesce(p->>'name_en', name_en),
    content = coalesce(p->'content', content),
    active = coalesce((p->>'active')::boolean, active), featured = coalesce((p->>'featured')::boolean, featured),
    sort = coalesce((p->>'sort')::int, sort), updated_at = now()
  where id = p_id returning * into a;
  perform log_audit('product.update', 'product', p_id, to_jsonb(b) - 'content', to_jsonb(a) - 'content');
  return to_jsonb(a) - 'cost';
end $$;

-- ===== لوحة المعلومات (أرقام حقيقية من الطلبات) =====
create or replace function dashboard(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb; fin boolean := has_perm('finance.view');
begin
  perform require_perm('orders.view');
  with o as (select * from orders where created_at >= p_from and created_at < p_to),
  sold as (select * from o where status in ('confirmed','preparing','ready','shipped','delivered'))
  select jsonb_build_object(
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from o group by status) s),
    'orders_confirmed', (select count(*) from sold),
    'revenue', case when fin then (select coalesce(sum(total),0) from sold) end,
    'aov', case when fin then (select round(avg(total),2) from sold) end,
    'top_products', (select coalesce(jsonb_agg(t), '[]') from (
        select x->>'id' id, sum((x->>'qty')::int) qty from sold, jsonb_array_elements(sold.items) x group by 1 order by 2 desc limit 5) t),
    'sources', (select coalesce(jsonb_object_agg(src, n), '{}') from (select coalesce(utm->>'utm_source', source) src, count(*) n from sold group by 1) s),
    'new_customers', (select count(*) from customers where created_at >= p_from and created_at < p_to),
    'low_stock', (select coalesce(jsonb_agg(jsonb_build_object('sku', sku, 'available', on_hand - reserved)), '[]') from stock_items where track and on_hand - reserved <= low_threshold)
  ) into res;
  return res;
end $$;
