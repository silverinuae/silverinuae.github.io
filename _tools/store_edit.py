#!/usr/bin/env python3
"""أداة تعديل الأسعار وأكواد الخصم في ملفات الموقع — يشغلها workflow store-tools فقط.

تعدل المصدر (_api/src/shared/data.js) والنسخة المصغرة اللي يقراها المتصفح (assets/js/app.js) مع بعض،
وسعر صفحات المنتج الثابتة (JSON-LD) وسعر الواجهة الرئيسية، وتحدث رقم نسخة app.js في كل الصفحات.
كل استبدال لازم يصير مرة وحدة بالضبط، وإلا تتوقف بدون ما تغير شي.
"""
import hashlib, json, os, re, sys, glob

DATA = "_api/src/shared/data.js"
APP = "assets/js/app.js"
SPAN = r"(?:(?!\{ id:|\{ ar:|\{ k:)[\s\S])*?"


def rd(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def wr(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


def die(msg):
    print(f"::error::{msg}")
    sys.exit(1)


def sub1(text, pattern, repl, what, flags=0):
    new, n = re.subn(pattern, repl, text, count=0, flags=flags)
    if n != 1:
        die(f"{what}: found {n} matches (expected 1)")
    return new


def num(v):
    v = float(v)
    return str(int(v)) if v == int(v) else f"{v:.2f}".rstrip("0")


def js_esc(s):
    """نص بصيغة esbuild: غير ASCII يصير \\uXXXX"""
    return json.dumps(s, ensure_ascii=True)


def html_files():
    out = []
    for p in glob.glob("**/*.html", recursive=True):
        if p.startswith(("preview/", "admin/", "node_modules/")):
            continue
        out.append(p)
    return out


def bump_version():
    v = hashlib.md5(open(APP, "rb").read()).hexdigest()[:8]
    n = 0
    for p in html_files():
        s = rd(p)
        s2 = re.sub(r"(/assets/js/app\.js\?v=)[0-9a-f]+", r"\g<1>" + v, s)
        if s2 != s:
            wr(p, s2)
            n += 1
    print(f"::notice::app.js version={v} pages={n}")


def static_update(slug, old, new):
    """صفحات HTML الثابتة: صفحة المنتج نفسه، كروت المنتج في كل الصفحات، وسعر الواجهة الرئيسية"""
    O, S = re.escape(old), re.escape(slug)
    own = {f"p/{slug}/index.html", f"en/p/{slug}/index.html"}
    changed, left = 0, []
    for p in html_files():
        s0 = s = rd(p)
        if p in own:
            for pat in (r'("offers":\{"@type":"Offer","priceCurrency":"AED","price":)' + O + r'(?![0-9]|\.[0-9])',
                        r'(data-price=")' + O + r'(?=")',
                        r'(data-dprice>(?:<small>AED</small> )?)' + O + r'(?![0-9]|\.[0-9])',
                        r'(data-sprice>(?:AED )?)' + O + r'(?![0-9]|\.[0-9])',
                        r'(content="[^"]*— (?:AED )?)' + O + r'(?![0-9]|\.[0-9])'):
                s = re.sub(pat, r"\g<1>" + new, s)
        s = re.sub(r'(<h3><a href="/(?:en/)?p/' + S + r'/">[^<]*</a></h3>(?:<div class="sp">[^<]*</div>)?<div class="pr">(?:<small>[^<]*</small> )*)' + O + r'(?![0-9]|\.[0-9])',
                   r"\g<1>" + new, s)
        s = re.sub(r'(hprice"><b>(?:<small>AED</small> )?)' + O + r'(?![0-9]|\.[0-9])((?:(?!hprice).){0,600}?href="/(?:en/)?p/' + S + r'/)',
                   r"\g<1>" + new + r"\g<2>", s, flags=re.S)
        if s != s0:
            wr(p, s)
            changed += 1
        # بقايا: السعر القديم مكتوب قريب من رابط المنتج (نصوص عروض مثل «الاثنين بـ… بدل…»)
        body = re.sub(r'<script[^>]*>.*?</script>', '', s, flags=re.S)
        for m in re.finditer(r'href="/(?:en/)?p/' + S + r'/"', body):
            seg = body[m.start():m.start() + 700]
            if re.search(r'(?<![0-9.])' + O + r'(?![0-9])', seg):
                left.append(p)
                break
        if p in own and re.search(r'(?<![0-9.])' + O + r'(?![0-9])', body) and p not in left:
            left.append(p)
    print(f"::notice::static pages updated={changed}")
    return left


# ---------- قراءة ----------
def view():
    d = rd(DATA)
    rows = []
    prod = d[d.index("export const PRODUCTS"):d.index("export const BUNDLES")]
    for m in re.finditer(r'\{ id: "([^"]+)", slug: "([^"]+)",' + SPAN + r'price: ([0-9.]+)', prod):
        rows.append(f"product {m.group(1)} = {m.group(3)} ({m.group(2)})")
    for m in re.finditer(r'sizes: \[([^\]]*)\]', d):
        for z in re.finditer(r'k: "([^"]+)"[^}]*p: ([0-9.]+)', m.group(1)):
            rows.append(f"size luban:{z.group(1)} = {z.group(2)}")
    b = d[d.index("export const BUNDLES"):d.index("export const SETS")]
    for m in re.finditer(r'\{ id: "(b-[^"]+)"[\s\S]*?price: ([0-9.]+)', b):
        rows.append(f"bundle {m.group(1)} = {m.group(2)}")
    s = d[d.index("export const SETS"):d.index("export const EMIRATES")]
    for m in re.finditer(r'\{ id: "([^"]+)", n: (\d+), price: ([0-9.]+)', s):
        rows.append(f"set {m.group(1)}:{m.group(2)} = {m.group(3)}")
    print("::notice::" + "%0A".join(rows))
    c = d[d.index("export const CODES"):d.index("export const CATS")]
    codes = re.findall(r'^\s*([A-Z0-9]+):\s*\{ type: "(\w+)", v: ([0-9.]+), min: ([0-9.]+)(?:, exp: "([0-9-]+)")?', c, re.M)
    print("::notice::codes " + ("%0A".join(f"{k} {t} {v} min={mn} exp={e or '-'}" for k, t, v, mn, e in codes) or "none"))


# ---------- الأسعار ----------
def price_set(kind, ident, opt, new):
    if not re.fullmatch(r"\d{1,5}(\.\d{1,2})?", new) or float(new) <= 0:
        die("السعر لازم رقم أكبر من صفر")
    new = num(new)
    d, a = rd(DATA), rd(APP)
    slug = None
    if kind == "product":
        m = re.search(r'\{ id: "' + re.escape(ident) + r'", slug: "([^"]+)",' + SPAN + r'price: ([0-9.]+)', d)
        if not m:
            die("المنتج مو موجود")
        slug, old = m.group(1), m.group(2)
        d = sub1(d, r'(\{ id: "' + re.escape(ident) + r'", slug: "[^"]+",' + SPAN + r'price: )[0-9.]+', r"\g<1>" + new, "data.js product")
        a = sub1(a, r'(\{id:"' + re.escape(ident) + r'",slug:"[^"]+",[^{}]*?price:)[0-9.]+', r"\g<1>" + new, "app.js product")
    elif kind == "size":
        m = re.search(r'(k: "' + re.escape(opt) + r'",[^}]*p: )([0-9.]+)', d)
        if not m:
            die("الحجم مو موجود")
        old = m.group(2)
        d = sub1(d, r'(k: "' + re.escape(opt) + r'",[^}]*p: )[0-9.]+', r"\g<1>" + new, "data.js size")
        a = sub1(a, r'(k:"' + re.escape(opt) + r'",[^}]*p:)[0-9.]+', r"\g<1>" + new, "app.js size")
        # السعر الأساسي للمنتج = أول حجم
        if opt == "half":
            d = sub1(d, r'(\{ id: "' + re.escape(ident) + r'", slug: "[^"]+",' + SPAN + r'price: )[0-9.]+', r"\g<1>" + new, "data.js base")
            a = sub1(a, r'(\{id:"' + re.escape(ident) + r'",slug:"[^"]+",[^{}]*?price:)[0-9.]+', r"\g<1>" + new, "app.js base")
    elif kind == "bundle":
        m = re.search(r'\{ id: "' + re.escape(ident) + r'", slug: "([^"]+)",' + SPAN + r'price: ([0-9.]+)', d)
        if not m:
            die("العرض مو موجود")
        slug, old = m.group(1), m.group(2)
        d = sub1(d, r'(\{ id: "' + re.escape(ident) + r'", slug: "[^"]+",' + SPAN + r'price: )[0-9.]+', r"\g<1>" + new, "data.js bundle")
        a = sub1(a, r'(\{id:"' + re.escape(ident) + r'",slug:"[^"]+",[^{}]*?price:)[0-9.]+', r"\g<1>" + new, "app.js bundle")
    elif kind == "set":
        if not re.fullmatch(r"\d{1,2}", opt or ""):
            die("لعرض الكمية لازم عدد القطع")
        m = re.search(r'\{ id: "' + re.escape(ident) + r'", n: ' + opt + r', price: ([0-9.]+)', d)
        if not m:
            die("عرض الكمية مو موجود")
        old = m.group(1)
        d = sub1(d, r'(\{ id: "' + re.escape(ident) + r'", n: ' + opt + r', price: )[0-9.]+', r"\g<1>" + new, "data.js set")
        a = sub1(a, r'(\{id:"' + re.escape(ident) + r'",n:' + opt + r',price:)[0-9.]+', r"\g<1>" + new, "app.js set")
    else:
        die("نوع غير معروف")
    if num(old) == new:
        die(f"السعر نفسه {old}")
    wr(DATA, d)
    wr(APP, a)
    if kind == "size" and opt == "half":
        slug = re.search(r'\{ id: "' + re.escape(ident) + r'", slug: "([^"]+)"', d).group(1)
    elif kind == "size":
        slug = None
    left = static_update(slug, old, new) if slug else []
    bump_version()
    # نصوص فيها السعر القديم مكتوب (ما تتعدل تلقائياً) — للمراجعة
    hits = [f"{i}: {l.strip()[:90]}" for i, l in enumerate(rd(DATA).splitlines(), 1)
            if re.search(r"(?<![0-9.])" + re.escape(old) + r"(?![0-9])\s*(درهم|AED)|AED\s*" + re.escape(old) + r"(?![0-9])", l)]
    if left:
        print("::warning::static pages still showing " + old + " near this item (check by hand):%0A" + "%0A".join(left[:10]))
    if hits:
        print("::warning::texts mentioning " + old + " AED (not changed):%0A" + "%0A".join(hits[:8]))
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(f"old={old}\nnew={new}\n")
    print(f"::notice::price {kind} {ident}{(':' + opt) if opt else ''} {old} -> {new}")


# ---------- أكواد الخصم ----------
def code_add(code, typ, val, mn, exp):
    code = code.strip().upper()
    if not re.fullmatch(r"[A-Z0-9]{3,20}", code):
        die("الكود حروف إنجليزية وأرقام فقط (3 إلى 20)")
    if typ not in ("pct", "amt"):
        die("النوع pct أو amt")
    if not re.fullmatch(r"\d{1,4}(\.\d{1,2})?", val) or float(val) <= 0 or (typ == "pct" and float(val) > 90):
        die("قيمة الخصم غير صحيحة")
    mn = mn or "0"
    if not re.fullmatch(r"\d{1,5}", mn):
        die("الحد الأدنى رقم صحيح")
    if exp and not re.fullmatch(r"20\d\d-[01]\d-[0-3]\d", exp):
        die("تاريخ الانتهاء YYYY-MM-DD")
    val = num(val)
    d, a = rd(DATA), rd(APP)
    blk = d[d.index("export const CODES"):d.index("export const CATS")]
    if re.search(r"^\s*" + code + r":", blk, re.M):
        die("الكود موجود من قبل")
    if typ == "pct":
        ar, en = f"خصم {val}%", f"{val}% off"
    else:
        ar, en = f"{val} درهم خصم", f"AED {val} off"
    if mn != "0":
        ar += f" للطلبات من {mn} درهم"
        en += f" orders from AED {mn}"
    if exp:
        ar += f" حتى {exp}"
        en += f" until {exp}"
    ex_js = f', exp: "{exp}"' if exp else ""
    ex_min = f',exp:"{exp}"' if exp else ""
    line = f'  {code}: {{ type: "{typ}", v: {val}, min: {mn}{ex_js}, ar: {json.dumps(ar, ensure_ascii=False)}, en: {json.dumps(en)} }}, // أضافه Claude بطلب المالك\n'
    d = sub1(d, r"(export const CODES = \{\n)", lambda m: m.group(1) + line, "data.js CODES")
    mini = f'{code}:{{type:"{typ}",v:{val},min:{mn}{ex_min},ar:{js_esc(ar)},en:{js_esc(en)}}},'
    pat = r'([A-Za-z_$][\w$]*=\{)(?=[A-Z0-9]+:\{type:"(?:pct|amt)")'
    if not re.search(pat, a):  # القائمة فاضية: الكائن اللي قبل قائمة التصنيفات
        pat = r'([A-Za-z_$][\w$]*=\{)(?=\},[A-Za-z_$][\w$]*=\[\{id:"all")'
    a = sub1(a, pat, lambda m: m.group(1) + mini, "app.js CODES")
    wr(DATA, d)
    wr(APP, a)
    bump_version()
    print(f"::notice::code added {code} {typ} {val} min={mn} exp={exp or '-'}")


def code_disable(code):
    code = code.strip().upper()
    if not re.fullmatch(r"[A-Z0-9]{3,20}", code):
        die("الكود غير صحيح")
    d, a = rd(DATA), rd(APP)
    # السطر كامل في data.js (الفاصلة الزايدة في آخر القائمة مقبولة في JS)
    d2, n = re.subn(r"\n[ \t]*" + code + r":\s*\{[^\n]*(?=\n)", "", d)
    if n != 1:
        die(f"data.js: الكود مو موجود ({n})")
    item = code + r':\{type:"\w+",v:[0-9.]+,min:[0-9.]+(?:,exp:"[0-9-]+")?,ar:"[^"]*",en:"[^"]*"\}'
    a2, n = re.subn("," + item, "", a)
    if n == 0:
        a2, n = re.subn(item + ",?", "", a)
    if n != 1:
        die(f"app.js: الكود مو موجود ({n})")
    wr(DATA, d2)
    wr(APP, a2)
    bump_version()
    print(f"::notice::code disabled {code}")


if __name__ == "__main__":
    cmd = sys.argv[1]
    e = os.environ.get
    if cmd == "view":
        view()
    elif cmd == "price_set":
        if not re.fullmatch(r"[a-z0-9-]{2,40}", e("ID", "").strip()) or not re.fullmatch(r"[A-Za-z0-9 ]{0,30}", e("OPT", "").strip()):
            die("المعرف غير صحيح")
        price_set(e("KIND", ""), e("ID", "").strip(), e("OPT", "").strip(), e("NEWP", "").strip())
    elif cmd == "code_add":
        code_add(e("CODE", ""), e("CTYPE", ""), e("CVAL", "").strip(), e("CMIN", "").strip(), e("CEXP", "").strip())
    elif cmd == "code_disable":
        code_disable(e("CODE", ""))
    else:
        die("unknown")
