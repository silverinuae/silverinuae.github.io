-- 018: الاستبدال والاسترجاع الذكي
--   كل بند في الفاتورة اليدوية يا «يطلع للعميل» (ينخصم من المخزون) يا «يرجع من العميل» (r=true → يرجع للمخزون).
--   البنود الراجعة ما تدخل في مبلغ الفاتورة، وتكلفتها تنطرح من تكلفة الفاتورة.
alter table orders add column if not exists items_in jsonb not null default '[]';
alter table orders add column if not exists stock_in boolean not null default false;
grant select (items_in, stock_in) on orders to authenticated;

-- حركة مخزون لقائمة أصناف معيّنة (للبنود الراجعة)
create or replace function stock_move_set(p_order uuid, p_items jsonb, p_reason text, p_sign int) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select * from order_skus(coalesce(p_items, '[]')) loop
    if not exists (select 1 from stock_items where sku = r.sku) then continue; end if;
    update stock_items set on_hand = on_hand + p_sign * r.qty, updated_at = now() where sku = r.sku;
    insert into stock_ledger(sku, field, delta, reason, order_id, staff_id) values (r.sku, 'on_hand', p_sign * r.qty, p_reason, p_order, auth.uid());
  end loop;
end $$;
revoke execute on function stock_move_set(uuid, jsonb, text, int) from public, anon, authenticated;

