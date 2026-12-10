/* ===== ملف إعدادات التتبع المركزي (مصدر واحد للموقع والخادم) =====
   - هنا المعرّفات العامة فقط (Pixel IDs) — هذي أصلاً تظهر في أي موقع يستخدمها، وليست سرية.
   - المفاتيح السرية (Access Tokens / API Secrets) ما تنكتب هنا أبداً:
     تنحفظ في أسرار GitHub، ونظام النشر ينقلها لأسرار Cloudflare (الخادم فقط).
   - كل منصة تشتغل لما: on = true + المعرّف موجود. لو أحدهم ناقص المنصة متوقفة تلقائياً.
   - التتبع في المتصفح ما يشتغل إلا بعد موافقة الزائر. */
export const TRACKING = {
  META:   { on: true, pixelId: "1132786092918220" },          // Meta Pixel (Instagram/Facebook) — Events Manager → Data sources
  SNAP:   { on: true, pixelId: "" },          // Snap Pixel — Snapchat Ads Manager → Events Manager
  TIKTOK: { on: true, pixelId: "" },          // TikTok Pixel code — TikTok Ads Manager → Events
  GA4:    { on: true, measurementId: "" },    // G-XXXXXXX — GA4 Admin → Data streams
  GTM:    { on: false, containerId: "" },     // GTM-XXXX — اختياري. لا تضع داخله نفس البكسلات (تتكرر الأحداث)
  SERVER: {
    on: true,                                 // إرسال نسخة من الأحداث من الخادم (CAPI / Events API) بنفس event_id لمنع التكرار
    metaApiVersion: "v25.0"                   // إصدار Graph API لـ Meta Conversions API
  },
  CURRENCY: "AED",
  BRAND: "Silverin"
};
