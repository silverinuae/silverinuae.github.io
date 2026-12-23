/* =========================================================
   سيلفرين للعطور — بيانات المتجر (عربي / English)
   عدّل الأسعار والمنتجات والعروض من هنا فقط.
   قاعدة: لا نكتب مكوّنات أو معلومات غير مؤكدة من صاحب المتجر.
   ========================================================= */

import { TRACKING } from "./tracking.config.js";
export const CONFIG = {
  WHATSAPP: "971508760798",
  /* خادم الطلبات: لو فاضي الموقع يشتغل زي قبل (واتساب فقط). لو فيه رابط، الطلب يتسجل في النظام أولاً برقم من الخادم */
  API_URL: "https://silverin-api.silverin-perfumes.workers.dev",
  WHATSAPP_DISPLAY: "+971 50 876 0798",
  INSTAGRAM: "silverin.perfumes.uae",
  /* بيانات الشركة الرسمية — الفاضي ينتظر بيانات الإدارة (ما نخترع أي بيان قانوني) */
  COMPANY: {
    email: "perfumesvictory1@gmail.com",
    tradeName: "SILVERIN PERFUMES",
    legalName: { ar: "شركة فيكتوري.في اي بي للعطور ذ.م.م ش.ش.و", en: "victory.vip Perfumes CO. L.L.C S.O.C" }, // كما في نظام الحسابات
    brand: { ar: "سيلفرين للعطور", en: "Silverin Perfumes" },
    instagram: "silverin.perfumes.uae",
    origin: { ar: "سلطنة عُمان", en: "Sultanate of Oman" },
    expiry: { ar: "تاريخ الإنتاج والصلاحية مدوّن على العبوة", en: "Production and expiry dates printed on the pack" },
    license: "1574009",
    issuer: { ar: "دائرة الاقتصاد والسياحة - دبي", en: "Dubai Department of Economy and Tourism" },
    address: { ar: "IAC 01، دراجون مارت 1، شارع العوير، دبي، الإمارات", en: "IAC 01, Dragon Mart 1, Al Awir Road, Dubai, UAE" },
    trn: "",                               // غير مسجّل في ضريبة القيمة المضافة — لا يظهر رقم ضريبي
    deliveryTimesConfirmed: true,          // معتمد من الإدارة: 24–48 ساعة لكل المناطق
    originConfirmed: true                  // معتمد: سلطنة عُمان، والصلاحية مدوّنة على العبوة
  },
  SITE: "https://silverinperfumes.com",
  IMGV: "9",                  // غيّره لما تتغير الصور عشان يتحدث الكاش
  FREE_SHIP_MIN: 300,         // توصيل مجاني من هذا المبلغ (قيمة المنتجات بأسعار العروض، قبل خصم المنتج الثاني والأكواد)
  DELIVERY_FEE: 25,           // رسوم التوصيل تحت 300 درهم
  FREE_SHIP_IDS: ["diwan"],   // منتجات توصيلها مجاني دائماً
  AUTO_CODE: "",              // خصم المنتج الثاني التلقائي متوقف (بقرار الإدارة 2026-12-10) — كان SILVER10
  SECOND_ITEM_PCT: 0,
  NO_SECOND_IDS: ["spray"],  // منتجات مستثناة من خصم المنتج الثاني (والعروض المجمعة مستثناة تلقائياً)
  /* أدوات التتبع: الإعدادات في ملف واحد مركزي src/tracking.config.js */
  TRACKING,
  /* وسائل الدفع: on:false = ما تظهر في الموقع */
  PAYMENTS: [
    { id: "cod",  on: true, ar: "كاش عند الاستلام", en: "Cash on delivery" },
    { id: "bank", on: true, ar: "تحويل بنكي",       en: "Bank transfer" },
    { id: "link", on: true, ar: "رابط دفع",         en: "Payment link" }
  ]
};

/* أكواد يدوية — لا تتجمع مع الخصم التلقائي ولا مع بعض: النظام يطبّق الأفضل للعميل */
export const CODES = {
  VIP50:    { type: "amt", v: 50, min: 500, ar: "50 درهم خصم للطلبات من 500 درهم",        en: "AED 50 off orders from AED 500" },
  SILVER10VIP: { type: "pct", v: 10, min: 0, ar: "خصم 10% للزباين المميزين", en: "10% off for valued customers" } // كود خاص يعطيه المالك بنفسه — لا يظهر في الصفحات
};

export const CATS = [
  { id: "all",      ar: "الكل",              en: "All" },
  { id: "oud",      ar: "العود المعطّر",      en: "Perfumed Agarwood",        img: "dahn",  sub: { ar: "4 أصناف معتّقة",          en: "4 aged blends" } },
  { id: "perfumes", ar: "العطور",            en: "Perfumes",                 img: "pbox",  sub: { ar: "Extrait de Parfum",        en: "Extrait de Parfum" } },
  { id: "dukhoon",  ar: "الدخون واللبان",     en: "Bakhoor & Frankincense",   img: "choc",  sub: { ar: "تركيبات سيلفرين",          en: "Silverin blends" } },
  { id: "gifts",    ar: "الهدايا والبوكسات",  en: "Gifts & Boxes",            img: "diwan", sub: { ar: "جاهزة للإهداء",            en: "Ready to gift" } },
  { id: "home",     ar: "عطور المنزل",        en: "Home & Linen Sprays",      img: "spray", sub: { ar: "عبق لكل زاوية",            en: "For every corner" } }
];

/* cat = التصنيف الأساسي | also = تصنيفات إضافية يظهر فيها نفس المنتج (بدون تكرار)
   fam/int/use = بيانات مساعد الاختيار | char = الطابع العطري | notes = مكوّنات مؤكدة فقط
   rel = المنتجات المكمّلة | لإضافة فيديو لمنتج: ضع اسمه في VIDEOS وفي gallery */
