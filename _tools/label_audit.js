// فحص البوالص وتقرير المنتجات على الطلبات الحقيقية — يشغله workflow audit فقط.
// يقرأ ملف JSON من القاعدة (داخل الجهاز المؤقت) ويطبع رقم الطلب والملاحظات فقط:
// ما يطبع اسم العميل ولا رقمه ولا عنوانه أبداً (المستودع عام).
"use strict";
const fs = require("fs"), path = require("path");
const [, , dataFile, outDir, repo] = process.argv;
const D = JSON.parse(fs.readFileSync(dataFile, "utf8"));
const qrSrc = fs.readFileSync(path.join(repo, "admin/qr.js"), "utf8");
const lblSrc = fs.readFileSync(path.join(repo, "admin/label.js"), "utf8");
let html = "";
const doc = { open() {}, write(h) { html += h; }, close() {}, getElementById() { return null; }, querySelectorAll() { return []; } };
global.window = { open: () => ({ document: doc, focus() {}, print() {} }) };
global.location = { origin: "file://" + repo };
global.document = {};
eval(qrSrc + ";window.qrcode=qrcode;");
eval(lblSrc);
// نفس دوال الأسماء اللي تستخدمها لوحة التحكم (بالعربي)
const P = Object.fromEntries((D.products || []).map(p => [p.id, p]));
const B = Object.fromEntries((D.bundles || []).map(b => [b.id, b]));
const O = D.options || [];
const BI = D.bundle_items || [];
window.slvBI = BI; window.slvCat = { p: P, b: B };
const Zn = (id, k) => { const r = O.find(s => s.product_id === id && s.key === k); return r ? r.name_ar : k; };
const us = t => { const e = t.bundle ? B[t.id] : P[t.id]; return ((e && e.name_ar) || t.id) + (t.opt ? " — " + Zn(t.id, t.opt) : ""); };
const nm = { pn: id => (P[id] && P[id].name_ar) || id, bn: id => (B[id] && B[id].name_ar) || id, on: Zn };
const comp = {}; BI.forEach(r => (comp[r.bundle_id] = comp[r.bundle_id] || []).push(r));
const pieces = it => it.bundle ? (Number(it.qty) || 0) * (comp[it.id] || [{ qty: 1 }]).reduce((a, c) => a + (Number(c.qty) || 1), 0) : (Number(it.qty) || 0);
const manual = o => o.kind && o.kind !== "web";
const inv = o => (o.pricing && o.pricing.inv) || [];

const out = [], tally = {}, unk = {};
const flag = (row, code) => { row.f.push(code); tally[code] = (tally[code] || 0) + 1; };
const manifest = [];
fs.mkdirSync(outDir, { recursive: true });
D.orders.forEach((o, idx) => {
  const row = { no: o.order_no, st: o.status, k: o.kind || "-", t: o.order_type || "sale", pay: o.payment_method + "/" + o.payment_status, f: [] };
  // المتوقع (حساب مستقل عن البوليصة)
  let exp = (o.items || []).reduce((a, it) => a + pieces(it), 0);
  if (manual(o)) inv(o).forEach(l => { if (!l.pid && !l.r) exp += Number(l.q) || 0; });
  const due = Math.max(0, Number(o.total || 0) - Number(o.paid || 0));
  const expCollect = (o.order_type !== "return" && o.payment_method === "cod" && o.payment_status !== "paid" && o.payment_status !== "refunded" && due > 0) ? due : 0;
  // البوليصة كما تطلع من اللوحة
  html = "";
  window.slvLabel(window.slvFromOrder(o, us));
  const m = html.match(/المحتويات · (\d+) قطعة/);
  const got = m ? +m[1] : -1;
  if (got !== exp) flag(row, `pieces label=${got} real=${exp}`);
  const am = html.match(/class="pay cod"><div class="cap">CASH ON DELIVERY<\/div><div class="am">([\d,.]+)/);
  const col = am ? Number(am[1].replace(/,/g, "")) : 0;
  if (Math.abs(col - expCollect) > 0.009) flag(row, `collect label=${col} real=${expCollect}`);
  if (o.payment_status === "paid" && !/class="pay ok"/.test(html)) flag(row, "paid-box-missing");
  if (!/class="cd">[A-Z]{3}</.test(html)) { flag(row, "zone-unknown"); const v = String(o.emirate || "").trim(); const uk = /\d/.test(v) || v.length > 20 ? "<other>" : v; unk[uk] = (unk[uk] || 0) + 1; }
  // أسماء المنتجات: ما تطلع رموز داخلية
  const names = [...html.matchAll(/<li><i><\/i><span>([^<]*)<\/span>/g)].map(x => x[1]);
  names.forEach(n => { if (/^[a-z0-9:_-]+( — .*)?$/.test(n)) flag(row, "raw-id:" + n); });
  (o.items || []).forEach(it => { if (!(it.bundle ? B[it.id] : P[it.id])) flag(row, "unknown-product:" + it.id); });
  // الفاتورة اليدوية: البنود المربوطة = items، والراجعة = items_in
  if (manual(o) && inv(o).length) {
    const agg = list => { const r = {}; list.forEach(x => { const k = x.id + ":" + (x.opt || ""); r[k] = (r[k] || 0) + (Number(x.qty) || 0); }); return r; };
    const a = agg(inv(o).filter(l => l.pid && !l.r).map(l => ({ id: l.pid, opt: l.opt, qty: l.q })));
    const b = agg(o.items || []);
    if (JSON.stringify(Object.entries(a).sort()) !== JSON.stringify(Object.entries(b).sort())) flag(row, "inv-vs-items");
    const a2 = agg(inv(o).filter(l => l.pid && l.r).map(l => ({ id: l.pid, opt: l.opt, qty: l.q })));
    const b2 = agg(o.items_in || []);
    if (JSON.stringify(Object.entries(a2).sort()) !== JSON.stringify(Object.entries(b2).sort())) flag(row, "inv-vs-items_in");
    inv(o).forEach(l => { if (!l.pid && !l.r && String(l.d || "").trim()) flag(row, "unlinked-line"); });
  }
  if (!String(o.address || "").trim() && !(o.gift && o.gift.direct)) flag(row, "no-address");
  if (!html.includes('class="qw"')) flag(row, "no-qr(phone)");
  const f = `l${idx}.html`;
  fs.writeFileSync(path.join(outDir, f), html);
  const wa = (() => { let d = String((o.gift && o.gift.direct && o.gift.rp) || o.phone || "").replace(/\D/g, ""); if (/^05\d{8}$/.test(d)) d = "971" + d.slice(1); else if (/^5\d{8}$/.test(d)) d = "971" + d; else if (/^00/.test(d)) d = d.slice(2); return d; })();
  manifest.push({ i: idx, no: o.order_no, file: f, qr: "https://wa.me/" + wa });
  out.push(row);
});
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest));

