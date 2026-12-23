-- عرض عود الشيخ عبدالله + العود الفرنسي المعتّق: 250 درهم بدل 290 + توصيل مجاني
insert into bundles(id,slug,name_ar,name_en,price,free_shipping,content) values
 ('b-oudfr','offer-sheikh-french-oud','عود الشيخ عبدالله + العود الفرنسي المعتّق','Sheikh Abdullah Oud + Aged French Oud',250,true,
  '{"note": {"ar": "شتاك يبيله عود فاخر يفتح النفس… واحد لمجلسك وواحد لثوبك، وتوصيل مجاني", "en": "A winter worthy of fine oud: one for your majlis, one for your clothes — free delivery"}, "img": "o_duo", "gallery": ["o_duo", "sheikh", "fr", "sheikh_2", "fr_2"], "featured": true, "gift": true}'::jsonb)
on conflict (id) do update set price = excluded.price, name_ar = excluded.name_ar, name_en = excluded.name_en, free_shipping = excluded.free_shipping, content = excluded.content, active = true;
insert into bundle_items(bundle_id,product_id) values ('b-oudfr','oud-sheikh'), ('b-oudfr','oud-fr')
on conflict do nothing;
