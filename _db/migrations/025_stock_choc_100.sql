-- 23 ديسمبر 2026: دخون الشوكليت أكثر من 100 علبة (مسجّل 100 كحد آمن، وتنبيه عند 15)
update stock_items set on_hand = 100, track = true, low_threshold = 15, updated_at = now() where sku = 'choc';
