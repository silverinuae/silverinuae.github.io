// تقرير التجهيز + البوالص لطلبات التجهيز الحالية — يشغله workflow pick فقط.
// يبني HTML بنفس كود اللوحة (admin/label.js) داخل الجهاز المؤقت. السجل فيه رقم الطلب والأعداد فقط،
// بدون اسم العميل ولا رقمه ولا عنوانه (المستودع عام). الملفات تطلع مشفرة بمفتاح المساعد.
"use strict";
const fs = require("fs"), path = require("path");
const [, , dataFile, outDir, repo] = process.argv;
const D = JSON.parse(fs.readFileSync(dataFile, "utf8"));
let html = "";
const doc = { open() {}, write(h) { html += h; }, close() {}, getElementById() { return null; }, querySelectorAll() { return []; } };
global.window = { open: () => ({ document: doc, focus() {}, print() {} }) };
global.location = { origin: "file://" + repo };
global.document = {};
eval(fs.readFileSync(path.join(repo, "admin/qr.js"), "utf8") + ";window.qrcode=qrcode;");
eval(fs.readFileSync(path.join(repo, "admin/label.js"), "utf8"));
const P = Object.fromEntries((D.products || []).map(p => [p.id, p]));
const B = Object.fromEntries((D.bundles || []).map(b => [b.id, b]));
const O = D.options || [], BI = D.bundle_items || [];
window.slvBI = BI; window.slvCat = { p: P, b: B };
const Zn = (id, k) => { const r = O.find(s => s.product_id === id && s.key === k); return r ? r.name_ar : k; };
const us = t => { const e = t.bundle ? B[t.id] : P[t.id]; return ((e && e.name_ar) || t.id) + (t.opt ? " — " + Zn(t.id, t.opt) : ""); };
const nm = { pn: id => (P[id] && P[id].name_ar) || id, bn: id => (B[id] && B[id].name_ar) || id, on: Zn };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
fs.mkdirSync(outDir, { recursive: true });
const list = D.orders;
// تقرير التجهيز
const d = window.slvPickData(list, BI, nm);
html = ""; window.slvPick(d);
const notes = list.filter(o => String(o.customer_note || "").trim());
if (notes.length) {
  const box = '<div style="border:1.5px solid #000;border-radius:6px;padding:6px 8px;margin:8px 0;font-size:11px;direction:rtl;page-break-inside:avoid">' +
    '<b>ملاحظات الطلبات</b>' + notes.map(o => '<div style="margin-top:4px"><b dir="ltr">' + esc(o.order_no) + "</b>: " + esc(String(o.customer_note).trim()) + "</div>").join("") + "</div>";
  html = html.includes("</body>") ? html.replace(/<\/body>(?![\s\S]*<\/body>)/, box + "</body>") : html + box;
}
fs.writeFileSync(path.join(outDir, "pick.html"), html);
console.log(`::notice::PICK orders=${list.length} total=${d.total} orderPieces=${d.orderPieces} cod=${d.codN}/${d.cod} skipped=${(d.skipped || []).length} notes=${notes.length}`);
d.lines.forEach(l => console.log(`::notice::LINE ${l.q} × ${l.n}`));
// البوالص بنفس ترتيب التقرير
const files = [];
list.forEach((o, i) => { html = ""; window.slvLabel(window.slvFromOrder(o, us)); const f = `l${String(i).padStart(3, "0")}.html`; fs.writeFileSync(path.join(outDir, f), html); files.push(f); });
fs.writeFileSync(path.join(outDir, "labels.json"), JSON.stringify(files));
list.forEach(o => console.log(`::notice::ORDER ${o.order_no} | ${o.status} | ${o.kind || "web"} | ${o.payment_method}/${o.payment_status} | note=${String(o.customer_note || "").trim() ? "yes" : "no"}`));
(D.pending || []).forEach(n => console.log(`::notice::PENDING ${n}`));
