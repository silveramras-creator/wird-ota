/* Husn al-Suhba — site engine v2 (zero-jargon UI; all verification + mirror logic stays silent). */
"use strict";
(function () {
  var CFG = window.WIRD_CONFIG || {};
  var B = document.body;
  var PAGE = B.getAttribute("data-page") || "home";
  var BASE = B.getAttribute("data-base") || "./";          // relative path to the site root
  var ROOT = "https://silveramras-creator.github.io/";
  var PRIMARY = CFG.PRIMARY_APK_URL || "https://github.com/silveramras-creator/wird-ota/releases/latest/download/wird.apk";
  var MIRROR = CFG.FALLBACK_APK_URL || "https://gwwikfsogfspbmrckryf.supabase.co/storage/v1/object/public/wird-patches/wird.apk";
  var CH_LOCAL = BASE + "channel.json";
  var CH_MIRROR = CFG.FALLBACK_CHANNEL_URL || "https://gwwikfsogfspbmrckryf.supabase.co/storage/v1/object/public/wird-patches/channel.json";
  var SPKI = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEMS2RmGBu8HIpyLKl3/Cad41fQ1rFzT6BiPARU62GKmXUjVtfGyFniOXJbEzPeaFQV4OJheRrrm6+bltXVkDXSA==";
  var CERT = "991adfb99afd552f0df35fa0d2125e2ccf63a6433421a759e2bb9af01f67b1be";
  var MARKER = ',\n "signatures": {\n  "ecdsa_p256": "';
  var TRAILER = '"\n },\n "signature_covers": "channel-<code>.json without the `signatures` key, json.dumps(indent=1, ensure_ascii=False), UTF-8"\n}';
  var IN_APP = /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Messenger|Instagram|Telegram|TikTok|musical_ly|Bytedance|Line\/|Snapchat|Twitter|WhatsApp|; wv\)/i;
  var TRUSTED_APK = /^https:\/\/(github\.com\/silveramras-creator\/wird-ota\/releases\/|gwwikfsogfspbmrckryf\.supabase\.co\/storage\/v1\/object\/public\/wird-patches\/)/;
  var INTENT = "intent://silveramras-creator.github.io/apk/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" +
    encodeURIComponent(PRIMARY) + ";end";

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var ua = navigator.userAgent || "";
  var params = new URLSearchParams(location.search);
  var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  var android = /Android/i.test(ua);
  var inApp = params.get("webview") === "1" || IN_APP.test(ua);
  var mode = ios ? "ios" : (inApp ? "webview" : (android ? "android" : (/Mobile|Tablet/i.test(ua) ? "android" : "desktop")));
  var arDigits = function (n) { return String(n).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); };
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  B.setAttribute("data-mode", mode);

  /* ---------- download target (silent primary → mirror) ---------- */
  var apkUrl = PRIMARY, lastDl = 0;
  window.__wirdDownloads = 0;                      // test hook: number of download dispatches
  function setTargets(url) {
    apkUrl = url;
    $$("a[data-dl]").forEach(function (a) { a.href = url; });
  }
  setTargets(PRIMARY);

  /** Quietly checks that the primary host answers fast; otherwise every button points to the mirror. No UI. */
  function probePrimary() {
    if (typeof fetch !== "function") return;
    var done = false;
    var t = setTimeout(function () { if (!done) { done = true; setTargets(MIRROR); } }, 3500);
    Promise.all([
      fetch("https://github.com/favicon.ico", { method: "HEAD", mode: "no-cors", cache: "no-store", credentials: "omit" }),
      fetch("https://release-assets.githubusercontent.com/", { method: "HEAD", mode: "no-cors", cache: "no-store", credentials: "omit" })
    ]).then(function () { if (!done) { done = true; clearTimeout(t); } },
            function () { if (!done) { done = true; clearTimeout(t); setTargets(MIRROR); } });
  }

  /* ---------- helpers ---------- */
  function copyText(text, btn, doneLabel) {
    var old = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", old);
    function ok() { btn.textContent = doneLabel; setTimeout(function () { btn.textContent = old; }, 2600); }
    function fallback() {
      try {
        var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
        var r = document.execCommand && document.execCommand("copy"); document.body.removeChild(ta);
        if (r) { ok(); return; }
      } catch (e) {}
      window.prompt("انسخ الرابط:", text);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
    else fallback();
  }
  function share(btn) {
    var data = { title: "حسن الصحبة", text: "حسن الصحبة — رفيقك اليومي مع القرآن الكريم: مصحف، تسميع صوتي، أذان وأذكار. مجاني وبلا إعلانات.", url: ROOT };
    if (navigator.share) navigator.share(data).catch(function () {});
    else copyText(ROOT, btn, "تم نسخ رابط الموقع ✓");
  }
  var toastT;
  function toast() {
    var t = $("toast"); if (!t) return;
    t.classList.add("show"); clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("show"); }, 12000);
  }

  /* ---------- the ONE download mechanism: a real <a href> navigation on user tap ---------- */
  function onDownloadClick(e) {
    var a = e.currentTarget;
    if (mode === "webview") { e.preventDefault(); window.location.href = INTENT; return; }   // gesture → Chrome
    if (mode === "ios") { e.preventDefault(); var ib = $("iosbar"); if (ib) { ib.classList.remove("hidden"); ib.scrollIntoView({ behavior: "smooth", block: "start" }); } return; }
    var now = Date.now();
    if (now - lastDl < 4000) { e.preventDefault(); return; }                                     // double-tap guard
    lastDl = now; window.__wirdDownloads++;
    if (a.getAttribute("href") !== apkUrl) a.href = apkUrl;
    toast();                                                                                     // native navigation continues (no 2nd trigger)
  }
  $$("a[data-dl]").forEach(function (a) { a.addEventListener("click", onDownloadClick); });
  $$("[data-retry]").forEach(function (a) {                                                      // «لم يبدأ التحميل؟» → silent alternate source
    a.href = MIRROR;
    a.addEventListener("click", function () { lastDl = Date.now(); window.__wirdDownloads++; });
  });
  $$("[data-share]").forEach(function (b) { b.addEventListener("click", function () { share(b); }); });
  $$("[data-copy]").forEach(function (b) { b.addEventListener("click", function () { copyText(ROOT + "apk/", b, "تم نسخ الرابط ✓"); }); });
  $$("[data-intent]").forEach(function (a) { a.href = INTENT; });
  var tx = $("toastx"); if (tx) tx.addEventListener("click", function () { $("toast").classList.remove("show"); });

  /* ---------- mode-specific helpers ---------- */
  if (mode === "webview" && $("wvbar")) $("wvbar").classList.remove("hidden");
  if (mode === "ios" && $("iosbar")) $("iosbar").classList.remove("hidden");
  if (mode === "desktop") $$("[data-desktop]").forEach(function (n) { n.classList.remove("hidden"); });

  /* ---------- silent channel verification (ECDSA P-256 / SHA-256, same as the app) ---------- */
  function b64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function derToRaw(der) {
    var i = 0; if (der[i++] !== 0x30) throw new Error("sig");
    var len = der[i++]; if (len & 0x80) i += len & 0x7f;
    var out = new Uint8Array(64);
    for (var k = 0; k < 2; k++) {
      if (der[i++] !== 0x02) throw new Error("sig");
      var l = der[i++], v = der.slice(i, i + l); i += l;
      while (v.length > 32 && v[0] === 0) v = v.slice(1);
      if (v.length > 32) throw new Error("sig");
      out.set(v, k * 32 + (32 - v.length));
    }
    return out;
  }
  function verify(text) {
    var i = text.lastIndexOf(MARKER);
    if (i <= 0 || text.slice(-TRAILER.length) !== TRAILER) return Promise.reject(new Error("envelope"));
    var sig = text.slice(i + MARKER.length, text.length - TRAILER.length);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(sig)) return Promise.reject(new Error("encoding"));
    var json = JSON.parse(text);
    if (!json.signatures || json.signatures.ecdsa_p256 !== sig) return Promise.reject(new Error("block"));
    return crypto.subtle.importKey("spki", b64(SPKI), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])
      .then(function (key) {
        return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, derToRaw(b64(sig)), new TextEncoder().encode(text.slice(0, i) + "\n}"));
      }).then(function (ok) {
        if (!ok) throw new Error("invalid");
        var l = json.latest || {};
        if (json.schema !== 2 || json.channel !== "wird") throw new Error("schema");
        if (!(Date.parse(json.expires_at) > Date.now())) throw new Error("expired");
        if (!/^[0-9a-f]{64}$/.test(l.sha256 || "") || l.cert_sha256 !== CERT) throw new Error("latest");
        return json;
      });
  }
  function fetchVerified(urls) {
    if (!urls.length) return Promise.reject(new Error("unavailable"));
    return fetch(urls[0], { cache: "no-store", credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(verify)
      .catch(function () { return fetchVerified(urls.slice(1)); });
  }
  function hydrate(ch) {
    var l = ch.latest;
    window.__wirdVerified = true;
    if (TRUSTED_APK.test(l.apk_url || "") && apkUrl === PRIMARY) setTargets(l.apk_url);
    var d = new Date(ch.generated_at);
    var month = isNaN(d) ? "" : MONTHS[d.getUTCMonth()] + " " + arDigits(d.getUTCFullYear());
    $$("[data-fresh]").forEach(function (n) { if (month) n.textContent = " · " + month; });
    var mb = Math.round(l.bytes / 1048576);
    $$("[data-size]").forEach(function (n) { n.textContent = "حجم التحميل نحو " + arDigits(mb) + " ميغابايت — يُفضَّل عبر شبكة Wi-Fi"; });
    $$("[data-seal]").forEach(function (n) { n.classList.add("ok"); });
  }
  var verified = new Promise(function (resolve) {
    if (!window.crypto || !crypto.subtle || typeof fetch !== "function" || typeof TextEncoder !== "function") { window.__wirdVerified = false; resolve(false); return; }
    fetchVerified([CH_LOCAL, CH_MIRROR]).then(function (ch) { hydrate(ch); resolve(true); },
      function () { window.__wirdVerified = false; resolve(false); });   // silent: the page keeps working
  });
  window.__wirdVerifiedP = verified;

  /* ---------- /apk/ : one clean automatic download (single mechanism) ---------- */
  if (PAGE === "apk") {
    var auto = params.get("auto") !== "0";
    var finish = function (title, lead) {
      var p = $("prog"); if (p) p.classList.add("done");
      if (title) $("title").textContent = title;
      if (lead) $("lead").textContent = lead;
    };
    if (mode === "android") {
      if (!auto) finish("حسن الصحبة جاهز للتحميل", "اضغط الزر الذهبي لبدء التحميل.");
      else {
        var recent = false;
        try { var ts = +sessionStorage.getItem("wird_dl_ts") || 0; recent = Date.now() - ts < 60000; } catch (e) {}
        if (recent) finish("بدأ تحميل حسن الصحبة ✓", "تابع التحميل من شريط الإشعارات، ثم اضغط «تثبيت».");
        else {
          probePrimary();
          var go = function () {
            if (lastDl) return;
            lastDl = Date.now(); window.__wirdDownloads++;
            try { sessionStorage.setItem("wird_dl_ts", String(lastDl)); } catch (e) {}
            finish("بدأ تحميل حسن الصحبة ✓", "تابع التحميل من شريط الإشعارات، ثم اضغط «تثبيت».");
            window.location.assign(apkUrl);                                   // the ONLY automatic trigger
          };
          Promise.race([verified, new Promise(function (r) { setTimeout(r, 1200); })]).then(function () { setTimeout(go, 150); });
        }
      }
    } else if (mode === "webview") finish("افتح الصفحة في متصفح Chrome لإتمام التحميل", "تطبيقات التواصل لا تسمح بالتحميل المباشر — اضغط الزر الذهبي بالأعلى وسيكمل Chrome الباقي.");
    else if (mode === "ios") finish("حسن الصحبة متاح لأجهزة أندرويد", "أرسل الرابط إلى هاتف أندرويد لتثبيته هناك.");
    else finish("حمّل حسن الصحبة على هاتفك", "امسح الرمز بكاميرا هاتف أندرويد، أو حمّل الملف وانقله إلى هاتفك.");
  } else if (PAGE === "home" && mode !== "ios" && mode !== "webview") {
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1500); };
    idle(probePrimary);
  }

  /* ---------- tutorial tabs ---------- */
  var tabs = $$(".tab");
  if (tabs.length) {
    var DATA = window.WIRD_TUTORIAL || [];
    var img = $("tutImg"), guide = $("guide"), prefetched = false;
    var select = function (idx, focus) {
      var d = DATA[idx]; if (!d) return;
      tabs.forEach(function (t, i) { t.setAttribute("aria-selected", i === idx ? "true" : "false"); t.tabIndex = i === idx ? 0 : -1; });
      if (focus) tabs[idx].focus();
      img.classList.add("swap"); guide.classList.add("swap");
      setTimeout(function () {
        img.src = BASE + "assets/" + d.img; img.alt = d.alt;
        $("gTitle").textContent = d.title; $("gLead").textContent = d.lead;
        var lis = $$("#gSteps li");
        d.steps.forEach(function (s, i) { if (lis[i]) { lis[i].querySelector("b").textContent = s[0]; lis[i].querySelector("span").textContent = s[1]; } });
        guide.setAttribute("aria-labelledby", tabs[idx].id); B.setAttribute("data-tab", String(idx));
        var done = function () { img.classList.remove("swap"); guide.classList.remove("swap"); };
        if (img.complete) requestAnimationFrame(done); else { img.onload = done; img.onerror = done; }
      }, 180);
    };
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(i, false); });
      t.addEventListener("keydown", function (e) {
        var k = e.key, n = tabs.length;
        if (k === "ArrowLeft") { e.preventDefault(); select((i + 1) % n, true); }          // RTL: left = next
        else if (k === "ArrowRight") { e.preventDefault(); select((i - 1 + n) % n, true); }
        else if (k === "Home") { e.preventDefault(); select(0, true); }
        else if (k === "End") { e.preventDefault(); select(n - 1, true); }
      });
    });
    var prefetch = function () { if (prefetched) return; prefetched = true; DATA.forEach(function (d) { var im = new Image(); im.src = BASE + "assets/" + d.img; }); };
    if ("IntersectionObserver" in window) {
      var io2 = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { prefetch(); io2.disconnect(); } }); }, { rootMargin: "400px" });
      io2.observe($("tutorial"));
    }
  }

  /* ---------- reveal on scroll ---------- */
  var rv = $$(".rv");
  if (rv.length && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px" });
    rv.forEach(function (n) { io.observe(n); });
  } else rv.forEach(function (n) { n.classList.add("in"); });
})();
