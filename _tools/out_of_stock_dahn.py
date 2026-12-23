#!/usr/bin/env python3
"""23 Dec 2026: oud-dahn sold out + offers b-oud / b-diwan paused. Run between `winter.py off` and `winter.py on`.
To bring it back: remove stock:false (data.js, app.js), off/manual on the two bundles, restore the pages from git (commit before this one), add stock from the admin panel."""
import re, sys, glob, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
rd = lambda p: open(p, encoding="utf8", newline="").read()
def wr(p, s): open(p, "w", encoding="utf8", newline="").write(s)
def one(s, a, b, w):
    if s.count(a) != 1: sys.exit(f"{w}: {s.count(a)}")
    return s.replace(a, b)
def obj(s, i):  # end of the {...} object starting at i, string aware
    d, q, k = 0, None, i
    while True:
        c = s[k]
        if q:
            if c == "\\": k += 1
            elif c == q: q = None
        elif c in "\"'`": q = c
        elif c == "{": d += 1
        elif c == "}":
            d -= 1
            if not d: return k + 1
        k += 1
# data.js / app.js
d = rd("_api/src/shared/data.js"); i = d.index('{ id: "oud-dahn"'); j = obj(d, i); o = d[i:j].replace("price: 150,", "price: 150, stock: false,", 1); assert "stock: false" in o
d = d[:i] + d[j:].lstrip(",\n "); i = d.index("export const PRODUCTS"); e = d.index("\n];", i); d = d[:e].rstrip() + ",\n  " + o + d[e:]
for b in ("b-oud", "b-diwan"): d = one(d, f'{{ id: "{b}", ', f'{{ id: "{b}", off: true, manual: true, ', b)
wr("_api/src/shared/data.js", d)
a = rd("assets/js/app.js"); i = a.index('{id:"oud-dahn"'); j = obj(a, i); o = a[i:j].replace("price:150,", "price:150,stock:!1,", 1); assert "stock:!1" in o and a[j] == ","
a = a[:i] + a[j+1:]; i = a.index('{id:"b-full"'); k = a.rindex("],V=[", 0, i + 1); a = a[:k] + "," + o + a[k:]
for b in ("b-oud", "b-diwan"): a = one(a, f'{{id:"{b}",', f'{{id:"{b}",off:!0,manual:!0,', b)
a = one(a, "...V.map(e=>{let t=e.items.map($)", "...V.filter(e=>!e.off).map(e=>{let t=e.items.map($)", "advisor")
wr("assets/js/app.js", a)
# pages
SO = dict(ar="نفدت الكمية", en="Sold out"); ART = r'<article class="{c}"(?:(?!</article>).)*?{k}(?:(?!</article>).)*?</article>'
sys.path.insert(0, "_tools")
def cut(s, cls, key): return re.sub(ART.format(c=cls, k=re.escape(key)), "", s, flags=re.S)
def pair(l):
    p = "" if l == "ar" else "en/"
    return (f'<div class="pair"><img src="/assets/img/o_duo-600.webp?v=9" alt="" width="120" height="120" loading="lazy" decoding="async"><div class="t"><b><a href="/{p}p/offer-sheikh-french-oud/">'
            + ("عود الشيخ عبدالله + العود الفرنسي المعتّق</a></b>الاثنين بـ 250 درهم بدل 290 درهم • توصيل مجاني" if l == "ar" else "Sheikh Abdullah Oud + Aged French Oud</a></b>Both for AED 250 instead of AED 290 • Free delivery")
            + f'</div><button class="btn btn-dark btn-sm" data-bundle="b-oudfr">{"أضف العرض" if l == "ar" else "Add offer"}</button></div>')
for p in glob.glob("**/index.html", recursive=True):
    if p.split("/")[0] in ("preview", "admin", "i", "ig"): continue
    s0 = s = rd(p); l = "en" if p.startswith("en/") else "ar"; home = p in ("index.html", "en/index.html")
    own = re.search(r"p/(offer-oud-duo|offer-diwan-dahn-al-oud|dahn-al-oud)/index", p); own = own and own[1]
    duo = re.search(ART.format(c="offer", k="offer-sheikh-french-oud"), s, re.S)
    if home:
        card = re.search(ART.format(c="card", k='data-id="oud-dahn"'), s, re.S)[0]; g = s.index(card); s = s[:g] + s[g+len(card):]
        end = s.index("</article></div>", s.index('data-id="spray"')) + 10; s = s[:end] + card + s[end:]
        for k in ("/p/offer-diwan-dahn-al-oud/", "/p/dahn-al-oud/"):  # hero slides
            t, u = s.index('<div class="hero-track"'), s.index('<div class="hero-ui"'); h = s[t:u]; parts = re.split(r'(?=<div class="slide )', h); keep = [x for x in parts if k not in x]
            if len(parts) - len(keep) != 1: sys.exit(f"slide {k} {len(parts)-len(keep)}")
            if k in parts[-1]: sys.exit("last slide")
            s = s[:t] + "".join(keep) + s[u:]
        m = re.search(r'(<div class="hero-ui" id="dots">)(.*?)(</div></section>)', s, re.S); b = re.findall(r"<button.*?</button>", m[2], re.S); s = s.replace(m[0], m[1] + "".join(b[:-2]) + m[3])
        s = cut(s, "fo", "/p/offer-diwan-dahn-al-oud/")
    s = cut(s, "gc", 'data-gid="oud-dahn"')
    s = cut(s, "gc", 'data-gid="b-diwan"')
    if not own or own == "dahn-al-oud":
        pass
    s = cut(s, "offer", "/p/offer-oud-duo/"); s = cut(s, "offer", "/p/offer-diwan-dahn-al-oud/")
    s = re.sub(r'<div class="pair">(?:(?!</button></div>).)*?data-bundle="b-(?:oud|diwan)"(?:(?!</button></div>).)*?</button></div>', lambda _: pair(l), s, flags=re.S)
    s = re.sub(r'<button class="btn btn-dark" data-quick="oud-dahn"[^>]*>[^<]*</button>', f'<button class="btn btn-off" disabled>{SO[l]}</button>', s)
    if own:
        s = s.replace("https://schema.org/InStock", "https://schema.org/OutOfStock")
        s = re.sub(r'\s*<div class="sbuy".*?</button></div>', "", s, flags=re.S)
        if own == "dahn-al-oud":
            s, n = re.subn(r'<div class="buy">.*?data-dadd>[^<]*</button></div>', f'<button class="btn btn-off btn-block" disabled>{SO[l]}</button>', s, flags=re.S)
        else:
            s, n = re.subn(r'<button class="btn btn-dark btn-block" data-bundle="b-[a-z]+">[^<]*</button>', lambda _: f'<button class="btn btn-off btn-block" disabled>{"العرض متوقف حالياً" if l=="ar" else "Offer currently unavailable"}</button>{pair(l)}', s)
        if n != 1: sys.exit(f"{p} button {n}")
    if s != s0: wr(p, s); print(p, len(s) - len(s0))
import store_edit; store_edit.bump_version()
