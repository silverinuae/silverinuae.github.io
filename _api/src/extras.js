/* إضافات الخادم: الفاتورة التلقائية • السلات المتروكة • نقاط الولاء • إشعارات البريد (Resend)
   - كل الأرقام تتحسب وتتحقق هنا وفي القاعدة، مو في المتصفح
   - البريد يروح للإدارة بس — ما فيه أي رسالة تلقائية للعملاء */
import { P, B, lineUnit, redeemable } from "./shared/pricing.js";
export { redeemable };
import { CONFIG } from "./shared/data.js";
import { LOGO } from "./logo.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ===== بنود الفاتورة: تنحفظ مع الطلب وقت إنشائه (أسماء وأسعار ثابتة حتى لو تغيّر الكتالوج بعدين) ===== */
export function invoiceLines(items, lang = "ar") {
  return items.map(l => {
    const o = l.bundle ? B(l.id) : P(l.id); const u = lineUnit(l);
    let opt = l.opt || "";
    if (!l.bundle && o.sizes) { const z = o.sizes.find(x => x.k === l.opt); opt = z ? (z[lang] || z.label?.[lang] || z.k) : opt; }
    return { d: o.name[lang] + (opt ? " — " + opt : ""), q: l.qty, u, t: Math.round(u * l.qty * 100) / 100 };
  });
}

