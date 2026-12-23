-- 23 ديسمبر 2026 (قرار المالك): ولا منتج يوقف بيعه تلقائياً لما المسجّل يخلص. المخزون للعد والتنبيه بس.
-- الوقف يدوي بموافقته عن طريق العمود blocked.
alter table stock_items add column if not exists blocked boolean not null default false;
update stock_items set blocked = (sku in ('oud-dahn','ghazal'));

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('create_order(jsonb)'::regprocedure);
  n := replace(d, 'select on_hand - reserved into avail from stock_items where sku = r.sku and track;', 'select -1 into avail from stock_items where sku = r.sku and blocked;');
  if n = d then raise exception 'create_order: stock check not found'; end if;
  execute n;
end $do$;

-- الفواتير اليدوية: صاحب المحل هو اللي يدخلها، فما نمنعها
create or replace function check_stock(p_items jsonb) returns void language plpgsql stable security definer set search_path = public as $$
begin
  return;
end $$;

-- تنبيهين: لما يوصل لحد التنبيه، ولما المسجّل يوصل صفر (والبيع مستمر)
create or replace function stock_after_update() returns trigger language plpgsql security definer set search_path = public as $$
declare a int := new.on_hand - new.reserved; b int := old.on_hand - old.reserved;
begin
  if new.track and not new.blocked and ((a <= new.low_threshold and b > old.low_threshold) or (a <= 0 and b > 0)) then
    perform notify_enqueue('stock', new.sku, jsonb_build_object('sku', new.sku, 'available', a, 'threshold', new.low_threshold));
  end if;
  return new;
end $$;
