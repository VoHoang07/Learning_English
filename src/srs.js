"use strict";
/**
 * SRS SM-2 (simplified) cho En-Interview Hub.
 * 3 mức đánh giá do user tự bấm:
 *   0 = Quên / dịch thầm   -> reset, ôn lại sớm (1 phút)
 *   1 = Hơi khựng          -> giữ nhịp hiện tại, ôn sớm hơn một chút (healed)
 *   2 = Nói trôi chảy      -> tăng interval theo SM-2, streak++
 *
 * Quy tắc cứng của dự án (xem AGENT.md mục 4):
 *   - Chỉ "Mastered" khi đạt 3 lần "Nói trôi chảy" LIÊN TIẾP.
 *   - Bất kỳ lần grade < 2 nào cũng reset chuỗi fluent về 0.
 */

// Grade -> SM-2 quality (0..5). Map theo thang SM-2 gốc để giữ công thức EF chuẩn.
var GRADE_QUALITY = { 0: 0, 1: 2.5, 2: 5 };

var MIN_EF = 1.3;
var MASTER_FLUENT_STREAK = 3;
var DAY_MS = 24 * 60 * 60 * 1000;

function createCard(chunk, translation, context, meta, now) {
  // Hỗ trợ chữ ký cũ: createCard(chunk, translation, context, now) khi meta là timestamp số
  if (typeof meta === "number") {
    now = meta;
    meta = null;
  }
  now = now || Date.now();
  meta = meta || {};
  return {
    id: chunk.toLowerCase().trim() + "@" + now,
    chunk: chunk,
    translation: translation || "",
    context: context || "",
    // Metadata liên kết bài học / đoạn video để nghe lại làm neo trí nhớ
    youtubeId: meta.youtubeId || null,
    lessonTitle: meta.lessonTitle || "",
    topic: meta.topic || "",
    start: typeof meta.start === "number" ? meta.start : null,
    end: typeof meta.end === "number" ? meta.end : null,
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    fluentStreak: 0,     // số lần "Nói trôi chảy" liên tiếp
    mastered: false,
    dueAt: now,          // thẻ mới => đến hạn ngay
    lastGrade: null,
    createdAt: now,
    updatedAt: now
  };
}

function escapeRegex(s) {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskChunkInContext(context, chunk) {
  if (!context || !chunk) return context || "";
  var re = new RegExp("\\b" + escapeRegex(chunk.trim()) + "\\b", "i");
  if (re.test(context)) {
    return context.replace(re, "[ ... ]");
  }
  // Nếu không khớp ranh giới từ nguyên khối thì thay thế chuỗi con thường
  var reLoose = new RegExp(escapeRegex(chunk.trim()), "i");
  if (reLoose.test(context)) {
    return context.replace(reLoose, "[ ... ]");
  }
  return context;
}

function applyGrade(card, grade, now) {
  now = now || Date.now();
  var quality = GRADE_QUALITY[grade];
  if (quality === undefined) throw new Error("grade không hợp lệ: " + grade);

  var next = Object.assign({}, card, { lastGrade: grade, updatedAt: now });

  // Cập nhật ease factor (công thức SM-2 gốc), giới hạn dưới 1.3.
  var ef = card.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  next.easeFactor = Math.max(MIN_EF, ef);

  if (grade === 0) {
    // Quên / dịch thầm: reset chuỗi trôi chảy, ôn lại sau 1 phút.
    next.repetitions = 0;
    next.intervalDays = 0;
    next.fluentStreak = 0;
    next.mastered = false;
    next.dueAt = now + 60 * 1000;
    return next;
  }

  if (grade === 1) {
    // Hơi khựng: vẫn tính là đã nhớ, nhưng phá chuỗi mastered và ôn sớm hơn.
    next.repetitions = (card.repetitions || 0) + 1;
    next.fluentStreak = 0;
    next.mastered = false;
    next.intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * 0.5));
    next.dueAt = now + next.intervalDays * DAY_MS;
    return next;
  }

  // grade === 2: Nói trôi chảy.
  next.fluentStreak = (card.fluentStreak || 0) + 1;
  next.repetitions = (card.repetitions || 0) + 1;

  if (next.repetitions === 1) {
    next.intervalDays = 1;
  } else if (next.repetitions === 2) {
    next.intervalDays = 6;
  } else {
    next.intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * next.easeFactor));
  }

  next.mastered = next.fluentStreak >= MASTER_FLUENT_STREAK;
  next.dueAt = now + next.intervalDays * DAY_MS;
  return next;
}

function isDue(card, now) {
  now = now || Date.now();
  return !!card && !card.mastered && card.dueAt <= now;
}

function dueCards(cards, now) {
  now = now || Date.now();
  return (cards || []).filter(function (c) { return isDue(c, now); })
    .sort(function (a, b) { return a.dueAt - b.dueAt; });
}

// Export cho cả browser (window.SRS) lẫn Node test.
(function (global) {
  var api = {
    createCard: createCard,
    applyGrade: applyGrade,
    isDue: isDue,
    dueCards: dueCards,
    maskChunkInContext: maskChunkInContext,
    GRADE_QUALITY: GRADE_QUALITY,
    MASTER_FLUENT_STREAK: MASTER_FLUENT_STREAK,
    MIN_EF: MIN_EF
  };
  global.SRS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
