#!/usr/bin/env python3
"""Reservation by WhatsApp for sold-out oud-dahn. Run between `winter.py off` and `winter.py on`, after out_of_stock_dahn.py."""
import re, sys, glob, os, json
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, "_tools")
rd = lambda p: open(p, encoding="utf8", newline="").read()
def wr(p, s): open(p, "w", encoding="utf8", newline="").write(s)
T = dict(
 ar=dict(k="الدفعة الجديدة في التعتيق الآن", h="نعتذر منك… الكمية خلصت", p="هالعود ما يطلع من عندنا إلا بعد ما ياخذ وقته في التعتيق، لأن التعتيق هو سر ريحته وثباته. والدفعة الجديدة تتعتّق الحين.",
   l="الكمية محدودة، والأولوية لمن حجز.", b="احجز كميتك على واتساب", n="بدون أي دفع الآن. نراسلك أول ما يتوفر.", q="الكمية", m="إنقاص", a="زيادة", c="نفدت • احجز الآن", o="احجز عود دهن العود المعتّق",
   w="السلام عليكم، أبغى أحجز من الدفعة الجديدة:\nعود دهن العود المعتّق\nالكمية: {n}\nالاسم: \nالإمارة: \n\nبلّغوني أول ما يتوفر."),
 en=dict(k="New batch is ageing now", h="We’re sorry… it’s sold out", p="This oud only leaves us once it has had its time to age, because ageing is the secret of its scent and longevity. The new batch is ageing right now.",
   l="Quantity is limited, and reservations come first.", b="Reserve on WhatsApp", n="No payment now. We’ll message you as soon as it’s ready.", q="Quantity", m="Decrease", a="Increase", c="Sold out • Reserve", o="Reserve Aged Dahn Al Oud",
   w="Hello, I’d like to reserve from the new batch:\nAged Dahn Al Oud (عود دهن العود المعتّق)\nQuantity: {n}\nName: \nEmirate: \n\nPlease let me know when it’s available."))
from urllib.parse import quote
CSS = "<style>.rsv{scroll-margin-top:90px;border:1px solid var(--gold-2);border-radius:var(--r);background:var(--paper);padding:18px 16px;margin:4px 0 14px}.rsv .k{display:inline-block;background:var(--gold-2);color:#1a1408;font-size:12.5px;font-weight:600;padding:3px 11px;border-radius:999px;margin-bottom:10px}.rsv h2{font-size:19px;margin:0 0 6px}.rsv p{margin:0 0 10px;line-height:1.75;font-size:14.5px}.rsv .l{font-weight:600}.rsv .q{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;font-weight:600}.rsv .btn{height:52px}.rsv .n{margin:10px 0 0;text-align:center;font-size:13px;color:var(--muted)}</style>"
def box(l):
    t = T[l]; j = json.dumps(t["w"], ensure_ascii=False)
    return (f'<div class="rsv" id="reserve">{CSS}<span class="k">{t["k"]}</span><h2>{t["h"]}</h2><p>{t["p"]}</p><p class="l">{t["l"]}</p>'
      f'<div class="q"><span>{t["q"]}</span><div class="qty"><button type="button" data-rq="-1" aria-label="{t["m"]}">−</button><span data-rqv aria-live="polite">1</span><button type="button" data-rq="1" aria-label="{t["a"]}">+</button></div></div>'
      f'<a class="btn btn-dark btn-block" data-rsv data-ev="reserve_click" target="_blank" rel="noopener" href="https://wa.me/971508760798?text={quote(t["w"].replace("{n}","1"))}">{t["b"]}</a><p class="n">{t["n"]}</p>'
      f'<script>(function(){{var n=1,r=document.getElementById("reserve"),w={j};r.addEventListener("click",function(e){{var b=e.target.closest("[data-rq]");if(!b)return;n=Math.max(1,Math.min(10,n+ +b.dataset.rq));r.querySelector("[data-rqv]").textContent=n;r.querySelector("[data-rsv]").href="https://wa.me/971508760798?text="+encodeURIComponent(w.replace("{{n}}",n))}})}})()</script></div>')
for p in glob.glob("**/index.html", recursive=True):
    if p.split("/")[0] in ("preview", "admin", "i", "ig"): continue
    s0 = s = rd(p); l = "en" if p.startswith("en/") else "ar"; pre = "/en" if l == "en" else ""; so = "Sold out" if l == "en" else "نفدت الكمية"
    s = s.replace(f'<button class="btn btn-off" disabled>{so}</button>', f'<a class="btn btn-line" href="{pre}/p/dahn-al-oud/#reserve">{T[l]["c"]}</a>')
    if p.endswith("p/dahn-al-oud/index.html"): s, n = re.subn(rf'<button class="btn btn-off btn-block" disabled>{so}</button>', lambda _: box(l), s); assert n == 1, p
    if "offer-oud-duo/" in p or "offer-diwan-dahn" in p:
        s, n = re.subn(r'(<button class="btn btn-off btn-block" disabled>[^<]*</button>)', lambda m: m[1] + f'<a class="btn btn-line btn-block" style="margin-top:10px" href="{pre}/p/dahn-al-oud/#reserve">{T[l]["o"]}</a>', s); assert n == 1, p
    if s != s0: wr(p, s); print(p)
a = rd("assets/js/app.js"); x = '${a?`<button class="btn btn-off" disabled>${i("soldOut")}</button>`'; assert a.count(x) == 1
a = a.replace(x, '${a?`<a class="btn btn-line" href="${P(e)}#reserve">${i("reserveNow")}</a>`')
esc = lambda s: "".join(c if ord(c) < 128 else "\\u%04X" % ord(c) for c in s)
for l in ("ar", "en"):
    k = 'soldOut:"' + (esc("نفدت الكمية") if l == "ar" else "Sold out") + '"'; assert a.count(k) == 1, (l, a.count(k)); a = a.replace(k, k + ',reserveNow:"' + esc(T[l]["c"]) + '"')
wr("assets/js/app.js", a)
import store_edit; store_edit.bump_version()
