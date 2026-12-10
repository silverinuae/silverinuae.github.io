-- ===== التجهيز الإعلاني: الإسناد + سجل إرسال التحويلات + مسار الزوار + الإنفاق + تقارير الحملات =====
-- كله مبني على جدول الطلبات الحالي (بدون أي نظام أو قاعدة مكررة)

-- 1) الطلب يحمل مصدره
alter table orders add column if not exists attribution jsonb;          -- أول زيارة + آخر زيارة (UTM / المنصة / صفحة الهبوط / المنتج الأول)
alter table orders add column if not exists tracking jsonb;             -- معرّفات المنصات (fbp/fbc/ttp/ttclid/ScCid/ga) — فقط إذا وافق العميل
alter table orders add column if not exists channel text;               -- instagram | facebook | snapchat | tiktok | whatsapp | google | other | direct
alter table orders add column if not exists campaign text;
alter table orders add column if not exists is_test boolean not null default false;   -- طلبات التجربة ما تدخل التقارير ولا ترسل تحويلات حقيقية
create index if not exists orders_channel_idx on orders(channel, created_at desc);

-- 2) سجل إرسال التحويلات لكل منصة (يمنع التكرار ويسجل الحالة والأخطاء)
create table if not exists conversion_log (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  platform text not null,        -- meta | snap | tiktok | ga4
  event text not null,           -- purchase | refund
  event_id text not null,
  status text not null,          -- sent | test | failed | skipped
  attempts int not null default 1,
  detail text,                   -- سبب التخطي أو رد المنصة المختصر
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, platform, event)
);

-- 3) مسار الزوار اليومي لكل مصدر/حملة (من الزوار الموافقين على التتبع فقط)
create table if not exists funnel_daily (
  day date not null, channel text not null, campaign text not null default '', event text not null, n int not null default 0,
  primary key (day, channel, campaign, event)
);

-- 4) الإنفاق الإعلاني (يدخل يدوياً من مدير الإعلانات، أو لاحقاً من APIs الحسابات)
create table if not exists ad_spend (
  id bigserial primary key, day date not null, platform text not null, campaign text not null default '',
  amount numeric(12,2) not null check (amount >= 0), currency text not null default 'AED', source text not null default 'manual',
  note text, staff_id uuid, created_at timestamptz not null default now()
);
create index if not exists ad_spend_day_idx on ad_spend(day, platform);

-- ===== create_order: نفس الدالة + حفظ المصدر =====
create or replace function create_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; c customers; r record; avail int; no text; tries int := 0;
begin
  if p->>'idempotency_key' is not null then
    select * into o from orders where idempotency_key = p->>'idempotency_key';
    if found then return jsonb_build_object('order_no', o.order_no, 'id', o.id, 'total', o.total, 'duplicate', true); end if;
  end if;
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
                         items, pricing, subtotal, discount, shipping, total, code, gift, utm, lang, customer_note,
                         attribution, tracking, channel, campaign)
      values (no, p->>'idempotency_key', 'pending', coalesce(p->>'source','website'), c.id, p->>'name', p->>'phone', p->>'emirate', p->>'address', p->>'payment',
              p->'items', p->'pricing', (p->'pricing'->>'sub')::numeric, (p->'pricing'->>'disc')::numeric, (p->'pricing'->>'ship')::numeric, (p->'pricing'->>'total')::numeric,
              nullif(p->>'code',''), p->'gift', p->'utm', coalesce(p->>'lang','ar'), p->>'note',
              p->'attribution', p->'tracking', coalesce(nullif(p->>'channel',''), 'direct'), nullif(p->>'campaign',''))
      returning * into o;
      exit;
    exception when unique_violation then
      if tries > 5 then raise; end if;
      select * into o from orders where idempotency_key = p->>'idempotency_key';
      if found then return jsonb_build_object('order_no', o.order_no, 'id', o.id, 'total', o.total, 'duplicate', true); end if;
    end;
  end loop;
  insert into order_events(order_id, kind, name, to_status) values (o.id, 'status', 'created', 'pending');
  if effect_once(o.id, 'effect:reserve') then perform stock_move(o.id, 'order_reserve', 0, 1); end if;
  return jsonb_build_object('order_no', o.order_no, 'id', o.id, 'total', o.total, 'duplicate', false);
