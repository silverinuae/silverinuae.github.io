#!/usr/bin/env python3
"""يطبع كل بوليصة PDF داخل الجهاز المؤقت ويفحص: صفحة وحدة 4×6، الباركود يقرا رقم الطلب، والـ QR صحيح.
يطبع رقم الطلب والنتيجة فقط (بدون بيانات العميل)."""
import json, os, subprocess, sys, tempfile
from weasyprint import HTML
d = sys.argv[1]
man = json.load(open(os.path.join(d, "manifest.json")))
bad = 0
for m in man:
    pdf = os.path.join(d, f"l{m['i']}.pdf")
    doc = HTML(filename=os.path.join(d, m["file"])).render()
    pages = len(doc.pages)
    w, h = doc.pages[0].width, doc.pages[0].height
    doc.write_pdf(pdf)
    png = os.path.join(d, f"l{m['i']}")
    subprocess.run(["pdftoppm", "-r", "203", "-png", "-singlefile", pdf, png], check=True)
    r = subprocess.run(["zbarimg", "-q", "--raw", png + ".png"], capture_output=True, text=True)
    codes = r.stdout.splitlines()
    bc = m["no"] in codes
    qr = m["qr"] in [c.split("?")[0] for c in codes]
    probs = []
    if pages != 1: probs.append(f"pages={pages}")
    if abs(w - 384) > 1 or abs(h - 576) > 1: probs.append(f"size={w:.0f}x{h:.0f}")
    if not bc: probs.append("barcode-unreadable")
    if not qr: probs.append("qr-unreadable")
    if probs: bad += 1
    print(f"::notice::RENDER {m['no']} {'OK' if not probs else ' '.join(probs)}")
print(f"::notice::RENDER SUMMARY labels={len(man)} problems={bad}")
