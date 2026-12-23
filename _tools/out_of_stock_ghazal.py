#!/usr/bin/env python3
"""23 Dec 2026: ghazal sold out, offers b-frghz / b-chocghz paused, visitors pointed to the chocolate dukhoon. Run between winter.py off / on (once)."""
import re, sys, glob, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, "_tools")
rd = lambda p: open(p, encoding="utf8", newline="").read()
def wr(p, s): open(p, "w", encoding="utf8", newline="").write(s)
def one(s, a, b):
    if s.count(a) != 1: sys.exit(f"{a[:70]}: {s.count(a)}")
    return s.replace(a, b)
esc = lambda s: "".join(c if ord(c) < 128 else "\\u%04X" % ord(c) for c in s)
d = rd("_api/src/shared/data.js"); i = d.index('{ id: "ghazal"'); k = d.index("price: 120,", i); d = d[:k] + "price: 120, stock: false," + d[k+11:]
for b in ("b-frghz", "b-chocghz"): d = one(d, f'{{ id: "{b}", ', f'{{ id: "{b}", off: true, manual: true, ')
wr("_api/src/shared/data.js", d)
a = rd("assets/js/app.js"); i = a.index('{id:"ghazal"'); k = a.index("price:120,", i); a = a[:k] + "price:120,stock:!1," + a[k+10:]
a = one(a, "price:150,stock:!1,", "price:150,stock:!1,rsv:!0,")
for b in ("b-frghz", "b-chocghz"): a = one(a, f'{{id:"{b}",', f'{{id:"{b}",off:!0,manual:!0,')
a = one(a, '<a class="btn btn-line" href="${P(e)}#reserve">${i("reserveNow")}</a>', '<a class="btn btn-line" href="${P(e)}${e.rsv?"#reserve":"#alt"}">${i(e.rsv?"reserveNow":"seeAlt")}</a>')
C = dict(ar="نفدت • شوف البديل", en="Sold out • See similar"); 
for l, k in (("ar", 'reserveNow:"' + esc("نفدت • احجز الآن") + '"'), ("en", 'reserveNow:"' + esc("Sold out • Reserve") + '"')): a = one(a, k, k + ',seeAlt:"' + esc(C[l]) + '"')
wr("assets/js/app.js", a)
D = rd("p/dahn-al-oud/index.html"); DE = rd("en/p/dahn-al-oud/index.html"); STY = re.search(r'<div class="alt">(<style>.*?</style>)', D, re.S)[1]
PAIR = {l: re.search(r'<div class="pair">.*?</button></div>', x, re.S)[0] for l, x in (("ar", D), ("en", DE))}
X = dict(ar=dict(so="نفدت الكمية", off="العرض متوقف حالياً", h="تحب الروائح الحلوة والدافية؟ جرّب الشوكليت", p="دخون غزال خلصت كميته حالياً. وهذا أقرب شي لمحبّ الريحة الحلوة، ومتوفر الحين.", n="دخون الشوكليت الفاخر", t="شوكليت دافي مع الفانيلا ولمسة مسك… ريحة ترحّب بضيوفك من الباب.", c="130 درهم", b="أضف إلى السلة", q="علبتين من دخون الشوكليت بـ 230 درهم", qs="بدل 260 درهم • 3 علب بـ 330 درهم", qb="أضف علبتين"),
 en=dict(so="Sold out", off="Offer currently unavailable", h="Love sweet, warm scents? Try the chocolate", p="Ghazal has sold out. This is the closest match for sweet-scent lovers, and it’s in stock now.", n="Velvet Chocolate Bakhoor", t="Warm chocolate with vanilla and a touch of musk: a scent that welcomes your guests at the door.", c="AED 130", b="Add to cart", q="Two chocolate boxes for AED 230", qs="Instead of AED 260 • 3 boxes for AED 330", qb="Add 2"))
