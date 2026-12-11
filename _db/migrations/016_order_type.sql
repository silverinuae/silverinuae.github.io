-- 016: نوع الفاتورة — بيع (افتراضي) / استبدال / استرجاع
-- إضافة فقط: الطلبات الحالية كلها تبقى «بيع». الاستبدال والاسترجاع ما ينحسبون طلبات بيع ولا إيراد بيع جديد في التقارير،
-- ولا يُرسل لهم حدث شراء لميتا. المخزون والاسترداد يمشون كالعادة عبر حالة الطلب (مرتجع) وحالة الدفع (مُسترد).

alter table orders add column if not exists order_type text not null default 'sale';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_order_type_chk') then
    alter table orders add constraint orders_order_type_chk check (order_type in ('sale','exchange','return'));
  end if;
end $$;
grant select (order_type) on orders to authenticated;

create or replace function set_order_type(p_order uuid, p_type text) returns void language plpgsql security definer set search_path = public as $$
declare b orders;
begin
  perform require_perm('orders.update');
  if p_type not in ('sale','exchange','return') then raise exception 'bad_value' using errcode = 'P0001'; end if;
  select * into b from orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if b.order_type = p_type then return; end if;
  if month_closed(b.inv_date) then raise exception 'month_closed' using errcode = 'P0001'; end if;
  update orders set order_type = p_type, updated_at = now() where id = p_order;
  insert into order_events(order_id, kind, name, staff_id, note) values (p_order, 'note', 'note', auth.uid(),
    'نوع الفاتورة: ' || case p_type when 'exchange' then 'استبدال' when 'return' then 'استرجاع' else 'بيع' end);
  perform log_audit('order.type', 'order', p_order::text, jsonb_build_object('order_type', b.order_type), jsonb_build_object('order_type', p_type));
end $$;
revoke execute on function set_order_type(uuid, text) from public, anon;
grant execute on function set_order_type(uuid, text) to authenticated;

-- الدوال التالية نسخة مطابقة من آخر تعريف (013 / 008) مع استثناء غير «بيع» فقط

create or replace function invoice_by_token(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'invoice_no', i.invoice_no, 'issued_at', i.issued_at, 'snapshot', i.snapshot, 'status', o.status,
      'payment_status', o.payment_status, 'note', o.customer_note, 'paid', o.paid, 'pay_ref', o.pay_ref, 'kind', o.kind, 'order_type', o.order_type)
    from invoices i join orders o on o.id = i.order_id where i.token = p_token and length(p_token) >= 20), jsonb_build_object('ok', false));
$$;

create or replace function conversions_due(p_platforms text[], p_limit int default 20) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by created_at), '[]') from (
    select x, created_at from (
      select o.created_at, jsonb_build_object('id', o.id, 'order_no', o.order_no, 'status', o.status, 'total', o.total, 'shipping', o.shipping, 'items', o.items,
             'phone', o.phone, 'emirate', o.emirate, 'tracking', o.tracking, 'is_test', o.is_test, 'lang', o.lang, 'channel', o.channel,
             'created_at', extract(epoch from o.created_at)::bigint,
             'confirmed_at', (select extract(epoch from min(e.created_at))::bigint from order_events e where e.order_id = o.id and e.name = 'effect:capi_purchase_pending'),
             'need', case when o.status in ('cancelled','returned') or o.order_type <> 'sale' then '[]'::jsonb else
                     (select coalesce(jsonb_agg(pl), '[]') from unnest(p_platforms) pl
                      where not exists (select 1 from conversion_log l where l.order_id = o.id and l.platform = pl and l.event = 'purchase'
                                        and (l.status in ('sent','test','skipped') or l.attempts >= 5))) end,
             'refund', case when o.status in ('cancelled','returned') then
                     (select coalesce(jsonb_agg(l.platform), '[]') from conversion_log l where l.order_id = o.id and l.event = 'purchase' and l.status in ('sent','test')
                        and l.platform = any(p_platforms)
                        and not exists (select 1 from conversion_log r where r.order_id = o.id and r.platform = l.platform and r.event = 'refund'
                                        and (r.status in ('sent','test','skipped') or r.attempts >= 5))) else '[]'::jsonb end) x
      from orders o
      where exists (select 1 from order_events e where e.order_id = o.id and e.name = 'effect:capi_purchase_pending')
        and o.created_at > now() - interval '30 days'
    ) q
    where jsonb_array_length(x->'need') > 0 or jsonb_array_length(x->'refund') > 0
    order by created_at limit p_limit
  ) z;
$$;

create or replace function dashboard(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb; fin boolean := has_perm('finance.view');
begin
  perform require_perm('orders.view');
  with o as (select * from orders where created_at >= p_from and created_at < p_to and not is_test),
  sold as (select * from o where status in ('confirmed','preparing','ready','shipped','delivered') and order_type = 'sale')
  select jsonb_build_object(
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from o group by status) s),
    'orders_confirmed', (select count(*) from sold),
    'revenue', case when fin then (select coalesce(sum(total),0) from sold) end,
    'aov', case when fin then (select round(avg(total),2) from sold) end,
    'top_products', (select coalesce(jsonb_agg(t), '[]') from (
        select x->>'id' id, sum((x->>'qty')::int) qty from sold, jsonb_array_elements(sold.items) x group by 1 order by 2 desc limit 5) t),
    'sources', (select coalesce(jsonb_object_agg(src, n), '{}') from (select coalesce(channel, utm->>'utm_source', source) src, count(*) n from sold group by 1) s),
    'new_customers', (select count(*) from customers where created_at >= p_from and created_at < p_to),
    'low_stock', (select coalesce(jsonb_agg(jsonb_build_object('sku', sku, 'available', on_hand - reserved)), '[]') from stock_items where track and on_hand - reserved <= low_threshold)
  ) into res;
  return res;