/* ===== صفحة الفاتورة (نفس تصميم فاتورة سيلفرين في نظام الحسابات: أسود وفضي) ===== */
const ST = {
  pending: ["قيد المراجعة", "Under review"], confirmed: ["مؤكد", "Confirmed"], preparing: ["قيد التجهيز", "Preparing"], ready: ["جاهز للشحن", "Ready"],
  shipped: ["تم الشحن", "Shipped"], delivered: ["تم التسليم", "Delivered"], cancelled: ["ملغاة", "Cancelled"], returned: ["مرتجع", "Returned"], new: ["جديد", "New"]
};
export function invoiceHTML(inv) {
  const s = inv.snapshot, pr = s.pricing || {}, C = CONFIG.COMPANY;
  const lines = Array.isArray(pr.inv) && pr.inv.length ? pr.inv : invoiceLines(s.items || [], "ar");
  const pay = (CONFIG.PAYMENTS.find(p => p.id === s.payment) || { ar: s.payment, en: s.payment });
  const d = new Date(s.created_at || inv.issued_at), date = d.toLocaleDateString("en-GB", { timeZone: "Asia/Dubai" });
  const st = ST[inv.status] || [inv.status, inv.status];
  const void_ = inv.status === "cancelled" || inv.status === "returned";
  const disc = (pr.lines || []).map(x => `<div class="r"><span>${esc(x.t)}</span><b>− ${money(x.v)}</b></div>`).join("")
    + (Number(pr.pts_val) > 0 ? `<div class="r"><span>نقاط الولاء (${pr.pts} نقطة)</span><b>− ${money(pr.pts_val)}</b></div>` : "");
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>فاتورة ${esc(inv.invoice_no)} — Silverin Perfumes</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&family=Cormorant+Garamond:wght@500;600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}body{background:#e9e9e9;font-family:Tajawal,system-ui,sans-serif;color:#141414;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;min-height:297mm;margin:16px auto;background:#fff;display:flex;flex-direction:column;position:relative;overflow:hidden;box-shadow:0 6px 30px rgba(0,0,0,.12)}
.hd{background:#0d0d0d;color:#e8e8e8;padding:26px 34px;display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #b9b9b9}
.hd img{height:62px}.ttl{text-align:left}.ttl h1{font-family:'Cormorant Garamond',serif;font-size:34px;letter-spacing:6px;color:#fff;font-weight:600}.ttl p{font-size:15px;color:#bdbdbd;margin-top:2px}
.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:0;margin:22px 34px 0;border:1px solid #d6d6d6;border-radius:8px;overflow:hidden}
.meta div{padding:10px 14px;border-left:1px solid #e3e3e3}.meta div:last-child{border-left:0}.meta span{display:block;font-size:11px;color:#7a7a7a}.meta b{font-size:14px;direction:ltr;unicode-bidi:plaintext}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:18px 34px 0}.box{border:1px solid #e1e1e1;border-radius:8px;padding:14px 16px;font-size:13px;line-height:1.75}
.box h3{font-size:12px;color:#8a8a8a;font-weight:700;letter-spacing:.5px;margin-bottom:4px;border-bottom:1px solid #eee;padding-bottom:4px}
table{width:calc(100% - 68px);margin:18px 34px 0;border-collapse:collapse;font-size:13.5px}th{background:#1a1a1a;color:#f0f0f0;font-weight:700;padding:10px;text-align:right}
td{padding:10px;border-bottom:1px solid #ececec}td.n,th.n{text-align:center;width:48px}td.m,th.m{text-align:left;direction:ltr;width:110px}
.bot{display:grid;grid-template-columns:1fr 290px;gap:18px;margin:18px 34px 0}.notes{font-size:12.5px;color:#555;line-height:1.8}
.tot .r{display:flex;justify-content:space-between;padding:7px 2px;border-bottom:1px solid #eee;font-size:13.5px}.tot .r b{direction:ltr}
.gt{margin-top:8px;background:linear-gradient(135deg,#0d0d0d,#3a3a3a);color:#fff;border-radius:8px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center}
.gt span{font-size:14px}.gt b{font-size:21px;direction:ltr}
.sig{display:grid;grid-template-columns:1fr 1fr;gap:60px;margin:34px 60px 0;font-size:12px;color:#666;text-align:center}.sig div{border-top:1px solid #999;padding-top:6px}
.ft{margin-top:auto;background:#0d0d0d;color:#cfcfcf;text-align:center;padding:12px;font-size:12px;letter-spacing:.3px}
.stamp{position:absolute;top:44%;left:50%;transform:translate(-50%,-50%) rotate(-18deg);font-size:84px;font-weight:800;color:rgba(190,30,30,.16);border:8px solid rgba(190,30,30,.16);padding:4px 30px;border-radius:14px;pointer-events:none}
.bar{max-width:210mm;margin:12px auto 0;display:flex;gap:8px;justify-content:center}.bar button{font:inherit;font-weight:700;background:#0d0d0d;color:#fff;border:0;border-radius:8px;padding:10px 18px;cursor:pointer}
@media print{body{background:#fff}.page{margin:0;box-shadow:none;width:210mm;min-height:0;height:296mm}.bar{display:none}@page{size:A4;margin:0}}
@media(max-width:800px){.page{width:100%;min-height:auto;margin:0}.meta{grid-template-columns:1fr 1fr;margin:14px}.two,.bot{grid-template-columns:1fr;margin:14px}table{width:calc(100% - 28px);margin:14px}.hd{padding:18px}.sig{margin:24px 20px 0}}
</style></head><body>
<div class="bar"><button onclick="print()">طباعة / حفظ PDF</button></div>
<div class="page">
${void_ ? `<div class="stamp">${esc(st[0])}</div>` : ""}
<div class="hd"><img src="${LOGO}" alt="Silverin Perfumes"><div class="ttl"><h1>INVOICE</h1><p>فاتورة</p></div></div>
<div class="meta"><div><span>رقم الفاتورة</span><b>${esc(inv.invoice_no)}</b></div><div><span>التاريخ</span><b>${esc(date)}</b></div><div><span>رقم الطلب</span><b>${esc(s.order_no)}</b></div><div><span>الحالة</span><b>${esc(st[0])}</b></div></div>
<div class="two">
 <div class="box"><h3>من / From</h3><b>${esc(C.legalName.en)}</b><br>${esc(C.tradeName)}<br>رخصة تجارية رقم ${esc(C.license)} — ${esc(C.issuer.ar)}<br>${esc(C.address.ar)}<br><span dir="ltr">+${esc(CONFIG.WHATSAPP)}</span> • <span dir="ltr">${esc(C.email)}</span></div>
 <div class="box"><h3>إلى / Bill To</h3><b>${esc(s.name)}</b><br><span dir="ltr">+${esc(s.phone)}</span><br>${esc(s.emirate)} — ${esc(s.address)}<br>طريقة الدفع: ${esc(pay.ar)}${inv.payment_status === "paid" ? " • مدفوعة" : ""}</div>
</div>
<table><thead><tr><th class="n">#</th><th>الوصف</th><th class="n">الكمية</th><th class="m">السعر</th><th class="m">الإجمالي AED</th></tr></thead><tbody>
${lines.map((l, i) => `<tr><td class="n">${i + 1}</td><td>${esc(l.d)}</td><td class="n">${esc(l.q)}</td><td class="m">${money(l.u)}</td><td class="m">${money(l.t)}</td></tr>`).join("")}
</tbody></table>
<div class="bot">
 <div class="notes"><b>ملاحظات</b><br>• بلد المنشأ: ${esc(C.origin.ar)}، وتاريخ الإنتاج والصلاحية مدوّن على العبوة.<br>• الاسترجاع والاستبدال حسب سياسة المتجر المنشورة على الموقع ووفق قانون حماية المستهلك.<br>${s.gift ? "• الطلب هدية.<br>" : ""}• للاستفسار: واتساب <span dir="ltr">+${esc(CONFIG.WHATSAPP)}</span></div>
 <div class="tot"><div class="r"><span>المجموع</span><b>${money(s.subtotal)}</b></div>${disc}<div class="r"><span>التوصيل</span><b>${Number(s.shipping) ? money(s.shipping) : "مجاني"}</b></div>
 <div class="gt"><span>الإجمالي المستحق</span><b>${money(s.total)} AED</b></div></div>
</div>
<div class="sig"><div>توقيع المستلم</div><div>ختم وتوقيع البائع</div></div>
<div class="ft">Silverin Perfumes · @silverin.perfumes.uae · شكراً لثقتكم</div>
</div></body></html>`;
}

/* ===== إشعارات البريد للإدارة ===== */
const itemsTxt = items => (items || []).map(l => { const o = l.bundle ? B(l.id) : P(l.id); return `${o ? o.name.ar : l.id}${l.opt ? " (" + l.opt + ")" : ""} × ${l.qty}`; }).join("<br>");
const KIND = { complaint: "شكوى", return: "طلب استرجاع", exchange: "طلب استبدال", inquiry: "استفسار" };
export function emailFor(n, env) {
  const p = n.payload || {}, admin = (env.ADMIN_URL || "https://silverinperfumes.com/admin/");
  const wrap = (title, body) => `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #ddd;border-radius:10px;overflow:hidden">
<div style="background:#0d0d0d;color:#fff;padding:14px 18px;font-size:17px;font-weight:bold">${title}</div><div style="padding:16px 18px;font-size:14px;line-height:1.9;color:#222">${body}
<p style="margin-top:14px"><a href="${admin}" style="background:#0d0d0d;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none">فتح لوحة الإدارة</a></p></div></div>`;
  const wa = (ph, txt) => `https://wa.me/${encodeURIComponent(ph)}${txt ? "?text=" + encodeURIComponent(txt) : ""}`;
  if (n.kind === "order") return { subject: `${p.is_test ? "[تجربة] " : ""}طلب جديد ${n.ref} — ${money(p.total)} درهم`,
    html: wrap(`🛍️ طلب جديد ${esc(n.ref)}`, `<b>${esc(p.name)}</b> — <a href="${wa(p.phone)}" dir="ltr">+${esc(p.phone)}</a><br>${esc(p.emirate)} • الدفع: ${esc(p.payment)}<br><br>${itemsTxt(p.items)}<br><br><b>الإجمالي: ${money(p.total)} درهم</b>${p.pts ? `<br>نقاط مستخدمة: ${p.pts}` : ""}<br>الفاتورة: ${esc(p.invoice_no)}`) };
  if (n.kind === "ticket") return { subject: `${KIND[p.kind] || "تذكرة"} جديدة ${n.ref}`,
    html: wrap(`📩 ${KIND[p.kind] || "تذكرة"} جديدة ${esc(n.ref)}`, `<b>${esc(p.name)}</b> — <a href="${wa(p.phone)}" dir="ltr">+${esc(p.phone)}</a>${p.order_no ? `<br>رقم الطلب: ${esc(p.order_no)}` : ""}<br><br>${esc(p.message).replace(/\n/g, "<br>")}`) };
  if (n.kind === "stock") return { subject: `تنبيه مخزون: ${n.ref} (المتاح ${p.available})`,
    html: wrap("📦 تنبيه مخزون", `الصنف <b dir="ltr">${esc(p.sku)}</b> وصل ${p.available <= 0 ? "<b style='color:#b00'>صفر — نفد</b>" : `إلى <b>${p.available}</b>`} (حد التنبيه ${p.threshold}).`) };
  if (n.kind === "cart") {
    const msg = p.lang === "en" ? `Hi ${p.name || ""}, this is Silverin Perfumes. We noticed you didn't finish your order — can we help with anything?`
      : `مرحبا ${p.name || ""}، معك سيلفرين للعطور 🌿 لاحظنا إن طلبك ما اكتمل، تحب نساعدك في شي؟`;
    return { subject: `سلة متروكة — ${p.name || ""} — ${money(p.total)} درهم`,
      html: wrap("🛒 سلة متروكة", `<b>${esc(p.name)}</b> — +<span dir="ltr">${esc(p.phone)}</span> • ${esc(p.emirate)}<br><br>${itemsTxt(p.items)}<br><br><b>القيمة: ${money(p.total)} درهم</b><br><br>
<a href="${wa(p.phone, msg)}" style="background:#25d366;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none">تواصل معه على واتساب</a><br><span style="color:#777;font-size:12px">الرسالة ما تنبعت تلقائياً — أنت تقرر ترسلها أو تعدلها.</span>`) };
  }
  return { subject: `تنبيه النظام: ${n.ref || ""}`, html: wrap("⚠️ تنبيه", esc(JSON.stringify(p)).slice(0, 1500)) };
}

export async function sendEmail(env, { subject, html }, fetcher = fetch) {
  if (!env.RESEND_API_KEY) return { ok: false, error: "not_configured" };
  const r = await fetcher("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.NOTIFY_FROM || "Silverin <onboarding@resend.dev>", to: [env.NOTIFY_TO || CONFIG.COMPANY.email], subject, html })
  });
  return r.ok ? { ok: true } : { ok: false, error: "resend_" + r.status + " " + (await r.text().catch(() => "")).slice(0, 120) };
}

/* المهام الدورية: السلات المتروكة + انتهاء النقاط (يومياً) + إرسال الإشعارات المعلّقة */
export async function processNotifications(env, call, fetcher = fetch, now = new Date()) {
  const out = { carts: 0, expired: null, sent: 0, failed: 0 };
  out.carts = await call("carts_flag_abandoned", {});
  if (now.getUTCHours() === 20 && now.getUTCMinutes() < 5) out.expired = await call("loyalty_expire", {});   // منتصف الليل بتوقيت الإمارات
  if (!env.RESEND_API_KEY) return { ...out, skipped: "not_configured" };     // تبقى معلّقة لين يتفعّل البريد
  const due = await call("notify_due", { p_limit: 20 });
  for (const n of due || []) {
    const r = await sendEmail(env, emailFor(n, env), fetcher).catch(e => ({ ok: false, error: String(e) }));
    await call("notify_mark", { p_id: n.id, p_ok: r.ok, p_error: r.ok ? null : r.error });
    r.ok ? out.sent++ : out.failed++;
  }
  return out;
}
