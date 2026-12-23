/* محرك الأسعار — نفس القواعد الحالية المعتمدة (بدون أي تغيير على الأسعار أو الخصومات)
   1) العروض الثنائية (BUNDLES) تتحسب تلقائياً لو المنتجين موجودين
   2) عروض الكمية (SETS)
   3) خصم المنتج الثاني التلقائي (متوقف حالياً: AUTO_CODE فاضي): 10% على أرخص منتج منفرد مؤهل (لو في السلة منتجين مؤهلين أو أكثر)
   4) الكود اليدوي يتحسب على المبلغ بعد العروض — ويتطبق الأفضل بين (التلقائي) و(اليدوي)، ما يتجمعون
   5) التوصيل مجاني لو قيمة المنتجات قبل الخصم (بعد أسعار العروض) ≥ 300 أو فيه منتج توصيله مجاني
   6) المرشات والعروض المجمعة مستثناة من خصم المنتج الثاني */
import { CONFIG, CODES, PRODUCTS, BUNDLES, SETS } from "./data.js";

export const P = id => PRODUCTS.find(p => p.id === id);
export const B = id => BUNDLES.find(b => b.id === id);
/* مكوّنات العرض مجمّعة: [{id, n, opts:[...]}] — عشان العرض اللي فيه نفس المنتج أكتر من مرة (زي 3 مرشات) */
export const bParts = b => { const m = []; b.items.forEach((id, i) => { let x = m.find(y => y.id === id); if (!x) m.push(x = { id, n: 0, opts: [] }); x.n++; const o = b.opts && b.opts[i]; if (o) x.opts.push(o); }); return m; };
export const bPartsTxt = (b, lang) => bParts(b).map(x => P(x.id).name[lang] + (x.n > 1 ? ` ×${x.n}` : "")).join(" + ");
export const sumOf = ids => ids.reduce((a, i) => a + P(i).price, 0);
export const unitOf = (p, opt) => p.sizes ? (p.sizes.find(z => z.k === opt) || p.sizes[0]).p : p.price;
const r2 = n => Math.round(n * 100) / 100;

/* معرّف المنتج الموحد (Content ID): نفسه في الكتالوجات وأحداث التتبع والخادم
   منتج عادي = id • خيار (ريحة/وزن) = id-الخيار • عرض = id العرض */
export const slugOpt = s => String(s || "").toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
export const contentId = (id, opt) => opt ? `${id}-${slugOpt(opt)}` : id;

export function lineUnit(l) {
  if (l.bundle) return B(l.id).price;
  return unitOf(P(l.id), l.opt);
}

export function price(cart, code, lang = "ar") {
  const units = [];
  cart.forEach(l => {
    const ids = l.bundle ? B(l.id).items : [l.id];
    const u = lineUnit(l);
    for (let i = 0; i < l.qty; i++) units.push({ id: l.id, ids, opt: l.opt, p: u, used: !!l.bundle, bundle: !!l.bundle });
  });
  const sub = r2(units.reduce((a, u) => a + u.p, 0));
  const lines = [];
  BUNDLES.forEach(b => {
    if (b.manual) return; // عروض بتتضاف كعرض واحد بس (مش بتتكوّن تلقائياً من المنتجات المنفردة)
    let n = 0;
    for (;;) {
      const picks = b.items.map(id => units.find(u => !u.used && u.id === id));
      if (picks.some(x => !x)) break;
      picks.forEach(u => u.used = true); n++;
    }
    if (n) lines.push({ k: "bundle", id: b.id, n, t: `${b.name[lang]} × ${n}`, v: r2((sumOf(b.items) - b.price) * n) });
  });
  SETS.forEach(s => {
    const pool = units.filter(u => !u.used && u.id === s.id);
    const k = Math.floor(pool.length / s.n);
    for (let i = 0; i < k * s.n; i++) pool[i].used = true;
    if (k) lines.push({ k: "set", id: s.id, n: k, t: `${s[lang]} × ${k}`, v: r2((s.n * P(s.id).price - s.price) * k) });
  });
  const offerDisc = lines.reduce((a, x) => a + x.v, 0);
  const afterOffers = r2(sub - offerDisc);

  /* خصم المنتج الثاني: فقط على المنتجات المنفردة المؤهلة (خارج العروض المجمعة وعروض الكمية والمنتجات المستثناة مثل المرشات) */
  const eligible = units.filter(u => !u.used && !u.bundle && !CONFIG.NO_SECOND_IDS.includes(u.id)).sort((a, b) => a.p - b.p);
  let auto = null;
  if (eligible.length >= 2 && CONFIG.AUTO_CODE && CONFIG.SECOND_ITEM_PCT > 0) auto = { k: "auto", t: lang === "en" ? `${CONFIG.AUTO_CODE}: ${CONFIG.SECOND_ITEM_PCT}% off an eligible second item` : `كود ${CONFIG.AUTO_CODE}: خصم ${CONFIG.SECOND_ITEM_PCT}% على المنتج الثاني المؤهل`, v: r2(eligible[0].p * CONFIG.SECOND_ITEM_PCT / 100) };
  let man = null, codeMsg = "", codeOk = false;
  if (code) {
    let c = CODES[code];
    if (c && c.exp && new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10) > c.exp) c = null; // انتهت صلاحية الكود (بتوقيت دبي)
    if (!c) codeMsg = lang === "en" ? "This code isn’t valid" : "الكود غير صحيح";
    else if (afterOffers < c.min) codeMsg = lang === "en" ? `${code} works on orders from AED ${c.min}` : `الكود ${code} يشتغل للطلبات من ${c.min} درهم`;
    else { man = { k: "code", t: lang === "en" ? `Code ${code}` : `كود ${code}`, v: c.type === "pct" ? r2(afterOffers * c.v / 100) : Math.min(c.v, afterOffers) }; codeOk = true; }
  }
  let best = null;
  if (auto && man) {
    best = man.v >= auto.v ? man : auto;
    if (best === auto) { codeMsg = lang === "en" ? `The automatic ${CONFIG.AUTO_CODE} discount is better for this order` : `خصم ${CONFIG.AUTO_CODE} التلقائي أفضل لك في هذا الطلب`; codeOk = false; }
  } else best = man || auto;
  if (best) lines.push(best);

  const disc = r2(lines.reduce((a, x) => a + x.v, 0));
  const net = r2(sub - disc);
  const freeByItem = units.some(u => u.ids.some(id => CONFIG.FREE_SHIP_IDS.includes(id)));
  /* التوصيل المجاني: قيمة المنتجات (بأسعار العروض المعتمدة) قبل خصم المنتج الثاني والأكواد ≥ 300، أو منتج/عرض يشمل التوصيل المجاني */
  /* عرض مكتوب عليه توصيل مجاني (free) — سواء انضاف كعرض أو تكوّن تلقائياً من منتجاته */
  const freeByOffer = cart.some(l => l.bundle && B(l.id).free) || lines.some(x => x.k === "bundle" && B(x.id).free);
  const freeShip = units.length > 0 && (afterOffers >= CONFIG.FREE_SHIP_MIN || freeByItem || freeByOffer);
  const ship = units.length ? (freeShip ? 0 : CONFIG.DELIVERY_FEE) : 0;
  const bsave = cart.filter(l => l.bundle).reduce((a, l) => a + (sumOf(B(l.id).items) - B(l.id).price) * l.qty, 0);
  return {
    units, sub, lines, disc, net, ship, freeShip, freeByItem,
    toFree: Math.max(0, r2(CONFIG.FREE_SHIP_MIN - afterOffers)), afterOffers, eligibleCount: eligible.length,
    saved: r2(disc + bsave), total: r2(net + ship), count: units.length,
    codeMsg, codeOk, applied: best ? best.k : null
  };
}

