/* ===== التجهيز الإعلاني في الخادم =====
   1) تحديد مصدر الطلب (المنصة + الحملة)
   2) نسخة الخادم من أحداث المتصفح (Meta CAPI / Snap CAPI / TikTok Events API) بنفس event_id
   3) إرسال الشراء المؤكد فقط (عند التأكيد من لوحة الإدارة) + الاسترجاع عند الإلغاء
   4) الكتالوجات الإعلانية من نفس بيانات الموقع + المخزون الحي
   المفاتيح السرية من متغيرات Cloudflare السرية فقط. */
import { TRACKING as TC } from "./shared/tracking.config.js";
import { PRODUCTS, BUNDLES, CATS, CONFIG } from "./shared/data.js";
import { P, B, contentId, unitOf } from "./shared/pricing.js";

const s = (v, n) => typeof v === "string" ? v.trim().slice(0, n) : "";
export const CHANNELS = ["instagram", "facebook", "snapchat", "tiktok", "whatsapp", "google", "other", "direct"];

/* ---------- 1) المصدر ---------- */
const SRC = [[/^(ig|insta|instagram)/, "instagram"], [/^(fb|facebook|meta)/, "facebook"], [/^(snap|snapchat|sc)$/, "snapchat"], [/^(tt|tiktok|tik-tok)/, "tiktok"], [/^(wa|whatsapp)/, "whatsapp"], [/^(google|gads|adwords)/, "google"]];
const REF = [[/instagram\.com$/, "instagram"], [/(facebook\.com|fb\.com|fb\.me)$/, "facebook"], [/snapchat\.com$/, "snapchat"], [/tiktok\.com$/, "tiktok"], [/(whatsapp\.com|wa\.me)$/, "whatsapp"], [/google\./, "google"]];
function fromTouch(t, ua) {
  if (!t) return null;
  const src = String(t.utm_source || "").toLowerCase();
  for (const [re, ch] of SRC) if (re.test(src)) return ch;
  if (t.click_platform === "snapchat" || t.click_platform === "tiktok" || t.click_platform === "google") return t.click_platform;
  if (t.click_platform === "meta") return /Instagram/i.test(ua || "") ? "instagram" : (/FBAN|FBAV/i.test(ua || "") ? "facebook" : "instagram");
  if (src) return "other";
  const ref = String(t.ref || "").toLowerCase();
  for (const [re, ch] of REF) if (re.test(ref)) return ch;
  if (ref) return "other";
  return null;
}
export function deriveChannel(attr, ua) {
  const last = attr?.last, ch = fromTouch(last, ua) || fromTouch(attr?.first, ua);
  if (ch) return { channel: ch, campaign: s((last && fromTouch(last, ua) ? last : attr.first)?.utm_campaign || "", 100) };
  // متصفحات داخل التطبيقات (لو ما فيه أي معامل)
  if (/Instagram/i.test(ua || "")) return { channel: "instagram", campaign: "" };
  if (/FBAN|FBAV/i.test(ua || "")) return { channel: "facebook", campaign: "" };
  if (/Snapchat/i.test(ua || "")) return { channel: "snapchat", campaign: "" };
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua || "")) return { channel: "tiktok", campaign: "" };
  return { channel: "direct", campaign: "" };
}
const TOUCH_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "click_platform", "ref", "landing", "ts"];
const cleanTouch = t => { if (!t || typeof t !== "object") return null; const o = {}; for (const k of TOUCH_KEYS) if (t[k] != null) o[k] = k === "ts" ? Number(t[k]) || 0 : s(String(t[k]), 120); return o; };
export function cleanAttribution(a) {
  if (!a || typeof a !== "object") return {};
  const ep = s(a.entry_product, 40);
  return { first: cleanTouch(a.first), last: cleanTouch(a.last), entry_product: P(ep) || B(ep) ? ep : null, lang: a.lang === "en" ? "en" : "ar", device: a.device === "desktop" ? "desktop" : "mobile" };
}
export function cleanTracking(t, req) {
  if (!t || t.consent !== true) return { consent: false };
  const o = { consent: true };
  for (const k of ["fbp", "fbc", "ttp", "ttclid", "sc_click_id", "scid", "ga_client_id", "gclid"]) if (t[k]) o[k] = s(String(t[k]), 300);
  o.ip = req.headers.get("CF-Connecting-IP") || ""; o.ua = s(req.headers.get("User-Agent") || "", 400);
  return o;
}