export const PRODUCTS = [
  { id: "oud-sheikh", slug: "sheikh-abdullah-oud", cat: "oud", img: "sheikh", gallery: ["sheikh", "sheikh_2", "sheikh_3"],
    price: 150, type: "burn", fam: ["oud"], int: 2, use: ["me", "gift"], rel: ["oud-dahn", "oud-fr", "oud-arab", "box-inc"],
    name: { ar: "عود الشيخ عبدالله", en: "Sheikh Abdullah Oud" },
    tag: { ar: "فرنسي وعربي", en: "French & Arabian" },
    ds: { ar: "توازن راقٍ بين الزيوت الفرنسية والعربية.", en: "A refined balance of French and Arabian oils." },
    sp: { ar: "80 جرام • حوالي 7 تولة", en: "80 g • approx. 7 tola" },
    char: { ar: "متوازن • راقٍ • فرنسي عربي", en: "Balanced • Refined • French-Arabian" },
    notes: { ar: ["زيوت فرنسية", "زيوت عربية"], en: ["French oils", "Arabian oils"] },
    story: { ar: "لمن يبحث عن الفخامة بهدوء. يجمع عود الشيخ عبدالله بين أناقة الزيوت الفرنسية وأصالة الزيوت العربية في توازن واحد، فيمنح المجلس حضوراً راقياً يعكس ذوق صاحبه.",
             en: "For those who prefer luxury with quiet confidence. Sheikh Abdullah Oud balances the elegance of French oils with the depth of Arabian oils, giving the majlis a refined presence that reflects its host." },
    hl: { ar: ["توازن الزيوت الفرنسية والعربية", "حضور راقٍ للمجالس", "80 جرام • حوالي 7 تولة"], en: ["French & Arabian oils in balance", "A refined presence for the majlis", "80 g • approx. 7 tola"] } },

  { id: "oud-arab", slug: "aged-arabian-oud", cat: "oud", img: "arab", gallery: ["arab", "arab_2", "arab_3"],
    price: 130, type: "burn", isNew: true, fam: ["oud"], int: 2, use: ["me", "home"], rel: ["oud-dahn", "oud-sheikh", "luban", "box-inc"],
    name: { ar: "العود العربي المعتّق", en: "Aged Arabian Oud" },
    tag: { ar: "جديد", en: "New" },
    ds: { ar: "طابع شرقي تقليدي… بروح الضيافة الخليجية.", en: "A traditional oriental character, in the spirit of Gulf hospitality." },
    sp: { ar: "80 جرام • حوالي 7 تولة", en: "80 g • approx. 7 tola" },
    char: { ar: "شرقي تقليدي • دافئ", en: "Traditional oriental • Warm" },
    notes: { ar: ["زيوت عربية"], en: ["Arabian oils"] },
    story: { ar: "للي يحب العود على أصوله. عود معتّق بالزيوت العربية، بطابع شرقي تقليدي يذكّرك بالضيافة الخليجية واستقبال الضيوف… رفيق يومي للبيت والمجلس بسعر يناسبك.",
             en: "For those who love oud the classic way. Aged with Arabian oils, its traditional oriental character recalls Gulf hospitality and welcoming guests — an everyday companion for home and majlis at a friendly price." },
    hl: { ar: ["معتّق بالزيوت العربية", "طابع شرقي تقليدي", "للاستخدام اليومي في البيت والمجلس"], en: ["Aged with Arabian oils", "Traditional oriental character", "For everyday home & majlis use"] } },

  { id: "oud-fr", slug: "aged-french-oud", cat: "oud", img: "fr", gallery: ["fr", "fr_2", "fr_3"],
    price: 140, type: "burn", fam: ["oud"], int: 2, use: ["me", "gift"], rel: ["ghazal", "oud-sheikh", "oud-dahn", "choc"],
    name: { ar: "العود الفرنسي المعتّق", en: "Aged French Oud" },
    tag: { ar: "معتّق لمدة سنة", en: "Aged one year" },
    ds: { ar: "لمسة فرنسية راقية… بزيوت فاخرة معتّقة لمدة سنة.", en: "A refined French touch, with fine oils aged for one year." },
    sp: { ar: "80 جرام • حوالي 7 تولة", en: "80 g • approx. 7 tola" },
    aging: { ar: "سنة كاملة", en: "One full year" },
    char: { ar: "فرنسي راقٍ • عودي ناعم", en: "Refined French • Smooth oud" },
    notes: { ar: ["زيوت فرنسية فاخرة"], en: ["Fine French oils"] },
    story: { ar: "لعشّاق الأناقة العصرية. خلطة زيوت فرنسية فاخرة تعتّقت مع العود لمدة سنة كاملة، فاجتمع فيه دفء العود مع لمسة فرنسية راقية.",
             en: "For lovers of modern elegance. A blend of fine French oils aged with the agarwood for a full year, bringing together the warmth of oud and a refined French touch." },
    hl: { ar: ["معتّق لمدة سنة", "زيوت فرنسية فاخرة", "80 جرام • حوالي 7 تولة"], en: ["Aged for one year", "Fine French oils", "80 g • approx. 7 tola"] } },

  { id: "choc", slug: "velvet-chocolate-bakhoor", cat: "dukhoon", img: "choc", gallery: ["choc", "choc_2", "choc_3"],
    price: 130, type: "burn", fam: ["sweet"], int: 2, use: ["me", "home", "gift"], rel: ["ghazal", "spray", "oud-dahn", "box-inc"],
    name: { ar: "دخون الشوكليت الفاخر", en: "Velvet Chocolate Bakhoor" },
    tag: { ar: "تركيبة حصرية", en: "Signature blend" },
    ds: { ar: "Velvet Chocolate: شوكليت دافئ مع الفانيلا ولمسات المسك الناعمة.", en: "Velvet Chocolate: warm chocolate with vanilla and soft touches of musk." },
    sp: { ar: "100 جرام • 30 قطعة", en: "100 g • 30 pieces" },
    char: { ar: "حلو • دافئ • مسكي", en: "Sweet • Warm • Musky" },
    notes: { ar: ["شوكليت", "فانيلا", "مسك"], en: ["Chocolate", "Vanilla", "Musk"] },
    story: { ar: "دخون بطابع دافئ ومختلف. يجمع Velvet Chocolate دفء الشوكليت مع الفانيلا ولمسة مسك ناعمة، فيستقبلك البيت بريحة حلوة من أول ما تدخل.",
             en: "Bakhoor with a warm, distinctive character. Velvet Chocolate brings together warm chocolate, vanilla and a soft touch of musk, so your home greets you with a sweet welcome." },
    hl: { ar: ["تركيبة حصرية من سيلفرين", "شوكليت • فانيلا • مسك", "30 قطعة في العلبة", "عرض: علبتين بـ 230 • 3 علب بـ 330 درهم"], en: ["A Silverin signature blend", "Chocolate • vanilla • musk", "30 pieces per pack"] } },

  { id: "ghazal", slug: "ghazal-french-bakhoor", cat: "dukhoon", img: "ghz", gallery: ["ghz", "ghz_2", "ghz_3"],
    price: 120, stock: false, type: "burn", fam: ["sweet"], int: 1, use: ["me", "home"], rel: ["choc", "oud-fr", "spray", "diwan"],
    name: { ar: "دخون غزال الفرنسي", en: "Ghazal French Bakhoor" },
    tag: { ar: "نفحات فرنسية", en: "French notes" },
    ds: { ar: "رائحة فرنسية حلوة بلمسات مسكية ناعمة.", en: "A sweet French scent with soft musky touches." },
    sp: { ar: "100 جرام", en: "100 g" },
    char: { ar: "فرنسي حلو • مسكي ناعم", en: "Sweet French • Soft musk" },
    notes: { ar: ["نفحات فرنسية حلوة", "مسك"], en: ["Sweet French notes", "Musk"] },
    story: { ar: "شخصية فرنسية بلمسة خليجية. دخون غزال يجمع نفحات فرنسية حلوة مع لمسات مسكية ناعمة، ويترك في البيت ريحة أنيقة ومرتّبة.",
             en: "A French character with a Gulf soul. Ghazal pairs sweet French notes with soft musky touches, leaving your home elegantly scented." },
    hl: { ar: ["نفحات فرنسية حلوة", "لمسات مسكية ناعمة", "100 جرام"], en: ["Sweet French notes", "Soft musky touches", "100 g"] } },

  { id: "luban", slug: "dhofari-hojari-frankincense", cat: "dukhoon", img: "lub", gallery: ["lub", "lub_2", "lub_3"],
    price: 150, type: "burn", fam: ["luban"], int: 2, use: ["me", "home"], rel: ["oud-arab", "box-inc", "choc", "oud-dahn"],
    sizes: [{ k: "half", ar: "نص كيلو", en: "Half kilo", p: 150 }, { k: "kilo", ar: "كيلو", en: "1 kg", p: 280 }],
    name: { ar: "اللبان الحوجري الظفاري", en: "Dhofari Hojari Frankincense" },
    tag: { ar: "درجة أولى", en: "First grade" },
    ds: { ar: "من ظفار… فرز يدوي وحبات كبيرة مختارة بعناية.", en: "From Dhofar — hand-sorted, large, carefully selected tears." },
    sp: { ar: "نص كيلو أو كيلو", en: "Half kilo or 1 kg" },
    char: { ar: "لبان نقي • تقليدي", en: "Pure frankincense • Traditional" },
    notes: { ar: ["لبان حوجري ظفاري"], en: ["Dhofari Hojari frankincense"] },
    story: { ar: "من أرض ظفار، موطن أجود أنواع اللبان. حبات حوجري كبيرة نفرزها يدوياً ونختارها بعناية، لتبخير يومي يحافظ على عادة الأهل في البيت.",
             en: "From Dhofar, home of the finest frankincense. Large Hojari tears, hand-sorted and carefully selected, for the everyday ritual of scenting the home." },
    hl: { ar: ["حوجري ظفاري درجة أولى", "فرز يدوي وحبات كبيرة", "نص كيلو أو كيلو"], en: ["First-grade Dhofari Hojari", "Hand-sorted large tears", "Half kilo or 1 kg"] } },

  { id: "diwan", slug: "diwan-al-khaleej-box", cat: "gifts", img: "diwan", gallery: ["diwan", "diwan_bottles", "diwan_open", "o_diwan"],
    price: 150, type: "oil", isNew: true, freeShip: true, gift: true, fam: ["musk", "oud"], int: 2, use: ["me", "gift"], rel: ["oud-dahn", "box-perf", "box-inc", "oud-sheikh"],
    name: { ar: "بوكس ديوان الخليج", en: "Diwan Al Khaleej Box" },
    tag: { ar: "جديد", en: "New" },
    head: { ar: "ديوان الخليج — ست روائح تجتمع في تجربة واحدة من الفخامة والأصالة.", en: "Diwan Al Khaleej — six scents, one experience of luxury and heritage." },
    ds: { ar: "3 أنواع مسك فاخر + 3 أنواع دهن عود في بوكس واحد.", en: "3 fine musks + 3 dahn al oud oils in one box." },
    sp: { ar: "3 أنواع مسك فاخر + 3 أنواع دهن عود", en: "3 fine musks + 3 dahn al oud oils" },
    char: { ar: "مسكي ناعم • عودي عميق", en: "Soft musk • Deep oud" },
    contents: { ar: "6 تولات: 3 مسك + 3 دهن عود", en: "6 tola bottles: 3 musk + 3 dahn al oud" },
    story: { ar: "مجموعة مختارة بعناية تجمع بين نعومة المسك وعمق الروائح العودية، داخل بوكس أنيق يعكس الذوق الخليجي الراقي.\n\nست شخصيات عطرية تمنحك حرية اختيار الرائحة المناسبة لكل وقت ومناسبة، وتجعل ديوان الخليج مجموعة مميزة للاستخدام الشخصي والإهداء.",
             en: "A carefully curated set that brings together the softness of musk and the depth of oud, in an elegant box that reflects refined Gulf taste.\n\nSix scent personalities give you the freedom to choose the right fragrance for every moment and occasion — making Diwan Al Khaleej a standout set for yourself or as a gift." },
    groups: [
      { img: "diwan_open", ar: "3 أنواع مسك فاخر", en: "3 fine musks", d: { ar: "نعومة المسك بثلاث شخصيات مختلفة.", en: "The softness of musk in three different personalities." } },
      { img: "diwan_bottles", ar: "3 أنواع دهن عود", en: "3 dahn al oud oils", d: { ar: "عمق الروائح العودية بثلاث شخصيات مختلفة.", en: "The depth of oud in three different personalities." } }
    ],
    hl: { ar: ["3 أنواع مسك فاخر + 3 أنواع دهن عود", "التوصيل مجاني", "عرض: 2 بوكس بـ 250 درهم"], en: ["3 fine musks + 3 dahn al oud oils", "Free delivery", "Offer: 2 boxes for AED 250"] } },

  { id: "box-perf", slug: "abaq-perfume-box", cat: "perfumes", also: ["gifts"], img: "pbox", gallery: ["pbox", "pf_midnight", "pf_signature", "pf_blossom", "gift", "h_col"],
    price: 200, type: "perfume", gift: true, fam: ["musk", "oud"], int: 2, use: ["me", "gift"], rel: ["box-inc", "diwan", "spray", "oud-dahn"],
    name: { ar: "بوكس عطور عبق الخليج", en: "Abaq Al Khaleej Perfume Box" },
    tag: { ar: "VIP Collection", en: "VIP Collection" },
    head: { ar: "عبق الخليج — ثلاث شخصيات عطرية، وهوية واحدة من الفخامة.", en: "Abaq Al Khaleej — three scent personalities, one identity of luxury." },
    ds: { ar: "ثلاث شخصيات عطرية بتركيز 30%، في بوكس فاخر للاستخدام الشخصي والإهداء.", en: "Three scent personalities at 30% concentration, in a luxurious box for yourself or as a gift." },
    sp: { ar: "3 عطور Extrait de Parfum", en: "3 × Extrait de Parfum" },
    conc: { ar: "Extrait de Parfum • تركيز عطري 30%", en: "Extrait de Parfum • 30% concentration" },
    aging: { ar: "7 أشهر", en: "7 months" },
    base: { ar: "كحول عضوي", en: "Organic alcohol" },
    contents: { ar: "3 عطور: Midnight Oud • Signature • Blossom", en: "3 perfumes: Midnight Oud • Signature • Blossom" },
    char: { ar: "شرقي فاخر • عصري أنيق • ناعم دافئ", en: "Oriental luxury • Modern elegance • Soft warmth" },
    story: { ar: "من سلطنة عُمان، تقدم سيلفرين مجموعة عبق الخليج، تجربة عطرية تجمع بين أصالة الذوق الخليجي وأناقة العطور العالمية.\n\nثلاث تركيبات عطرية مختارة بعناية، تمنحك تنوعاً عطرياً يرافقك في مختلف الأوقات والمناسبات، من الأناقة اليومية إلى الحضور الشرقي الفاخر.\n\nصُنعت المجموعة بتركيز عطري 30%، باستخدام كحول عضوي، وخضعت للتعتيق لمدة سبعة أشهر، لتقدم تجربة عطرية متجانسة داخل بوكس فاخر يليق بالاستخدام الشخصي والإهداء.",
             en: "From the Sultanate of Oman, Silverin presents Abaq Al Khaleej — a fragrance experience that unites authentic Gulf taste with the elegance of international perfumery.\n\nThree carefully selected compositions give you a wardrobe of scents for every moment and occasion, from everyday elegance to a rich oriental presence.\n\nCrafted at a 30% fragrance concentration with organic alcohol and aged for seven months, the collection offers a harmonious experience in a luxurious box, worthy of personal use and gifting." },
    personas: [
      { k: "Midnight Oud", img: "pf_midnight", t: { ar: "غموض شرقي بحضور لا يُنسى.", en: "Oriental mystery with an unforgettable presence." },
        d: { ar: "عطر يعكس فخامة الذوق الشرقي، بشخصية عطرية غنية تجمع بين عمق العود والدفء والأناقة. اختيار مميز لعشّاق الروائح الفاخرة والمناسبات الخاصة والأمسيات الراقية.", en: "A fragrance that reflects the richness of oriental taste — a deep, warm and elegant character built around oud. A distinguished choice for lovers of luxurious scents, special occasions and refined evenings." },
        c: { ar: "شرقي • عودي • دافئ • فخم", en: "Oriental • Oud • Warm • Luxurious" } },
      { k: "Signature", img: "pf_signature", t: { ar: "أناقة عصرية تعبّر عن شخصيتك.", en: "Modern elegance that expresses who you are." },
        d: { ar: "شخصية عطرية تجمع بين الانتعاش والأناقة الخشبية واللمسات الزهرية، بحضور متوازن يناسب الاستخدام اليومي والعمل والمناسبات.", en: "A character that brings together freshness, woody elegance and floral touches — a balanced presence for every day, the office and occasions." },
        c: { ar: "منعش • خشبي • زهري • عصري", en: "Fresh • Woody • Floral • Modern" } },
      { k: "Blossom", img: "pf_blossom", t: { ar: "دفء ساحر بلمسة من الأنوثة.", en: "Enchanting warmth with a feminine touch." },
        d: { ar: "عطر بشخصية ناعمة وجذابة تجمع بين الحلاوة الدافئة واللمسات الزهرية والإحساس الكريمي الأنيق، لتمنحك حضوراً مميزاً في لحظاتك الخاصة.", en: "A soft, captivating character that blends warm sweetness, floral touches and an elegant creamy feel — a distinctive presence for your special moments." },
        c: { ar: "حلو • دافئ • زهري • كريمي", en: "Sweet • Warm • Floral • Creamy" } }
    ],
    hl: { ar: ["Extrait de Parfum • تركيز عطري 30%", "تعتيق 7 أشهر • كحول عضوي", "3 عطور في بوكس فاخر للإهداء"], en: ["Extrait de Parfum • 30% concentration", "Aged 7 months • Organic alcohol", "3 perfumes in a luxury gift box"] } },

  { id: "box-inc", slug: "abaq-bakhoor-box", cat: "gifts", img: "bbox", gallery: ["bbox", "bbox_2", "h_col"],
    price: 200, type: "burn", gift: true, fam: ["oud"], int: 2, use: ["home", "gift"], rel: ["box-perf", "oud-dahn", "luban", "diwan"],
    name: { ar: "بوكس بخور عبق الخليج", en: "Abaq Al Khaleej Bakhoor Box" },
    tag: { ar: "VIP Collection", en: "VIP Collection" },
    ds: { ar: "3 أنواع بخور: عود الشموخ • عود ريسوت • عود الديوان.", en: "3 bakhoor: Al Shumookh Oud • Raysut Oud • Al Diwan Oud." },
    sp: { ar: "3 علب بخور", en: "3 bakhoor jars" },
    contents: { ar: "3 علب: عود الشموخ • عود ريسوت • عود الديوان", en: "3 jars: Al Shumookh Oud • Raysut Oud • Al Diwan Oud" },
    char: { ar: "عودي • شرقي", en: "Oud • Oriental" },
    story: { ar: "ثلاث أنواع بخور في بوكس واحد: عود الشموخ، عود ريسوت، وعود الديوان. كل علبة بطابعها، في بوكس فاخر يليق بمجلسك أو بهدية تفرّح.",
             en: "Three bakhoor in one box — Al Shumookh, Raysut and Al Diwan oud. Each jar with its own character, presented in a luxurious box worthy of your majlis or a gift to delight." },
    hl: { ar: ["عود الشموخ • عود ريسوت • عود الديوان", "بوكس فاخر جاهز للإهداء", "3 علب بخور"], en: ["Al Shumookh • Raysut • Al Diwan", "Luxury gift-ready box", "3 bakhoor jars"] } },

  { id: "spray", slug: "abaq-home-sprays", cat: "home", img: "spray",
    gallery: ["spray", "sp_blossom", "sp_signature", "sp_midnight", "spray_majlis", "spray_living"],
    price: 70, type: "spray", fam: ["any"], int: 1, use: ["home", "gift"], rel: ["choc", "ghazal", "box-perf", "diwan"],
    variants: ["Blossom", "Signature", "Midnight Oud"],
    vinfo: {
      "Blossom":      { img: "sp_blossom",   ar: "عبق ناعم يجمع بين اللمسات الزهرية والفاكهية والطابع الكريمي الدافئ، ليضفي على المنزل أجواءً مريحة وأنيقة.", en: "A soft scent blending floral and fruity touches with a warm, creamy character — bringing a calm, elegant mood to the home.",
                        c: { ar: "زهري • فاكهي • كريمي • دافئ", en: "Floral • Fruity • Creamy • Warm" } },
      "Signature":    { img: "sp_signature", ar: "رائحة أنيقة تجمع بين الانتعاش العطري واللمسات الخشبية والراتنجية الدافئة، لتمنح المكان إحساساً بالنظافة والرقي والفخامة الهادئة.", en: "An elegant blend of aromatic freshness with warm woody and resinous touches — leaving a space feeling clean, refined and quietly luxurious.",
                        c: { ar: "خشبي • عطري • منعش • راتنجي", en: "Woody • Aromatic • Fresh • Resinous" } },
      "Midnight Oud": { img: "sp_midnight",  ar: "عبق شرقي جريء يجمع بين الطابع الفاكهي الاستوائي وعمق العود واللمسات الجلدية الدافئة، ليمنح المجالس وصالات الاستقبال أجواءً عطرية فاخرة.", en: "A bold oriental scent combining tropical fruitiness, the depth of oud and warm leathery touches — giving majlis and reception rooms a luxurious atmosphere.",
                        c: { ar: "عودي • فاكهي • جلدي • شرقي", en: "Oud • Fruity • Leathery • Oriental" } }
    },
    name: { ar: "مرشات عبق الخليج", en: "Abaq Al Khaleej Home & Linen Sprays" },
    tag: { ar: "أي 3 بـ 150", en: "Any 3 for AED 150" },
    ds: { ar: "معطّر جو ومفارش… رشّة وحدة تغيّر جو المكان.", en: "Home & linen spray — one spritz changes the mood of a room." },
    sp: { ar: "300 مل • اختر الريحة", en: "300 ml • choose a scent" },
    safety: { ar: "جرّب المرش أولاً على جزء غير ظاهر من القماش قبل الاستخدام.", en: "Test on a hidden area of the fabric before use." },
    story: { ar: "ثلاث روائح لبيتك، لكل واحدة شخصيتها: Blossom الناعمة، Signature الأنيقة، وMidnight Oud الشرقية. للمفارش والستائر والمجالس… واختر أي 3 بـ 150 درهم.",
             en: "Three scents for your home, each with its own personality: soft Blossom, elegant Signature and oriental Midnight Oud. For linens, curtains and the majlis — pick any 3 for AED 150." },
    hl: { ar: ["300 مل لكل مرش", "للجو والمفارش والستائر", "أي 3 مرشات بـ 150 درهم"], en: ["300 ml per bottle", "For rooms, linens & curtains", "Any 3 sprays for AED 150"] } },
  { id: "oud-dahn", slug: "dahn-al-oud", cat: "oud", img: "dahn", gallery: ["dahn", "dahn_2", "h_oud"],
    price: 150, stock: false, type: "burn", hot: true, fam: ["oud"], int: 3, use: ["me", "gift"], rel: ["oud-sheikh", "oud-fr", "diwan", "box-inc"],
    name: { ar: "عود دهن العود المعتّق", en: "Aged Dahn Al Oud" },
    tag: { ar: "الأكثر مبيعاً", en: "Best seller" },
    ds: { ar: "ريحة عود خام أصيلة… وثبات يدوم أكثر من يوم.", en: "Authentic raw-oud character that lingers for more than a day." },
    sp: { ar: "80 جرام • حوالي 7 تولة", en: "80 g • approx. 7 tola" },
    char: { ar: "عودي أصيل • فخامة شرقية", en: "Authentic oud • Oriental richness" },
    notes: { ar: ["دهن العود"], en: ["Dahn al oud"] },
    story: { ar: "عود معطّر بطابع عودي أصيل، يملأ المجلس بفخامة شرقية من أول جمرة، وثباته يدوم أكثر من يوم. هو الأكثر مبيعاً عند سيلفرين، والخيار اللي يرجع له عشّاق العود.",
             en: "Perfumed agarwood with an authentic oud character that fills the majlis with oriental richness from the first ember, lingering for more than a day. It is Silverin’s best seller — the one oud lovers come back to." },
    hl: { ar: ["ثبات يدوم أكثر من يوم", "طابع عودي أصيل", "الأكثر مبيعاً عندنا"], en: ["Lingers for more than a day", "Authentic oud character", "Our best seller"] } }
];

