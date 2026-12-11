/* خادم طلبات سيلفرين (Cloudflare Worker)
   - يستقبل الطلب من الموقع، يتحقق من كل حقل، ويعيد حساب السعر من جهة الخادم بنفس محرك الموقع المعتمد
   - ما يثق بأي سعر أو خصم جاي من المتصفح
   - يسجّل الطلب في Supabase عبر دالة create_order (مفتاح الخادم محفوظ كسر في Cloudflare، ما يوصل للمتصفح أبداً)
   - إرسال نفس الطلب مرتين (نفس idempotency_key) يرجّع نفس رقم الطلب */
import { price, P, B } from "./shared/pricing.js";
import { CONFIG, CODES, EMIRATES } from "./shared/data.js";
import { H2I } from "./h2i.js";
import { invoiceLines, invoiceHTML, processNotifications, redeemable } from "./extras.js";
import { deriveChannel, cleanAttribution, cleanTracking, cleanEvents, forwardBrowserEvents, processConversions, catalogRows, catalogCSV } from "./ads.js";

const ORIGINS = ["https://silverinperfumes.com", "https://www.silverinperfumes.com", "https://silverinuae.github.io"];
const LIMIT = { n: 8, ms: 10 * 60 * 1000 };          // 8 طلبات لكل IP كل 10 دقائق (حماية من الإغراق)
const hits = new Map();

const cors = origin => ({
  "Access-Control-Allow-Origin": ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || "") ? origin : ORIGINS[0],
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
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
export function validate(body, req) {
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
  // تنظيف الكود: أرقام عربية → إنجليزية، وحذف المسافات والرموز المخفية اللي تنسخ مع الكود من واتساب
  const code = (typeof body.code === "string" ? body.code : "").replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 1632).replace(/[\u06F0-\u06F9]/g, c => c.charCodeAt(0) - 1776).replace(/[^A-Za-z0-9]/g, "").slice(0, 30).toUpperCase();
  const r = price(items, CODES[code] ? code : "", lang);           // السعر يتحسب هنا من جديد
  const gift = body.gift && body.gift.on ? {
    on: true, occ: str(body.gift.occ, 30), msg: str(body.gift.msg, 400), hide: !!body.gift.hide,
    direct: !!body.gift.direct, rn: str(body.gift.rn, 80), rp: body.gift.direct ? normPhone(body.gift.rp) : null
  } : null;
  if (gift?.direct && (!gift.rn || !gift.rp)) return { error: "bad_recipient" };
  const utm = {}; if (body.utm && typeof body.utm === "object")
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "ttclid"]) if (body.utm[k]) utm[k] = str(body.utm[k], 200);
  const attribution = cleanAttribution(body.attribution);
  const ua = req ? req.headers.get("User-Agent") || "" : "";
  const src = deriveChannel(attribution, ua);
  const loyalty_no = body.loyalty && body.loyalty.use ? str(body.loyalty.order_no, 20).toUpperCase() : "";
  return { order: {
    attribution, tracking: req ? cleanTracking(body.tracking, req) : { consent: false }, channel: src.channel, campaign: src.campaign,
    idempotency_key: key, name, phone, emirate: em.ar, address, payment: pay.id, items, lang,
    code: r.applied === "code" ? code : "", consent: body.consent === true, gift, utm, note: str(body.note, 500), source: "website",
    pricing: { sub: r.sub, disc: r.disc, ship: r.ship, total: r.total, lines: r.lines, applied: r.applied, freeShip: r.freeShip, inv: invoiceLines(items, "ar"), pts: 0, pts_val: 0 },
    loyalty_no
  } };
}