// تقرير المنتجات: نفس اللي تطبعه اللوحة مقابل فك القاعدة نفسها (order_skus)
function pickCheck(label, list) {
  if (!list.length) return;
  const d = window.slvPickData(list, BI, nm);
  const K = n => window.slvNorm(n);
  const got = {}; d.lines.forEach(l => { got[K(l.n)] = (got[K(l.n)] || 0) + l.q; });
  const exp = {};
  list.filter(o => o.status !== "cancelled" && o.status !== "returned").forEach(o => {
    (o.skus || []).forEach(s => { const [id, opt] = s.sku.split(":"); const n = K(nm.pn(id) + (opt ? " — " + Zn(id, opt) : "")); exp[n] = (exp[n] || 0) + s.qty; });
    if (manual(o)) inv(o).forEach(l => { if (!l.pid && !l.r && Number(l.q) > 0 && String(l.d || "").trim()) { const n = K(String(l.d).trim()); exp[n] = (exp[n] || 0) + Number(l.q); } });
  });
  const keys = [...new Set([...Object.keys(got), ...Object.keys(exp)])];
  const bad = keys.filter(k => (got[k] || 0) !== (exp[k] || 0)).map(k => `${k}: report=${got[k] || 0} real=${exp[k] || 0}`);
  const expTotal = Object.values(exp).reduce((a, b) => a + b, 0);
  console.log(`::notice::PICK ${label}: orders=${list.length} lines=${d.lines.length} total report=${d.total} real=${expTotal} orderPieces=${d.orderPieces} cod=${d.codN}/${d.cod} skipped=${(d.skipped || []).length} ${bad.length ? "MISMATCH " + bad.join(" | ") : "OK"}`);
  html = ""; window.slvPick(d); fs.writeFileSync(path.join(outDir, `pick-${label}.html`), html);
}
const live = D.orders.filter(o => !["cancelled", "returned", "pending"].includes(o.status) && !o.is_test);
pickCheck("open", live.filter(o => ["new", "confirmed", "preparing", "ready"].includes(o.status)));
pickCheck("all-live", live);
pickCheck("all", D.orders);

out.forEach(r => console.log(`::notice::${r.no} | ${r.st} | ${r.k}/${r.t} | ${r.pay} | ${r.f.length ? r.f.join("; ") : "OK"}`));
const codes = {}; Object.keys(tally).forEach(k => { const c = k.replace(/[ =:].*$/, ""); codes[c] = (codes[c] || 0) + tally[k]; });
console.log("::notice::SUMMARY orders=" + out.length + " " + JSON.stringify(codes).replace(/"/g, ""));
console.log("::notice::UNKNOWN EMIRATES " + JSON.stringify(unk));
