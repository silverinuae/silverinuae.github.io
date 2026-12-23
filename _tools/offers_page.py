#!/usr/bin/env python3
"""Builds /offers/ and /en/offers/ from the offers section of the home page, plus the first tile in "shop by category".
Run between `winter.py off` and `winter.py on` after ANY change to the offers (add_offer.py calls it)."""
import re, os, json, datetime
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
rd = lambda p: open(p, encoding="utf8", newline="").read()
def wr(p, s): os.makedirs(os.path.dirname(p) or ".", exist_ok=True); open(p, "w", encoding="utf8", newline="").write(s)
T = dict(
 ar=dict(n="عروض حصرية", h="عروض سيلفرين الحصرية", p="كل العروض في مكان واحد: الجديدة والمستمرة… والخصم يتحسب تلقائياً في السلة.", new="عروض نهاية العام", old="عروض مستمرة", tile="كل العروض في مكان واحد", save="وفّر لين {} درهم", home="الرئيسية", b="سيلفرين للعطور",
   d="كل عروض سيلفرين للعطور في الإمارات: عود معتّق، بوكسات عطور وهدايا بأسعار خاصة، والدفع عند الاستلام."),
 en=dict(n="Exclusive offers", h="Silverin exclusive offers", p="Every offer in one place, new and ongoing. Discounts apply automatically in your cart.", new="Year-end offers", old="Ongoing offers", tile="Every offer in one place", save="Save up to AED {}", home="Home", b="Silverin Perfumes",
   d="All Silverin Perfumes offers in the UAE: aged oud, perfume boxes and gifts at special prices, with cash on delivery."))
CARD = r'<article class="fo">.*?</article>'
for l in ("ar", "en"):
    pre = "" if l == "ar" else "en/"; t = T[l]; url = f"/{pre}offers/"; h = rd(pre + "index.html")
    i = h.index('id="offers"'); o = h[i:h.index("</section>", i)]
    cards = re.findall(CARD, o, re.S); fresh = lambda c: re.search(r'<div class="inc">(العرض لين|Offer ends)', c)
    A = [c for c in cards if fresh(c)]; B = [c for c in cards if not fresh(c)]
    top = max(int(re.search(r'fo-save">\D*(\d+)', c)[1]) for c in cards)
    g0 = o.index('<div class="fo-g">'); last = o.rindex(cards[-1]) + len(cards[-1]); rest = o[last:]; rest = rest[rest.index("</div>") + 6:]  # everything after the card grid
    grid = lambda c: '<div class="fo-g">' + "".join(c) + "</div>"
    body = (f'<h2 class="sub-h">{t["new"]}</h2>{grid(A)}' if A else "") + (f'<h2 class="sub-h">{t["old"]}</h2>{grid(B)}' if B else "") + rest
    # shell from the gifts page
    s = rd(pre + "gifts/index.html"); m0 = s.index('<main id="main">'); m1 = s.index("</main>")
    head, foot = s[:m0], s[m1:]; other = "/en/gifts/" if l == "ar" else '"/gifts/'; hd = head.index("</head>")
    H = head[:hd].replace("/gifts/", "/offers/"); R = head[hd:]
    R = re.sub(r'(<a class="[^"]*"[^>]*href=")' + ("/en/gifts/" if l == "ar" else "/gifts/") + '"', lambda x: x[1] + ("/en/offers/" if l == "ar" else "/offers/") + '"', R)
    title = f'{t["n"]} | {t["b"]}'
    H = H.replace('data-page="gifts"', 'data-page="offers"'); H = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", H)
    H = re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]*', lambda x: x[1] + t["d"], H); H = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda x: x[1] + title, H)
    H = re.sub(r'(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*', lambda x: x[1] + "https://silverinperfumes.com/assets/og/b-gift9.jpg", H); H = re.sub(r'<link rel="preload" as="image"[^>]*>', "", H)
    H = re.sub(r'("position":2,"name":")[^"]*', lambda x: x[1] + t["n"], H)
    main = (f'<main id="main">\n<nav class="crumbs wrap" aria-label="breadcrumb"><a href="/{pre}">{t["home"]}</a><span>/</span><b>{t["n"]}</b></nav>'
            f'<section class="sec band offp" id="offers" aria-labelledby="offH"><div class="wrap"><div class="sec-h"><div><h1 id="offH">{t["h"]}</h1><p>{t["p"]}</p></div></div>{body}</section>\n')
    wr(pre + "offers/index.html", H + R + main + foot)
    # category tile on the home page
    pic = "".join(["<picture>", '<source type="image/avif" srcset="/assets/img/cat_offers-800.avif?v=9 800w, /assets/img/cat_offers-1600.avif?v=9 1600w" sizes="(min-width:900px) 1200px, 100vw">', '<img src="/assets/img/cat_offers-1600.webp?v=9" srcset="/assets/img/cat_offers-800.webp?v=9 800w, /assets/img/cat_offers-1600.webp?v=9 1600w" sizes="(min-width:900px) 1200px, 100vw" width="1600" height="1600" alt="" decoding="async" loading="lazy"></picture>'])
    tile = f'<a class="cat cat-col cat-off" href="{url}">{pic}<span class="lbl"><b>{t["n"]}</b><span>{t["tile"]} • {t["save"].format(top)}</span></span></a>'
    h = re.sub(r'<a class="cat cat-col cat-off".*?</a>', "", h, flags=re.S); h = h.replace('<div class="cats">', '<div class="cats">' + tile, 1); wr(pre + "index.html", h); print(l, len(A), "new", len(B), "ongoing")
sm = rd("sitemap.xml")
if "/offers/" not in sm:
    ln = next(x for x in sm.split("\n") if "<loc>https://silverinperfumes.com/gifts/" in x); wr("sitemap.xml", sm.replace(ln, re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{datetime.date.today()}</lastmod>", ln.replace("/gifts/", "/offers/")) + "\n" + ln, 1))
