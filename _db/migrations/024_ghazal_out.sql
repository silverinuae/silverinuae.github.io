-- 23 ديسمبر 2026: دخون غزال نفد، وإيقاف العرضين اللي فيه
update stock_items set on_hand = greatest(reserved, 0), track = true, updated_at = now() where sku = 'ghazal';
update bundles set active = false where id in ('b-frghz','b-chocghz');
