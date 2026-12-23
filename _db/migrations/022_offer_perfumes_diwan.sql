-- عرض بوكس عطور عبق الخليج + بوكس ديوان الخليج: 250 درهم بدل 350 + توصيل مجاني
insert into bundles(id,slug,name_ar,name_en,price,free_shipping,content) values
 ('b-gift9','offer-perfumes-diwan','بوكس عطور عبق الخليج + بوكس ديوان الخليج','Abaq Perfume Box + Diwan Al Khaleej Box',250,true,
  '{"note": {"ar": "محتار شو تهدي؟ اهدِ تسع روائح… 3 عطور و3 مسك و3 دهن عود، وتوصيل مجاني", "en": "Not sure what to gift? Give nine scents: 3 perfumes, 3 musks and 3 oud oils — free delivery"}, "img": "o_gift9", "gallery": ["o_gift9", "pbox", "diwan_bottles", "diwan_open", "diwan"], "featured": true, "gift": true}'::jsonb)
on conflict (id) do update set price = excluded.price, name_ar = excluded.name_ar, name_en = excluded.name_en, free_shipping = excluded.free_shipping, content = excluded.content, active = true;
insert into bundle_items(bundle_id,product_id) values ('b-gift9','box-perf'), ('b-gift9','diwan')
on conflict do nothing;