/* ---------- أدوات ---------- */
const sha = async v => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); };
export const serverPlatforms = env => {
  if (!TC.SERVER.on) return [];
  const p = [];
  if (TC.META.on && TC.META.pixelId && env.META_CAPI_TOKEN) p.push("meta");
  if (TC.SNAP.on && TC.SNAP.pixelId && env.SNAP_CAPI_TOKEN) p.push("snap");
  if (TC.TIKTOK.on && TC.TIKTOK.pixelId && env.TIKTOK_EVENTS_TOKEN) p.push("tiktok");
  if (TC.GA4.on && TC.GA4.measurementId && env.GA4_API_SECRET) p.push("ga4");
  return p;
};
const NAMES = { // الأسماء الرسمية لكل منصة
  page_view: ["PageView", "PAGE_VIEW", "Pageview"], view_item: ["ViewContent", "VIEW_CONTENT", "ViewContent"], search: ["Search", "SEARCH", "Search"],
  add_to_wishlist: ["AddToWishlist", "ADD_TO_WISHLIST", "AddToWishlist"], add_to_cart: ["AddToCart", "ADD_CART", "AddToCart"],
  begin_checkout: ["InitiateCheckout", "START_CHECKOUT", "InitiateCheckout"], add_payment_info: ["AddPaymentInfo", "ADD_BILLING", "AddPaymentInfo"],
  contact: ["Contact", "CUSTOM_EVENT_2", "Contact"], order_attempt: ["Lead", "CUSTOM_EVENT_1", "Lead"], purchase: ["Purchase", "PURCHASE", "Purchase"]
};
export const EVENT_NAMES = Object.keys(NAMES);
const IDX = { meta: 0, snap: 1, tiktok: 2 };