/* السلة (للسلات المتروكة): نفس تحقق الطلب للمنتجات + الإجمالي من الخادم */
export function validateCart(b) {
  if (!b || typeof b !== "object" || b.website) return { error: "bad_body" };
  const cart_key = str(b.cart_key, 80); if (!/^[A-Za-z0-9_-]{16,80}$/.test(cart_key)) return { error: "bad_key" };
  const phone = normPhone(b.phone); if (!phone) return { error: "bad_phone" };
  const name = str(b.name, 80); if (name.length < 2) return { error: "bad_name" };
  const em = EMIRATES.find(e => e.ar === b.emirate || e.en === b.emirate);
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) return { error: "bad_items" };
  const items = [];
  for (const it of b.items) {
    const qty = Number(it?.qty), bundle = !!it?.bundle, id = str(it?.id, 40), opt = str(it?.opt, 40);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return { error: "bad_qty" };
    const o = bundle ? B(id) : P(id); if (!o) return { error: "unknown_item" };
    if (!bundle && o.variants && !o.variants.includes(opt)) return { error: "bad_option" };
    if (!bundle && o.sizes && !o.sizes.some(z => z.k === opt)) return { error: "bad_option" };
    items.push({ id, opt: (bundle || (!o.variants && !o.sizes)) ? "" : opt, qty, bundle });
  }
  return { cart: { cart_key, phone, name, emirate: em ? em.ar : null, lang: b.lang === "en" ? "en" : "ar", items, total: price(items, "", "ar").total } };
}

/* ===== إدارة حسابات الموظفين (تحتاج مفتاح الخادم، فتتم هنا مو في المتصفح) =====
   كل طلب لازم يحمل جلسة موظف بتحقق ثنائي وعنده staff.manage — والقاعدة تتحقق مرة ثانية بنفسها */
const sb = (env, path, init = {}, userJwt = null) => fetch(env.SUPABASE_URL + path, {
  ...init,
  headers: { "Content-Type": "application/json", apikey: userJwt ? env.SUPABASE_PUBLISHABLE_KEY : env.SUPABASE_SECRET_KEY,
    ...(userJwt ? { Authorization: "Bearer " + userJwt } : {}), ...(init.headers || {}) }
});
export function tempPassword() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", a = new Uint8Array(14); crypto.getRandomValues(a);
  let s = ""; a.forEach(x => s += A[x % A.length]); return s.slice(0, 5) + "-" + s.slice(5, 10) + "-" + s.slice(10);
}
async function caller(req, env) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return { error: "no_session", status: 401 };
  const r = await sb(env, "/rest/v1/rpc/my_access", { method: "POST", body: "{}" }, jwt);
  if (!r.ok) return { error: "bad_session", status: 401 };
  const a = await r.json();
  if (!a?.staff || !a.mfa) return { error: "mfa_required", status: 403 };
  if (!a.perms.includes("staff.manage")) return { error: "forbidden", status: 403 };
  return { jwt, access: a };
}
async function adminStaff(req, env, origin, url) {
  if (!env.SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SECRET_KEY) return json({ ok: false, error: "not_configured" }, 503, origin);
  const c = await caller(req, env); if (c.error) return json({ ok: false, error: c.error }, c.status, origin);
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
  if (url.pathname === "/api/admin/staff/create") {
    const email = str(b.email, 120).toLowerCase(), name = str(b.name, 80), role = str(b.role, 30);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "bad_email" }, 400, origin);
    if (name.length < 2) return json({ ok: false, error: "bad_name" }, 400, origin);
    if (role === "owner" && c.access.role !== "owner") return json({ ok: false, error: "only_owner_can_grant_owner" }, 403, origin);
    const pw = tempPassword();
    const cr = await sb(env, "/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { name, must_change_password: true } }) });
    const u = await cr.json().catch(() => null);
    if (!cr.ok) return json({ ok: false, error: /already|exists|registered/i.test(JSON.stringify(u)) ? "email_exists" : "auth_error" }, 409, origin);
    // ربط الحساب بالدور — بجلسة المدير نفسه عشان القاعدة تتحقق من صلاحيته وتسجّل اسمه في السجل
    const up = await sb(env, "/rest/v1/rpc/upsert_staff", { method: "POST", body: JSON.stringify({
      p_id: u.id, p_name: name, p_email: email, p_role: role, p_active: true,
      p_extra: Array.isArray(b.extra) ? b.extra.map(x => str(x, 40)) : [], p_denied: Array.isArray(b.denied) ? b.denied.map(x => str(x, 40)) : [] }) }, c.jwt);
    if (!up.ok) {
      await sb(env, "/auth/v1/admin/users/" + u.id, { method: "DELETE" });       // تراجع: ما نخلي حساب دخول بدون دور
      const e = await up.json().catch(() => ({}));
      return json({ ok: false, error: String(e.message || "staff_error").slice(0, 80) }, 400, origin);
    }
    return json({ ok: true, id: u.id, temp_password: pw }, 200, origin);
  }
  if (url.pathname === "/api/admin/staff/reset") {
    const id = str(b.id, 40);
    if (!/^[0-9a-f-]{36}$/.test(id)) return json({ ok: false, error: "bad_id" }, 400, origin);
    // نتأكد إن الهدف موظف، وإن غير المالك ما يلمس حساب المالك
    const t = await sb(env, "/rest/v1/staff?select=id,role_id&id=eq." + id, {}, c.jwt); const rows = await t.json().catch(() => []);
    if (!rows.length) return json({ ok: false, error: "not_staff" }, 404, origin);
    if (rows[0].role_id === "owner" && c.access.role !== "owner") return json({ ok: false, error: "only_owner_can_edit_owner" }, 403, origin);
    const out = { ok: true };
    if (b.password) {
      const pw = tempPassword();
      const r = await sb(env, "/auth/v1/admin/users/" + id, { method: "PUT", body: JSON.stringify({ password: pw, user_metadata: { must_change_password: true } }) });
      if (!r.ok) return json({ ok: false, error: "auth_error" }, 502, origin);
      out.temp_password = pw;
    }
    if (b.mfa) {
      const f = await sb(env, "/auth/v1/admin/users/" + id + "/factors"); const fs = await f.json().catch(() => []);
      for (const x of (Array.isArray(fs) ? fs : fs.factors || [])) await sb(env, "/auth/v1/admin/users/" + id + "/factors/" + x.id, { method: "DELETE" });
      out.mfa_reset = true;
    }
    // نسجل العملية في سجل النشاط بجلسة المدير
    await sb(env, "/rest/v1/rpc/log_staff_reset", { method: "POST", body: JSON.stringify({ p_id: id, p_password: !!b.password, p_mfa: !!b.mfa }) }, c.jwt);
    return json(out, 200, origin);
  }
  return json({ ok: false, error: "not_found" }, 404, origin);
}

