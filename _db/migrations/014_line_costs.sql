-- 014: تكلفة الأصناف اللي مكتوبة باليد (عروض وأسماء مو موجودة في منتجات الموقع)
--   تتحدد مرة وحدة بالاسم → تتطبّق على كل الفواتير المفتوحة بهذا الاسم، وعلى أي فاتورة جديدة بنفس الاسم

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
        if c is null then unk := unk + 1; else tot := tot + c * coalesce((ln->>'q')::numeric, 0); end if;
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

-- تحديد تكلفة صنف بالاسم (الشهور المقفلة ما تتغير)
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
      if jsonb_typeof(cs->i) = 'number' then tot := tot + (cs->>i)::numeric * coalesce((ln->>'q')::numeric, 0); else unk := unk + 1; end if;
    end loop;
    update orders set costs = cs, cogs = round(tot, 2), cogs_unknown = unk where id = o.id;
    cnt := cnt + 1;
  end loop;
  perform log_audit('acc.line_cost', 'settings', nm, null, jsonb_build_object('cost', p_cost, 'invoices', cnt));
  return jsonb_build_object('invoices', cnt);
end $$;
revoke execute on function acc_set_line_cost(text, numeric) from public, anon;
grant execute on function acc_set_line_cost(text, numeric) to authenticated;
