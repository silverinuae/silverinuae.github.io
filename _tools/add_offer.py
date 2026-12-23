#!/usr/bin/env python3
"""Add one bundle offer everywhere: data.js, app.js (minified), DB migration, offer page (ar/en), home slide + card, product pages, sitemap.
Edit the O dict, run `winter.py off`, run this, then `winter.py on`. Every replacement must match, otherwise nothing is written."""
import json, os, re, sys, hashlib
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/"
O = dict(
  id="b-gift9", slug="offer-perfumes-diwan", items=["box-perf", "diwan"], price=250, full=350, migration="022_offer_perfumes_diwan.sql",
  sq="o_gift9", wide="h_gift9", gallery=["o_gift9", "pbox", "diwan_bottles", "diwan_open", "diwan"], after="b-full",
  name=dict(ar="بوكس عطور عبق الخليج + بوكس ديوان الخليج", en="Abaq Perfume Box + Diwan Al Khaleej Box"),
  note=dict(ar="محتار شو تهدي؟ اهدِ تسع روائح… 3 عطور و3 مسك و3 دهن عود، وتوصيل مجاني", en="Not sure what to gift? Give nine scents: 3 perfumes, 3 musks and 3 oud oils — free delivery"),
  tag=dict(ar="عرض نهاية العام • توصيل مجاني", en="Year-end offer • Free delivery"),
  until=dict(ar="العرض لين 3 يناير", en="Offer ends 3 January"),
  use={"box-perf": dict(ar="عطور مركّزة… تثبت وتفوح", en="Concentrated perfumes"), "diwan": dict(ar="لكل وقت ريحته", en="A scent for every moment")},
  hero=dict(ar=("محتار شو تهدي؟ اهدِ تسع روائح", "بوكس عطور عبق الخليج وبوكس ديوان الخليج… عطور ومسك ودهن عود في هدية وحدة، لين 3 يناير."),
            en=("Not sure what to gift? Give nine scents", "The Abaq perfume box and the Diwan box: perfumes, musks and oud oils in one gift, until 3 January.")),
)
F, out = {}, {}
def rd(p):
    if p not in F: F[p] = open(R + p, encoding="utf8", newline="").read()
    return F[p]
def one(s, a, b, what, n=1):
    if s.count(a) != n: sys.exit(f"{what}: {s.count(a)} matches")
    return s.replace(a, b)
E = lambda s: s.replace("&", "&amp;")
save = O["full"] - O["price"]

# ---- data.js + app.js
d = rd("_api/src/shared/data.js")
if O["id"] in d: sys.exit("offer already exists")
i = d.index('{ id: "' + O["after"] + '"'); j = d.index("} },\n", i) + 5
J = lambda x: json.dumps(x, ensure_ascii=False)
d = d[:j] + f'''  {{ id: "{O["id"]}", slug: "{O["slug"]}", items: {J(O["items"])}, price: {O["price"]}, img: "{O["sq"]}", gallery: {J(O["gallery"])}, featured: true, free: true, gift: true,
    name: {{ ar: {J(O["name"]["ar"])}, en: {J(O["name"]["en"])} }},
    note: {{ ar: {J(O["note"]["ar"])}, en: {J(O["note"]["en"])} }} }},
''' + d[j:]
F["_api/src/shared/data.js"] = d
a = rd("assets/js/app.js"); m = lambda x: json.dumps(x, ensure_ascii=True, separators=(",", ":"))
i = a.index('{id:"' + O["after"] + '"'); j = a.index("}},{id:", i) + 3
a = a[:j] + f'{{id:"{O["id"]}",slug:"{O["slug"]}",items:{m(O["items"])},price:{O["price"]},img:"{O["sq"]}",gallery:{m(O["gallery"])},featured:!0,free:!0,gift:!0,name:{{ar:{m(O["name"]["ar"])},en:{m(O["name"]["en"])}}},note:{{ar:{m(O["note"]["ar"])},en:{m(O["note"]["en"])}}}}},' + a[j:]
F["assets/js/app.js"] = a

