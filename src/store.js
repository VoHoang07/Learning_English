"use strict";
/**
 * Lưu trữ dữ liệu cá nhân ngay tại máy học (MacBook Air): tiến độ, SRS, ghi âm.
 *  - localStorage: chunks/SRS, tiến độ học, streak, phụ đề đã dịch.
 *  - IndexedDB: bản ghi âm (.webm) — blob lớn không nhét vào localStorage được.
 * Không có dữ liệu cá nhân nào được đưa lên GitHub.
 */
(function (global) {
  var LS_KEYS = {
    cards: "eih.srs.cards.v1",
    progress: "eih.progress.v1",
    streak: "eih.streak.v1",
    translations: "eih.translations.v1"
  };
  var DB_NAME = "eih-db";
  var DB_VERSION = 1;
  var STORE = "recordings";

  function readLS(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeLS(key, value) {
    global.localStorage.setItem(key, JSON.stringify(value));
  }

  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbRequest(mode, work) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode);
        var store = tx.objectStore(STORE);
        var req = work(store);
        tx.oncomplete = function () { resolve(req && req.result); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  var Store = {
    // --- SRS cards ---
    getCards: function () { return readLS(LS_KEYS.cards, []); },
    setCards: function (cards) { writeLS(LS_KEYS.cards, cards); },

    // --- Tiến độ học mỗi ngày: { "2026-07-14": {listenMs, chunkMs, speakMs, done} } ---
    getProgress: function () { return readLS(LS_KEYS.progress, {}); },
    setProgress: function (progress) { writeLS(LS_KEYS.progress, progress); },
    getDayProgress: function (dayKey) {
      var p = readLS(LS_KEYS.progress, {});
      return p[dayKey] || { listenMs: 0, chunkMs: 0, speakMs: 0, done: false };
    },
    saveDayProgress: function (dayKey, value) {
      var p = readLS(LS_KEYS.progress, {});
      p[dayKey] = value;
      writeLS(LS_KEYS.progress, p);
    },

    // --- Streak ---
    getStreak: function () { return readLS(LS_KEYS.streak, { count: 0, lastDay: null }); },
    setStreak: function (s) { writeLS(LS_KEYS.streak, s); },

    // --- Cache bản dịch: { "text-lowercase": "bản dịch" } ---
    getTranslationCache: function () { return readLS(LS_KEYS.translations, {}); },
    setTranslationCache: function (cache) { writeLS(LS_KEYS.translations, cache); },

    // --- Ghi âm (IndexedDB): { id, blob, mimeType, durationMs, createdAt, lessonId, segmentIndex } ---
    saveRecording: function (rec) {
      return idbRequest("readwrite", function (store) { return store.put(rec); });
    },
    getRecording: function (id) {
      return idbRequest("readonly", function (store) { return store.get(id); });
    },
    deleteRecording: function (id) {
      return idbRequest("readwrite", function (store) { return store.delete(id); });
    },
    listRecordings: function () {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE, "readonly");
          var req = tx.objectStore(STORE).getAll();
          req.onsuccess = function () { resolve(req.result || []); };
          req.onerror = function () { reject(req.error); };
        });
      });
    }
  };

  global.Store = Store;
  if (typeof module !== "undefined" && module.exports) module.exports = Store;
})(typeof window !== "undefined" ? window : globalThis);
