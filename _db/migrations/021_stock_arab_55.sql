-- 23 ديسمبر 2026: العود العربي المعتّق 55 (تتبع المخزون شغال، وتنبيه عند 10)
update stock_items set on_hand = 55, track = true, low_threshold = 10, updated_at = now() where sku = 'oud-arab';