end $$;

create or replace function campaign_report(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare fin boolean := has_perm('finance.view'); res jsonb;
  d_from date := (p_from at time zone 'Asia/Dubai')::date; d_to date := (p_to at time zone 'Asia/Dubai')::date;
begin
  perform require_perm('orders.view');
  with o as (select * from orders where created_at >= p_from and created_at < p_to and not is_test and order_type = 'sale'),
  sold as (select * from o where status in ('confirmed','preparing','ready','shipped','delivered')),
  keys as (select channel, coalesce(campaign,'') campaign from o
           union select platform, campaign from ad_spend where fin and day between d_from and d_to
           union select channel, campaign from funnel_daily where day between d_from and d_to),
  agg as (
    select k.channel, k.campaign,
      (select count(*) from o where o.channel = k.channel and coalesce(o.campaign,'') = k.campaign) attempts,
      (select count(*) from sold s where s.channel = k.channel and coalesce(s.campaign,'') = k.campaign) confirmed,
      (select coalesce(sum(total),0) from sold s where s.channel = k.channel and coalesce(s.campaign,'') = k.campaign) revenue,
      (select coalesce(sum(amount),0) from ad_spend a where fin and a.platform = k.channel and a.campaign = k.campaign and a.day between d_from and d_to) spend,
      (select coalesce(jsonb_object_agg(event, n), '{}') from (select event, sum(n) n from funnel_daily f where f.channel = k.channel and f.campaign = k.campaign and f.day between d_from and d_to group by event) z) funnel
    from keys k)
  select jsonb_build_object(
    'finance', fin,
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('channel', channel, 'campaign', campaign, 'attempts', attempts, 'confirmed', confirmed,
               'revenue', case when fin then revenue end, 'aov', case when fin and confirmed > 0 then round(revenue / confirmed, 2) end,
               'spend', case when fin and spend > 0 then spend end,
               'cpa', case when fin and spend > 0 and confirmed > 0 then round(spend / confirmed, 2) end,
               'roas', case when fin and spend > 0 then round(revenue / spend, 2) end,
               'conv_rate', case when attempts > 0 then round(100.0 * confirmed / attempts, 1) end,
               'visits', (funnel->>'page_view')::int, 'add_to_cart', (funnel->>'add_to_cart')::int, 'checkouts', (funnel->>'begin_checkout')::int)
             order by revenue desc, attempts desc), '[]') from agg where attempts > 0 or spend > 0 or funnel <> '{}'),
    'top_products', (select coalesce(jsonb_agg(t), '[]') from (
        select s.channel, x->>'id' id, sum((x->>'qty')::int) qty from sold s, jsonb_array_elements(s.items) x group by 1, 2 order by 3 desc limit 15) t),
    'entry_products', (select coalesce(jsonb_agg(t), '[]') from (
        select attribution->>'entry_product' id, count(*) orders, count(*) filter (where status in ('confirmed','preparing','ready','shipped','delivered')) confirmed
        from o where attribution->>'entry_product' is not null group by 1 order by 2 desc limit 10) t),
    'first_vs_last', (select coalesce(jsonb_agg(t), '[]') from (
        select coalesce(attribution->'first'->>'utm_source', attribution->'first'->>'click_platform', attribution->'first'->>'ref', 'direct') first_src,
               channel last_channel, count(*) n from o group by 1, 2 order by 3 desc limit 20) t),
    'conversions', (select coalesce(jsonb_object_agg(platform || ':' || status, n), '{}') from (
        select l.platform, l.status, count(*) n from conversion_log l join o on o.id = l.order_id where l.event = 'purchase' group by 1, 2) z),
    'spend_entries', case when fin then (select coalesce(jsonb_agg(a order by a.day desc), '[]') from ad_spend a where a.day between d_from and d_to) end
  ) into res;
  return res;
end $$;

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
    select o.*, (o.b in ('p','s','d') and o.order_type = 'sale') as live, (o.b in ('p','s','d') and o.order_type = 'exchange') as xch,
      case when o.b in ('s','d') then acc_courier_at(o.inv_date) when o.b = 'r' and ret then acc_courier_at(o.inv_date) else 0 end as fee,
      case when o.b in ('p','s','d') and o.order_type = 'sale' and o.payment_method = 'link' then o.total * zp / 100 + zf else 0 end as payfee,
      case when o.b in ('p','s','d') and o.order_type = 'sale' and vr > 0 then o.total * vr / (100 + vr) else 0 end as vat
    from o
  ), per as (
    select ol.*, case when live then total - vat - coalesce(cogs, 0) - fee - payfee when xch then -coalesce(cogs, 0) - fee else -fee end as profit from ol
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
      coalesce((select sum(cogs) from per where inv_date = d.d and (live or xch)), 0) as cogs,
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
            'cogs_unknown', (select coalesce(sum(cogs_unknown), 0) from per where live or xch),
            'exchanges', (select count(*) from per where order_type = 'exchange'), 'returns_doc', (select count(*) from per where order_type = 'return'),
            'first', (select min(i.invoice_no) from invoices i join per on per.id = i.order_id),
            'last', (select max(i.invoice_no) from invoices i join per on per.id = i.order_id)) from dayp),
    'bys', (select coalesce(jsonb_object_agg(b, jsonb_build_object('n', n, 'g', g)), '{}') from (select b, count(*) filter (where order_type = 'sale') n, round(coalesce(sum(total) filter (where order_type = 'sale'), 0), 2) g from per group by b) z),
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

-- طلب الاستبدال اللي حدده صاحب المتجر
update orders set order_type = 'exchange', updated_at = now() where order_no = 'SLV-261211-TE2U' and order_type = 'sale';