end $$;

-- ===== الخادم: الطلبات المؤكدة اللي تنتظر إرسال الشراء، والملغاة بعد الإرسال (استرجاع) =====
create or replace function conversions_due(p_platforms text[], p_limit int default 20) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by created_at), '[]') from (
    select x, created_at from (
      select o.created_at, jsonb_build_object('id', o.id, 'order_no', o.order_no, 'status', o.status, 'total', o.total, 'shipping', o.shipping, 'items', o.items,
             'phone', o.phone, 'emirate', o.emirate, 'tracking', o.tracking, 'is_test', o.is_test, 'lang', o.lang, 'channel', o.channel,
             'created_at', extract(epoch from o.created_at)::bigint,
             'confirmed_at', (select extract(epoch from min(e.created_at))::bigint from order_events e where e.order_id = o.id and e.name = 'effect:capi_purchase_pending'),
             'need', case when o.status in ('cancelled','returned') then '[]'::jsonb else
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

create or replace function record_conversion(p_order uuid, p_platform text, p_event text, p_event_id text, p_status text, p_detail text)
returns void language sql security definer set search_path = public as $$
  insert into conversion_log(order_id, platform, event, event_id, status, detail)
  values (p_order, p_platform, p_event, p_event_id, p_status, left(p_detail, 500))
  on conflict (order_id, platform, event) do update set
    status = case when conversion_log.status in ('sent','test') then conversion_log.status else excluded.status end,
    attempts = conversion_log.attempts + 1, detail = excluded.detail, updated_at = now();
$$;

-- ===== الخادم: عدّاد مسار الزوار =====
create or replace function bump_funnel(p jsonb) returns void language sql security definer set search_path = public as $$
  insert into funnel_daily(day, channel, campaign, event, n)
  select (now() at time zone 'Asia/Dubai')::date, ch, cp, ev, sum(n)::int from (
    select left(coalesce(nullif(x->>'channel',''),'direct'), 30) ch, left(coalesce(x->>'campaign',''), 100) cp, left(x->>'event', 30) ev, (x->>'n')::int n
    from jsonb_array_elements(p) x where (x->>'n')::int between 1 and 50 and x->>'event' is not null) z
  group by ch, cp, ev
  on conflict (day, channel, campaign, event) do update set n = funnel_daily.n + excluded.n;
$$;

-- ===== اللوحة: طلب تجربة / مصدر الطلب يدوياً (مثل طلبات إعلانات واتساب المباشرة) =====
create or replace function set_order_test(p_order uuid, p_test boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('orders.update');
  update orders set is_test = p_test, updated_at = now() where id = p_order;
  if not found then raise exception 'not_found'; end if;
  perform log_audit('order.test_flag', 'order', p_order::text, null, jsonb_build_object('is_test', p_test));
end $$;

create or replace function set_order_source(p_order uuid, p_channel text, p_campaign text) returns void language plpgsql security definer set search_path = public as $$
declare b orders;
begin
  perform require_perm('orders.update');
  if p_channel not in ('instagram','facebook','snapchat','tiktok','whatsapp','google','other','direct') then raise exception 'bad_channel' using errcode = 'P0001'; end if;
  select * into b from orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  update orders set channel = p_channel, campaign = nullif(trim(p_campaign), ''), updated_at = now(),
    attribution = coalesce(attribution, '{}'::jsonb) || jsonb_build_object('manual', jsonb_build_object('channel', p_channel, 'campaign', nullif(trim(p_campaign), ''), 'by', auth.uid(), 'at', now()))
  where id = p_order;
  perform log_audit('order.source', 'order', p_order::text, jsonb_build_object('channel', b.channel, 'campaign', b.campaign), jsonb_build_object('channel', p_channel, 'campaign', p_campaign));
end $$;

-- ===== الإنفاق الإعلاني (من مدير الإعلانات — أرقام حقيقية فقط) =====
create or replace function add_ad_spend(p_day date, p_platform text, p_campaign text, p_amount numeric, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r ad_spend;
begin
  perform require_perm('finance.view');
  if p_platform not in ('instagram','facebook','meta','snapchat','tiktok','whatsapp','google','other') then raise exception 'bad_channel' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'bad_value' using errcode = 'P0001'; end if;
  insert into ad_spend(day, platform, campaign, amount, note, staff_id) values (p_day, p_platform, coalesce(trim(p_campaign), ''), p_amount, p_note, auth.uid()) returning * into r;
  perform log_audit('ad_spend.add', 'ad_spend', r.id::text, null, to_jsonb(r));
  return to_jsonb(r);
end $$;
create or replace function delete_ad_spend(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare r ad_spend;
begin
  perform require_perm('finance.view');
  delete from ad_spend where id = p_id returning * into r;
  if not found then raise exception 'not_found'; end if;
  perform log_audit('ad_spend.delete', 'ad_spend', p_id::text, to_jsonb(r), null);
end $$;

-- ===== تقرير الحملات (أرقام حقيقية من الطلبات + الإنفاق المدخل + مسار الزوار) =====
create or replace function campaign_report(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare fin boolean := has_perm('finance.view'); res jsonb;
  d_from date := (p_from at time zone 'Asia/Dubai')::date; d_to date := (p_to at time zone 'Asia/Dubai')::date;
begin
  perform require_perm('orders.view');
  with o as (select * from orders where created_at >= p_from and created_at < p_to and not is_test),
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

-- لوحة المعلومات: نستثني طلبات التجربة
create or replace function dashboard(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb; fin boolean := has_perm('finance.view');
begin
  perform require_perm('orders.view');
  with o as (select * from orders where created_at >= p_from and created_at < p_to and not is_test),
  sold as (select * from o where status in ('confirmed','preparing','ready','shipped','delivered'))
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

-- ===== الأمان =====
alter table conversion_log enable row level security;
alter table funnel_daily enable row level security;
alter table ad_spend enable row level security;
create policy staff_read_conv on conversion_log for select using (has_perm('orders.view'));
create policy staff_read_funnel on funnel_daily for select using (has_perm('orders.view'));
create policy staff_read_spend on ad_spend for select using (has_perm('finance.view'));
revoke all on conversion_log, funnel_daily, ad_spend from public, anon, authenticated;
grant select on conversion_log, funnel_daily, ad_spend to authenticated;
-- عمود tracking (معرّفات المنصات) ما يحتاجه الموظف — نخليه خارج صلاحية القراءة
revoke select on orders from authenticated;
grant select (id, order_no, idempotency_key, status, source, customer_id, customer_name, phone, emirate, address, payment_method, payment_status,
  items, pricing, subtotal, discount, shipping, total, code, gift, utm, lang, customer_note, staff_note, created_at, updated_at,
  attribution, channel, campaign, is_test) on orders to authenticated;
revoke execute on function conversions_due(text[], int), record_conversion(uuid, text, text, text, text, text), bump_funnel(jsonb) from public, anon, authenticated;
grant execute on function conversions_due(text[], int), record_conversion(uuid, text, text, text, text, text), bump_funnel(jsonb), create_order(jsonb) to service_role;
revoke execute on function set_order_test(uuid, boolean), set_order_source(uuid, text, text), add_ad_spend(date, text, text, numeric, text), delete_ad_spend(bigint), campaign_report(timestamptz, timestamptz) from public, anon;
grant execute on function set_order_test(uuid, boolean), set_order_source(uuid, text, text), add_ad_spend(date, text, text, numeric, text), delete_ad_spend(bigint), campaign_report(timestamptz, timestamptz), dashboard(timestamptz, timestamptz) to authenticated;