/* العروض الثنائية: تتحسب تلقائياً لو المنتجين في السلة */
export const BUNDLES = [
  { id: "b-full", slug: "offer-full-abaq-collection", manual: true,
    items: ["box-perf", "box-inc", "diwan", "spray", "spray", "spray"], opts: ["", "", "", "Blossom", "Signature", "Midnight Oud"],
    price: 499, img: "full_col", gallery: ["full_col", "pbox", "bbox", "diwan", "spray", "gift"], featured: true, free: true, gift: true,
    name: { ar: "الكوليكشن الكامل — عبق الخليج", en: "The Complete Abaq Al Khaleej Collection" },
    note: { ar: "بوكس العطور + بوكس البخور + ديوان الخليج + 3 مرشات… في تغليف هدية وتوصيل مجاني", en: "Perfume box + bakhoor box + Diwan Al Khaleej + 3 home sprays — gift-wrapped, free delivery" } },
  { id: "b-gift9", slug: "offer-perfumes-diwan", items: ["box-perf", "diwan"], price: 250, img: "o_gift9", gallery: ["o_gift9", "pbox", "diwan_bottles", "diwan_open", "diwan"], featured: true, free: true, gift: true,
    name: { ar: "بوكس عطور عبق الخليج + بوكس ديوان الخليج", en: "Abaq Perfume Box + Diwan Al Khaleej Box" },
    note: { ar: "محتار شو تهدي؟ اهدِ تسع روائح… 3 عطور و3 مسك و3 دهن عود، وتوصيل مجاني", en: "Not sure what to gift? Give nine scents: 3 perfumes, 3 musks and 3 oud oils — free delivery" } },
  { id: "b-boxes", slug: "offer-abaq-collection", items: ["box-perf", "box-inc"], price: 350, img: "h_col", gallery: ["h_col", "pbox", "bbox", "gift"], featured: true, gift: true,
    name: { ar: "كوليكشن عبق الخليج", en: "Abaq Al Khaleej Collection" },
    note: { ar: "العطور والبخور… هدية متكاملة", en: "Perfumes and bakhoor — a complete gift" } },
  { id: "b-diwan", off: true, manual: true, slug: "offer-diwan-dahn-al-oud", items: ["diwan", "oud-dahn"], price: 250, img: "o_diwan", gallery: ["o_diwan", "diwan_open", "diwan_bottles", "dahn_2", "diwan", "dahn"], featured: true, free: true, gift: true,
    name: { ar: "ديوان الخليج + عود دهن العود", en: "Diwan Al Khaleej + Dahn Al Oud" },
    note: { ar: "المسك ودهن العود مع الأكثر مبيعاً… وتوصيل مجاني", en: "Musk & dahn al oud with our best seller — free delivery" } },
  { id: "b-oud", off: true, manual: true, slug: "offer-oud-duo", items: ["oud-dahn", "oud-sheikh"], price: 250, gallery: ["dahn", "sheikh", "sheikh_2", "dahn_2"],
    name: { ar: "عرض العود الفاخر", en: "Luxury Oud Duo" },
    note: { ar: "الأكثر مبيعاً مع عود الشيخ عبدالله", en: "Our best seller with Sheikh Abdullah Oud" } },
  { id: "b-frghz", off: true, manual: true, slug: "offer-french-oud-ghazal", items: ["oud-fr", "ghazal"], price: 200, gallery: ["fr", "ghz", "fr_2", "ghz_2"],
    name: { ar: "العود الفرنسي ودخون غزال", en: "French Oud & Ghazal" },
    note: { ar: "عود معتّق سنة مع دخون بنفحات فرنسية", en: "One-year aged oud with French-note bakhoor" } },
  { id: "b-oudfr", slug: "offer-sheikh-french-oud", items: ["oud-sheikh", "oud-fr"], price: 250, img: "o_duo", gallery: ["o_duo", "sheikh", "fr", "sheikh_2", "fr_2"], featured: true, free: true, gift: true,
    name: { ar: "عود الشيخ عبدالله + العود الفرنسي المعتّق", en: "Sheikh Abdullah Oud + Aged French Oud" },
    note: { ar: "شتاك يبيله عود فاخر يفتح النفس… واحد لمجلسك وواحد لثوبك، وتوصيل مجاني", en: "A winter worthy of fine oud: one for your majlis, one for your clothes — free delivery" } },
  { id: "b-chocghz", off: true, manual: true, slug: "offer-bakhoor-duo", items: ["choc", "ghazal"], price: 200, gallery: ["choc_2", "ghz_2", "choc", "ghz"],
    name: { ar: "عرض الدخون", en: "Bakhoor Duo" },
    note: { ar: "الشوكليت الحصري مع غزال الفرنسي", en: "Signature chocolate with Ghazal French" } }
];

