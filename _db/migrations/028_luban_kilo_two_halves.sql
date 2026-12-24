-- 24 ديسمبر 2026 (قرار المالك): ما فيه مخزون لبان كيلو، كله أنصاص. طلب الكيلو يطلع منه نصين.
-- كل حركات المخزون (الطلب، الإلغاء، الإرجاع، الفاتورة اليدوية) تمر من order_skus، فالتحويل هنا يغطيها كلها.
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
  ), mapped as (
    select case when sku = 'luban:kilo' then 'luban:half' else sku end as sku,
           case when sku = 'luban:kilo' then qty * 2 else qty end as qty
      from expanded
  )
  select sku, sum(qty)::int from mapped group by sku;
$$;

-- صنف الكيلو نفسه ما يتعد ولا يوقف، يبقى معروض للبيع
update stock_items set track = false, on_hand = 0, reserved = 0, blocked = false, updated_at = now() where sku = 'luban:kilo';
