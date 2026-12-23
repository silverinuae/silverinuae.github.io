-- 23 ديسمبر 2026: ديوان الخليج 90 وبوكس عطور عبق الخليج 60 (تتبع المخزون شغال، وتنبيه عند 10)
update stock_items set on_hand = 90, track = true, low_threshold = 10, updated_at = now() where sku = 'diwan';
update stock_items set on_hand = 60, track = true, low_threshold = 10, updated_at = now() where sku = 'box-perf';