/* عروض الكمية */
export const SETS = [
  { id: "spray", n: 3, price: 150, ar: "عرض 3 مرشات", en: "3 sprays offer" },
  { id: "diwan", n: 2, price: 250, ar: "عرض 2 بوكس ديوان الخليج", en: "2 Diwan boxes offer" },
  // دخون الشوكليت (معتمد): علبة 130 • علبتين 230 • 3 علب 330 — الأكبر يتحسب أول
  { id: "choc", n: 3, price: 330, ar: "عرض 3 علب دخون الشوكليت", en: "3 Velvet Chocolate boxes offer" },
  { id: "choc", n: 2, price: 230, ar: "عرض علبتين دخون الشوكليت", en: "2 Velvet Chocolate boxes offer" }
];

export const EMIRATES = [
  { ar: "دبي", en: "Dubai" }, { ar: "أبوظبي", en: "Abu Dhabi" }, { ar: "الشارقة", en: "Sharjah" }, { ar: "عجمان", en: "Ajman" },
  { ar: "رأس الخيمة", en: "Ras Al Khaimah" }, { ar: "الفجيرة", en: "Fujairah" }, { ar: "أم القيوين", en: "Umm Al Quwain" }, { ar: "العين", en: "Al Ain" }
];

/* آراء العملاء الحقيقية فقط (من سكرين شوت واتساب/إنستغرام بموافقة العميل):
   REVIEWS.push({ name:"…", em:"دبي", text:"…", photo:"rev1" , product:"oud-dahn" })
   photo = اسم صورة داخل assets/p (اختياري) */
