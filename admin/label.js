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

  var CSS = [
    "@page{size:4in 6in;margin:0}",
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "body{font-family:system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif}",
    ".lbl{width:4in;height:152mm;padding:3mm 4mm;overflow:hidden;display:flex;flex-direction:column;direction:rtl;background:#fff;page-break-after:always;break-after:page}",
    ".lbl:last-child{page-break-after:auto;break-after:auto}",
    ".hd,.ord,.pay,.ft{flex:none}",
    ".hd{display:flex;align-items:center;justify-content:space-between;gap:3mm;border-bottom:.6mm solid #000;padding-bottom:1.5mm}",
    ".hd img{height:14mm;width:auto;filter:grayscale(1) contrast(4)}",
    ".snd{font-size:8.5pt;line-height:1.35;text-align:left;direction:ltr}",
    ".snd b{font-size:10pt}",
    ".ord{text-align:center;padding:1.5mm 0 1mm;border-bottom:.6mm solid #000}",
    ".bc{display:block;width:90mm;height:13mm;margin:0 auto}",
    ".on{font:700 13pt/1.1 'Courier New',monospace;letter-spacing:1px;direction:ltr;margin-top:1mm}",
    ".dt{font-size:9pt;font-weight:400;letter-spacing:0;margin-inline-start:3mm}",
    ".to{padding:1.5mm 0;border-bottom:.6mm solid #000;flex:0 1 auto;min-height:0;overflow:hidden}",
    ".cap{font-size:8.5pt;font-weight:700}",
    ".nm{font-size:15pt;font-weight:800;line-height:1.2;overflow:hidden;max-height:2.4em}",
    ".ph{font:800 15pt/1.2 'Courier New',monospace;direction:ltr;text-align:right}",
    ".em{font-size:12.5pt;font-weight:800}",
    ".ad{font-size:10.5pt;font-weight:600;line-height:1.3;overflow:hidden;max-height:2.6em}",
    ".nt{font-size:9pt;line-height:1.3;overflow:hidden;max-height:1.3em;white-space:nowrap;text-overflow:ellipsis}",
    ".gf{display:inline-block;border:.4mm solid #000;padding:0 2mm;font-size:9pt;font-weight:700;margin-inline-start:2mm;vertical-align:middle}",
    ".it{padding:1mm 0 1.5mm;flex:1 1 0;min-height:0;overflow:hidden;font-size:9pt;line-height:1.25}",
    ".it ul{margin:.5mm 0 0;padding:0 4mm 0 0}",
    ".pay{border:1mm solid #000;text-align:center;padding:1.5mm;font-size:12pt;font-weight:800;line-height:1.3}",
    ".pay .amt{font-size:18pt}",
    ".pay.cod{background:#000;color:#fff}",
    ".ft{text-align:center;font-size:8pt;padding-top:1mm;direction:ltr}",
    "@media screen{body{background:#cfd3da;padding:10px}.lbl{margin:0 auto 12px;box-shadow:0 2px 10px rgba(0,0,0,.25)}",
    ".bar{max-width:4in;margin:0 auto 10px;direction:rtl;font-size:13px;line-height:1.5}",
    ".bar button{font:inherit;font-weight:700;padding:8px 18px;border:0;border-radius:8px;background:#14213d;color:#fff;cursor:pointer}}",
    "@media print{.bar{display:none!important}body{padding:0}}"
  ].join("");

  function one(o) {
    var items = o.items || [];
    var count = items.reduce(function (a, it) { return a + (Number(it.q) || 0); }, 0);
    var shown = items.slice(0, 4).map(function (it) { return "<li>" + esc(it.n) + " &times; " + esc(it.q) + "</li>"; }).join("");
    if (items.length > 4) shown += "<li>+ " + (items.length - 4) + " أخرى</li>";
    var cod = o.pm === "cod" && o.ps !== "paid" && o.ps !== "refunded";
    var pay = cod
      ? '<div class="pay cod">المبلغ المطلوب عند الاستلام<div class="amt">' + esc(money(o.total)) + ' درهم</div><div style="font-size:9pt;direction:ltr">COD: AED ' + esc(money(o.total)) + "</div></div>"
      : o.ps === "paid"
        ? '<div class="pay">مدفوع &middot; لا يوجد مبلغ للتحصيل<div style="font-size:9pt;direction:ltr">PAID &middot; Do not collect</div></div>'
        : '<div class="pay">لا يوجد مبلغ للتحصيل<div style="font-size:9pt;direction:ltr">Do not collect</div></div>';
    var logo = location.origin + "/assets/logo-dark.png";
    return '<div class="lbl">' +
      '<div class="hd"><img class="lg" src="' + esc(logo) + '" alt="Silverin"><div class="snd"><b>SILVERIN PERFUMES</b><br>سيلفرين للعطور<br>+971 50 876 0798<br>silverinperfumes.com</div></div>' +
      '<div class="ord">' + barcode(o.no) + '<div class="on">' + esc(o.no) + '<span class="dt">' + esc(dateStr(o.at)) + "</span></div></div>" +
      '<div class="to"><div class="cap">المستلم / Ship to' + (o.gift ? '<span class="gf">هدية</span>' : "") + "</div>" +
      '<div class="nm">' + esc(o.name) + '</div><div class="ph"><bdi dir="ltr">' + esc(o.phone) + "</bdi></div>" +
      '<div class="em">' + esc(o.emirate) + '</div><div class="ad">' + esc(o.address) + "</div>" +
      (o.note ? '<div class="nt"><b>ملاحظة:</b> ' + esc(o.note) + "</div>" : "") + "</div>" +
      '<div class="it"><div class="cap">المحتويات: ' + count + " قطعة</div><ul>" + shown + "</ul></div>" +
      pay +
      '<div class="ft">Thank you &middot; شكراً لاختيارك سيلفرين</div>' +
      "</div>";
  }

  function build(list) {
    var title = list.length === 1 ? list[0].no : list.length + " بوليصة";
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + "</title><style>" + CSS + "</style></head><body>" +
      '<div class="bar"><button id="pb" type="button">طباعة' + (list.length > 1 ? " (" + list.length + ")" : "") + '</button> &nbsp; اختر طابعة Phomemo، المقاس 4×6 إنش، الهوامش: بدون، الحجم 100%.</div>' +
      list.map(one).join("") + "</body></html>";
  }

  // Map an order row from the admin to label fields. nameOf(item) gives the product name.
  window.slvFromOrder = function (e, nameOf) {
    var g = e.gift, d = !!(g && g.direct);
    return {
      no: e.order_no, at: e.created_at,
      name: d && g.rn ? g.rn : e.customer_name, phone: d && g.rp ? g.rp : e.phone, gift: d,
      emirate: e.emirate, address: e.address, note: e.customer_note,
      items: (e.items || []).map(function (f) { return { n: nameOf ? nameOf(f) : f.id, q: f.qty }; }),
      total: e.total, pm: e.payment_method, ps: e.payment_status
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
    var html = build(list);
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
  };
})();