# ---- DB
q = lambda s: "'" + s.replace("'", "''") + "'"
F["_db/migrations/" + O["migration"]] = f"""-- عرض {O['name']['ar']}: {O['price']} درهم بدل {O['full']} + توصيل مجاني
insert into bundles(id,slug,name_ar,name_en,price,free_shipping,content) values
 ({q(O['id'])},{q(O['slug'])},{q(O['name']['ar'])},{q(O['name']['en'])},{O['price']},true,
  {q(J(dict(note=O['note'], img=O['sq'], gallery=O['gallery'], featured=True, gift=True)))}::jsonb)
on conflict (id) do update set price = excluded.price, name_ar = excluded.name_ar, name_en = excluded.name_en, free_shipping = excluded.free_shipping, content = excluded.content, active = true;
insert into bundle_items(bundle_id,product_id) values {', '.join(f"({q(O['id'])},{q(x)})" for x in O['items'])}
on conflict do nothing;
"""

# ---- pages
def pic(k, sizes, ws, dim, alt, extra):
    ss = lambda e: ", ".join(f"/assets/img/{k}-{w}.{e}?v=9 {w}w" for w in ws)
    return (f'<picture><source type="image/avif" srcset="{ss("avif")}" sizes="{sizes}"><img src="/assets/img/{k}-{ws[-1]}.webp?v=9" srcset="{ss("webp")}" sizes="{sizes}" width="{dim[0]}" height="{dim[1]}" alt="{alt}" decoding="async" {extra}></picture>')
META = {}
for x in O["items"]:
    s = re.search(r'\{ id: "' + x + r'", slug: "([^"]+)"[\s\S]*?price: (\d+)[\s\S]*?name: \{ ar: "([^"]+)", en: "([^"]+)"[\s\S]*?sp: \{ ar: "([^"]+)", en: "([^"]+)"', d)
    im = re.search(r'\{ id: "' + x + r'"[^\n]*?img: "([^"]+)"', d).group(1)
    META[x] = dict(slug=s[1], price=s[2], ar=s[3], en=s[4], spar=s[5], spen=s[6], img=im)
amt = lambda l, p: f"{p} درهم" if l == "ar" else f"AED {p}"
big = lambda l, p: f"{p} <small>درهم</small>" if l == "ar" else f"<small>AED</small> {p}"
TX = dict(ar=dict(add="أضف العرض", save=f"وفّر {save} درهم", ship="توصيل مجاني", cart="أضف العرض للسلة", more="التفاصيل", note="توصيل سريع ومجاني لهذا العرض", b="سيلفرين للعطور"),
          en=dict(add="Add offer", save=f"Save AED {save}", ship="Free delivery", cart="Add offer to cart", more="Details", note="Fast delivery — free on this offer", b="Silverin Perfumes"))
