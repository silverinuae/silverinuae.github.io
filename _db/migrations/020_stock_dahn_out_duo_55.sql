-- 23 ديسمبر 2026: عود دهن العود نفد • الشيخ عبدالله 55 والفرنسي 55 (تتبع المخزون شغال عليهم، وتنبيه عند 10)
update stock_items set on_hand = greatest(reserved, 0), track = true, updated_at = now() where sku = 'oud-dahn';
update stock_items set on_hand = 55, track = true, low_threshold = 10, updated_at = now() where sku in ('oud-sheikh','oud-fr');
update bundles set active = false where id in ('b-oud','b-diwan');