/* حدث موحد → جسم الطلب لكل منصة */
async function bodyFor(platform, evs, env, testMode) {
  if (platform === "meta") {
    const data = await Promise.all(evs.map(async e => ({
      event_name: NAMES[e.name][0], event_time: e.ts, event_id: e.id, action_source: "website", event_source_url: e.url,
      user_data: clean({ client_ip_address: e.u.ip, client_user_agent: e.u.ua, fbp: e.u.fbp, fbc: e.u.fbc, ph: e.u.phone ? [await sha(e.u.phone)] : undefined, country: [await sha("ae")] }),
      custom_data: e.name === "page_view" ? undefined : clean({ currency: TC.CURRENCY, value: e.value, content_ids: e.items.map(i => i.id), contents: e.items.map(i => ({ id: i.id, quantity: i.qty, item_price: i.price })),
        content_type: e.items.some(i => i.group) ? "product_group" : "product", num_items: e.items.reduce((a, i) => a + i.qty, 0) || undefined, order_id: e.order_no, search_string: e.term })
    })));
    return { url: `https://graph.facebook.com/${TC.SERVER.metaApiVersion}/${TC.META.pixelId}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`,
      init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(clean({ data, test_event_code: testMode ? env.META_TEST_CODE : undefined })) } };
  }
  if (platform === "snap") {
    const data = await Promise.all(evs.map(async e => ({
      event_name: NAMES[e.name][1], event_time: e.ts, event_id: e.id, action_source: "WEB", event_source_url: e.url,
      user_data: clean({ client_ip_address: e.u.ip, client_user_agent: e.u.ua, ph: e.u.phone ? [await sha(e.u.phone)] : undefined, sc_click_id: e.u.sc_click_id, sc_cookie1: e.u.scid }),
      custom_data: clean({ currency: TC.CURRENCY, value: e.value, content_ids: e.items.map(i => i.id), contents: e.items.map(i => ({ id: i.id, quantity: i.qty, item_price: i.price })),
        num_items: e.items.reduce((a, i) => a + i.qty, 0) || undefined, order_id: e.order_no, search_string: e.term })
    })));
    return { url: `https://tr.snapchat.com/v3/${TC.SNAP.pixelId}/events${testMode ? "/validate" : ""}?access_token=${encodeURIComponent(env.SNAP_CAPI_TOKEN)}`,
      init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) } };
  }
  if (platform === "tiktok") {
    const data = await Promise.all(evs.map(async e => ({
      event: NAMES[e.name][2], event_time: e.ts, event_id: e.id,
      user: clean({ ip: e.u.ip, user_agent: e.u.ua, ttp: e.u.ttp, ttclid: e.u.ttclid, phone: e.u.phone ? await sha("+" + e.u.phone) : undefined }),
      page: { url: e.url },
      properties: clean({ currency: TC.CURRENCY, value: e.value, content_type: e.items.some(i => i.group) ? "product_group" : "product",
        contents: e.items.map(i => ({ content_id: i.id, quantity: i.qty, price: i.price })), order_id: e.order_no, query: e.term })
    })));
    return { url: "https://business-api.tiktok.com/open_api/v1.3/event/track/",
      init: { method: "POST", headers: { "Content-Type": "application/json", "Access-Token": env.TIKTOK_EVENTS_TOKEN },
        body: JSON.stringify(clean({ event_source: "web", event_source_id: TC.TIKTOK.pixelId, test_event_code: testMode ? env.TIKTOK_TEST_CODE : undefined, data })) } };
  }
  return null;
}
const clean = o => { for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === "" || o[k] === null) delete o[k]; return o; };
async function post(platform, req) {
  try {
    const r = await fetch(req.url, req.init); const t = (await r.text()).slice(0, 300);
    // TikTok يرجع 200 حتى مع الخطأ: النجاح = code 0
    if (platform === "tiktok") { let j = {}; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok && j.code === 0, detail: t }; }
    return { ok: r.ok, detail: `${r.status} ${t}` };
  } catch (e) { return { ok: false, detail: "network: " + String(e).slice(0, 100) }; }
}

/* ---------- 2) نسخة الخادم من أحداث المتصفح ---------- */
export function cleanEvents(list) {
  if (!Array.isArray(list)) return [];
  const now = Math.floor(Date.now() / 1000);
  return list.slice(0, 25).filter(e => e && EVENT_NAMES.includes(e.name) && e.name !== "purchase" && /^[a-z_]{2,20}\.[a-z0-9]{6,40}$/.test(String(e.id || "")))
    .map(e => ({ name: e.name, id: String(e.id), ts: Math.min(now, Math.max(now - 7 * 86400, Number(e.ts) || now)), url: s(e.url, 300),
      value: Number.isFinite(+e.value) ? Math.max(0, Math.min(100000, +e.value)) : undefined, term: s(e.term || "", 80) || undefined, order_no: /^SLV-\d{6}-[A-Z0-9]{4}$/.test(e.order_no || "") ? e.order_no : undefined,
      items: (Array.isArray(e.items) ? e.items : []).slice(0, 20).filter(i => i && /^[a-z0-9-]{1,60}$/.test(String(i.id))).map(i => ({ id: String(i.id), qty: Math.max(1, Math.min(99, parseInt(i.qty) || 1)), price: Math.max(0, +i.price || 0), group: !!i.group })) }));
}
export async function forwardBrowserEvents(events, ctx, req, env) {
  const plats = serverPlatforms(env).filter(p => p !== "ga4");
  if (!events.length || !ctx || ctx.consent !== true || !plats.length) return { sent: [] };
  const u = cleanTracking(ctx, req);
  const evs = events.map(e => ({ ...e, u }));
  const out = [];
  for (const p of plats) { const r = await post(p, await bodyFor(p, evs, env, env.TRACK_TEST_MODE === "1")); out.push({ p, ok: r.ok }); }
  return { sent: out };
}

