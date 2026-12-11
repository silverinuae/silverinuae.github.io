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
    ".hd,.ord,.pay,.ft,.typ{flex:none}",
    ".typ{background:#000;color:#fff;text-align:center;font-size:14pt;font-weight:800;line-height:1.25;padding:1mm 0;margin-top:1.5mm}",
    ".typ small{display:block;font-size:8.5pt;letter-spacing:1px;direction:ltr}",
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
    ".ad{font-size:10.5pt;font-weight:600;line-height:1.3;overflow:hidden;max-height:3.9em}",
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

  // نوع الفاتورة: بيع (بدون عنوان) / استبدال / استرجاع
  var OT = { exchange: { ar: "فاتورة استبدال", en: "EXCHANGE", s: "استبدال", se: "Exchange" }, "return": { ar: "فاتورة استرجاع", en: "RETURN", s: "استرجاع", se: "Return" } };
  window.slvOT = function (t) { return OT[t] || null; };

  function one(o) {
    var items = o.items || [];
    var count = items.reduce(function (a, it) { return a + (Number(it.q) || 0); }, 0);
    var shown = items.slice(0, 4).map(function (it) { return "<li>" + esc(it.n) + " &times; " + esc(it.q) + "</li>"; }).join("");
    if (items.length > 4) shown += "<li>+ " + (items.length - 4) + " أخرى</li>";
    var cod = o.type !== "return" && Number(o.total) > 0 && o.pm === "cod" && o.ps !== "paid" && o.ps !== "refunded";
    var pay = cod
      ? '<div class="pay cod">المبلغ المطلوب عند الاستلام<div class="amt">' + esc(money(o.total)) + ' درهم</div><div style="font-size:9pt;direction:ltr">COD: AED ' + esc(money(o.total)) + "</div></div>"
      : o.ps === "paid"
        ? '<div class="pay">مدفوع &middot; لا يوجد مبلغ للتحصيل<div style="font-size:9pt;direction:ltr">PAID &middot; Do not collect</div></div>'
        : '<div class="pay">لا يوجد مبلغ للتحصيل<div style="font-size:9pt;direction:ltr">Do not collect</div></div>';
    var logo = location.origin + "/assets/logo-dark.png";
    var ty = OT[o.type];
    return '<div class="lbl">' +
      '<div class="hd"><img class="lg" src="' + esc(logo) + '" alt="Silverin"><div class="snd"><b>SILVERIN PERFUMES</b><br>سيلفرين للعطور<br>+971 50 876 0798<br>silverinperfumes.com</div></div>' +
      (ty ? '<div class="typ">' + ty.ar + "<small>" + ty.en + "</small></div>" : "") +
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

  // بنود الطلب للعرض: الفاتورة اليدوية تُعرض من بنود فاتورتها (نفس اللي مكتوب في الفاتورة، حتى البنود المكتوبة باليد
  // اللي ما انربطت بمنتج)، وطلب الموقع من منتجاته.
  window.slvLines = function (e, nameOf) {
    var inv = e && e.pricing && e.pricing.inv;
    if (e && e.kind && e.kind !== "web" && inv && inv.length) {
      return inv.map(function (l) { return { n: l.d, q: l.q, linked: !!l.pid }; });
    }
    return ((e && e.items) || []).map(function (f) { return { n: nameOf ? nameOf(f) : f.id, q: f.qty, linked: true }; });
  };
  // نفس الاسم بدون تشكيل/شدة وبدون فرق الهمزات والمسافات — عشان «المعتق» = «المعتّق» و«عبد الله» = «عبدالله»
  window.slvNorm = function (t) {
    return String(t || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647").replace(/[\s\u200c-\u200f]+/g, "").toLowerCase();
  };

  // Map an order row from the admin to label fields. nameOf(item) gives the product name.
  window.slvFromOrder = function (e, nameOf) {
    var g = e.gift, d = !!(g && g.direct);
    return {
      no: e.order_no, at: e.created_at,
      name: d && g.rn ? g.rn : e.customer_name, phone: d && g.rp ? g.rp : e.phone, gift: d,
      emirate: e.emirate, address: e.address, note: e.customer_note,
      items: window.slvLines(e, nameOf),
      total: e.total, pm: e.payment_method, ps: e.payment_status, type: e.order_type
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
  window.slvPickData = function (orders, bundleItems, nm) {
    var comp = {}, lines = {}, bundles = {}, total = 0;
    (bundleItems || []).forEach(function (r) { (comp[r.bundle_id] = comp[r.bundle_id] || []).push(r); });
    function add(key, name, q) {
      if (!lines[key]) lines[key] = { n: name, q: 0 };
      lines[key].q += q; total += q;
    }
    function pname(pid, opt) { return nm.pn(pid) + (opt ? " — " + nm.on(pid, opt) : ""); }
    (orders || []).forEach(function (o) {
      (o.items || []).forEach(function (it) {
        var q = Number(it.qty) || 0, opt = it.opt || "";
        if (!q) return;
        if (it.bundle) {
          var bq = bundles[it.id] = bundles[it.id] || { n: nm.bn(it.id), q: 0 };
          bq.q += q;
          var cs = comp[it.id];
          if (cs && cs.length) {
            cs.forEach(function (c) { add(c.product_id + ":" + (c.opt || ""), pname(c.product_id, c.opt || ""), q * (Number(c.qty) || 1)); });
          } else add("b:" + it.id, nm.bn(it.id) + " (عرض)", q);
        } else add(it.id + ":" + opt, pname(it.id, opt), q);
      });
      // بنود الفاتورة اليدوية المكتوبة باليد (بدون منتج مربوط) ما تكون في items، فنضيفها باسمها
      if (o.kind && o.kind !== "web") {
        ((o.pricing && o.pricing.inv) || []).forEach(function (l) {
          var q = Number(l.q) || 0;
          if (!l.pid && q > 0 && String(l.d || "").trim()) add("t:" + window.slvNorm(l.d), String(l.d).trim(), q);
        });
      }
    });
    var byQ = function (a, b) { return b.q - a.q || String(a.n).localeCompare(String(b.n), "ar"); };
    return {
      orders: (orders || []).map(function (o) { return o.order_no; }).sort(),
      lines: Object.keys(lines).map(function (k) { return lines[k]; }).sort(byQ),
      bundles: Object.keys(bundles).map(function (k) { return bundles[k]; }).sort(byQ),
      total: total
    };
  };

  var PCSS = [
    "@page{size:4in 6in;margin:5mm 4mm}",
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "body{font-family:system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif;direction:rtl}",
    ".pk{width:100%}",
    ".ph1{display:flex;justify-content:space-between;align-items:baseline;border-bottom:.8mm solid #000;padding-bottom:1.5mm}",
    ".ph1 h1{font-size:17pt;margin:0;font-weight:800}",
    ".ph1 span{font-size:8.5pt;direction:ltr}",
    ".sm{display:flex;gap:2mm;margin:2mm 0}",
    ".sm div{flex:1;border:.5mm solid #000;text-align:center;padding:1mm;font-size:9pt;font-weight:700}",
    ".sm b{display:block;font-size:18pt;line-height:1.1}",
    "table{width:100%;border-collapse:collapse}",
    "th{font-size:9pt;text-align:right;border-bottom:.5mm solid #000;padding:1mm 0}",
    "th.q,td.q{text-align:center;width:17mm}",
    "td{font-size:13pt;font-weight:700;padding:1.6mm 0;border-bottom:.3mm solid #000;line-height:1.25;vertical-align:middle}",
    "td.q{font:800 18pt/1 'Courier New',monospace}",
    "tr{break-inside:avoid;page-break-inside:avoid}",
    "thead{display:table-header-group}",
    "h2{font-size:10pt;margin:3mm 0 1mm;border-bottom:.4mm solid #000;padding-bottom:.5mm}",
    ".bd td{font-size:10pt;font-weight:600;padding:1mm 0}.bd td.q{font-size:12pt}",
    ".on{font:9pt/1.5 'Courier New',monospace;direction:ltr;text-align:right;word-spacing:2mm}",
    "@media screen{body{background:#cfd3da;padding:10px}.pk{width:4in;margin:0 auto;background:#fff;padding:5mm 4mm;box-shadow:0 2px 10px rgba(0,0,0,.25)}",
    ".bar{max-width:4in;margin:0 auto 10px;font-size:13px;line-height:1.5}",
    ".bar button{font:inherit;font-weight:700;padding:8px 18px;border:0;border-radius:8px;background:#14213d;color:#fff;cursor:pointer}}",
    "@media print{.bar{display:none!important}body{padding:0}}"
  ].join("");

  function pickHtml(d) {
    var now = "";
    try { now = new Date().toLocaleString("en-GB", { timeZone: "Asia/Dubai", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) {}
    var rows = d.lines.map(function (l) { return '<tr><td>' + esc(l.n) + '</td><td class="q">' + esc(l.q) + "</td></tr>"; }).join("");
    var bd = d.bundles.length ? '<h2>العروض داخل الطلبات (مفكوكة فوق)</h2><table class="bd"><tbody>' +
      d.bundles.map(function (l) { return '<tr><td>' + esc(l.n) + '</td><td class="q">' + esc(l.q) + "</td></tr>"; }).join("") + "</tbody></table>" : "";
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير المنتجات</title><style>' + PCSS + "</style></head><body>" +
      '<div class="bar"><button id="pb" type="button">طباعة</button> &nbsp; اختر طابعة Phomemo، المقاس 4×6 إنش، الحجم 100%.</div>' +
      '<div class="pk"><div class="ph1"><h1>تقرير المنتجات</h1><span>' + esc(now) + "</span></div>" +
      '<div class="sm"><div>الطلبات<b>' + d.orders.length + '</b></div><div>الأصناف<b>' + d.lines.length + '</b></div><div>إجمالي القطع<b>' + d.total + "</b></div></div>" +
      '<table><thead><tr><th>المنتج</th><th class="q">العدد</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      bd + '<h2>أرقام الطلبات</h2><div class="on">' + d.orders.map(esc).join(" ") + "</div></div></body></html>";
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
