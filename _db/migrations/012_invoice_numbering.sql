-- 012: ترقيم فواتير الموقع بحرف W (عشان ما تتداخل مع أرقام نظام الحسابات لين يتدمج) + ملاحظة العميل في الفاتورة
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
  inv := 'INV-' || to_char(now() at time zone 'Asia/Dubai', 'YYYY') || '-W' || lpad(nextval('invoice_seq')::text, 4, '0');
  insert into invoices(invoice_no, order_id, token, snapshot)
  values (inv, new.id, rand_token(28), jsonb_build_object('order_no', new.order_no, 'name', new.customer_name, 'phone', new.phone, 'emirate', new.emirate,
          'address', new.address, 'payment', new.payment_method, 'items', new.items, 'pricing', new.pricing, 'subtotal', new.subtotal, 'discount', new.discount,
          'shipping', new.shipping, 'total', new.total, 'code', new.code, 'lang', new.lang, 'note', new.customer_note, 'gift', new.gift is not null and coalesce((new.gift->>'on')::boolean, false),
          'created_at', new.created_at));
  -- 3) السلة صارت طلب
  update carts set converted_order = new.id, updated_at = now() where phone = new.phone and converted_order is null and updated_at > now() - interval '3 days';
  -- 4) إشعار للإدارة
  perform notify_enqueue('order', new.order_no, jsonb_build_object('name', new.customer_name, 'phone', new.phone, 'emirate', new.emirate, 'total', new.total,
          'payment', new.payment_method, 'items', new.items, 'invoice_no', inv, 'is_test', new.is_test, 'pts', pts));
  return new;
end $$;

create or replace function invoice_by_token(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'invoice_no', i.invoice_no, 'issued_at', i.issued_at, 'snapshot', i.snapshot, 'status', o.status,
      'payment_status', o.payment_status, 'note', o.customer_note)
    from invoices i join orders o on o.id = i.order_id where i.token = p_token and length(p_token) >= 20), jsonb_build_object('ok', false));
$$;
revoke execute on function invoice_by_token(text) from public, anon, authenticated;
grant execute on function invoice_by_token(text) to service_role;
