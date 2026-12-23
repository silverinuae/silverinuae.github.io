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

/* ===== صفحة الفاتورة — نفس تصميم «فاتورة مبيعات» في نظام حسابات سيلفرين (أزرق كحلي وفضي) ===== */
const ST = {
  pending: ["قيد المراجعة", "Under review"], confirmed: ["مؤكد", "Confirmed"], preparing: ["قيد التجهيز", "Preparing"], ready: ["جاهز للشحن", "Ready"],
  shipped: ["قيد التوصيل", "Shipped"], delivered: ["تم التوصيل", "Delivered"], cancelled: ["ملغاة", "Cancelled"], returned: ["مرتجع", "Returned"], new: ["جديد", "New"]
};
const DUE = { cod: "عند الاستلام", bank: "عند التحويل البنكي", link: "عند الدفع عبر رابط زينة" };
const IG = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#fff"/></svg>`;
const WA = `<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.6a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>`;
export function invoiceHTML(inv) {
  const s = inv.snapshot, pr = s.pricing || {}, C = CONFIG.COMPANY;
  const lines = Array.isArray(pr.inv) && pr.inv.length ? pr.inv : invoiceLines(s.items || [], "ar");
  const date = s.inv_date ? String(s.inv_date).slice(0, 10).split("-").reverse().join("/") : new Date(s.created_at || inv.issued_at).toLocaleDateString("en-GB", { timeZone: "Asia/Dubai" });
  const void_ = inv.status === "cancelled" || inv.status === "returned";
  // نوع الفاتورة: بيع (الافتراضي) / استبدال / استرجاع — الاسترجاع ما فيه مبلغ مطلوب من العميل
  const OT = { exchange: ["فاتورة استبدال", "EXCHANGE INVOICE"], return: ["فاتورة استرجاع", "RETURN INVOICE"] };
  const [ttl, ttlEn] = OT[inv.order_type] || ["فاتورة مبيعات", "SALES INVOICE"], rtn = inv.order_type === "return";
  const total = Number(s.total) || 0, paid = Math.min(total, Math.max(Number(inv.paid) || 0, inv.payment_status === "paid" || inv.payment_status === "refunded" ? total : 0)), bal = void_ || rtn ? 0 : Math.max(total - paid, 0);
  const chip = rtn && !void_ ? `<span class="chip">${esc(ttl)}</span>` : void_ ? `<span class="chip x">${esc((ST[inv.status] || [inv.status])[0])}</span>` : paid >= total && total > 0 ? `<span class="chip ok">مدفوعة</span>` : `<span class="chip">غير مدفوعة</span>`;
  const discTot = (pr.lines || []).reduce((a, x) => a + Number(x.v || 0), 0);
  const note = inv.note || s.note || "";
  const pms = [["cod", "كاش"], ["bank", "تحويل بنكي"], ["link", "رابط زينة"]];
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(ttl.split(" ")[0])} ${esc(inv.invoice_no)} — Silverin Perfumes</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&family=Cormorant+Garamond:wght@600;700&display=swap" rel="stylesheet" crossorigin="anonymous">
<style>
:root{--b1:#06194a;--b2:#0d3b9e;--b3:#2f6bff;--sil:#c5cad3;--line:#dde1e8;--ink:#0f1b3d;--mute:#4a5468;--soft:#f4f6fb}
*{box-sizing:border-box;margin:0;padding:0}body{background:#e8ecf3;font:16px Tajawal,Arial,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{display:flex;gap:8px;justify-content:center;padding:12px}.bar button{font:700 14px Tajawal,sans-serif;border:0;border-radius:8px;padding:10px 18px;background:var(--b2);color:#fff;cursor:pointer}
.page{width:210mm;min-height:297mm;margin:0 auto 16px;background:#fff;display:flex;flex-direction:column;overflow:hidden;position:relative;box-shadow:0 10px 40px #0006;border:1px solid var(--sil)}
.head{background:linear-gradient(120deg,var(--b1),var(--b2));color:#fff;display:flex;align-items:center;justify-content:space-between;padding:6mm 12mm;position:relative;overflow:hidden;box-shadow:inset 0 -40px 60px -40px #0004}
.head::before{content:"";position:absolute;inset-block:0;inset-inline-end:34%;width:14mm;background:linear-gradient(180deg,#ffffff22,#c5cad355);transform:skewX(-20deg)}
.head::after{content:"";position:absolute;inset-inline:0;bottom:0;height:3px;background:linear-gradient(90deg,#8d96a8,#f4f6fa,#8d96a8)}
.head img{height:30mm;position:relative;z-index:1;filter:brightness(0) invert(1)}
.ttl{position:relative;z-index:1}.ttl h1{font-size:30px}.ttl small{display:block;font:600 13px 'Cormorant Garamond',serif;letter-spacing:.35em;color:var(--sil)}
.due{margin-top:8px;background:#ffffff1c;border:1px solid #ffffff44;border-radius:10px;padding:6px 14px;display:inline-block;text-align:center}
.due span{display:block;font-size:12px;color:var(--sil)}.due b{font:700 30px 'Cormorant Garamond',serif;direction:ltr;display:block}
.body{padding:7mm 12mm;display:flex;flex-direction:column;gap:5mm;position:relative;flex:1}.body>*{position:relative;z-index:1}
.wm{position:absolute!important;z-index:0!important;left:50%;top:50%;width:58%;transform:translate(-50%,-50%);opacity:.055;pointer-events:none;filter:brightness(0) saturate(100%) invert(14%) sepia(60%) saturate(3000%) hue-rotate(215deg)}
.f{border:2px solid #2b6cff;border-radius:10px;background:linear-gradient(#fbfdff,#e9f0ff);padding:7px 11px;box-shadow:0 0 0 1px #7aa8ff66,0 3px 12px #2f6bff3d}
.f label{display:block;color:var(--mute);font-size:13px}.f div{font-weight:500;font-size:16px;min-height:1.4em;overflow-wrap:anywhere}
.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm}
.party{display:grid;grid-template-columns:1fr 1fr;gap:6mm;align-items:start}.party .f{margin-bottom:2mm}
h3{font-size:16.5px;color:var(--b2);border-inline-start:4px solid var(--b3);padding-inline-start:7px;padding-bottom:3px;margin-bottom:2mm;border-bottom:1px solid var(--sil)}
.ltr{direction:ltr;text-align:right}
table{width:100%;border-collapse:collapse}th{background:linear-gradient(90deg,var(--b1),var(--b2));color:#fff;font-weight:500;padding:10px 6px;font-size:15.5px;border-bottom:2px solid var(--sil)}
td{border-bottom:1px solid var(--line);padding:9px 6px;text-align:center}td.d{text-align:start}td.t{font-weight:700;white-space:nowrap}tbody tr:nth-child(even){background:var(--soft)}
.bot{display:grid;grid-template-columns:1.1fr 1fr;gap:8mm;align-items:start}
.pms{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:2mm}.pm{font-weight:700;border:1.5px solid var(--line);border-radius:99px;padding:5px 14px;color:var(--mute)}.pm.on{border-color:var(--b2);color:var(--b2);background:#e8efff}
.note{font-size:14px;color:var(--mute);line-height:1.8;margin-top:3mm}
.tot>div{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--line)}.tot b{direction:ltr;unicode-bidi:isolate}
.tot .g{background:linear-gradient(90deg,var(--b1),var(--b2));color:#fff;border-radius:8px;padding:9px 12px;margin:5px 0;font-weight:700;font-size:19px;border:0;box-shadow:0 8px 20px #0d3b9e55}
.chip{display:inline-block;padding:2px 12px;border-radius:99px;font-weight:700;font-size:14px;background:#fde8e8;color:#b42318}.chip.ok{background:#dcf5e5;color:#157f3c}.chip.x{background:#eceff4;color:#4a5468}
.stamp{position:absolute;top:46%;left:50%;transform:translate(-50%,-50%) rotate(-18deg);font-size:80px;font-weight:700;color:rgba(180,35,24,.16);border:8px solid rgba(180,35,24,.16);padding:4px 30px;border-radius:14px;z-index:2!important;pointer-events:none}
.foot{background:linear-gradient(90deg,var(--b1),var(--b2),var(--b1));color:#fff;text-align:center;padding:12px 10px 10px;position:relative}
.foot::before{content:"";position:absolute;inset-inline:0;top:0;height:2px;background:linear-gradient(90deg,#8d96a8,#f4f6fa,#8d96a8)}
.fb{font:700 21px 'Cormorant Garamond',serif;letter-spacing:.35em}.fr{display:flex;justify-content:center;gap:30px;flex-wrap:wrap;margin:7px 0 3px}
.fi{direction:ltr;display:inline-flex;align-items:center;gap:8px;font-size:16px}.fi svg{width:21px;height:21px}.ft{font-size:13px;color:var(--sil)}
@media print{body{background:#fff}.bar{display:none}.page{margin:0;box-shadow:none;border:0;width:210mm;min-height:0;height:296mm}@page{size:A4;margin:0}}
.bar button.alt{background:#fff;color:var(--b2);border:1.5px solid var(--b2)}
</style></head><body>
<div class="bar"><button id="img">حفظ الفاتورة كصورة</button><button class="alt" onclick="print()">طباعة / PDF</button></div>
<div class="page">
<div class="head"><img src="${LOGO}" alt="Silverin Perfumes"><div class="ttl"><h1>${esc(ttl)}</h1><small>${esc(ttlEn)}</small>
 <div class="due"><span>المتبقي للدفع · Balance Due</span><b>${money(bal)} AED</b></div></div></div>
<div class="body">
<img class="wm" src="${LOGO}" alt="">
${void_ ? `<div class="stamp">${esc(ST[inv.status][0])}</div>` : ""}
<div class="meta">
 <div class="f"><label>رقم الفاتورة · No.</label><div class="ltr">${esc(inv.invoice_no)}</div></div>
 <div class="f"><label>التاريخ · Date</label><div class="ltr">${esc(date)}</div></div>
 <div class="f"><label>الاستحقاق · Due</label><div>${esc(DUE[s.payment] || "عند الاستلام")}</div></div>
 <div class="f"><label>حالة الدفع · Status</label><div>${chip}</div></div>
</div>
<div class="party">
 <section><h3>من · From</h3>
  <div class="f"><label>اسم البراند · Brand</label><div>${esc(C.brand.ar)} – ${esc(C.brand.en)}</div></div>
  <div class="f"><label>اسم السجل التجاري · Registered Name</label><div>${esc(C.legalName.ar)}<br><span dir="ltr">${esc(C.legalName.en)}</span></div></div>
  <div class="f"><label>العنوان</label><div dir="ltr" class="ltr">Dubai, United Arab Emirates</div></div>
  <div class="f"><label>رقم الرخصة · License No</label><div class="ltr">${esc(C.license)}</div></div>
 </section>
 <section><h3>إلى · Bill To</h3>
  <div class="f"><label>اسم العميل · Customer</label><div>${esc(s.name)}</div></div>
  <div class="f"><label>الهاتف · Phone</label><div class="ltr">+${esc(s.phone)}</div></div>
  <div class="f"><label>العنوان · Address</label><div>${esc(s.emirate)} — ${esc(s.address)}</div></div>
  ${note ? `<div class="f"><label>ملاحظات التوصيل · Delivery Notes</label><div>${esc(note)}</div></div>` : ""}
  ${(s.kind || "web") === "web" ? `<div class="f"><label>رقم الطلب · Order No.</label><div class="ltr">${esc(s.order_no)}</div></div>` : ""}
 </section>
</div>
<table><thead><tr><th>#</th><th>الوصف · Description</th><th>الكمية</th><th>السعر AED</th><th>الإجمالي</th></tr></thead><tbody>
${lines.map((l, i) => `<tr><td>${i + 1}</td><td class="d">${l.r ? "<b>↩ مرتجع من العميل:</b> " : ""}${esc(l.d)}</td><td>${esc(l.q)}</td><td>${l.r ? "—" : money(l.u)}</td><td class="t">${l.r ? "—" : money(l.t)}</td></tr>`).join("")}
</tbody></table>
<div class="bot">
 <div><h3>طريقة الدفع · Payment</h3><div class="pms">${pms.map(([k, v]) => `<span class="pm${s.payment === k ? " on" : ""}">${s.payment === k ? "● " : "○ "}${v}</span>`).join("")}</div>
  ${inv.pay_ref ? `<div class="f" style="margin-bottom:2mm"><label>رابط / مرجع الدفع</label><div class="ltr" dir="ltr">${/^https:\/\//.test(inv.pay_ref) ? `<a href="${esc(inv.pay_ref)}" style="color:inherit">${esc(inv.pay_ref)}</a>` : esc(inv.pay_ref)}</div></div>` : ""}
  <div>الدفع بالدرهم الإماراتي</div>
  <div class="note">بلد المنشأ: ${esc(C.origin.ar)} • تاريخ الإنتاج والصلاحية على العبوة.<br>الاسترجاع والاستبدال حسب سياسة المتجر على الموقع.${s.gift ? "<br>🎁 الطلب هدية." : ""}</div></div>
 <div class="tot">
  <div><span>المجموع الفرعي</span><b>${money(s.subtotal)}</b></div>
  ${discTot ? `<div><span>الخصم${(pr.lines || []).length === 1 ? ` <small>(${esc(pr.lines[0].t)})</small>` : ""}</span><b>− ${money(discTot)}</b></div>` : `<div><span>الخصم</span><b>0.00</b></div>`}
  ${Number(pr.pts_val) > 0 ? `<div><span>نقاط الولاء (${esc(pr.pts)})</span><b>− ${money(pr.pts_val)}</b></div>` : ""}
  <div><span>مبلغ التوصيل · Delivery</span><b>${Number(s.shipping) ? money(s.shipping) : "مجاني"}</b></div>
  <div class="g"><span>الإجمالي · Total</span><b>AED ${money(total)}</b></div>
  <div><span>المدفوع · Paid</span><b>${money(paid)}</b></div>
  <div><span>المتبقي · Balance</span><b>AED ${money(bal)}</b></div>
 </div>
</div>
</div>
<div class="foot"><div class="fb">SILVERIN PERFUMES</div><div class="fr"><span class="fi">${WA}+${esc(CONFIG.WHATSAPP.replace(/^971/, "971 "))}</span><span class="fi">${IG}@${esc(C.instagram)}</span></div><div class="ft">شكراً لثقتكم</div></div>
</div><script src="/i-assets/h2i.js"></script>
<script>
(function(){var pg=document.querySelector(".page"),W=794;
function fit(){var z=Math.min(1,(document.documentElement.clientWidth-12)/W);pg.style.zoom=z<1?z:"";}
fit();addEventListener("resize",fit);
var b=document.getElementById("img");b.onclick=async function(){
 if(!window.htmlToImage){print();return;}
 var t=b.textContent;b.disabled=true;b.textContent="جاري التجهيز…";pg.style.zoom="";
 try{await document.fonts.ready;var o={pixelRatio:2,backgroundColor:"#ffffff",cacheBust:true,width:pg.offsetWidth,height:pg.offsetHeight,style:{margin:"0",boxShadow:"none",border:"0",zoom:"1"}};var bl;
  try{bl=await htmlToImage.toBlob(pg,o);}catch(e){o.skipFonts=true;bl=await htmlToImage.toBlob(pg,o);}
  var nm=(document.title.split(" ")[1]||"invoice")+".png",f=new File([bl],nm,{type:"image/png"});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:nm});}catch(e){}}
  else{var a=document.createElement("a");a.href=URL.createObjectURL(bl);a.download=nm;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1500);}
 }catch(e){alert("تعذّر حفظ الصورة، جرّب زر الطباعة / PDF");}
 fit();b.disabled=false;b.textContent=t;};
})();
</script></body></html>`;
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
    html: wrap("📦 تنبيه مخزون", `الصنف <b dir="ltr">${esc(p.sku)}</b> وصل ${p.available <= 0 ? "<b style='color:#b00'>صفر — نفد</b>" : `إلى <b>${p.available}</b>`} (حد التنبيه ${p.threshold}).<br><br>المنتج <b>لسه يُباع على الموقع</b> وما يوقف تلقائياً. لو خلص فعلاً، بلّغ عشان يتوقف.`) };
  if (n.kind === "cart") {
    const msg = p.lang === "en" ? `Hi ${p.name || ""}, this is Silverin Perfumes. We noticed you didn't finish your order — can we help with anything?`
      : `مرحبا ${p.name || ""}، معك سيلفرين للعطور 🌿 لاحظنا إن طلبك ما اكتمل، تحب نساعدك في شي؟`;
    return { subject: `سلة متروكة — ${p.name || ""} — ${money(p.total)} درهم`,
      html: wrap("🛒 سلة متروكة", `<b>${esc(p.name)}</b> — +<span dir="ltr">${esc(p.phone)}</span> • ${esc(p.emirate)}<br><br>${itemsTxt(p.items)}<br><br><b>القيمة: ${money(p.total)} درهم</b><br><br>
<a href="${wa(p.phone, msg)}" style="background:#25d366;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none">تواصل معه على واتساب</a><br><span style="color:#777;font-size:12px">الرسالة ما تنبعت تلقائياً — أنت تقرر ترسلها أو تعدلها.</span>`) };
  }
  if (p.msg) return { subject: p.title || "إشعار من سيلفرين", html: wrap(esc(p.title || "إشعار"), esc(p.msg).replace(/\n/g, "<br>")) };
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