def qty(l, pre): x = X[l]; return f'<div class="pair"><img src="/assets/img/choc-600.webp?v=9" alt="" width="120" height="120" loading="lazy" decoding="async"><div class="t"><b>{x["q"]}</b>{x["qs"]}</div><button class="btn btn-dark btn-sm" data-goset="choc2">{x["qb"]}</button></div>'
def alt(l, pre):
    x = X[l]; u = f"{pre}/p/velvet-chocolate-bakhoor/"
    return (f'<div class="alt" id="alt" style="scroll-margin-top:90px">{STY}<h2>{x["h"]}</h2><p>{x["p"]}</p><div class="r"><a href="{u}"><img src="/assets/img/choc-600.webp?v=9" alt="{x["n"]}" width="120" height="120" loading="lazy" decoding="async"></a><div class="t"><b><a href="{u}">{x["n"]}</a></b>{x["t"]}<br><em>{x["c"]}</em></div><button class="btn btn-dark btn-sm" data-quick="choc">{x["b"]}</button></div>{qty(l, pre)}</div>')
def cut(s, cls, key): return re.sub(rf'<article class="{cls}"(?:(?!</article>).)*?{re.escape(key)}(?:(?!</article>).)*?</article>', "", s, flags=re.S)
for p in glob.glob("**/index.html", recursive=True):
    if p.split("/")[0] in ("preview", "admin", "i", "ig"): continue
    s0 = s = rd(p); l = "en" if p.startswith("en/") else "ar"; pre = "/en" if l == "en" else ""; x = X[l]
    own = re.search(r"p/(offer-french-oud-ghazal|offer-bakhoor-duo|ghazal-french-bakhoor)/index", p); own = own and own[1]
    for k in ("offer-french-oud-ghazal", "offer-bakhoor-duo"): s = cut(s, "offer", f"/p/{k}/")
    if p in ("index.html", "en/index.html"):
        s, n = re.subn(r'\s*<h3 class="sub-h">[^<]*</h3><div class="rail">\s*</div>', "", s); assert n == 1, (p, n)
        c = re.search(r'<article class="card" data-id="ghazal">.*?</article>', s, re.S)[0]; s = s.replace(c, "", 1); e = s.index('<article class="card" data-id="oud-dahn"'); s = s[:e] + c + s[e:]
    s = cut(s, "gc", 'data-gid="ghazal"')
    s = re.sub(r'<button class="btn btn-dark" data-quick="ghazal"[^>]*>[^<]*</button>', f'<a class="btn btn-line" href="{pre}/p/ghazal-french-bakhoor/#alt">{C[l]}</a>', s)
    if not own:
        s = re.sub(r'<div class="pair">(?:(?!</button></div>).)*?data-bundle="b-frghz"(?:(?!</button></div>).)*?</button></div>', lambda _: PAIR[l], s, flags=re.S)
        s = re.sub(r'<div class="pair">(?:(?!</button></div>).)*?data-bundle="b-chocghz"(?:(?!</button></div>).)*?</button></div>', lambda _: qty(l, pre), s, flags=re.S)
    else:
        s = s.replace("https://schema.org/InStock", "https://schema.org/OutOfStock"); s = re.sub(r'\s*<div class="sbuy".*?</button></div>', "", s, flags=re.S)
        if own == "ghazal-french-bakhoor":
            s = re.sub(r'\s*<div class="pair">.*?</button></div>', "", s, count=1, flags=re.S)
            s, n = re.subn(r'<div class="buy">.*?data-dadd>[^<]*</button></div>', lambda _: f'<button class="btn btn-off btn-block" disabled>{x["so"]}</button>{alt(l, pre)}', s, flags=re.S)
        else:
            s, n = re.subn(r'<button class="btn btn-dark btn-block" data-bundle="b-[a-z]+">[^<]*</button>', lambda _: f'<button class="btn btn-off btn-block" disabled>{x["off"]}</button>' + (alt(l, pre) if own == "offer-bakhoor-duo" else PAIR[l] + qty(l, pre)), s)
        assert n == 1, (p, n)
    if s != s0: wr(p, s); print(p, len(s) - len(s0))
import store_edit; store_edit.bump_version()