create or replace function save_manual_invoice(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; old orders; c customers; v_lines jsonb := '[]'; v_items jsonb := '[]'; v_in jsonb := '[]'; isr boolean; ln jsonb; q numeric; u numeric; sub numeric := 0;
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
    pid := nullif(ln->>'pid', ''); isb := coalesce((ln->>'b')::boolean, false); isr := coalesce((ln->>'r')::boolean, false);
    if pid is not null and ((isb and not exists (select 1 from bundles where id = pid)) or (not isb and not exists (select 1 from products where id = pid))) then pid := null; end if;
    if not isr then sub := sub + q * u; end if;
    v_lines := v_lines || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('d', left(trim(ln->>'d'), 200), 'q', q, 'u', u, 't', case when isr then 0 else round(q * u, 2) end, 'r', case when isr then true end,
              'pid', pid, 'b', case when isb and pid is not null then true end, 'opt', nullif(ln->>'opt', ''),
              'c', case when jsonb_typeof(ln->'c') = 'number' then (ln->>'c')::numeric end)));
    if pid is not null and q = trunc(q) then
      if isr then v_in := v_in || jsonb_build_array(jsonb_build_object('id', pid, 'opt', coalesce(ln->>'opt', ''), 'qty', q::int, 'bundle', isb));
      else v_items := v_items || jsonb_build_array(jsonb_build_object('id', pid, 'opt', coalesce(ln->>'opt', ''), 'qty', q::int, 'bundle', isb)); end if;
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
                           items, items_in, pricing, subtotal, discount, shipping, total, customer_note, inv_date, lang, channel, created_at)
        values (no, st, coalesce(nullif(p->>'source', ''), 'whatsapp'), 'manual', c.id, trim(p->>'name'), ph, em, coalesce(trim(p->>'address'), ''), p->>'payment', ps, pd,
                nullif(trim(p->>'pay_ref'), ''), v_items, v_in, pr, sub, disc, ship, tot, nullif(trim(p->>'note'), ''), d, 'ar', coalesce(nullif(p->>'source', ''), 'whatsapp'),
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
    if old.stock_in then perform stock_move_set(old.id, old.items_in, 'invoice_edit', -1); update orders set stock_in = false where id = old.id; end if;
    update orders set status = st, source = coalesce(nullif(p->>'source', ''), source), customer_id = c.id, customer_name = trim(p->>'name'), phone = ph, emirate = em,
      address = coalesce(trim(p->>'address'), ''), payment_method = p->>'payment', payment_status = ps, paid = pd, pay_ref = nullif(trim(p->>'pay_ref'), ''),
      items = v_items, items_in = v_in, pricing = pr, subtotal = sub, discount = disc, shipping = ship, total = tot, customer_note = nullif(trim(p->>'note'), ''), inv_date = d, updated_at = now()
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
  -- البنود المرتجعة (استبدال/استرجاع): ترجع للمخزون لما الفاتورة نشطة
  if inv_active(st) and jsonb_array_length(v_in) > 0 then
    perform stock_move_set(o.id, v_in, 'exchange_in', 1);
    update orders set stock_in = true where id = o.id;
  end if;
  select * into inv from invoices where order_id = o.id;
  perform log_audit(case when oid is null then 'invoice.create' else 'invoice.update' end, 'order', o.id::text,
          case when oid is null then null else jsonb_build_object('total', old.total, 'status', old.status) end, jsonb_build_object('invoice_no', inv.invoice_no, 'total', tot, 'status', st));
  return jsonb_build_object('id', o.id, 'order_no', o.order_no, 'invoice_no', inv.invoice_no, 'token', inv.token, 'total', tot);
end $$;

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
  if inv_active(st) and not o.stock_in and o.kind = 'manual' and jsonb_array_length(o.items_in) > 0 then
    perform stock_move_set(o.id, o.items_in, 'exchange_in', 1); update orders set stock_in = true where id = o.id;
  elsif not inv_active(st) and o.stock_in then
    perform stock_move_set(o.id, o.items_in, 'exchange_in_undo', -1); update orders set stock_in = false where id = o.id;
  end if;
  update orders set status = st, updated_at = now() where id = p_id;
  insert into order_events(order_id, kind, name, from_status, to_status, staff_id) values (p_id, 'status', st::text, o.status, st, auth.uid());
  perform log_audit('order.status', 'order', p_id::text, jsonb_build_object('status', o.status), jsonb_build_object('status', st));
  return jsonb_build_object('status', st);
end $$;

create or replace function orders_before_write() returns trigger language plpgsql security definer set search_path = public as $$
declare inv jsonb; outv jsonb := '[]'; cs jsonb := '[]'; ln jsonb; it jsonb; c numeric; tot numeric := 0; unk int := 0; i int; n int;
        nc jsonb := coalesce((select value->'name_costs' from settings where key = 'acc'), '{}');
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
        if c is null and jsonb_typeof(nc->trim(coalesce(ln->>'d', ''))) = 'number' then c := (nc->>trim(coalesce(ln->>'d', '')))::numeric; end if;
        if c is null then unk := unk + 1; else tot := tot + c * coalesce((ln->>'q')::numeric, 0) * case when coalesce((ln->>'r')::boolean, false) then -1 else 1 end; end if;
        cs := cs || jsonb_build_array(c);
        outv := outv || jsonb_build_array(ln - 'c');
      end loop;
      new.pricing := jsonb_set(new.pricing, '{inv}', outv);
    end if;
    new.cogs := round(tot, 2); new.cogs_unknown := unk; new.costs := cs;
  end if;
  if new.payment_status = 'paid' and new.paid < new.total and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid') then new.paid := new.total; end if;
  if tg_op = 'UPDATE' and new.payment_status = 'unpaid' and old.payment_status = 'paid' and new.paid >= new.total and new.kind = 'web' then new.paid := 0; end if;
  return new;
end $$;

create or replace function acc_set_line_cost(p_name text, p_cost numeric) returns jsonb language plpgsql security definer set search_path = public as $$
declare nm text := trim(coalesce(p_name, '')); o record; cs jsonb; i int; n int; tot numeric; unk int; ln jsonb; cnt int := 0; cur jsonb := acc_cfg();
begin
  perform require_perm('finance.edit');
  if nm = '' or p_cost is null or p_cost < 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  update settings set value = jsonb_set(cur, '{name_costs}', coalesce(cur->'name_costs', '{}') || jsonb_build_object(nm, p_cost)), updated_at = now() where key = 'acc';
  for o in select id, pricing, costs from orders
           where exists (select 1 from jsonb_array_elements(coalesce(pricing->'inv', '[]')) l where trim(l->>'d') = nm)
             and not month_closed(inv_date) for update loop
    n := jsonb_array_length(o.pricing->'inv'); cs := '[]'; tot := 0; unk := 0;
    for i in 0 .. n - 1 loop
      ln := o.pricing->'inv'->i;
      if trim(ln->>'d') = nm and coalesce(ln->>'pid', '') = '' then cs := cs || jsonb_build_array(p_cost);
      else cs := cs || jsonb_build_array(coalesce(o.costs->i, 'null'::jsonb)); end if;
      if jsonb_typeof(cs->i) = 'number' then tot := tot + (cs->>i)::numeric * coalesce((ln->>'q')::numeric, 0) * case when coalesce((ln->>'r')::boolean, false) then -1 else 1 end; else unk := unk + 1; end if;
    end loop;
    update orders set costs = cs, cogs = round(tot, 2), cogs_unknown = unk where id = o.id;
    cnt := cnt + 1;
  end loop;
  perform log_audit('acc.line_cost', 'settings', nm, null, jsonb_build_object('cost', p_cost, 'invoices', cnt));
  return jsonb_build_object('invoices', cnt);
end $$;

-- فاتورة الاستبدال SLV-261211-TE2U (مريم) — بموافقة المالك 12 ديسمبر: يطلع لها بوكس ديوان الخليج، ويرجع منها عود دهن العود
do $$
declare o orders; v_inv jsonb;
begin
  select * into o from orders where order_no = 'SLV-261211-TE2U' and kind = 'manual' for update;
  if not found then raise notice '018: TE2U not found'; return; end if;
  if jsonb_array_length(o.items) > 0 or jsonb_array_length(o.items_in) > 0 then raise notice '018: TE2U already linked'; return; end if;
  v_inv := jsonb_build_array(
    jsonb_build_object('d', 'بوكس ديوان الخليج', 'q', 1, 'u', 0, 't', 0, 'pid', 'diwan'),
    jsonb_build_object('d', 'عود دهن العود المعتّق', 'q', 1, 'u', 0, 't', 0, 'pid', 'oud-dahn', 'r', true));
  update orders set pricing = jsonb_set(pricing, '{inv}', v_inv),
    items = '[{"id":"diwan","opt":"","qty":1,"bundle":false}]', items_in = '[{"id":"oud-dahn","opt":"","qty":1,"bundle":false}]',
    updated_at = now() where id = o.id returning * into o;
  if inv_active(o.status) then
    if not o.stock_out then perform stock_move(o.id, 'manual_invoice', -1, 0); end if;
    perform stock_move_set(o.id, o.items_in, 'exchange_in', 1);
    update orders set stock_out = true, stock_in = true where id = o.id returning * into o;
  end if;
  update invoices set snapshot = invoice_snapshot(o) where order_id = o.id;
  perform log_audit('invoice.link_lines', 'order', o.id::text, null, jsonb_build_object('order_no', o.order_no, 'out', o.items, 'in', o.items_in));
  raise notice '018: TE2U out=% in=% status=% cogs=%', o.items, o.items_in, o.status, o.cogs;
end $$;