/* ---------- 3) الشراء المؤكد من الخادم ---------- */
const itemsFor = o => (o.items || []).map(i => {
  const prod = i.bundle ? B(i.id) : P(i.id); if (!prod) return null;
  const price = i.bundle ? prod.price : unitOf(prod, i.opt);
  return { id: i.bundle ? i.id : contentId(i.id, i.opt), qty: i.qty, price, group: false };
}).filter(Boolean);
async function ga4Send(env, body, testMode) {
  const url = `https://www.google-analytics.com/${testMode ? "debug/" : ""}mp/collect?measurement_id=${encodeURIComponent(TC.GA4.measurementId)}&api_secret=${encodeURIComponent(env.GA4_API_SECRET)}`;
  try { const r = await fetch(url, { method: "POST", body: JSON.stringify(body) }); const t = (await r.text()).slice(0, 300);
    if (testMode) { let j = {}; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok && !(j.validationMessages || []).length, detail: t }; }
    return { ok: r.status >= 200 && r.status < 300, detail: String(r.status) }; } catch (e) { return { ok: false, detail: "network" }; }
}
export async function processConversions(env, rpc) {
  const plats = serverPlatforms(env); if (!plats.length) return { skipped: "no_platforms" };
  const due = await rpc("conversions_due", { p_platforms: plats, p_limit: 20 });
  const log = (o, p, ev, id, st, d) => rpc("record_conversion", { p_order: o.id, p_platform: p, p_event: ev, p_event_id: id, p_status: st, p_detail: d });
  const done = [];
  for (const o of due || []) {
    const t = o.tracking || {}, testMode = o.is_test || env.TRACK_TEST_MODE === "1";
    const eventTime = o.confirmed_at || Math.floor(Date.now() / 1000), age = Date.now() / 1000 - eventTime;
    const items = itemsFor(o), value = Number(o.total);
    for (const p of o.need) {
      const id = "purchase." + o.order_no;
      if (t.consent !== true) { await log(o, p, "purchase", id, "skipped", "no_consent"); continue; }
      if (age > 6.5 * 86400) { await log(o, p, "purchase", id, "skipped", "too_old"); continue; }
      if (o.is_test && !(p === "meta" ? env.META_TEST_CODE : p === "tiktok" ? env.TIKTOK_TEST_CODE : true)) { await log(o, p, "purchase", id, "skipped", "test_order"); continue; }
      let r;
      if (p === "ga4") {
        if (!t.ga_client_id) { await log(o, p, "purchase", id, "skipped", "no_ga_client_id"); continue; }
        r = await ga4Send(env, { client_id: t.ga_client_id, timestamp_micros: eventTime * 1e6, events: [{ name: "purchase", params: { transaction_id: o.order_no, value, currency: TC.CURRENCY, shipping: Number(o.shipping) || 0, items: items.map(i => ({ item_id: i.id, quantity: i.qty, price: i.price, item_brand: TC.BRAND })) } }] }, testMode);
      } else {
        const ev = { name: "purchase", id, ts: eventTime, url: (env.SITE_BASE || CONFIG.SITE + "/") + (o.lang === "en" ? "en/" : ""), value, order_no: o.order_no, items,
          u: { ip: t.ip, ua: t.ua, fbp: t.fbp, fbc: t.fbc, ttp: t.ttp, ttclid: t.ttclid, sc_click_id: t.sc_click_id, scid: t.scid, phone: String(o.phone || "").replace(/\D/g, "") } };
        r = await post(p, await bodyFor(p, [ev], env, testMode));
      }
      await log(o, p, "purchase", id, r.ok ? (testMode ? "test" : "sent") : "failed", r.detail); done.push([o.order_no, p, r.ok]);
    }
    for (const p of o.refund) {
      const id = "refund." + o.order_no;
      if (p === "ga4" && t.ga_client_id) {
        const r = await ga4Send(env, { client_id: t.ga_client_id, events: [{ name: "refund", params: { transaction_id: o.order_no, value, currency: TC.CURRENCY } }] }, testMode);
        await log(o, p, "refund", id, r.ok ? (testMode ? "test" : "sent") : "failed", r.detail);
      } else await log(o, p, "refund", id, "skipped", "platform_has_no_refund_event");
    }
  }
  return { processed: done.length, done };
}

