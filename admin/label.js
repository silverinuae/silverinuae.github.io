/* Silverin admin: shipping label 4x6 in (101.6x152.4 mm) for thermal printers (black on white).
   window.slvLabel(order) opens a print view and calls print(). No data leaves the browser. */
(function () {
  "use strict";
  var C128 = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Code 128 (set B) as an SVG of black bars
  function barcode(text) {
    var s = String(text || "").replace(/[^\x20-\x7e]/g, "");
    var vals = [104], sum = 104, i;
    for (i = 0; i < s.length; i++) { var v = s.charCodeAt(i) - 32; vals.push(v); sum += v * (i + 1); }
    vals.push(sum % 103); vals.push(106);
    var x = 10, rects = "";
    vals.forEach(function (v) {
      var p = C128[v];
      for (var j = 0; j < p.length; j++) {
        var w = +p[j];
        if (j % 2 === 0) rects += '<rect x="' + x + '" y="0" width="' + w + '" height="1"/>';
        x += w;
      }
    });
    var total = x + 10;
    return '<svg class="bc" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' 1" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#000">' + rects + "</svg>";
  }

  function money(v) {
    var n = Number(v) || 0;
    return (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function dateStr(d) {
    try {
      return new Date(d).toLocaleDateString("en-GB", { timeZone: "Asia/Dubai", day: "2-digit", month: "2-digit", year: "numeric" });
    } catch (e) { return ""; }
  }

  // ===== تصميم البوليصة (v2): منطقة التوصيل والمبلغ أول شي يشوفه المندوب، QR لواتساب العميل، تشييك المحتويات =====
  // منطقة التوصيل: تقبل العربي والإنجليزي وطرق الكتابة المختلفة (أبو ظبي / ابوظبي / Abu Dhabi …)
  var ZN = [["DXB", "Dubai", ["دبي", "dubai"]], ["AUH", "Abu Dhabi", ["ابوظبي", "abudhabi"]], ["SHJ", "Sharjah", ["الشارقه", "شارقه", "sharjah", "sharjha"]],
    ["AJM", "Ajman", ["عجمان", "ajman"]], ["RAK", "Ras Al Khaimah", ["راسالخيمه", "رسالخيمه", "rasalkhaimah", "rak"]], ["FUJ", "Fujairah", ["الفجيره", "فجيره", "fujairah", "fujaira"]],
    ["UAQ", "Umm Al Quwain", ["امالقيوين", "ummalquwain"]], ["AAN", "Al Ain", ["العين", "alain"]], ["KSA", "Saudi Arabia", ["السعوديه", "saudi", "ksa"]]];
  function zone(em) {
    var k = window.slvNorm(em).replace(/[^a-z\u0621-\u064a]/g, "");
    if (!k) return null;
    var hit = null, len = 0;
    ZN.forEach(function (z) {
      z[2].forEach(function (a) {
        if ((k === a || (a.length >= 4 && k.indexOf(a) >= 0)) && a.length > len) { hit = z; len = a.length; }
      });
    });
    return hit ? [hit[0], hit[1]] : null;
  }
  // العين تتبع أبوظبي إدارياً، بس لها منطقة توصيل خاصة: لو الإمارة أبوظبي (أو فاضية) والعنوان فيه «العين» → AAN
  function zoneOf(em, addr) {
    var z = zone(em);
    if (!z || z[0] === "AUH") {
      var a = " " + String(addr || "").replace(/[^\u0621-\u064aA-Za-z]+/g, " ") + " ";
      var w = a.trim().split(" ");
      if (w[0] === "العين" || w[0] === "عين" || / مدينه العين | مدينة العين /.test(a) || /^ ?al ?ain /i.test(a)) return ["AAN", "Al Ain"];
    }
    return z;
  }
  function waNum(p) {
    var d = String(p || "").replace(/\D/g, "");
    if (/^05\d{8}$/.test(d)) d = "971" + d.slice(1);
    else if (/^5\d{8}$/.test(d)) d = "971" + d;
    else if (/^00/.test(d)) d = d.slice(2);
    return d.length >= 9 ? d : "";
  }
  // QR كـ SVG (مكتبة qrcode-generator، MIT) — لو ما انحملت المكتبة تطلع البوليصة بدون QR
  function qrSvg(text) {
    var Q = (typeof window !== "undefined" && window.qrcode) || (typeof qrcode !== "undefined" ? qrcode : null);
    if (!Q || !text) return "";
    try {
      var q = Q(0, "M"); q.addData(text, "Byte"); q.make();
      var n = q.getModuleCount(), d = "";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
      return '<svg class="qr" xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' + (n + 4) + " " + (n + 4) + '" shape-rendering="crispEdges"><path d="' + d + '" fill="#000"/></svg>';
    } catch (e) { return ""; }
  }
  var GLASS = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10l-1 8a4 4 0 0 1-8 0z"/><path d="M12 15v6M8 21h8"/><path d="M10.5 6.5l1.5 2-1 1.5 1.5 1.5"/></svg>';
  var PH = '<svg class="ic s" viewBox="0 0 24 24" fill="#000"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>';

  var CSS = [
    "@page{size:4in 6in;margin:0}",
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "body{font-family:system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif}",
    ".lbl{width:4in;height:152mm;padding:3mm 3.5mm 2.5mm;overflow:hidden;display:flex;flex-direction:column;gap:1.6mm;direction:rtl;background:#fff;page-break-after:always;break-after:page}",
    ".lbl:last-child{page-break-after:auto;break-after:auto}",
    ".hd,.hero,.typ,.bcw,.ft{flex:none}",
    ".hd{display:flex;align-items:center;justify-content:space-between;gap:2mm;padding-bottom:1.4mm;border-bottom:.35mm solid #000}",
    ".br{display:flex;align-items:center;gap:2mm}",
    ".br img{height:10.5mm;width:auto;filter:grayscale(1) contrast(4)}",
    ".bn{white-space:nowrap;font:800 9.5pt/1.15 system-ui,Arial,sans-serif;letter-spacing:.6px;direction:ltr;text-align:left}",
    ".bn small{display:block;font-weight:500;font-size:7pt;letter-spacing:.2px}",
    ".mt{text-align:left;direction:ltr;font-size:7.5pt;line-height:1.3}",
    ".mt b{display:inline-block;background:#000;color:#fff;border-radius:1mm;padding:.3mm 1.6mm;font-size:8.5pt;margin-bottom:.4mm}",
    ".hero{display:table;table-layout:fixed;width:100%;height:25mm;border-collapse:separate;border-spacing:0}",".hero>.gp{display:table-cell;width:2mm}",
    ".zn{display:table-cell;width:37mm;vertical-align:middle;border:.8mm solid #000;border-radius:2.2mm;text-align:center;padding:1mm}",
    ".zn .cd{font:900 25pt/1 'Arial Black',Arial,sans-serif;letter-spacing:1.5px;direction:ltr}",
    ".zn .zr{font-size:11pt;font-weight:800;margin-top:1mm;line-height:1.1}",
    ".zn .ze{font-size:7pt;direction:ltr;letter-spacing:.5px;text-transform:uppercase}",
    ".zn .cap,.pay .cap{font-size:6.5pt;font-weight:700;letter-spacing:.6px;direction:ltr;opacity:.9}",
    ".pay{display:table-cell;vertical-align:middle;overflow:hidden;border-radius:2.2mm;text-align:center;padding:1mm 2mm}",
    ".pay.cod{background:#000;color:#fff}",
    ".pay.cod .am{font:900 26pt/1 Arial,sans-serif;direction:ltr}",
    ".pay.cod .am small{font-size:10pt;font-weight:800;margin-left:1.2mm}",
    ".pay.cod .ar{font-size:10pt;font-weight:800;margin-top:.6mm}",
    ".pay.ok,.pay.no{border:.8mm solid #000}",
    ".pay.ok .ck{font:900 17pt/1.1 Arial,sans-serif;direction:ltr}",
    ".pay .ar2{font-size:10.5pt;font-weight:800;margin-top:.4mm}",
    ".pay .en{font-size:7pt;direction:ltr;margin-top:.3mm}",
    ".typ{background:#000;color:#fff;border-radius:1.5mm;display:flex;justify-content:space-between;align-items:center;padding:1mm 3mm;font-size:12pt;font-weight:800}",
    ".typ small{font-size:8pt;letter-spacing:1px;direction:ltr}",
    ".to{display:flex;gap:2.5mm;flex:0 1 auto;min-height:0;overflow:hidden;border:.35mm solid #000;border-radius:2mm;padding:1.6mm 2.2mm}",
    ".tw{flex:1;min-width:0}",
    ".tl{font-size:7pt;font-weight:700;letter-spacing:.5px;display:flex;align-items:center;gap:1.5mm}",
    ".gf{border:.35mm solid #000;border-radius:5mm;padding:0 1.8mm;font-size:7.5pt}",
    ".nm{font-size:15.5pt;font-weight:900;line-height:1.15;overflow:hidden;max-height:2.3em;margin-top:.4mm}",
    ".ph{display:flex;align-items:center;gap:1.2mm;font:800 14pt/1.25 'Courier New',monospace;direction:ltr;justify-content:flex-end}",
    ".ad{font-size:10pt;font-weight:600;line-height:1.3;overflow:hidden;max-height:3.9em}",
    ".nt{margin-top:.8mm;border-top:.3mm dashed #000;padding-top:.6mm;font-size:8.5pt;line-height:1.3;overflow:hidden;max-height:2.6em}",
    ".qw{flex:none;width:23mm;text-align:center;font-size:6.3pt;line-height:1.2;font-weight:700}",
    ".qr{width:23mm;height:23mm;display:block}",
    ".it{flex:1 1 0;min-height:0;overflow:hidden;font-size:10pt;line-height:1.3}",
    ".ih{display:table;width:100%;table-layout:fixed;font-size:8.5pt;font-weight:800;border-bottom:.3mm solid #000;padding-bottom:.6mm}",".ih>span{display:table-cell;vertical-align:middle}",
    ".ih>.fr{text-align:left;font-size:7.5pt;font-weight:800;white-space:nowrap}",".fr .ic{vertical-align:middle;margin-left:1mm}",
    ".ic{width:4.2mm;height:4.2mm;flex:none}.ic.s{width:3.6mm;height:3.6mm}",
    ".it ul{list-style:none;margin:.8mm 0 0;padding:0}",
    ".bk{margin-top:1.6mm;border:.45mm dashed #000;border-radius:1.6mm;padding:.8mm 1.6mm}",
    ".it li{display:flex;align-items:flex-start;gap:1.6mm;padding:.35mm 0}",
    ".it li i{flex:none;width:3.2mm;height:3.2mm;border:.35mm solid #000;border-radius:.6mm;margin-top:.6mm}",
    ".it li span{flex:1}",".it li span small{display:block;font-size:7.8pt;font-weight:600;line-height:1.25}",
    ".it li b{flex:none;font-size:9.5pt}",
    ".bcw{border-top:.6mm solid #000;padding-top:1.4mm;text-align:center}",
    ".bc{display:block;width:92mm;height:14mm;margin:0 auto}",
    ".on{display:flex;justify-content:space-between;align-items:baseline;direction:ltr;margin-top:.8mm}",
    ".on b{font:900 14pt/1 'Courier New',monospace;letter-spacing:1.2px}",
    ".on span{font-size:7.5pt}",
    ".ft{display:flex;justify-content:space-between;align-items:center;font-size:7pt;direction:ltr;border-top:.3mm solid #000;padding-top:1mm}",
    ".ft .rtl{direction:rtl}",
    "@media screen{body{background:#cfd3da;padding:10px}.lbl{margin:0 auto 12px;box-shadow:0 2px 10px rgba(0,0,0,.25)}",
    ".bar{max-width:4in;margin:0 auto 10px;direction:rtl;font-size:13px;line-height:1.5}",
    ".bar button{font:inherit;font-weight:700;padding:8px 18px;border:0;border-radius:8px;background:#14213d;color:#fff;cursor:pointer}}",
    "@media print{.bar{display:none!important}body{padding:0}}"
  ].join("");

  // نوع الفاتورة: بيع (بدون عنوان) / استبدال / استرجاع
  var OT = { exchange: { ar: "فاتورة استبدال", en: "EXCHANGE", s: "استبدال", se: "Exchange" }, "return": { ar: "فاتورة استرجاع", en: "RETURN", s: "استرجاع", se: "Return" } };
  window.slvOT = function (t) { return OT[t] || null; };

  // عدد القطع الفعلي للبند: العرض ينحسب بعدد مكوّناته (عرض فيه منتجين = قطعتين)
  function pcs(it) { return it.pcs != null ? it.pcs : (Number(it.q) || 0); }
  function li(it) {
    var sub = it.sub && it.sub.length ? "<small>" + it.sub.map(function (c) { return esc(c.n) + " &times;" + esc(c.q); }).join(" · ") + "</small>" : "";
    return "<li><i></i><span>" + esc(it.n) + sub + "</span><b>&times;" + esc(it.q) + "</b></li>";
  }
  // المبلغ اللي يحصّله المندوب: الإجمالي ناقص المدفوع مسبقاً، للدفع عند الاستلام فقط
  window.slvDue = function (o) {
    if (o.type === "return" || o.pm !== "cod" || o.ps === "paid" || o.ps === "refunded") return 0;
    return Math.max(0, Math.round(((Number(o.total) || 0) - (Number(o.paid) || 0)) * 100) / 100);
  };

  function one(o, i, n) {
    var items = (o.items || []).filter(function (it) { return !it.ret; });
    var back = (o.items || []).filter(function (it) { return it.ret; });
    var bcount = back.reduce(function (a, it) { return a + pcs(it); }, 0);
    var count = items.reduce(function (a, it) { return a + pcs(it); }, 0);
    // «زجاج · قابل للكسر» بس للطلبات اللي فيها دخون الشوكليت أو دخون غزال الفرنسي (حتى داخل العروض) — طلب أيمن
    var glass = items.some(function (it) {
      var names = [it.n].concat((it.sub || []).map(function (c) { return c.n; }));
      return names.some(function (x) { var k = window.slvNorm(x); return k.indexOf("شوكليت") >= 0 || k.indexOf("غزال") >= 0; });
    });
    var max = 6, shown = items.slice(0, items.length > max ? max - 1 : max).map(function (it) {
      return li(it);
    }).join("");
    if (items.length > max) shown += "<li><i></i><span>+ " + (items.length - max + 1) + " أصناف أخرى (في الفاتورة)</span></li>";
    var due = window.slvDue(o), cod = due > 0;
    var pay = cod
      ? '<div class="pay cod"><div class="cap">CASH ON DELIVERY</div><div class="am">' + esc(money(due)) + "<small>AED</small></div><div class=\"ar\">حصّل " + esc(money(due)) + " درهم من العميل</div>" +
        (Number(o.paid) > 0 ? '<div class="en">مدفوع مسبقاً ' + esc(money(o.paid)) + " من " + esc(money(o.total)) + "</div>" : "") + "</div>"
      : o.ps === "paid"
        ? '<div class="pay ok"><div class="ck">&#10003; PAID</div><div class="ar2">مدفوع مسبقاً</div><div class="en">لا تحصّل أي مبلغ · Do not collect</div></div>'
        : '<div class="pay no"><div class="ar2">لا يوجد مبلغ للتحصيل</div><div class="en">Nothing to collect</div></div>';
    var z = zoneOf(o.emirate, o.address);
    var zn = '<div class="zn"><div class="cap">DELIVERY ZONE</div>' + (z ? '<div class="cd">' + z[0] + "</div>" : "") +
      '<div class="zr">' + esc(z && z[0] === "AAN" ? "العين" : (o.emirate || "—")) + "</div>" + (z ? '<div class="ze">' + z[1] + "</div>" : "") + "</div>";
    var ty = OT[o.type];
    var wa = waNum(o.phone);
    var qr = wa ? qrSvg("https://wa.me/" + wa + "?text=" + encodeURIComponent("مرحباً، معك مندوب التوصيل لطلبك من سيلفرين " + (o.no || ""))) : "";
    var logo = location.origin + "/assets/logo-dark.png";
    return '<div class="lbl">' +
      '<div class="hd"><div class="br"><img class="lg" src="' + esc(logo) + '" alt="Silverin"><div class="bn">SILVERIN PERFUMES<small>silverinperfumes.com</small></div></div>' +
      '<div class="mt">' + (n > 1 ? "<b>" + (i + 1) + " / " + n + "</b><br>" : "") + esc(dateStr(o.at)) + "</div></div>" +
      '<div class="hero">' + zn + '<div class="gp"></div>' + pay + "</div>" +
      (ty ? '<div class="typ"><span>' + ty.ar + "</span><small>" + ty.en + "</small></div>" : "") +
      '<div class="to"><div class="tw"><div class="tl">المستلم · SHIP TO' + (o.gift ? '<span class="gf">هدية · GIFT</span>' : "") + "</div>" +
      '<div class="nm">' + esc(o.name) + '</div><div class="ph"><bdi dir="ltr">' + esc(o.phone) + "</bdi>" + PH + "</div>" +
      '<div class="ad">' + esc(o.address) + "</div>" +
      (o.note ? '<div class="nt"><b>ملاحظة:</b> ' + esc(o.note) + "</div>" : "") + "</div>" +
      (qr ? '<div class="qw">' + qr + "امسح للتواصل<br>واتساب العميل</div>" : "") + "</div>" +
      '<div class="it"><div class="ih"><span>المحتويات · ' + count + " قطعة</span>" + (glass ? "<span class=\"fr\">" + GLASS + "زجاج · قابل للكسر</span>" : "") + "</div><ul>" + shown + "</ul>" + (back.length ? '<div class="bk"><div class="ih"><span>&#8617; استلم من العميل · COLLECT</span><span class="fr">' + bcount + " قطعة</span></div><ul>" + back.slice(0, 3).map(li).join("") + "</ul></div>" : "") + "</div>" +
      '<div class="bcw">' + barcode(o.no) + '<div class="on"><span>ORDER</span><b>' + esc(o.no) + "</b><span>" + esc(PMN[o.pm] || "") + "</span></div></div>" +
      '<div class="ft"><span>FROM: Silverin Perfumes · +971 50 876 0798</span><span class="rtl">شكراً لاختيارك سيلفرين</span></div>' +
      "</div>";
  }
  var PMN = { cod: "COD", link: "PAY LINK", bank: "BANK" };

  function build(list) {
    var title = list.length === 1 ? list[0].no : list.length + " بوليصة";
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + "</title><style>" + CSS + "</style></head><body>" +
      '<div class="bar"><button id="pb" type="button">طباعة' + (list.length > 1 ? " (" + list.length + ")" : "") + '</button> &nbsp; اختر طابعة Phomemo، المقاس 4×6 إنش، الهوامش: بدون، الحجم 100%.</div>' +
      list.map(function (o, i) { return one(o, i, list.length); }).join("") + "</body></html>";
  }

  // بنود الطلب للعرض: الفاتورة اليدوية تُعرض من بنود فاتورتها (نفس اللي مكتوب في الفاتورة، حتى البنود المكتوبة باليد
  // اللي ما انربطت بمنتج)، وطلب الموقع من منتجاته.
  // العرض يطلع باسمه ومعه مكوّناته (من bundle_items اللي تحملها اللوحة في window.slvBI)
  window.slvComps = function (bid) { return (window.slvBI || []).filter(function (r) { return r.bundle_id === bid; }); };
  function lineOf(n, q, bid, linked, ret, nameOf) {
    var L = { n: n, q: q, linked: linked, ret: ret }, cs = bid ? window.slvComps(bid) : [];
    if (cs.length) {
      var k = Number(q) || 0;
      L.sub = cs.map(function (c) { return { n: nameOf ? nameOf({ id: c.product_id, opt: c.opt || "" }) : c.product_id, q: k * (Number(c.qty) || 1) }; });
      L.pcs = L.sub.reduce(function (a, c) { return a + c.q; }, 0);
    }
    return L;
  }
  window.slvLines = function (e, nameOf) {
    var inv = e && e.pricing && e.pricing.inv;
    if (e && e.kind && e.kind !== "web" && inv && inv.length) {
      return inv.map(function (l) { return lineOf(l.d, l.q, l.pid && l.b ? l.pid : null, !!l.pid, !!l.r, nameOf); });
    }
    return ((e && e.items) || []).map(function (f) { return lineOf(nameOf ? nameOf(f) : f.id, f.qty, f.bundle ? f.id : null, true, false, nameOf); });
  };
  // نفس الاسم بدون تشكيل/شدة وبدون فرق الهمزات والمسافات — عشان «المعتق» = «المعتّق» و«عبد الله» = «عبدالله»
  window.slvNorm = function (t) {
    return String(t || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647").replace(/[\s\u200c-\u200f]+/g, "").toLowerCase();
  };

  // ربط اسم مكتوب باليد بمنتج من القائمة (نفس الاسم أو قريب منه). يرجّع العنصر أو null لو ما فيه تطابق واضح.
  // cat: [{d, pid, b, opt, u}] — d اسم المنتج/العرض كما في القائمة
  function mkey(t) { return window.slvNorm(t).replace(/[^0-9a-zء-ي]/g, ""); }
  function bigr(s) { var a = []; for (var k = 0; k < s.length - 1; k++) a.push(s.substr(k, 2)); return a; }
  function dice(a, b) {
    var A = bigr(a), B = bigr(b), m = {}, hit = 0;
    if (!A.length || !B.length) return 0;
    A.forEach(function (x) { m[x] = (m[x] || 0) + 1; });
    B.forEach(function (x) { if (m[x] > 0) { m[x]--; hit++; } });
    return 2 * hit / (A.length + B.length);
  }
  window.slvMatch = function (text, cat) {
    var t = mkey(text);
    if (t.length < 3) return null;
    var E = (cat || []).filter(function (c) { return c && c.pid; }).map(function (c) { return { c: c, k: mkey(c.d) }; })
      .filter(function (e) { return e.k.length >= 3; });
    function one(list) { return list.length === 1 ? list[0].c : null; }
    // 1) نفس الاسم بعد توحيد الكتابة (همزات، تشكيل، مسافات)
    var ex = E.filter(function (e) { return e.k === t; });
    if (ex.length) return one(ex);
    // 2) اسم منتج أو عرض كامل موجود داخل اللي انكتب
    var inn = E.filter(function (e) { return t.indexOf(e.k) >= 0; });
    if (inn.length) {
      var bun = inn.filter(function (e) { return e.c.b; });
      if (bun.length) return one(bun);
      return one(inn.filter(function (e) {
        return !inn.some(function (o) { return o !== e && o.k.length > e.k.length && o.k.indexOf(e.k) >= 0; });
      }));
    }
    // 3) اللي انكتب جزء من اسم منتج واحد بس (مثل «ديوان الخليج»)
    if (t.length >= 4) {
      var sub = E.filter(function (e) { return e.k.indexOf(t) >= 0; });
      if (sub.length) {
        var subP = sub.filter(function (e) { return !e.c.b; });
        return one(subP.length ? subP : sub);
      }
    }
    // 4) أقرب اسم بالتشابه، بشرط يكون واضح عن الباقي
    var sc = E.map(function (e) { return { c: e.c, s: Math.min(t.length, e.k.length) / Math.max(t.length, e.k.length) >= 0.75 ? dice(t, e.k) : 0 }; }).sort(function (a, b) { return b.s - a.s; });
    if (sc.length && sc[0].s >= 0.72 && (sc.length < 2 || sc[0].s - sc[1].s >= 0.12)) return sc[0].c;
    return null;
  };

  // Map an order row from the admin to label fields. nameOf(item) gives the product name.
  window.slvFromOrder = function (e, nameOf) {
    var g = e.gift, d = !!(g && g.direct);
    return {
      no: e.order_no, at: e.created_at,
      name: d && g.rn ? g.rn : e.customer_name, phone: d && g.rp ? g.rp : e.phone, gift: d,
      emirate: e.emirate, address: e.address, note: e.customer_note,
      items: window.slvLines(e, nameOf),
      total: e.total, paid: e.paid, pm: e.payment_method, ps: e.payment_status, type: e.order_type
    };
  };

  function whenReady(doc, cb) {
    var imgs = [].slice.call(doc.querySelectorAll("img.lg")), done = false, left = 0;
    var go = function () { if (!done) { done = true; setTimeout(cb, 200); } };
    imgs.forEach(function (im) { if (!im.complete) { left++; im.onload = im.onerror = function () { if (--left <= 0) go(); }; } });
    if (!left) return go();
    setTimeout(go, 3000);
  }

  // o: one label object or an array of them (one 4x6 page each, one print job)
  window.slvLabel = function (o) {
    var list = (Array.isArray(o) ? o : [o]).filter(Boolean);
    if (!list.length) return;
    show(build(list));
  };

  function show(html) {
    var w = window.open("", "_blank", "width=520,height=820");
    if (w && w.document) {
      w.document.open(); w.document.write(html); w.document.close();
      var b = w.document.getElementById("pb");
      if (b) b.onclick = function () { w.focus(); w.print(); };
      whenReady(w.document, function () { w.focus(); w.print(); });
      return;
    }
    // Popup blocked: print from a hidden frame instead
    var f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(f);
    var d = f.contentWindow.document;
    d.open(); d.write(html); d.close();
    whenReady(d, function () {
      f.contentWindow.focus(); f.contentWindow.print();
      setTimeout(function () { f.remove(); }, 60000);
    });
  }

  /* ===== Pick list (تقرير المنتجات): total pieces per product for selected orders ===== */
  // orders: [{order_no, items}], bundleItems: [{bundle_id, product_id, opt, qty}],
  // nm: {pn(productId), bn(bundleId), on(productId, opt)} name helpers from the admin.
  // orders: [{order_no, items, kind, pricing, status, emirate, total, paid, payment_method, payment_status, order_type, items_in}]
  // bundleItems: [{bundle_id, product_id, opt, qty}], nm: {pn(productId), bn(bundleId), on(productId, opt)} من اللوحة.
  // الطلبات الملغية والمرتجعة ما تنحسب (تطلع كتنبيه بس).
  window.slvPickData = function (orders, bundleItems, nm) {
    var comp = {}, lines = {}, bundles = {}, back = {}, total = 0, skip = [], rows = [], cod = 0, codN = 0;
    (bundleItems || []).forEach(function (r) { (comp[r.bundle_id] = comp[r.bundle_id] || []).push(r); });
    if (!window.slvBI || !window.slvBI.length) window.slvBI = bundleItems || [];
    function add(map, key, name, opt, q) {
      if (!map[key]) map[key] = { n: name, o: opt || "", q: 0 };
      map[key].q += q;
      if (map === lines) total += q;
    }
    function addItem(map, it) {
      var q = Number(it.qty) || 0, opt = it.opt || "";
      if (!q) return;
      if (it.bundle) {
        if (map === lines) { var bq = bundles[it.id] = bundles[it.id] || { n: nm.bn(it.id), q: 0 }; bq.q += q; }
        var cs = comp[it.id];
        if (cs && cs.length) cs.forEach(function (c) { add(map, c.product_id + ":" + (c.opt || ""), nm.pn(c.product_id), c.opt ? nm.on(c.product_id, c.opt) : "", q * (Number(c.qty) || 1)); });
        else add(map, "b:" + it.id, nm.bn(it.id) + " (عرض)", "", q);
      } else add(map, it.id + ":" + opt, nm.pn(it.id), opt ? nm.on(it.id, opt) : "", q);
    }
    (orders || []).forEach(function (o) {
      if (o.status === "cancelled" || o.status === "returned") { skip.push(o.order_no); return; }
      (o.items || []).forEach(function (it) { addItem(lines, it); });
      (o.items_in || []).forEach(function (it) { addItem(back, it); });
      // بنود الفاتورة اليدوية المكتوبة باليد (بدون منتج مربوط) ما تكون في items، فنضيفها باسمها
      if (o.kind && o.kind !== "web") {
        ((o.pricing && o.pricing.inv) || []).forEach(function (l) {
          var q = Number(l.q) || 0;
          if (!l.pid && q > 0 && String(l.d || "").trim()) add(l.r ? back : lines, "t:" + window.slvNorm(l.d), String(l.d).trim(), "", q);
        });
      }
      var L = window.slvLines(o).filter(function (x) { return !x.ret; });
      var pc = L.reduce(function (a, x) { return a + pcs(x); }, 0);
      var due = window.slvDue({ type: o.order_type, pm: o.payment_method, ps: o.payment_status, total: o.total, paid: o.paid });
      if (due > 0) { cod += due; codN++; }
      var z = zoneOf(o.emirate, o.address);
      rows.push({ no: o.order_no, z: z ? z[0] : "—", pc: pc, due: due, paid: o.payment_status === "paid", type: o.order_type || "sale", st: o.status });
    });
    var byQ = function (a, b) { return b.q - a.q || String(a.n + a.o).localeCompare(String(b.n + b.o), "ar"); };
    var vals = function (m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(byQ); };
    rows.sort(function (a, b) { return String(a.no).localeCompare(String(b.no)); });
    var opc = rows.reduce(function (a, r) { return a + r.pc; }, 0);
    return {
      orders: rows.map(function (r) { return r.no; }),
      rows: rows, skipped: skip.sort(),
      lines: vals(lines).map(function (l) { return { n: l.o ? l.n + " — " + l.o : l.n, p: l.n, o: l.o, q: l.q }; }),
      bundles: vals(bundles), back: vals(back).map(function (l) { return { n: l.o ? l.n + " — " + l.o : l.n, q: l.q }; }),
      total: total, orderPieces: opc, cod: Math.round(cod * 100) / 100, codN: codN
    };
  };

  var PCSS = [
    "@page{size:4in 6in;margin:4mm 3.5mm}",
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "body{font-family:system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif;direction:rtl}",
    ".pk{width:100%}",
    ".hd{display:table;width:100%;border-bottom:.5mm solid #000;padding-bottom:1.4mm}",".hd>div{display:table-cell;vertical-align:middle}",
    ".hd img{height:9.5mm;width:auto;filter:grayscale(1) contrast(4);vertical-align:middle;margin-left:1.6mm}",
    ".hd .tt{font-size:13pt;font-weight:900;line-height:1.1;vertical-align:middle;display:inline-block}",
    ".hd .tt small{display:block;font:700 6.8pt/1.3 Arial,sans-serif;letter-spacing:.8px;direction:ltr;text-align:right}",
    ".hd .dt{text-align:left;direction:ltr;font-size:7.5pt;line-height:1.35;white-space:nowrap}",".hd .dt b{font-size:8.5pt}",
    ".tl{display:table;table-layout:fixed;width:100%;border-collapse:separate;border-spacing:1.6mm 0;margin:1.8mm -1.6mm 0;width:calc(100% + 3.2mm)}",
    ".tl>div{display:table-cell;border:.6mm solid #000;border-radius:2mm;text-align:center;padding:1mm .5mm;font-size:7.5pt;font-weight:800;vertical-align:middle}",
    ".tl>div b{display:block;font:900 20pt/1.05 Arial,sans-serif}",".tl>div.k{background:#000;color:#fff}",
    ".cash{margin-top:1.8mm;border:.6mm solid #000;border-radius:2mm;display:table;width:100%;padding:1mm 2.4mm}",".cash>span{display:table-cell;vertical-align:middle;font-size:9pt;font-weight:800}",
    ".cash>span.a{text-align:left;direction:ltr;font:900 15pt/1 Arial,sans-serif;white-space:nowrap}",".cash small{font-size:7pt;font-weight:600}",
    ".wr{margin-top:1.6mm;border:.45mm dashed #000;border-radius:1.6mm;padding:.8mm 2mm;font-size:8pt;font-weight:700}",".wr span{font-family:'Courier New',monospace;direction:ltr;unicode-bidi:isolate}",
    "h2{display:table;width:100%;font-size:10pt;font-weight:900;margin:2.6mm 0 .6mm;border-bottom:.45mm solid #000;padding-bottom:.6mm}",
    "h2>span{display:table-cell}h2>small{display:table-cell;text-align:left;direction:ltr;font:700 6.8pt Arial,sans-serif;letter-spacing:.8px;vertical-align:bottom}",
    "table{width:100%;border-collapse:collapse}",
    "tr{break-inside:avoid;page-break-inside:avoid}",
    ".pt td{border-bottom:.25mm solid #000;padding:1.2mm 0;vertical-align:middle}",
    ".pt td.cb{width:6mm}.pt td.cb i{display:block;width:4mm;height:4mm;border:.45mm solid #000;border-radius:.8mm}",
    ".pt td.nm{font-size:11.5pt;font-weight:800;line-height:1.2}.pt td.nm small{display:block;font-size:8.5pt;font-weight:600}",
    ".pt td.q{width:15mm;text-align:left}.pt td.q b{display:inline-block;min-width:11mm;text-align:center;border:.6mm solid #000;border-radius:1.6mm;font:900 15pt/1.25 Arial,sans-serif}",
    ".ch{margin-top:.6mm;font-size:8.5pt;line-height:1.55}.ch span{display:inline-block;border:.3mm solid #000;border-radius:3mm;padding:0 2mm;margin:0 0 .8mm .8mm;font-weight:700}",
    ".bk{border:.45mm dashed #000;border-radius:1.6mm;padding:.6mm 2mm;margin-top:.6mm}",".bk td{font-size:9.5pt;font-weight:700;padding:.6mm 0}.bk td.q{text-align:left;font:900 11pt Arial,sans-serif;width:12mm}",
    ".ot{table-layout:fixed}.ot th.zw{width:13mm}.ot th.pw{width:10mm}.ot th.lw{width:19mm}",".ot th{font-size:7pt;font-weight:800;text-align:right;border-bottom:.35mm solid #000;padding:.6mm 0}",".ot th.c,.ot td.c{text-align:center}.ot th.l,.ot td.l{text-align:left}",
    ".ot td{font-size:9pt;font-weight:700;border-bottom:.2mm solid #000;padding:.9mm 0;vertical-align:middle}",
    ".ot td.no{font:800 9.5pt 'Courier New',monospace;direction:ltr;text-align:right;white-space:nowrap}",
    ".ot td.z{font:900 9pt Arial,sans-serif;width:11mm}.ot td.p{width:10mm;font:900 10pt Arial,sans-serif}",
    ".ot td.l{width:19mm;direction:ltr;font:900 9.5pt Arial,sans-serif;white-space:nowrap}.ot td.l.pd{font-size:7.5pt;font-weight:800}",
    ".ot td .x{display:inline-block;background:#000;color:#fff;border-radius:.8mm;font:800 6.5pt Arial,sans-serif;padding:0 1.2mm;margin-top:.4mm;line-height:1.6}",
    ".ok{margin-top:2.2mm;border-top:.5mm solid #000;padding-top:1mm;font-size:8pt;font-weight:800;display:table;width:100%}",".ok>span{display:table-cell}.ok>span.l{text-align:left;direction:ltr;font-size:7pt}",
    "@media screen{body{background:#cfd3da;padding:10px}.pk{width:4in;margin:0 auto;background:#fff;padding:4mm 3.5mm;box-shadow:0 2px 10px rgba(0,0,0,.25)}",
    ".bar{max-width:4in;margin:0 auto 10px;font-size:13px;line-height:1.5}",
    ".bar button{font:inherit;font-weight:700;padding:8px 18px;border:0;border-radius:8px;background:#14213d;color:#fff;cursor:pointer}}",
    "@media print{.bar{display:none!important}body{padding:0}}"
  ].join("");

  function pickHtml(d) {
    var now = "", day = "";
    try {
      var dt = new Date();
      day = dt.toLocaleDateString("en-GB", { timeZone: "Asia/Dubai", day: "2-digit", month: "2-digit", year: "numeric" });
      now = dt.toLocaleTimeString("en-GB", { timeZone: "Asia/Dubai", hour: "2-digit", minute: "2-digit" });
    } catch (e) {}
    var logo = location.origin + "/assets/logo-dark.png";
    var rows = d.lines.map(function (l) {
      return '<tr><td class="cb"><i></i></td><td class="nm">' + esc(l.p || l.n) + (l.o ? "<small>" + esc(l.o) + "</small>" : "") + '</td><td class="q"><b>' + esc(l.q) + "</b></td></tr>";
    }).join("");
    var bd = d.bundles.length ? '<h2><span>العروض في الطلبات</span><small>OFFERS</small></h2><div class="ch">' +
      d.bundles.map(function (l) { return "<span>" + esc(l.n) + " &times;" + esc(l.q) + "</span>"; }).join("") + "</div>" : "";
    var bk = d.back && d.back.length ? '<h2><span>&#8617; يرجع من العملاء</span><small>COLLECT</small></h2><div class="bk"><table><tbody>' +
      d.back.map(function (l) { return "<tr><td>" + esc(l.n) + '</td><td class="q">' + esc(l.q) + "</td></tr>"; }).join("") + "</tbody></table></div>" : "";
    var ot = (d.rows || []).map(function (r) {
      var x = r.type === "exchange" ? '<span class="x">استبدال</span>' : r.type === "return" ? '<span class="x">استرجاع</span>' : "";
      var c = r.due > 0 ? esc(money(r.due)) : r.paid ? "PAID" : "—";
      return '<tr><td class="no">' + esc(r.no) + (x ? "<br>" + x : "") + '</td><td class="z c">' + esc(r.z) + '</td><td class="p c">' + esc(r.pc) + '</td><td class="l' + (r.due > 0 ? "" : " pd") + '">' + c + "</td></tr>";
    }).join("");
    var good = d.orderPieces === d.total;
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير تجهيز الطلبات</title><style>' + PCSS + "</style></head><body>" +
      '<div class="bar"><button id="pb" type="button">طباعة</button> &nbsp; اختر طابعة Phomemo، المقاس 4×6 إنش، الحجم 100%.</div>' +
      '<div class="pk"><div class="hd"><div><img src="' + esc(logo) + '" alt=""><span class="tt">تقرير تجهيز الطلبات<small>PICK LIST · SILVERIN</small></span></div>' +
      '<div class="dt"><b>' + esc(day) + "</b><br>" + esc(now) + "</div></div>" +
      '<div class="tl"><div class="k">إجمالي القطع<b>' + d.total + "</b></div><div>الطلبات<b>" + d.orders.length + "</b></div><div>الأصناف<b>" + d.lines.length + "</b></div></div>" +
      (d.codN ? '<div class="cash"><span>كاش للتحصيل<br><small>' + d.codN + " طلب دفع عند الاستلام</small></span><span class=\"a\">" + esc(money(d.cod)) + " AED</span></div>" : "") +
      (d.skipped && d.skipped.length ? '<div class="wr">&#9888; ما انحسب (ملغي أو مرتجع): <span>' + d.skipped.map(esc).join(" ") + "</span></div>" : "") +
      '<h2><span>المنتجات للتجهيز</span><small>PICK</small></h2><table class="pt"><tbody>' + rows + "</tbody></table>" +
      bd + bk +
      '<h2><span>الطلبات</span><small>ORDERS</small></h2><table class="ot"><thead><tr><th>رقم الطلب</th><th class="c zw">المنطقة</th><th class="c pw">القطع</th><th class="l lw">التحصيل</th></tr></thead><tbody>' + ot + "</tbody></table>" +
      '<div class="ok"><span>' + (good ? "&#10003; قطع الطلبات = إجمالي المنتجات (" + d.total + ")" : "&#9888; فرق: قطع الطلبات " + d.orderPieces + " والمنتجات " + d.total + " — راجع الطلبات") + '</span><span class="l">silverinperfumes.com</span></div>' +
      "</div></body></html>";
  }

  window.slvPick = function (d) {
    if (!d || !d.lines) return;
    show(pickHtml(d));
  };

  /* ===== Bulk status / payment change for selected orders =====
     Uses the same per-order RPCs as the order page, one order at a time.
     A target that is several steps ahead is reached through the allowed steps (flow),
     never passing through cancelled/returned. Orders that can't reach it are skipped. */
  function route(flow, from, to) {
    if (from === to) return [];
    var seen = {}, q = [[from]];
    seen[from] = 1;
    while (q.length) {
      var path = q.shift(), last = path[path.length - 1];
      var nx = flow[last] || [];
      for (var i = 0; i < nx.length; i++) {
        var n = nx[i];
        if (seen[n]) continue;
        if (n === to) return path.slice(1).concat(n);
        if (n === "cancelled" || n === "returned") continue;
        seen[n] = 1; q.push(path.concat(n));
      }
    }
    return null;
  }
  window.slvRoute = route;

  window.slvBulkStatus = async function (o) {
    var rows = await o.fetch(o.ids), byId = {}, res = { ok: [], skipped: [], failed: [] };
    rows.forEach(function (r) { byId[r.id] = r; });
    var list = o.ids.map(function (id) { return byId[id]; }).filter(Boolean);
    for (var k = 0; k < list.length; k++) {
      var r = list[k], did = false, err = null, skip = null;
      if (o.onProgress) o.onProgress(k + 1, list.length, r.order_no);
      if (o.target && r.status !== o.target) {
        var path = route(o.flow, r.status, o.target);
        if (!path) skip = { why: "no_path", from: r.status };
        else {
          for (var j = 0; j < path.length; j++) {
            var x = await o.setStatus(r.id, path[j], j === path.length - 1 ? o.note : null);
            if (x && x.error) { err = x.error; break; }
            did = true;
          }
        }
      } else if (o.target) skip = { why: "same" };
      if (!err && !(skip && skip.why === "no_path") && o.pay && r.payment_status !== o.pay) {
        var y = await o.setPay(r.id, o.pay);
        if (y && y.error) err = y.error; else did = true;
      }
      if (err) res.failed.push({ no: r.order_no, err: err });
      else if (did) res.ok.push(r.order_no);
      else res.skipped.push({ no: r.order_no, why: skip ? skip.why : "same", from: skip && skip.from });
    }
    return res;
  };
})();
