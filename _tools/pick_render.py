#!/usr/bin/env python3
"""يطبع تقرير التجهيز وكل البوالص PDF داخل الجهاز المؤقت (بدون بيانات العميل في السجل)."""
import json, os, subprocess, sys
from weasyprint import HTML
d = sys.argv[1]
HTML(filename=os.path.join(d, "pick.html")).write_pdf(os.path.join(d, "pick.pdf"))
files = json.load(open(os.path.join(d, "labels.json")))
pdfs = []
for f in files:
    p = os.path.join(d, f[:-5] + ".pdf"); HTML(filename=os.path.join(d, f)).write_pdf(p); pdfs.append(p)
if len(pdfs) == 1: os.rename(pdfs[0], os.path.join(d, "labels.pdf"))
elif pdfs: subprocess.run(["pdfunite", *pdfs, os.path.join(d, "labels.pdf")], check=True)
for n in ("pick.pdf", "labels.pdf"):
    p = os.path.join(d, n)
    if os.path.exists(p):
        pg = subprocess.run(["pdfinfo", p], capture_output=True, text=True).stdout
        print(f"::notice::{n} " + " ".join(l.split(':',1)[1].strip() for l in pg.splitlines() if l.startswith(("Pages", "Page size"))))
