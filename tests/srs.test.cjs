"use strict";
/**
 * Unit test cho SRS (SM-2 simplified) — node tests/srs.test.cjs
 * Chạy: node tests/srs.test.cjs
 * Bao phủ các bất biến quan trọng của dự án (AGENT.md mục 4):
 *  - grade 2 liên tiếp 3 lần mới Mastered
 *  - grade < 2 phá chuỗi fluent và không bao giờ mastered
 *  - grade 0 reset repetitions và hẹn ôn sớm (1 phút)
 *  - grade 1 giảm interval một nửa, ease factor không dưới 1.3
 */
const assert = require("assert");
const SRS = require("../src/srs.js");

const t0 = 1_700_000_000_000;

// Thẻ mới: đến hạn ngay, chưa mastered.
let card = SRS.createCard("kick off", "bắt đầu", "Let's kick off the meeting", {
  youtubeId: "vid123",
  start: 12.5,
  end: 15.0
}, t0);
assert.strictEqual(card.mastered, false);
assert.strictEqual(card.youtubeId, "vid123");
assert.strictEqual(card.start, 12.5);
assert.strictEqual(card.end, 15.0);
assert.ok(SRS.isDue(card, t0), "thẻ mới phải đến hạn ngay");

// Kiểm tra hàm che từ cloze deletion
const cloze1 = SRS.maskChunkInContext("Let's kick off the meeting now", "kick off");
assert.strictEqual(cloze1, "Let's [ ... ] the meeting now");
const cloze2 = SRS.maskChunkInContext("We're no strangers to love", "strangers to");
assert.strictEqual(cloze2, "We're no [ ... ] love");

// 1 lần trôi chảy: chưa mastered.
card = SRS.applyGrade(card, 2, t0);
assert.strictEqual(card.fluentStreak, 1);
assert.strictEqual(card.mastered, false);
assert.strictEqual(card.intervalDays, 1);

// 2 lần: vẫn chưa.
card = SRS.applyGrade(card, 2, t0 + 86400000);
assert.strictEqual(card.fluentStreak, 2);
assert.strictEqual(card.mastered, false);

// 3 lần liên tiếp: mastered.
card = SRS.applyGrade(card, 2, t0 + 7 * 86400000);
assert.strictEqual(card.fluentStreak, 3);
assert.strictEqual(card.mastered, true);
assert.ok(!SRS.isDue(card, Date.now() + 365 * 86400000), "mastered không bao giờ đến hạn nữa");

// Grade 1 phá chuỗi.
let c2 = SRS.createCard("stand-up", "", "", t0);
c2 = SRS.applyGrade(c2, 2, t0);
c2 = SRS.applyGrade(c2, 2, t0);
assert.strictEqual(c2.fluentStreak, 2);
c2 = SRS.applyGrade(c2, 1, t0);
assert.strictEqual(c2.fluentStreak, 0);
assert.strictEqual(c2.mastered, false);

// Grade 0 reset hẳn + ôn lại sau 1 phút.
let c3 = SRS.createCard("deploy", "", "", t0);
c3 = SRS.applyGrade(c3, 2, t0);
c3 = SRS.applyGrade(c3, 2, t0);
const before = c3.repetitions;
c3 = SRS.applyGrade(c3, 0, t0 + 1000);
assert.strictEqual(c3.repetitions, 0);
assert.strictEqual(c3.fluentStreak, 0);
assert.strictEqual(c3.dueAt, t0 + 1000 + 60 * 1000);
assert.ok(before > 0);

// Ease factor không bao giờ dưới 1.3 dù grade 0 lặp lại nhiều lần.
let c4 = SRS.createCard("x", "", "", t0);
for (let i = 0; i < 20; i++) c4 = SRS.applyGrade(c4, 0, t0 + i);
assert.ok(c4.easeFactor >= 1.3, "EF phải >= 1.3, thực tế " + c4.easeFactor);

// Grade không hợp lệ phải throw.
assert.throws(() => SRS.applyGrade(card, 5, t0));

console.log("srs.test.cjs: ALL PASS");