/* ===== استدعاء دوال القاعدة بمفتاح الخادم ===== */
export async function rpc(env, fn, args) {
  const r = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: env.SUPABASE_SECRET_KEY }, body: JSON.stringify(args || {}) });
  if (!r.ok) throw new Error(fn + " " + r.status + " " + (await r.text()).slice(0, 200));
  const t = await r.text(); return t ? JSON.parse(t) : null;
}

/* ===== نسخة الخادم من أحداث المتصفح + عدّاد مسار الزوار ===== */
const FUNNEL = new Set(["page_view", "view_item", "add_to_cart", "begin_checkout", "order_attempt"]);
async function trackHandler(req, env, ctx, origin) {
  if (origin && !ORIGINS.includes(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return json({ ok: false, error: "origin" }, 403, origin);
  if (limited("trk:" + (req.headers.get("CF-Connecting-IP") || "?"), Date.now(), 120)) return json({ ok: false, error: "rate_limited" }, 429, origin);
  let body; try { body = JSON.parse((await req.text()).slice(0, 30000)); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
  const events = cleanEvents(body.events), c = body.ctx || {};
  if (!events.length || c.consent !== true) return json({ ok: true, accepted: 0 }, 200, origin);   // بدون موافقة: لا شيء يُرسل أو يُحسب
  const src = deriveChannel(cleanAttribution(c.attr), req.headers.get("User-Agent") || "");
  const counts = {}; events.forEach(e => { if (FUNNEL.has(e.name)) counts[e.name] = (counts[e.name] || 0) + 1; });
  const funnel = Object.entries(counts).map(([event, n]) => ({ channel: src.channel, campaign: src.campaign, event, n }));
  const work = Promise.all([
    funnel.length && env.SUPABASE_SECRET_KEY ? rpc(env, "bump_funnel", { p: funnel }).catch(() => null) : null,
    forwardBrowserEvents(events, c, req, env).catch(() => null)
  ]);
  if (ctx && ctx.waitUntil) ctx.waitUntil(work); else await work;
  return json({ ok: true, accepted: events.length }, 200, origin);
}

/* ===== الكتالوجات الإعلانية (نفس بيانات الموقع + المخزون الحي) ===== */
async function feedHandler(req, env, ctx, url) {
  const platform = url.pathname.match(/feeds\/(\w+)\.csv/)[1], lang = url.searchParams.get("lang") === "en" ? "en" : "ar";
  const cache = typeof caches !== "undefined" ? caches.default : null, key = new Request(url.toString());
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }
  let stock = {};
  try { const r = await fetch(env.SUPABASE_URL + "/rest/v1/stock_items?select=sku,on_hand,reserved,track", { headers: { apikey: env.SUPABASE_SECRET_KEY } });
    if (r.ok) (await r.json()).forEach(x => { stock[x.sku] = x; }); } catch (e) {}
  const base = env.SITE_BASE || (CONFIG.SITE + "/");
  const res = new Response(catalogCSV(platform, catalogRows(lang, base, stock)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "public, max-age=900", "X-Content-Type-Options": "nosniff" } });
  if (cache && ctx && ctx.waitUntil) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

/* ===== الشكاوى وطلبات الاسترجاع/الاستبدال ===== */
const okOrigin = o => !o || ORIGINS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
async function sha(s) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join(""); }
export function validateTicket(b) {
  if (!b || typeof b !== "object") return { error: "bad_json" };
  if (str(b.website, 100)) return { error: "spam" };                       // حقل مخفي: البوتات بس تعبيه
  const kind = ["complaint", "return", "exchange", "inquiry"].includes(b.kind) ? b.kind : null; if (!kind) return { error: "bad_kind" };
  const name = str(b.name, 80); if (name.length < 2) return { error: "bad_name" };
  const phone = normPhone(b.phone); if (!phone) return { error: "bad_phone" };
  const email = str(b.email, 120); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "bad_email" };
  const order_no = str(b.order_no, 20).toUpperCase(); if (order_no && !/^SLV-\d{6}-[A-Z0-9]{4}$/.test(order_no)) return { error: "bad_order_no" };
  const message = str(b.message, 2000); if (message.length < 10) return { error: "bad_message" };
  if ((kind === "return" || kind === "exchange") && !order_no) return { error: "order_required" };
  return { ticket: { kind, name, phone, email, order_no, message, lang: b.lang === "en" ? "en" : "ar" } };
}
async function ticketHandler(req, env, origin, url) {
  if (!okOrigin(origin)) return json({ ok: false, error: "origin" }, 403, origin);
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  if (limited("tk:" + ip, Date.now(), 10)) return json({ ok: false, error: "rate_limited" }, 429, origin);
  let body; try { body = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, error: "not_configured" }, 503, origin);
  try {
    if (url.pathname === "/api/orders/status") {
      const phone = normPhone(body.phone), no = str(body.order_no, 20).toUpperCase();
      if (!phone || !/^SLV-\d{6}-[A-Z0-9]{4}$/.test(no)) return json({ ok: false, error: "not_found" }, 200, origin);
      return json(await rpc(env, "order_public_status", { p_no: no, p_phone: phone }), 200, origin);
    }
    if (url.pathname === "/api/tickets/status") {
      const phone = normPhone(body.phone), ref = str(body.ref, 24);
      if (!phone || !ref) return json({ ok: false, error: "not_found" }, 200, origin);
      return json(await rpc(env, "ticket_status", { p_ref: ref, p_phone: phone }), 200, origin);
    }
    const v = validateTicket(body);
    if (v.error) return json({ ok: v.error === "spam", error: v.error === "spam" ? undefined : v.error }, v.error === "spam" ? 200 : 400, origin);
    const out = await rpc(env, "create_ticket", { p: { ...v.ticket, ip_hash: await sha(ip + "|slv") } });
    return json({ ok: true, ref: out.ref }, 200, origin);
  } catch (e) {
    if (String(e).includes("rate_limited")) return json({ ok: false, error: "rate_limited" }, 429, origin);
    console.log("ticket failed", String(e).slice(0, 200)); return json({ ok: false, error: "db_error" }, 502, origin);
  }
}