export const REVIEWS = [];

export const HERO = [
  { b: "b-full", img: "full_col", eyebrow: { ar: "العرض الأقوى • توصيل مجاني", en: "Best offer • Free delivery" },
    title: { ar: "كوليكشن عبق الخليج الكامل", en: "The Complete Abaq Al Khaleej Collection" },
    text: { ar: "عطور + بخور + ديوان الخليج + 3 مرشات… 15 قطعة في تغليف هدية فاخر.", en: "Perfumes + bakhoor + Diwan Al Khaleej + 3 sprays — 15 pieces, luxuriously gift-wrapped." } },
  { b: "b-boxes", img: "h_col", eyebrow: { ar: "عرض البوكسين", en: "Two-box offer" },
    title: { ar: "كوليكشن عبق الخليج", en: "Abaq Al Khaleej Collection" },
    text: { ar: "بوكس العطور + بوكس البخور… هدية متكاملة في تغليف فاخر.", en: "The perfume box + the bakhoor box — a complete gift, beautifully presented." } },
  { b: "b-diwan", img: "o_diwan", eyebrow: { ar: "جديد • توصيل مجاني", en: "New • Free delivery" },
    title: { ar: "ديوان الخليج + عود دهن العود", en: "Diwan Al Khaleej + Dahn Al Oud" },
    text: { ar: "3 مسك فاخر و3 دهن عود مع العود الأكثر مبيعاً… بسعر واحد.", en: "3 fine musks and 3 dahn al oud with our best-selling oud — one price." } },
  { p: "oud-dahn", img: "h_oud", eyebrow: { ar: "الأكثر مبيعاً", en: "Best seller" },
    title: { ar: "عود دهن العود المعتّق", en: "Aged Dahn Al Oud" },
    text: { ar: "ريحة عود خام أصيلة وثبات يدوم أكثر من يوم.", en: "Authentic raw oud that lingers for more than a day." } },
  { p: "choc", img: "choc", eyebrow: { ar: "تركيبة حصرية", en: "Signature blend" },
    title: { ar: "دخون الشوكليت الفاخر", en: "Velvet Chocolate Bakhoor" },
    text: { ar: "شوكليت دافئ مع الفانيلا ولمسات المسك… ما تلقاه إلا عندنا.", en: "Warm chocolate, vanilla and soft musk — only at Silverin." } },
  { p: "spray", img: "h_spray", eyebrow: { ar: "عبق لكل زاوية", en: "For every corner" },
    title: { ar: "مرشات عبق الخليج", en: "Abaq Al Khaleej Home Sprays" },
    text: { ar: "Blossom • Signature • Midnight Oud — أي 3 مرشات بـ 150 درهم بدل 210.", en: "Blossom • Signature • Midnight Oud — any 3 for AED 150 instead of 210." } }
];
export const VIDEOS = ["full_col", "h_col", "h_oud", "choc", "h_spray"];

