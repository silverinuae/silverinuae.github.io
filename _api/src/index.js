/* خادم طلبات سيلفرين (Cloudflare Worker)
   - يستقبل الطلب من الموقع، يتحقق من كل حقل، ويعيد حساب السعر من جهة الخادم بنفس محرك الموقع المعتمد
   - ما يثق بأي سعر أو خصم جاي من المتصفح
   - يسجّل الطلب في Supabase عبر دالة create_order (مفتاح الخادم محفوظ كسر في Cloudflare، ما يوصل للمتصفح أبداً)
   - إرسال نفس الطلب مرتين (نفس idempotency_key) يرجّع نفس رقم الطلب */
import { price, P, B } from "./shared/pricing.js";
import { CONFIG, CODES, EMIRATES } from "./shared/data.js";

const ORIGINS = ["https://silverinperfumes.com", "https://www.silverinperfumes.com", "https://silverinuae.github.io"];
const LIMIT = { n: 8, ms: 10 * 60 * 1000 };          // 8 طلبات لكل IP كل 10 دقائق (حماية من الإغراق)
const hits = new Map();

const cors = origin => ({
  "Access-Control-Allow-Origin": ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || "") ? origin : ORIGINS[0],
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});
const json = (body, status, origin) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...cors(origin) }
});
const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";

export function normPhone(s) {
  let d = String(s || "").replace(/[\s\-()]/g, "").replace(/^\+/, "").replace(/^00/, "");
  if (/^05\d{8}$/.test(d)) d = "971" + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = "971" + d;
  return /^9715\d{8}$/.test(d) ? d : null;
}

/* التحقق من الطلب — يرجّع {error} أو {order} جاهز للحفظ */
export function validate(body) {
  if (!body || typeof body !== "object") return { error: "bad_body" };
  if (body.website) return { error: "spam" };                       // حقل فخ مخفي للروبوتات
  const key = str(body.idempotency_key, 80);
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(key)) return { error: "bad_key" };
  const name = str(body.name, 80), address = str(body.address, 300), lang = body.lang === "en" ? "en" : "ar";
  if (name.length < 2) return { error: "bad_name" };
  const phone = normPhone(body.phone); if (!phone) return { error: "bad_phone" };
  const em = EMIRATES.find(e => e.ar === body.emirate || e.en === body.emirate); if (!em) return { error: "bad_emirate" };
  if (address.length < 3) return { error: "bad_address" };
  const pay = CONFIG.PAYMENTS.find(p => p.on && p.id === body.payment); if (!pay) return { error: "bad_payment" };
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) return { error: "bad_items" };
  const items = [];
  for (const it of body.items) {
    const qty = Number(it?.qty), bundle = !!it?.bundle, id = str(it?.id, 40), opt = str(it?.opt, 40);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return { error: "bad_qty" };
    const o = bundle ? B(id) : P(id); if (!o) return { error: "unknown_item:" + id };
    if (!bundle && o.variants && !o.variants.includes(opt)) return { error: "bad_option:" + id };
    if (!bundle && o.sizes && !o.sizes.some(z => z.k === opt)) return { error: "bad_option:" + id };
    if ((bundle || (!o.variants && !o.sizes)) && opt) return { error: "bad_option:" + id };
    items.push({ id, opt, qty, bundle });
  }
  const code = str(body.code, 30).toUpperCase();
  const r = price(items, CODES[code] ? code : "", lang);           // السعر يتحسب هنا من جديد
  const gift = body.gift && body.gift.on ? {
    on: true, occ: str(body.gift.occ, 30), msg: str(body.gift.msg, 400), hide: !!body.gift.hide,
    direct: !!body.gift.direct, rn: str(body.gift.rn, 80), rp: body.gift.direct ? normPhone(body.gift.rp) : null
  } : null;
  if (gift?.direct && (!gift.rn || !gift.rp)) return { error: "bad_recipient" };
  const utm = {}; if (body.utm && typeof body.utm === "object")
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "ttclid"]) if (body.utm[k]) utm[k] = str(body.utm[k], 200);
  return { order: {
    idempotency_key: key, name, phone, emirate: em.ar, address, payment: pay.id, items, lang,
    code: r.applied === "code" ? code : "", consent: body.consent === true, gift, utm, note: str(body.note, 500), source: "website",
    pricing: { sub: r.sub, disc: r.disc, ship: r.ship, total: r.total, lines: r.lines, applied: r.applied, freeShip: r.freeShip }
  } };
}

function limited(ip, now = Date.now()) {
  const a = (hits.get(ip) || []).filter(t => now - t < LIMIT.ms);
  if (a.length >= LIMIT.n) { hits.set(ip, a); return true; }
  a.push(now); hits.set(ip, a);
  if (hits.size > 5000) hits.clear();
  return false;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get("Origin") || "";
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (url.pathname === "/api/health") {
      // فحص عميق اختياري: هل مفتاح الخادم يوصل لـ Supabase؟ (بدون قراءة أو كتابة أي بيانات)
      let db = "skipped";
      if (url.searchParams.get("deep") === "1") {
        try { const r = await fetch(env.SUPABASE_URL + "/rest/v1/", { headers: { apikey: env.SUPABASE_SECRET_KEY || "" } }); db = r.ok ? "ok" : "auth_failed_" + r.status; }
        catch { db = "unreachable"; }
      }
      return json({ ok: db === "ok" || db === "skipped", service: "silverin-api", db }, 200, origin);
    }
    if (url.pathname !== "/api/orders" || req.method !== "POST") return json({ ok: false, error: "not_found" }, 404, origin);
    if (origin && !ORIGINS.includes(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return json({ ok: false, error: "origin" }, 403, origin);
    const len = Number(req.headers.get("Content-Length") || 0); if (len > 20000) return json({ ok: false, error: "too_large" }, 413, origin);
    if (limited(req.headers.get("CF-Connecting-IP") || "?")) return json({ ok: false, error: "rate_limited" }, 429, origin);
    let body; try { body = JSON.parse((await req.text()).slice(0, 20000)); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
    const v = validate(body);
    if (v.error) return json({ ok: false, error: v.error }, v.error === "spam" ? 200 : 400, origin);
    if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, error: "not_configured" }, 503, origin);
    let res;
    try {
      res = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/create_order", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: env.SUPABASE_SECRET_KEY },
        body: JSON.stringify({ p: v.order })
      });
    } catch { return json({ ok: false, error: "db_unreachable" }, 502, origin); }
    const out = await res.json().catch(() => null);
    if (!res.ok) {
      const m = String(out?.message || "");
      if (m.startsWith("out_of_stock:")) return json({ ok: false, error: "out_of_stock", sku: m.split(":")[1] }, 409, origin);
      console.log("create_order failed", res.status, m.slice(0, 200));
      return json({ ok: false, error: "db_error" }, 502, origin);
    }
    return json({ ok: true, order_no: out.order_no, total: out.total, duplicate: out.duplicate, pricing: v.order.pricing }, 200, origin);
  }
};
