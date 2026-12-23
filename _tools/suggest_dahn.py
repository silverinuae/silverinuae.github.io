#!/usr/bin/env python3
"""In-stock ouds suggested under the reservation box on the oud-dahn page. Run between `winter.py off` and `winter.py on`."""
import re, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CSS = "<style>.alt{margin:22px 0 16px}.alt h2{font-size:19px;margin:0 0 4px}.alt>p{margin:0 0 12px;font-size:14px;line-height:1.7;color:var(--muted)}.alt .r{display:flex;align-items:center;gap:12px;background:var(--paper);border:1px solid var(--line-2);border-radius:var(--r);padding:10px;margin-bottom:10px}.alt .r img{width:84px;height:84px;border-radius:4px;object-fit:cover;display:block}.alt .t{flex:1;min-width:0;font-size:13px;line-height:1.55}.alt .t b{display:block;font-size:15px}.alt .t em{font-style:normal;font-weight:600;font-size:15px}.alt .r .btn{flex:none;padding-inline:14px}.alt .pair{margin:0}</style>"
D = dict(
 ar=("ما تبي تنتظر؟ هذي متوفرة الحين", "اختر عودك اليوم ويوصلك لباب بيتك، والدفع عند الاستلام.", "اطلبه الآن", [
  ("oud-sheikh","sheikh-abdullah-oud","sheikh","عود الشيخ عبدالله","للمجلس والضيوف… الزيوت الفرنسية والعربية في توازن واحد.","150 درهم"),
  ("oud-fr","aged-french-oud","fr","العود الفرنسي المعتّق","معتّق سنة كاملة… دفء العود بلمسة فرنسية راقية.","140 درهم"),
  ("oud-arab","aged-arabian-oud","arab","العود العربي المعتّق","للي يحب العود على أصوله… طابع شرقي لكل يوم.","130 درهم")]),
 en=("Don’t want to wait? These are in stock", "Choose your oud today and get it at your door. Pay on delivery.", "Order now", [
  ("oud-sheikh","sheikh-abdullah-oud","sheikh","Sheikh Abdullah Oud","For the majlis and guests: French and Arabian oils in balance.","AED 150"),
  ("oud-fr","aged-french-oud","fr","Aged French Oud","Aged a full year: warm oud with a refined French touch.","AED 140"),
  ("oud-arab","aged-arabian-oud","arab","Aged Arabian Oud","Oud the classic way, with an oriental character for every day.","AED 130")]))
for l, pre in (("ar", ""), ("en", "/en")):
    p = f"{pre}/p/dahn-al-oud/index.html".lstrip("/"); s = open(p, encoding="utf8", newline="").read(); h, sub, b, rows = D[l]
    pair = re.search(r'<div class="pair">.*?</button></div>', s, re.S)[0]; s = s.replace(pair, "", 1)
    r = "".join(f'<div class="r"><a href="{pre}/p/{g}/"><img src="/assets/img/{im}-600.webp?v=9" alt="{n}" width="120" height="120" loading="lazy" decoding="async"></a><div class="t"><b><a href="{pre}/p/{g}/">{n}</a></b>{d}<br><em>{c}</em></div><button class="btn btn-dark btn-sm" data-quick="{i}">{b}</button></div>' for i, g, im, n, d, c in rows)
    i = s.index("</script></div>", s.index('id="reserve"')) + len("</script></div>")
    s = s[:i] + f'<div class="alt">{CSS}<h2>{h}</h2><p>{sub}</p>{r}{pair}</div>' + s[i:]
    j = s.index('<section class="also'); t = s[j:]  # avoid repeating the same ouds below
    for i_ in ("oud-sheikh", "oud-fr"): t, n = re.subn(rf'<article class="card" data-id="{i_}">.*?</article>', "", t, flags=re.S); assert n == 1
    open(p, "w", encoding="utf8", newline="").write(s[:j] + t)
