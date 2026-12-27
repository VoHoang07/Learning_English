"use strict";
/**
 * Dịch Anh -> Việt bằng MyMemory API (miễn phí, không cần key).
 * Có cache trong localStorage để không gọi API lặp lại cho cùng một cụm.
 * API: https://api.mymemory.translated.net/get?q=...&langpair=en|vi
 */
(function (global) {
  var API = "https://api.mymemory.translated.net/get";

  function cacheKey(text) {
    return text.trim().toLowerCase();
  }

  function getCached(text) {
    var cache = global.Store ? global.Store.getTranslationCache() : {};
    return cache[cacheKey(text)] || null;
  }

  function putCached(text, translation) {
    if (!global.Store) return;
    var cache = global.Store.getTranslationCache();
    cache[cacheKey(text)] = translation;
    global.Store.setTranslationCache(cache);
  }

  function translate(text) {
    var clean = (text || "").trim();
    if (!clean) return Promise.resolve("");

    var cached = getCached(clean);
    if (cached) return Promise.resolve(cached);

    var url = API + "?q=" + encodeURIComponent(clean) + "&langpair=en|vi";
    return fetch(url, { mode: "cors" })
      .then(function (r) {
        if (!r.ok) throw new Error("MyMemory HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        var out = data && data.responseData && data.responseData.translatedText;
        if (!out) throw new Error("MyMemory không trả bản dịch");
        putCached(clean, out);
        return out;
      });
  }

  global.Translate = { translate: translate, getCached: getCached };
})(window);