/* ===== السلة + رصيد النقاط + الفاتورة ===== */
async function cartHandler(req, env, origin) {
  if (!okOrigin(origin)) return json({ ok: false, error: "origin" }, 403, origin);
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  if (limited("cart:" + ip, Date.now(), 30)) return json({ ok: false, error: "rate_limited" }, 429, origin);
  let body; try { body = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
  const v = validateCart(body); if (v.error) return json({ ok: false, error: v.error }, 400, origin);
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, error: "not_configured" }, 503, origin);
  try { await rpc(env, "save_cart", { p: { ...v.cart, ip_hash: await sha(ip + "|slv") } }); return json({ ok: true }, 200, origin); }
  catch (e) { return json({ ok: false, error: String(e).includes("rate_limited") ? "rate_limited" : "db_error" }, String(e).includes("rate_limited") ? 429 : 502, origin); }
}
async function loyaltyHandler(req, env, origin) {
  if (!okOrigin(origin)) return json({ ok: false, error: "origin" }, 403, origin);
  if (limited("loy:" + (req.headers.get("CF-Connecting-IP") || "?"), Date.now(), 10)) return json({ ok: false, error: "rate_limited" }, 429, origin);
  let body; try { body = JSON.parse((await req.text()).slice(0, 2000)); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
  const phone = normPhone(body.phone), no = str(body.order_no, 20).toUpperCase();
  if (!phone || !/^SLV-\d{6}-[A-Z0-9]{4}$/.test(no)) return json({ ok: false, error: "not_found" }, 200, origin);
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, error: "not_configured" }, 503, origin);
  try { return json(await rpc(env, "loyalty_check", { p_phone: phone, p_order_no: no }), 200, origin); }
  catch { return json({ ok: false, error: "db_error" }, 502, origin); }
}
async function invoiceHandler(env, token, origin = "") {
  // صفحة الفاتورة على الموقع (silverinperfumes.com/i/?t=…) تجيب نفس الصفحة من هنا، فنسمح لأصول الموقع فقط
  const h = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", ...(ORIGINS.includes(origin) ? cors(origin) : {}) };
  if (!/^[A-Za-z0-9]{20,40}$/.test(token)) return new Response("Not found", { status: 404, headers: h });
  let inv; try { inv = await rpc(env, "invoice_by_token", { p_token: token }); } catch { return new Response("Error", { status: 502, headers: h }); }
  if (!inv || !inv.ok) return new Response("Not found", { status: 404, headers: h });
  return new Response(invoiceHTML(inv), { status: 200, headers: h });
}

