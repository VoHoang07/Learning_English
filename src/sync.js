"use strict";
/**
 * GitHub Sync: máy học (MacBook Air) kéo data/lessons.json mới nhất về.
 *
 * Nguồn dữ liệu theo thứ tự ưu tiên:
 *  1) URL trong localStorage "eih.lessonsUrl" (nếu user cấu hình repo riêng).
 *  2) ./data/lessons.json (khi chạy local cùng repo).
 *  3) raw.githubusercontent.com — điền SLUG bên dưới sau khi repo lên GitHub.
 *
 * Chỉ lessons (dữ liệu học chung) mới đi qua GitHub. Dữ liệu cá nhân
 * (SRS, tiến độ, ghi âm) luôn ở local trình duyệt — xem store.js.
 */
(function (global) {
  // Repo thật của project. Khi đổi owner/repo thì cập nhật dòng này.
  var GITHUB_SLUG = "VoHoang07/Learning_English";
  var BRANCH = "main";
  var LS_URL_KEY = "eih.lessonsUrl";

  function githubRawUrl() {
    if (!GITHUB_SLUG) return null;
    return "https://raw.githubusercontent.com/" + GITHUB_SLUG + "/" + BRANCH + "/data/lessons.json";
  }

  function configuredUrl() {
    try { return global.localStorage.getItem(LS_URL_KEY); } catch (e) { return null; }
  }

  function candidateUrls() {
    var urls = [];
    var custom = configuredUrl();
    if (custom) urls.push(custom);
    urls.push("data/lessons.json");
    var gh = githubRawUrl();
    if (gh) urls.push(gh);
    // GitHub Pages (nếu project public) — cùng origin nên luôn thử được.
    urls.push(global.location.origin + global.location.pathname.replace(/[^/]*$/, "") + "data/lessons.json");
    return urls.filter(function (u, i, arr) { return u && arr.indexOf(u) === i; });
  }

  function validateLessons(data) {
    if (!data || !Array.isArray(data.lessons)) {
      throw new Error("lessons.json thiếu mảng 'lessons'");
    }
    var ids = new Set();
    data.lessons.forEach(function (lesson, li) {
      if (!lesson.id || !lesson.youtubeId) throw new Error("Lesson #" + li + " thiếu id/youtubeId");
      if (ids.has(lesson.id)) throw new Error("Trùng lesson id: " + lesson.id);
      ids.add(lesson.id);
      if (!Array.isArray(lesson.segments) || lesson.segments.length === 0) {
        throw new Error("Lesson " + lesson.id + " không có segments");
      }
      var prevEnd = -1;
      lesson.segments.forEach(function (seg, si) {
        if (typeof seg.start !== "number" || typeof seg.end !== "number" || seg.end <= seg.start) {
          throw new Error("Lesson " + lesson.id + " segment #" + si + " timing không hợp lệ");
        }
        if (seg.start < prevEnd - 0.001) {
          throw new Error("Lesson " + lesson.id + " segment #" + si + " chồng lấn thời gian");
        }
        prevEnd = Math.max(prevEnd, seg.end);
        if (!seg.text || !seg.text.trim()) {
          throw new Error("Lesson " + lesson.id + " segment #" + si + " thiếu text");
        }
      });
    });
    return data;
  }

  function fetchJson(url) {
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(url + " -> HTTP " + r.status);
      return r.json();
    });
  }

  var CACHE_KEY = "eih.cachedLessons.v1";

  // Thử lần lượt các nguồn cho tới khi có một nguồn hợp lệ.
  function syncLessons() {
    var urls = candidateUrls();
    var chain = Promise.reject(new Error("chưa thử"));

    urls.forEach(function (u) {
      chain = chain.catch(function () {
        return fetchJson(u).then(validateLessons).then(function (d) {
          try {
            global.localStorage.setItem(CACHE_KEY, JSON.stringify(d));
          } catch (e) {}
          return { data: d, source: u };
        });
      });
    });

    // Fallback: nếu mạng lỗi/chậm thì đọc từ cache local
    return chain.catch(function (err) {
      try {
        var raw = global.localStorage.getItem(CACHE_KEY);
        if (raw) {
          var cached = JSON.parse(raw);
          if (cached && Array.isArray(cached.lessons) && cached.lessons.length) {
            console.warn("[Sync] Sử dụng cache offline của lessons:", cached.lessons.length);
            return { data: cached, source: "localStorage-cache" };
          }
        }
      } catch (e) {}
      throw err;
    });
  }

  global.Sync = {
    syncLessons: syncLessons,
    validateLessons: validateLessons,
    candidateUrls: candidateUrls,
    setCustomUrl: function (u) { global.localStorage.setItem(LS_URL_KEY, u); },
    getCustomUrl: function () { return configuredUrl(); }
  };
})(window);