export const MARQ = {
  ar: ["من عُمان، نصنع الفخامة", "عود معتّق", "توصيل مجاني من 300 درهم", "لبان ظفاري درجة أولى", "جديد: بوكس ديوان الخليج", "لكل رائحة حكاية"],
  en: ["From Oman, we craft luxury", "Aged agarwood", "Free delivery from AED 300", "First-grade Dhofari frankincense", "New: Diwan Al Khaleej box", "Every scent has a story"]
};

export const USE = {
  burn:    { ar: "ضع قطعة صغيرة على الفحم أو المبخرة الكهربائية، واستمتع بالعبق.", en: "Place a small piece on charcoal or an electric burner and enjoy." },
  perfume: { ar: "رشّ على نقاط النبض وعلى الملابس من مسافة قريبة لثبات أطول.", en: "Spray on pulse points and clothing from close range for longer wear." },
  spray:   { ar: "رشّ على المفارش والستائر والكنب من مسافة 30 سم تقريباً.", en: "Spray on linens, curtains and sofas from about 30 cm." },
  oil:     { ar: "ضع قليلاً على نقاط النبض أو على الملابس، ويمكن تمزجه مع عطرك المفضل.", en: "Apply a little to pulse points or clothing; it can be layered with your favourite perfume." }
};
/* التخزين والتحذيرات حسب طبيعة المنتج (مش تحذير موحد للكل) */
export const STORAGE = {
  burn:    { ar: "يُحفظ في علبته مغلقاً بإحكام، في مكان جاف وبارد بعيداً عن الشمس والرطوبة.", en: "Keep tightly closed in its box, in a cool, dry place away from sunlight and humidity." },
  perfume: { ar: "يُحفظ مغلقاً في مكان بارد بعيداً عن الشمس المباشرة والحرارة.", en: "Keep closed in a cool place, away from direct sunlight and heat." },
  spray:   { ar: "يُحفظ مغلقاً في مكان بارد بعيداً عن الشمس والحرارة.", en: "Keep closed in a cool place, away from sunlight and heat." },
  oil:     { ar: "تُحفظ الزجاجات مغلقة وقائمة، في مكان بارد بعيداً عن الشمس.", en: "Keep bottles closed and upright, in a cool place away from sunlight." }
};
export const WARN = {
  burn:    { ar: "للتبخير فقط وليس للأكل • استخدمه في مكان جيد التهوية • لا تترك الفحم أو المبخرة مشتعلة دون مراقبة، وضعها على سطح مقاوم للحرارة بعيداً عن الستائر والمواد القابلة للاشتعال • يُحفظ بعيداً عن متناول الأطفال • من لديه ربو أو حساسية في الجهاز التنفسي يستخدمه بحذر.",
             en: "For burning only — not for consumption • Use in a well-ventilated space • Never leave charcoal or a burner unattended; place it on a heat-resistant surface away from curtains and flammable materials • Keep out of reach of children • Use with care if you have asthma or respiratory sensitivity." },
  perfume: { ar: "للاستخدام الخارجي فقط • قابل للاشتعال: يُحفظ بعيداً عن الحرارة واللهب • تجنّب ملامسة العينين والبشرة المتهيجة • أوقف الاستخدام إذا ظهر أي تهيج • يُحفظ بعيداً عن متناول الأطفال.",
             en: "For external use only • Flammable: keep away from heat and flame • Avoid contact with eyes and irritated skin • Discontinue use if irritation occurs • Keep out of reach of children." },
  spray:   { ar: "للمفارش والأقمشة والجو فقط — لا يُرش على الجلد أو باتجاه الوجه • جرّبه أولاً على جزء غير ظاهر من القماش • لا يُرش قرب مصدر حرارة أو لهب • يُحفظ بعيداً عن متناول الأطفال والحيوانات الأليفة.",
             en: "For fabrics, linens and rooms only — do not spray on skin or towards the face • Test on a hidden area of fabric first • Do not spray near heat or flame • Keep out of reach of children and pets." },
  oil:     { ar: "للاستخدام الخارجي فقط • جرّب كمية صغيرة على جزء من الجلد أولاً • تجنّب ملامسة العينين • قد يترك أثراً على الأقمشة الفاتحة • يُحفظ بعيداً عن متناول الأطفال.",
             en: "For external use only • Patch-test a small amount on skin first • Avoid contact with eyes • May mark light-coloured fabrics • Keep out of reach of children." }
};
export const TYPE_NAME = {
  burn: { ar: "للتبخير", en: "For burning (bakhoor)" }, perfume: { ar: "عطور شخصية", en: "Personal perfume" },
  spray: { ar: "معطّر جو ومفارش", en: "Home & linen spray" }, oil: { ar: "زيوت عطرية", en: "Perfume oils" }
};