/* ---------- 4) الكتالوجات ---------- */
const CAT = id => CATS.find(c => c.id === id);
const esc = v => { const t = String(v ?? "").replace(/\r?\n/g, " "); return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function catalogRows(lang, base, stock) {
  const L = o => (o && (o[lang] || o.ar)) || "";
  const url = slug => `${base}${lang === "en" ? "en/" : ""}p/${slug}/`;
  const img = n => `${base}assets/feed/${n}.jpg`;
  const avail = sku => { const st = stock[sku]; return st && st.blocked ? "out of stock" : "in stock"; };
  const rows = [];
  for (const p of PRODUCTS) {
    if (p.stock === false) continue;
    const gal = (p.gallery || [p.img]).filter(n => !n.startsWith("h_") && n !== p.img).slice(0, 5);
    const base = { title: L(p.name), description: [L(p.ds), L(p.sp)].filter(Boolean).join(" — "), brand: TC.BRAND, product_type: L(CAT(p.cat)) || "", condition: "new" };
    if (p.variants) for (const v of p.variants) {
      const vi = p.vinfo?.[v] || {};
      rows.push({ ...base, id: contentId(p.id, v), item_group_id: p.id, title: `${L(p.name)} — ${v}`, description: vi[lang] || base.description, price: p.price,
        link: url(p.slug), image: img(vi.img || p.img), more: [p.img, ...gal].filter(n => n !== vi.img).slice(0, 5).map(img), availability: avail(`${p.id}:${v}`) });
    } else if (p.sizes) for (const z of p.sizes) {
      rows.push({ ...base, id: contentId(p.id, z.k), item_group_id: p.id, title: `${L(p.name)} — ${L(z)}`, price: z.p, link: url(p.slug), image: img(p.img), more: gal.map(img), availability: avail(`${p.id}:${z.k}`) });
    } else rows.push({ ...base, id: p.id, item_group_id: "", price: p.price, link: url(p.slug), image: img(p.img), more: gal.map(img), availability: avail(p.id) });
  }
  for (const b of BUNDLES) {
    if (b.off) continue; // عرض موقوف بموافقة المالك
    const comps = b.items.map(P); if (comps.some(x => !x)) continue;
    const full = comps.reduce((a, x) => a + x.price, 0), main = b.img || comps[0].img;
    rows.push({ id: b.id, item_group_id: "", title: L(b.name), description: [L(b.note), comps.map(x => L(x.name)).join(" + ")].filter(Boolean).join(" — "), brand: TC.BRAND,
      product_type: lang === "en" ? "Bundles" : "العروض", condition: "new", price: full, sale_price: b.price < full ? b.price : undefined, link: url(b.slug), image: img(main),
      more: (b.gallery || []).filter(n => !n.startsWith("h_") && n !== main).slice(0, 5).map(img), availability: b.items.some(i => avail(i) === "out of stock") ? "out of stock" : "in stock" });
  }
  return rows;
}
export function catalogCSV(platform, rows) {
  const idKey = platform === "tiktok" ? "sku_id" : "id";
  const cols = [idKey, "title", "description", "availability", "condition", "price", "sale_price", "link", "image_link", "additional_image_link", "brand", "item_group_id", "product_type"];
  const money = n => n == null ? "" : `${Number(n).toFixed(2)} ${TC.CURRENCY}`;
  const lines = rows.map(r => [r.id, r.title, r.description, r.availability, r.condition, money(r.price), money(r.sale_price), r.link, r.image, (r.more || []).join(","), r.brand, r.item_group_id, r.product_type].map(esc).join(","));
  return "﻿" + cols.join(",") + "\n" + lines.join("\n") + "\n";
}