function limited(ip, now = Date.now(), max = LIMIT.n) {
  const a = (hits.get(ip) || []).filter(t => now - t < LIMIT.ms);
  if (a.length >= max) { hits.set(ip, a); return true; }
  a.push(now); hits.set(ip, a);
  if (hits.size > 5000) hits.clear();
  return false;
}

export default {
  async scheduled(event, env, ctx) {
    const call = (fn, args) => rpc(env, fn, args);
    ctx.waitUntil(processConversions(env, call).catch(e => console.log("conversions", String(e))));
    ctx.waitUntil(processNotifications(env, call, fetch, new Date(event.scheduledTime || Date.now())).catch(e => console.log("notify", String(e))));
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get("Origin") || "";
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (url.pathname === "/api/health") {
      // فحص عميق اختياري: هل مفتاح الخادم يوصل لـ Supabase؟ (بدون قراءة أو كتابة أي بيانات)
      let db = "skipped";
      if (url.searchParams.get("deep") === "1") {
        try { const r = await fetch(env.SUPABASE_URL + "/rest/v1/", { headers: { apikey: env.SUPABASE_SECRET_KEY || "" } }); db = r.ok ? "ok" : "auth_failed_" + r.status; }
        catch { db = "unreachable"; }
      }
      return json({ ok: db === "ok" || db === "skipped", service: "silverin-api", db, email: env.RESEND_API_KEY ? "configured" : "not_configured" }, 200, origin);
    }
    if (url.pathname === "/api/track" && req.method === "POST") return trackHandler(req, env, ctx, origin);
    if (/^\/feeds\/(meta|snap|tiktok)\.csv$/.test(url.pathname) && req.method === "GET") return feedHandler(req, env, ctx, url);
    if (["/api/tickets", "/api/tickets/status", "/api/orders/status"].includes(url.pathname) && req.method === "POST") return ticketHandler(req, env, origin, url);
    if (url.pathname === "/api/cart" && req.method === "POST") return cartHandler(req, env, origin);
    if (url.pathname === "/api/loyalty/check" && req.method === "POST") return loyaltyHandler(req, env, origin);
    if (url.pathname === "/i-assets/h2i.js" && req.method === "GET") return new Response(H2I, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=604800", "X-Content-Type-Options": "nosniff" } });
    if (url.pathname.startsWith("/i/") && req.method === "GET") return invoiceHandler(env, url.pathname.slice(3), origin);
    if (url.pathname.startsWith("/api/admin/") && req.method === "POST") {
      if (origin && !ORIGINS.includes(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return json({ ok: false, error: "origin" }, 403, origin);
      if (limited("adm:" + (req.headers.get("CF-Connecting-IP") || "?"))) return json({ ok: false, error: "rate_limited" }, 429, origin);
      return adminStaff(req, env, origin, url);
    }
    if (url.pathname !== "/api/orders" || req.method !== "POST") return json({ ok: false, error: "not_found" }, 404, origin);
    if (origin && !ORIGINS.includes(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return json({ ok: false, error: "origin" }, 403, origin);
    const len = Number(req.headers.get("Content-Length") || 0); if (len > 20000) return json({ ok: false, error: "too_large" }, 413, origin);
    if (limited(req.headers.get("CF-Connecting-IP") || "?")) return json({ ok: false, error: "rate_limited" }, 429, origin);
    let body; try { body = JSON.parse((await req.text()).slice(0, 20000)); } catch { return json({ ok: false, error: "bad_json" }, 400, origin); }
    const v = validate(body, req);
    if (v.error) return json({ ok: false, error: v.error }, v.error === "spam" ? 200 : 400, origin);
    if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, error: "not_configured" }, 503, origin);
    // نقاط الولاء: الخادم يتأكد من الرصيد ويحسب الخصم (ما تتجمع مع كود الخصم)
    const o = v.order;
    if (o.loyalty_no && !o.code) {
      let chk; try { chk = await rpc(env, "loyalty_check", { p_phone: o.phone, p_order_no: o.loyalty_no }); } catch { return json({ ok: false, error: "db_error" }, 502, origin); }
      if (!chk || !chk.ok) return json({ ok: false, error: "loyalty_not_found" }, 400, origin);
      const r = redeemable(chk.points, o.pricing.total - o.pricing.ship, chk);
      if (r.pts) { o.pricing.pts = r.pts; o.pricing.pts_val = r.val; o.pricing.total = Math.round((o.pricing.total - r.val) * 100) / 100; }
    }
    delete o.loyalty_no;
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
      if (m.includes("loyalty_insufficient")) return json({ ok: false, error: "loyalty_insufficient" }, 409, origin);
      console.log("create_order failed", res.status, m.slice(0, 200));
      return json({ ok: false, error: "db_error" }, 502, origin);
    }
    let invoice_url = null;
    try { const tk = await rpc(env, "order_invoice_token", { p_no: out.order_no }); if (tk) invoice_url = (env.SITE_BASE || "https://silverinperfumes.com/") + "i/?t=" + tk; } catch {}
    const { inv, ...pub } = v.order.pricing;
    return json({ ok: true, order_no: out.order_no, total: out.total, duplicate: out.duplicate, pricing: pub, invoice_url }, 200, origin);
  }
};