export const OCCASIONS = [
  { id: "eid",  ar: "عيد",        en: "Eid",          msg: { ar: "عيدكم مبارك وعساكم من عوّاده", en: "Eid Mubarak — wishing you joy and blessings" } },
  { id: "wed",  ar: "زواج",       en: "Wedding",      msg: { ar: "ألف مبروك… بالرفاه والبنين", en: "Congratulations on your wedding — wishing you a lifetime of happiness" } },
  { id: "baby", ar: "مولود",      en: "New baby",     msg: { ar: "مبروك المولود… يتربى في عزّكم", en: "Congratulations on your new arrival" } },
  { id: "thx",  ar: "شكر وتقدير", en: "Thank you",    msg: { ar: "شكراً من القلب… هدية بسيطة تليق بك", en: "A small thank-you from the heart" } },
  { id: "home", ar: "بيت جديد",   en: "New home",     msg: { ar: "مبروك البيت الجديد… عساه بيت سعادة", en: "Congratulations on your new home" } },
  { id: "any",  ar: "بدون مناسبة", en: "Just because", msg: { ar: "", en: "" } }
];

export const FAQ = [
  { q: { ar: "كيف أطلب؟", en: "How do I order?" },
    a: { ar: "أضف المنتجات للسلة، اكتب بيانات التوصيل، واضغط «أرسل الطلب واتساب». تنفتح محادثة فيها طلبك جاهز برقم طلب… تضغط إرسال، والطلب يتأكد بعد ما نرد عليك.",
         en: "Add products to your cart, enter delivery details and tap “Send order on WhatsApp”. A chat opens with your order and order number ready — tap send, and your order is confirmed once we reply." } },
  { q: { ar: "ما طرق الدفع المتاحة؟", en: "Which payment methods are available?" }, pay: true },
  { q: { ar: "كم رسوم التوصيل؟", en: "How much is delivery?" },
    a: { ar: "توصيل سريع لجميع الإمارات. التوصيل مجاني للطلبات من 300 درهم قبل الخصم، ولمنتجات وعروض مختارة مثل بوكس ديوان الخليج. غير كذا رسوم التوصيل 25 درهم.",
         en: "Fast delivery across the UAE. Free delivery on orders of AED 300 or more before discounts, and on selected products and offers such as the Diwan Al Khaleej box. Otherwise delivery is AED 25." } },
  { q: { ar: "كيف تشتغل العروض والأكواد؟", en: "How do offers and codes work?" },
    a: { ar: "العروض تتحسب تلقائياً في السلة. وعندك كود VIP50: خصم 50 درهم للطلبات من 500 درهم، يتحسب على المبلغ بعد العروض.",
         en: "Offers apply automatically in your cart. You can also use VIP50 — AED 50 off orders from AED 500, calculated after offers." } },
  { q: { ar: "أقدر أرسل الطلب هدية؟", en: "Can I send my order as a gift?" },
    a: { ar: "أكيد. فعّل «الطلب هدية» في السلة: اكتب اسم المُهدى إليه ورقمه ونص البطاقة، وتقدر تخفي الأسعار من رسالة الهدية.",
         en: "Of course. Turn on “This is a gift” in the cart: add the recipient’s name and number and your card message, and you can hide prices from the gift note." } }
];