tpl = "offer-perfumes-diwan"
for l in ("ar", "en"):
    pre = "" if l == "ar" else "en/"; t = TX[l]; N = E(O["name"][l]); url = f"/{pre}p/{O['slug']}/"; inc = " + ".join(E(META[x][l]) for x in O["items"])
    # offer page
    s = rd(f"{pre}p/{tpl}/index.html"); oldN = re.search(r"<h1>(.*?)</h1>", s).group(1)
    desc = f"{E(O['note'][l])}. {inc} " + (f"بـ {O['price']} درهم بدل {O['full']} درهم. لجميع الإمارات من سيلفرين للعطور." if l == "ar" else f"for AED {O['price']} instead of AED {O['full']}. Across the UAE.")
    title = f"{N} — {amt(l, O['price'])} | {t['b']}"
    cut = s.index('<section class="also wrap">'); head, also = s[:cut], s[cut:]
    e2 = also.index("</section>"); rail, tail = also[:e2], also[e2:]
    head = head.replace(tpl, O["slug"]).replace("b-gift9", O["id"]); tail = tail.replace(tpl, O["slug"]).replace("b-gift9", O["id"])
    head = re.sub(r"<title>.*?</title>", lambda _: f"<title>{title}</title>", head)
    head = re.sub(r'(<meta name="description" content=")[^"]*', lambda x: x[1] + desc, head)
    head = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda x: x[1] + desc, head)
    head = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda x: x[1] + title, head)
    head = re.sub(r'<link rel="preload" as="image"[^>]*>', f'<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/img/{O["sq"]}-600.avif?v=9 600w, /assets/img/{O["sq"]}-1200.avif?v=9 1200w" imagesizes="(min-width:900px) 50vw, 100vw" fetchpriority="high">', head)
    def ld(x):
        o = json.loads(x[1])
        if o["@type"] == "Product":
            o.update(name=O["name"][l], description=desc.replace("&amp;", "&"), image=[f"https://silverinperfumes.com/assets/img/{g}-1200.webp" for g in O["gallery"]]); o["offers"]["price"] = O["price"]
        else: o["itemListElement"][-1]["name"] = O["name"][l]
        return '<script type="application/ld+json">' + json.dumps(o, ensure_ascii=False, separators=(",", ":")) + "</script>"
    head = re.sub(r'<script type="application/ld\+json">(.*?)</script>', ld, head, flags=re.S)
    head = one(head, f'data-price="250"', f'data-price="{O["price"]}"', "data-price")
    trk = "".join(f'<div class="gi" data-k="{k}">' + pic(g, "(min-width:900px) 50vw, 100vw", (600, 1200), (1200, 1200), f"{N} — {k+1}", 'fetchpriority="high"' if k == 0 else 'loading="lazy"') + "</div>" for k, g in enumerate(O["gallery"]))
    head = re.sub(r'<div class="track">.*?</div></div>(\s*<div class="gdots">).*?</div>', lambda x: f'<div class="track">{trk}</div>' + x[1] + "".join(f'<i class="{"on" if k == 0 else ""}"></i>' for k in range(len(O["gallery"]))) + "</div>", head, count=1, flags=re.S)
    lab = "صورة" if l == "ar" else "Image"
    head = re.sub(r'<div class="thumbs">.*?</button></div>', lambda _: '<div class="thumbs">' + "".join(f'<button class="th {"on" if k == 0 else ""}" data-th="{k}" aria-label="{lab} {k+1}"><img src="/assets/img/{g}-600.webp?v=9" alt="" width="120" height="120" loading="lazy" decoding="async"></button>' for k, g in enumerate(O["gallery"])) + "</div>", head, count=1, flags=re.S)
    head = re.sub(r'<span class="tagl">.*?</span>', f'<span class="tagl">{O["tag"][l]}</span>', head, count=1)
    head = re.sub(r'<div class="price">.*?</div>', f'<div class="price">{big(l, O["price"])}<s>{O["full"]}</s><span class="saveb">{t["save"]}</span></div>', head, count=1, flags=re.S)
    head = re.sub(r'<p class="ds">.*?</p>', lambda _: f'<p class="ds">{E(O["note"][l])}<br><b>{O["until"][l]}</b></p>', head, count=1, flags=re.S)
    head = re.sub(r'<div class="incl">.*?</a></div>', lambda _: '<div class="incl">' + "".join(f'<a class="incl-it" href="/{pre}p/{META[x]["slug"]}/"><img src="/assets/img/{META[x]["img"]}-600.webp?v=9" alt="{E(META[x][l])}" width="120" height="120" loading="lazy" decoding="async"><div><b>{E(META[x][l])}</b><span dir="auto">{O["use"][x][l]} • {META[x]["sp"+l].split(" • ")[0]}</span></div><s>{amt(l, META[x]["price"])}</s></a>' for x in O["items"]) + "</div>", head, count=1, flags=re.S)
    head = re.sub(r'(<button class="btn btn-dark btn-block"[^>]*>)[^<]*', lambda x: x[1] + f'{t["add"]} • {amt(l, O["price"])}', head, count=1)
    head = re.sub(r'(<div class="notes">\s*<div><svg.*?</svg>)[^<]*', lambda x: x[1] + t["note"], head, count=1, flags=re.S)
    k = tail.index("<footer"); sb = re.sub(r"(<div class=\"sbuy\"[^>]*><div><b>)[^<]*", lambda x: x[1] + amt(l, O["price"]), tail[:k])
    page = head + rail + sb + tail[k:]; page = page.replace(oldN, N) if oldN not in rail else head.replace(oldN, N) + rail + sb.replace(oldN, N) + tail[k:]
    F[f"{pre}p/{O['slug']}/index.html"] = page
    # home: first slide + first card
    h = rd(f"{pre}index.html"); tr = '<div class="hero-track" id="hero">'
    ht, hp = O["hero"][l]; b = f'<div class="slide on" >'
    first = re.search(r'<div class="slide on" >(.*?)<h1>(.*?)</h1>', h, re.S)
    h = one(h, first[0], '<div class="slide " aria-hidden="true">' + first[1] + f"<h2>{first[2]}</h2>", "old first slide")
    sv = f"وفّر {save}" if l == "ar" else re.search(r'hprice">.*?<span class="save">(\D*)\d+', h, re.S)[1] + str(save)
    new = (f'{b}<div class="media">' + pic(O["wide"], "(min-width:900px) 50vw, 100vw", (800, 1600), (1600, 1280), N, 'fetchpriority="high"') + f'</div><div class="copy"><span class="eyebrow">{O["tag"][l]}</span><h1>{ht}</h1><p>{hp}</p>'
           f'<div class="hprice"><b>{big(l, O["price"])}</b><s>{O["full"]}</s><span class="save">{sv}</span></div><div class="cta"><button class="btn btn-dark" data-bundle="{O["id"]}">{t["cart"]}</button><a class="btn btn-line" href="{url}">{t["more"]}</a></div></div></div>')
    h = one(h, tr, tr + new, "hero track")
    dots = re.search(r'(<div class="hero-ui" id="dots">)(.*?)(</div></section>)', h, re.S); n = dots[2].count("<button") + 1; dl = re.search(r'aria-label="(\D+?) ?1"', dots[2])[1]
    h = h.replace(dots[0], dots[1] + "".join(f'<button class="dot {"on" if k == 0 else ""}" data-slide="{k}" aria-label="{dl} {k+1}"><i></i></button>' for k in range(n)) + dots[3])
    h, c = re.subn(r'<link rel="preload" as="image" [^>]*>', f'<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/img/{O["wide"]}-800.avif?v=9 800w, /assets/img/{O["wide"]}-1600.avif?v=9 1600w" imagesizes="(min-width:900px) 50vw, 100vw" fetchpriority="high">', h)
    if c != 1: sys.exit(f"hero preload {c}")
    card = (f'<article class="fo"><a class="fo-im" href="{url}" aria-label="{N}">' + pic(O["sq"], "(min-width:900px) 50vw, 100vw", (600, 1200), (1200, 1200), N, 'loading="lazy"') + f'<span class="fo-save">{t["save"]}</span><span class="fo-ship">{t["ship"]}</span></a>\n    <div class="fo-bd"><h3><a href="{url}">{N}</a></h3><p>{E(O["note"][l])}</p><div class="inc">{O["until"][l]}</div>\n    <div class="row"><div class="amt">{big(l, O["price"])}<s>{O["full"]}</s></div><button class="btn btn-gold" data-bundle="{O["id"]}">{t["add"]}</button></div></div></article>')
    F[f"{pre}index.html"] = one(h, '<div class="fo-g">', '<div class="fo-g">' + card, "offers grid")

# ---- sitemap
sm = rd("sitemap.xml"); ln = next(x for x in sm.split("\n") if tpl in x); import datetime
F["sitemap.xml"] = sm.replace(ln, re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{datetime.date.today()}</lastmod>", ln.replace(tpl, O["slug"])) + "\n" + ln, 1)
for p, s in F.items():
    os.makedirs(os.path.dirname(R + p) or ".", exist_ok=True)
    if not os.path.exists(R + p) or open(R + p, encoding="utf8", newline="").read() != s: open(R + p, "w", encoding="utf8", newline="").write(s); print("wrote", p)
sys.path.insert(0, R + "_tools"); os.chdir(R)
import store_edit; store_edit.bump_version()
import runpy; runpy.run_path(R + "_tools/offers_page.py")
