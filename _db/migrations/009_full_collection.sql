-- 009: عرض الكوليكشن الكامل (499 درهم) + مكوّنات عروض بخيارات (ريحة) عشان المخزون يتخصم صح
alter table bundle_items add column if not exists opt text not null default '';
alter table bundle_items drop constraint if exists bundle_items_pkey;
alter table bundle_items add primary key (bundle_id, product_id, opt);

create or replace function order_skus(p_items jsonb) returns table(sku text, qty int) language sql stable set search_path = public as $$
  with it as (
    select x->>'id' as id, coalesce(x->>'opt','') as opt, (x->>'qty')::int as qty, coalesce((x->>'bundle')::boolean, false) as is_bundle
    from jsonb_array_elements(p_items) x
  ), expanded as (
    select case when it.opt <> '' then it.id || ':' || it.opt else it.id end as sku, it.qty
      from it where not it.is_bundle
    union all
    select case when bi.opt <> '' then bi.product_id || ':' || bi.opt else bi.product_id end as sku, it.qty * bi.qty
      from it join bundle_items bi on bi.bundle_id = it.id where it.is_bundle
  )
  select sku, sum(qty)::int from expanded group by sku;
$$;

insert into bundles(id,slug,name_ar,name_en,price,free_shipping,content) values
 ('b-full','offer-full-abaq-collection','الكوليكشن الكامل — عبق الخليج','The Complete Abaq Al Khaleej Collection',499,true,
  '{"note":{"ar":"بوكس العطور + بوكس البخور + ديوان الخليج + 3 مرشات… في تغليف هدية وتوصيل مجاني","en":"Perfume box + bakhoor box + Diwan Al Khaleej + 3 home sprays — gift-wrapped, free delivery"},"img":"full_col","featured":true,"gift":true,"manual":true}'::jsonb)
on conflict (id) do update set price = excluded.price, name_ar = excluded.name_ar, name_en = excluded.name_en, free_shipping = excluded.free_shipping, content = excluded.content, active = true;

insert into bundle_items(bundle_id,product_id,opt,qty) values
 ('b-full','box-perf','',1), ('b-full','box-inc','',1), ('b-full','diwan','',1),
 ('b-full','spray','Blossom',1), ('b-full','spray','Signature',1), ('b-full','spray','Midnight Oud',1)
on conflict do nothing;