/* اقتراحات ترفع قيمة الطلب — نحسب الفرق الحقيقي بمحاكاة السلة بعد الإضافة (عشان الرقم يكون صادق) */
export function suggestions(cart, code, lang = "ar") {
  const r = price(cart, code, lang);
  if (!r.count) return [];
  const out = [];
  const sim = adds => {
    const c = cart.map(l => ({ ...l }));
    adds.forEach(a => { const ex = c.find(x => x.id === a.id && (x.opt || "") === (a.opt || "") && !x.bundle); if (ex) ex.qty++; else c.push({ id: a.id, opt: a.opt || "", qty: 1 }); });
    return price(c, code, lang);
  };
  const pool = r.units.filter(u => !u.used && !u.bundle);
  // 1) إكمال عرض كمية (مثلاً مرش ثالث أو علبة شوكليت تانية) — اقتراح واحد لكل منتج: الأقرب للاكتمال
  const seen = new Set();
  for (const s of [...SETS].sort((a, b) => a.n - b.n)) {
    if (seen.has(s.id)) continue;
    const have = pool.filter(u => u.id === s.id).length % s.n;
    if (have) {
      seen.add(s.id);
      const need = s.n - have;
      const adds = Array.from({ length: need }, () => ({ id: s.id, opt: P(s.id).variants ? P(s.id).variants[0] : "" }));
      const after = sim(adds);
      const delta = r2(after.net - r.net);
      out.push({ kind: "set", id: s.id, need, adds, delta, after, set: s, third10: s.id === "spray" && need === 1 && delta === 10 && !r.codeOk });
    }
  }
  // 2) إكمال عرض ثنائي
  for (const b of BUNDLES) {
    if (b.manual) continue;
    const have = b.items.filter(id => pool.some(u => u.id === id));
    if (have.length === 1) {
      const miss = b.items.find(id => id !== have[0]);
      if (!cart.some(l => l.id === miss)) {
        const after = sim([{ id: miss }]);
        out.push({ kind: "bundle", id: b.id, miss, adds: [{ id: miss }], delta: r2(after.net - r.net), full: P(miss).price, after, bundle: b });
      }
    }
  }
  return out;
}

/* نقاط الولاء: كم نقطة ينفع تُستخدم في الطلب (نفس الدالة في الموقع والخادم — والخادم هو اللي يعتمد)
   cfg من القاعدة: {aed_per_100, min_redeem, step, max_pct} • productsValue = الإجمالي بعد العروض بدون التوصيل */
export function redeemable(points, productsValue, cfg) {
  if (!cfg || !points || points <= 0 || !(productsValue > 0)) return { pts: 0, val: 0 };
  const per = Number(cfg.aed_per_100) / 100;
  const cap = Math.floor((productsValue * Number(cfg.max_pct) / 100) / per);
  const step = Number(cfg.step) || 100;
  const pts = Math.floor(Math.min(points, cap) / step) * step;
  if (pts < Number(cfg.min_redeem)) return { pts: 0, val: 0 };
  return { pts, val: Math.round(pts * per * 100) / 100 };
}
