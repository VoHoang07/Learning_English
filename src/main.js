"use strict";
/* =========================================================
   En-Interview Hub — main.js
   Nối: thư viện bài (GitHub sync) + player A-B loop +
   phụ đề 3 nấc + click-to-chunk + SRS + ghi âm + tiến độ.
   ========================================================= */

var $ = function (id) { return document.getElementById(id); };

var state = {
  lessons: [],
  currentLesson: null,
  currentSegment: null,
  currentIndex: -1,
  renderedSegmentIndex: -2, // Tránh re-render DOM liên tục khi câu không đổi (giữ vùng bôi đen chuột)
  lastSelectedText: "",     // Lưu vùng text vừa bôi đen chống mất selection khi chuyển focus
  subtitleLevel: 0, // 0 ẩn | 1 hiện Anh + highlight chunk đã lưu | 2 hiện Việt (chỉ khi bấm)
  isCurtainOpen: false, // Mặc định ĐÓNG RÈM cho Lần 1: Nghe tai chay
  cards: [],
  reviewQueue: [],
  currentCard: null,
  isAnswerRevealed: false, // Quản lý lật thẻ flashcard 2 mặt
  recordingMeta: null, // {lessonId, segmentIndex, startedAt}
  phase: "listen", // listen | chunks | speak
  phaseStartedAt: Date.now(),
  todayKey: todayKey(),
  // Giao thức 60-Minute Hard-Lock
  session: {
    isRunning: false,
    activeScene: 1, // 1 | 2 | 3 | 4 (finish)
    sceneStartTime: 0,
    sessionStartTime: 0,
    durations: {
      1: 15 * 60 * 1000, // 15 phút Nghe & Chunks
      2: 20 * 60 * 1000, // 20 phút Ôn Chunks
      3: 25 * 60 * 1000  // 25 phút Shadowing & Thu âm
    }
  }
};

function todayKey(d) {
  d = d || new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

function fmtMs(ms) {
  var s = Math.floor(ms / 1000);
  var m = Math.floor(s / 60);
  var sec = s % 60;
  if (m >= 60) {
    var h = Math.floor(m / 60);
    return h + ":" + String(m % 60).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
  }
  return m + ":" + String(sec).padStart(2, "0");
}
function fmtNum(s) { return fmtMs(Math.round(s * 1000)); }

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ---------------- Boot ---------------- */
document.addEventListener("DOMContentLoaded", function () {
  state.cards = window.Store.getCards();
  bindControls();
  renderStreak();
  renderProgress();
  refreshSrsUI();

  // 1. Đồng bộ và render bài học + transcript NGAY LẬP TỨC (không chờ YouTube API)
  syncNow(false);

  // 2. Khởi tạo player song song
  initPlayer();
});

function initPlayer() {
  window.Player.createPlayer("player").then(function (yt) {
    if (!yt) {
      $("playerFallback").classList.remove("hidden");
    }
    window.Player.onSegmentChange = function (idx, seg) {
      state.currentIndex = idx;
      state.currentSegment = seg;
      updateDualFocusDisplay(idx);
    };
    window.Player.onLoop = function () { /* lặp lại câu */ };

    // Nếu lúc này đã có lesson thì nạp vào player
    if (state.currentLesson) {
      window.Player.loadLesson(state.currentLesson.youtubeId, state.currentLesson.segments);
    }
  });
}

function syncNow(silent) {
  var status = $("syncStatus");
  if (status) status.textContent = "Đang sync…";
  return window.Sync.syncLessons()
    .then(function (res) {
      state.lessons = res.data.lessons || [];
      renderLessonPicker();
      if (status) {
        status.textContent = "Đã sync " + state.lessons.length + " bài · " + new Date().toLocaleTimeString("vi-VN");
      }
      if (!state.currentLesson && state.lessons.length) {
        selectLesson(state.lessons[0].id);
      } else if (state.currentLesson) {
        renderTranscriptStream();
      }
      return res;
    })
    .catch(function (err) {
      if (status) status.textContent = "Sync lỗi: " + err.message;
      console.error("[Sync error]", err);
    });
}

/* ---------------- Library & Lesson Picker ---------------- */
function renderLessonPicker() {
  var filter = $("topicFilter").value;
  var dropdown = $("lessonSelectDropdown");
  if (!dropdown) return;

  var items = state.lessons.filter(function (l) { return filter === "all" || l.topic === filter; });
  dropdown.innerHTML = "";

  if (!items.length) {
    var opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "-- Chưa có bài --";
    dropdown.appendChild(opt);
    return;
  }

  items.forEach(function (lesson) {
    var opt = document.createElement("option");
    opt.value = lesson.id;
    opt.textContent = "[" + (lesson.topic || "SWE") + "] " + lesson.title;
    if (state.currentLesson && state.currentLesson.id === lesson.id) {
      opt.selected = true;
    }
    dropdown.appendChild(opt);
  });
}

function setCurtainState(isOpen) {
  state.isCurtainOpen = !!isOpen;
  var overlay = $("curtainOverlay");
  var railBox = $("contextRailBox");
  var toggleBtn = $("toggleCurtainBtn");
  var modeHint = $("streamModeHint");

  if (overlay) overlay.classList.toggle("revealed", state.isCurtainOpen);
  if (railBox) railBox.classList.toggle("blur-locked", !state.isCurtainOpen);

  if (toggleBtn) {
    toggleBtn.textContent = state.isCurtainOpen ? "🔒 Đóng rèm (Nghe lại lần 1)" : "👁 Mở Sub & Chunks (Lần 2)";
  }
  if (modeHint) {
    modeHint.textContent = state.isCurtainOpen
      ? "Lần 2: Bôi đen từ/cụm ở dòng Sub rồi ấn S"
      : "Lần 1: Nghe tai chay — không nhìn chữ";
  }

  // Cập nhật lại hiển thị của dòng Subtitle dưới video
  updateDualFocusDisplay(state.currentIndex);
}

function selectLesson(id) {
  var lesson = state.lessons.find(function (l) { return l.id === id; });
  if (!lesson) return;
  state.currentLesson = lesson;
  state.subtitleLevel = 0;
  setCurtainState(false); // Reset đóng rèm cho bài học mới

  $("openYoutube").href = "https://www.youtube.com/watch?v=" + lesson.youtubeId;

  renderLessonPicker();
  renderCollectedChips();
  updateDualFocusDisplay(0);

  if (window.Player.ready) {
    window.Player.loadLesson(lesson.youtubeId, lesson.segments);
  } else {
    if (lesson.segments[0]) {
      state.currentSegment = lesson.segments[0];
      state.currentIndex = 0;
      updateDualFocusDisplay(0);
    }
  }
}

/* ---------------- BỐ CỤC DUAL-FOCUS: SUB DƯỚI VIDEO + NGỮ CẢNH 3 CÂU ---------------- */
function highlightSavedWords(text) {
  if (!text) return "";
  var saved = savedChunksSet();
  var words = text.split(/\s+/).filter(Boolean);
  return words.map(function (w) {
    var clean = w.replace(/[^\w'-]/g, "");
    var isSaved = saved[clean.toLowerCase()];
    return isSaved ? "<mark>" + escapeHtml(w) + "</mark>" : escapeHtml(w);
  }).join(" ");
}

function updateDualFocusDisplay(idx) {
  if (!state.currentLesson || !state.currentLesson.segments || !state.currentLesson.segments.length) {
    return;
  }
  var segments = state.currentLesson.segments;
  idx = Math.max(0, Math.min(segments.length - 1, (typeof idx === "number" ? idx : 0)));
  state.currentIndex = idx;
  state.currentSegment = segments[idx];

  var cur = segments[idx];
  var prev = idx > 0 ? segments[idx - 1] : null;
  var next = idx < segments.length - 1 ? segments[idx + 1] : null;

  // 1. Cập nhật SUBTITLES FOCUS BAR (Sát đáy video)
  var focusTextEl = $("focusCaptionText");
  var focusBadge = $("focusTimeBadge");
  var focusTrans = $("focusCaptionTrans");
  if (focusBadge) focusBadge.textContent = fmtNum(cur.start);
  if (focusTrans) focusTrans.classList.add("hidden");

  if (focusTextEl) {
    if (!state.isCurtainOpen) {
      // Lần 1: Nghe chay — che mờ chữ
      focusTextEl.innerHTML = '<span style="color: #94a3b8; font-weight: 500; font-size: 18px;">🎧 Lần 1: Nghe tai chay (bấm "Mở Sub & Chunks" để lộ chữ)</span>';
    } else {
      // Lần 2: Hiện to rõ, highlight chunk
      focusTextEl.innerHTML = highlightSavedWords(cur.text);
    }
  }

  // 2. Cập nhật HỘP 3 CÂU BÊN PHẢI (Context Rail)
  var prevTextEl = $("railPrevText");
  var curTextEl = $("railCurrentText");
  var nextTextEl = $("railNextText");
  var curTimeEl = $("railCurrentTime");
  var railTrans = $("railCurrentTrans");

  if (prevTextEl) prevTextEl.innerHTML = prev ? highlightSavedWords(prev.text) : "— (Bắt đầu bài học)";
  if (curTextEl) curTextEl.innerHTML = highlightSavedWords(cur.text);
  if (nextTextEl) nextTextEl.innerHTML = next ? highlightSavedWords(next.text) : "— (Hết bài học)";
  if (curTimeEl) curTimeEl.textContent = fmtNum(cur.start);
  if (railTrans) railTrans.classList.add("hidden");
}

function renderCollectedChips() {
  var box = $("collectedChips");
  var counter = $("collectedCounter");
  if (!box || !state.currentLesson) return;

  var currentVideoId = state.currentLesson.youtubeId;
  var chips = state.cards.filter(function (c) {
    return c.youtubeId === currentVideoId;
  });

  if (counter) counter.textContent = chips.length;

  if (!chips.length) {
    box.innerHTML = '<p class="hint empty-chip-hint">Chưa nhặt chunk nào. Bôi đen từ ở dòng Sub rồi ấn S.</p>';
    return;
  }

  box.innerHTML = "";
  chips.forEach(function (c) {
    var chip = document.createElement("span");
    chip.className = "chunk-chip";
    chip.innerHTML =
      '<span>' + escapeHtml(c.chunk) + '</span>' +
      '<button class="chunk-chip-del" type="button" title="Xoá chunk này">✕</button>';

    var del = chip.querySelector(".chunk-chip-del");
    if (del) {
      del.addEventListener("click", function (e) {
        e.stopPropagation();
        deleteCard(c.id);
      });
    }

    box.appendChild(chip);
  });
}
function savedChunksSet() {
  var set = {};
  state.cards.forEach(function (c) { set[c.chunk.toLowerCase()] = true; });
  return set;
}

function renderCaption(force) {
  var seg = state.currentSegment;
  var box = $("captionText");
  var trans = $("captionTrans");
  trans.classList.add("hidden");

  if (!seg) {
    box.textContent = state.currentLesson ? "Bấm Phát để bắt đầu nghe." : "Chọn một bài ở thư viện để bắt đầu.";
    box.className = "caption-text hidden-text";
    state.renderedSegmentIndex = -1;
    return;
  }

  // Nếu câu không đổi và không bắt buộc force render thì không ghi đè innerHTML để giữ nguyên bôi đen chuột!
  if (!force && state.renderedSegmentIndex === state.currentIndex) {
    return;
  }
  state.renderedSegmentIndex = state.currentIndex;

  if (state.subtitleLevel === 0) {
    box.textContent = seg.text;
    box.className = "caption-text hidden-text"; // mờ đi nhắc "đang ẩn" — vẫn xem được khi thật sự cần
    return;
  }

  box.className = "caption-text";
  var saved = savedChunksSet();
  var words = seg.text.split(/\s+/).filter(Boolean);
  box.innerHTML = words.map(function (w) {
    var clean = w.replace(/[^\w'-]/g, "");
    var isSaved = saved[clean.toLowerCase()];
    return '<span class="word" data-word="' + escapeHtml(clean) + '">' +
      (isSaved ? "<mark>" + escapeHtml(w) + "</mark>" : escapeHtml(w)) + "</span>";
  }).join(" ");

  // Click trực tiếp 1 từ vẫn lưu nhanh từ đó
  box.querySelectorAll(".word").forEach(function (el) {
    el.addEventListener("click", function () {
      var word = el.getAttribute("data-word");
      if (word) addChunk(word, seg);
    });
  });

  if (state.subtitleLevel >= 2) {
    showTranslation(seg.text);
  }
}

function cleanChunkText(text) {
  if (!text) return "";
  // Bỏ dấu câu bao ngoài [ ] ( ) " ' , . ! ? và ký tự nốt nhạc ♪ nhưng giữ dấu nối giữa từ
  return text.trim()
    .replace(/^[\s"'“”‘’.,!?;:()[\]{}—–♪-]+/, "")
    .replace(/[\s"'“”‘’.,!?;:()[\]{}—–♪-]+$/, "")
    .replace(/\s+/g, " ");
}

function updateLastSelection() {
  var sel = window.getSelection ? window.getSelection() : null;
  var str = sel ? sel.toString().trim() : "";
  if (str) {
    state.lastSelectedText = str;
    var cleaned = cleanChunkText(str);
    if (cleaned) {
      $("chunkHint").textContent = "Đã chọn: \"" + cleaned + "\" — ấn phím S hoặc bấm nút ➕ Lưu.";
    }
  }
}

function saveSelectedTextAsChunk() {
  var sel = window.getSelection ? window.getSelection() : null;
  var rawText = (sel && sel.toString().trim()) || state.lastSelectedText || "";
  var chunk = cleanChunkText(rawText);

  if (!chunk) {
    $("chunkHint").textContent = "Hãy dùng chuột bôi đen từ/cụm từ rồi ấn phím S (hoặc bấm ➕ Lưu).";
    return;
  }
  var wordCount = chunk.split(/\s+/).length;
  if (wordCount > 15) {
    $("chunkHint").textContent = "Cụm quá dài (" + wordCount + " từ). Nên bôi đen cụm ngắn 1–5 từ để học.";
    return;
  }

  // Xác định câu nguồn chứa đoạn bôi đen
  var targetSeg = state.currentSegment;
  if (sel && sel.anchorNode) {
    var lineEl = sel.anchorNode.parentElement ? sel.anchorNode.parentElement.closest(".stream-line") : null;
    if (lineEl && lineEl.hasAttribute("data-index") && state.currentLesson) {
      var segIdx = parseInt(lineEl.getAttribute("data-index"), 10);
      if (state.currentLesson.segments[segIdx]) {
        targetSeg = state.currentLesson.segments[segIdx];
      }
    }
  }

  addChunk(chunk, targetSeg);
}

function addChunk(chunk, seg) {
  var exists = state.cards.some(function (c) { return c.chunk.toLowerCase() === chunk.toLowerCase(); });
  if (exists) {
    $("chunkHint").textContent = "Chunk \"" + chunk + "\" đã có trong SRS.";
    return;
  }
  var meta = {
    youtubeId: state.currentLesson ? state.currentLesson.youtubeId : null,
    lessonTitle: state.currentLesson ? state.currentLesson.title : "",
    topic: state.currentLesson ? state.currentLesson.topic : "",
    start: seg ? seg.start : null,
    end: seg ? seg.end : null
  };
  // Dịch ngay (nền) để thẻ SRS có bản Việt; lỗi mạng thì để trống, dịch khi tới lượt ôn.
  window.Translate.translate(chunk).catch(function () { return ""; }).then(function (vi) {
    var card = window.SRS.createCard(chunk, vi, seg ? seg.text : "", meta, Date.now());
    state.cards.push(card);
    window.Store.setCards(state.cards);
    state.isAnswerRevealed = false;
    refreshSrsUI();
    renderCollectedChips();
    updateDualFocusDisplay(state.currentIndex);
    $("chunkHint").textContent = "Đã lưu \"" + chunk + "\" vào SRS (kèm đoạn nhạc/audio gốc)";
  });
}

function showTranslation(text) {
  var focusTrans = $("focusCaptionTrans");
  var railTrans = $("railCurrentTrans");
  var cached = window.Translate.getCached(text);

  function applyTrans(vi) {
    if (focusTrans) { focusTrans.textContent = vi; focusTrans.classList.remove("hidden"); }
    if (railTrans) { railTrans.textContent = vi; railTrans.classList.remove("hidden"); }
  }

  if (cached) {
    applyTrans(cached);
    return;
  }
  applyTrans("Đang dịch…");
  window.Translate.translate(text).then(function (vi) {
    applyTrans(vi);
  }).catch(function () {
    applyTrans("(Không dịch được — kiểm tra mạng)");
  });
}

/* ---------------- SRS UI ---------------- */
function refreshSrsUI() {
  // Hàng đợi ôn: thẻ đến hạn trước, chưa có thẻ đến hạn thì lấy thẻ đầu tiên để luyện.
  var due = window.SRS.dueCards(state.cards);
  state.reviewQueue = due.slice();
  if (!state.reviewQueue.length && state.cards.length) {
    state.reviewQueue = state.cards.slice().sort(function (a, b) { return a.dueAt - b.dueAt; });
  }
  state.currentCard = state.reviewQueue[0] || null;

  $("srsDue").textContent = due.length + " đến hạn";

  var card = state.currentCard;
  var transEl = $("reviewTrans");
  var clozeEl = $("reviewCloze");
  var chunkEl = $("reviewChunk");
  var ctxEl = $("reviewContext");
  var revealBtn = $("revealBtn");
  var answerBox = $("cardAnswer");
  var badge = $("reviewStreakBadge");
  var playAudioBtn = $("reviewPlayAudioBtn");

  if (!card) {
    transEl.textContent = state.cards.length ? "Tất cả đã mastered 🎉" : "Chưa có thẻ. Bấm vào phụ đề để thêm chunk.";
    clozeEl.textContent = "";
    clozeEl.classList.add("hidden");
    chunkEl.textContent = "";
    ctxEl.textContent = "";
    revealBtn.classList.add("hidden");
    answerBox.classList.add("hidden");
    badge.textContent = "Chuỗi: 0/3";
    badge.className = "streak-badge";
    renderChunkList();
    return;
  }

  // Cập nhật thông tin tiến độ trôi chảy (AGENT.md mục 4: chỉ mastered khi 3 lần liên tiếp)
  var streak = card.fluentStreak || 0;
  badge.textContent = card.mastered ? "★ Mastered (3/3)" : "Chuỗi trôi chảy: " + streak + "/3";
  badge.className = "streak-badge" + (card.mastered ? " mastered" : "");

  // Mặt 1: Gợi ý nghĩa tiếng Việt + câu ngữ cảnh che từ (Cloze)
  transEl.textContent = card.translation || "(Chưa có bản dịch — tự đoán từ ngữ cảnh)";
  var clozeText = window.SRS.maskChunkInContext ? window.SRS.maskChunkInContext(card.context, card.chunk) : card.context;
  if (clozeText) {
    clozeEl.textContent = "“" + clozeText + "”";
    clozeEl.classList.remove("hidden");
  } else {
    clozeEl.classList.add("hidden");
  }

  // Mặt 2: Chunk tiếng Anh + câu gốc đầy đủ
  chunkEl.textContent = card.chunk;
  ctxEl.textContent = card.context ? "“" + card.context + "”" : "";

  // Nút nghe lại câu gốc (nếu có metadata timing)
  if (card.youtubeId && typeof card.start === "number") {
    playAudioBtn.classList.remove("hidden");
  } else {
    playAudioBtn.classList.add("hidden");
  }

  // Trạng thái lật thẻ
  if (state.isAnswerRevealed) {
    answerBox.classList.remove("hidden");
    revealBtn.classList.add("hidden");
  } else {
    answerBox.classList.add("hidden");
    revealBtn.classList.remove("hidden");
  }

  renderChunkList();
}

function deleteCard(cardId) {
  if (!cardId) return;
  var card = state.cards.find(function (c) { return c.id === cardId; });
  var name = card ? card.chunk : "chunk";
  state.cards = state.cards.filter(function (c) { return c.id !== cardId; });
  window.Store.setCards(state.cards);
  state.isAnswerRevealed = false;
  refreshSrsUI();
  renderCollectedChips();
  updateDualFocusDisplay(state.currentIndex);
  $("chunkHint").textContent = "Đã xoá \"" + name + "\" khỏi SRS.";
}

function deleteCurrentCard() {
  if (!state.currentCard) return;
  deleteCard(state.currentCard.id);
}

function renderChunkList() {
  var list = $("chunkList");
  if (!state.cards.length) {
    list.innerHTML = '<p class="hint">Chưa lưu chunk nào.</p>';
    return;
  }
  var now = Date.now();
  list.innerHTML = "";
  state.cards.slice().sort(function (a, b) { return a.dueAt - b.dueAt; }).forEach(function (c) {
    var div = document.createElement("div");
    div.className = "chunk-item";
    var stateTxt, cls;
    if (c.mastered) { stateTxt = "★ Mastered"; cls = "mastered"; }
    else if (c.dueAt <= now) { stateTxt = "Đến hạn"; cls = "due"; }
    else { stateTxt = "Còn " + Math.max(1, Math.round((c.dueAt - now) / 3600000)) + "h"; cls = "waiting"; }
    div.innerHTML =
      '<div class="chunk-item-info">' +
        '<span class="chunk-en">' + escapeHtml(c.chunk) + "</span><br/>" +
        '<span class="chunk-vi">' + escapeHtml(c.translation || "") + "</span>" +
      "</div>" +
      '<div class="chunk-item-right">' +
        '<span class="chunk-state ' + cls + '">' + stateTxt + " (" + (c.fluentStreak || 0) + "/3)</span>" +
        '<button class="btn-del-chunk" type="button" data-id="' + escapeHtml(c.id) + '" title="Xoá chunk này">🗑</button>' +
      "</div>";

    var delBtn = div.querySelector(".btn-del-chunk");
    if (delBtn) {
      delBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        deleteCard(c.id);
      });
    }

    list.appendChild(div);
  });
}

function gradeCurrent(grade) {
  if (!state.currentCard) return;
  var idx = state.cards.findIndex(function (c) { return c.id === state.currentCard.id; });
  if (idx < 0) return;
  state.cards[idx] = window.SRS.applyGrade(state.cards[idx], grade, Date.now());
  window.Store.setCards(state.cards);
  state.isAnswerRevealed = false; // reset lật thẻ cho card kế tiếp
  refreshSrsUI();
}

/* ---------------- Recorder ---------------- */
function toggleRecording() {
  var rec = window.Recorder;
  if (rec.isRecordingNow) {
    rec.stop();
    return;
  }
  state.recordingMeta = {
    lessonId: state.currentLesson ? state.currentLesson.id : null,
    segmentIndex: state.currentIndex
  };
  rec.start($("waveform")).then(function () {
    $("recBtn").textContent = "■ Dừng";
    $("recBtn").classList.add("recording");
    $("recStatus").textContent = "Đang thu… nói đuổi theo câu mẫu.";
  }).catch(function (err) {
    $("recStatus").textContent = "Không mở được micro: " + err.message;
  });
}

function onRecordingStopped(blob, durationMs) {
  $("recBtn").textContent = "● Thu âm";
  $("recBtn").classList.remove("recording");
  $("recTimer").textContent = fmtMs(durationMs);

  var id = "rec-" + Date.now();
  var rec = {
    id: id,
    blob: blob,
    mimeType: blob.type || "audio/webm",
    durationMs: durationMs,
    createdAt: Date.now(),
    lessonId: state.recordingMeta ? state.recordingMeta.lessonId : null,
    segmentIndex: state.recordingMeta ? state.recordingMeta.segmentIndex : -1
  };
  window.Store.saveRecording(rec).then(function () {
    var url = URL.createObjectURL(blob);
    var audio = $("recAudio");
    audio.src = url;
    audio.classList.remove("hidden");
    $("recPlayBtn").disabled = false;
    $("recClearBtn").disabled = false;
    $("recStatus").textContent = "Đã lưu vào Audio Journal (IndexedDB). Nghe lại để tự kiểm chứng.";
    return window.Recorder.previewToCanvas(blob, $("waveform"));
  }).catch(function (err) {
    $("recStatus").textContent = "Lưu bản thu lỗi: " + err.message;
  });
}

/* ---------------- Phases & 60-Minute Hard-Lock Protocol ---------------- */
function playTransitionTone() {
  try {
    var ctx = new (window.AudioContext || window.webkitAudioContext)();
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25); // A5
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch (e) {
    // Trình duyệt chưa cấp audio context thì bỏ qua
  }
}

function startSession() {
  if (state.session.isRunning) return;
  if (!state.currentLesson && state.lessons.length) {
    selectLesson(state.lessons[0].id);
  }

  state.session.isRunning = true;
  state.session.sessionStartTime = Date.now();
  state.session.activeScene = 1;
  state.session.sceneStartTime = Date.now();

  $("idleBanner").classList.add("hidden");
  $("startSessionBtn").classList.add("running");
  $("startSessionBtn").textContent = "⏳ ĐANG HỌC 60P (KHÔNG DỪNG)";

  showSceneUI(1);
  playTransitionTone();
}

function showSceneUI(sceneNum) {
  state.session.activeScene = sceneNum;
  state.session.sceneStartTime = Date.now();

  $("scene1").classList.toggle("hidden", sceneNum !== 1);
  $("scene2").classList.toggle("hidden", sceneNum !== 2);
  $("scene3").classList.toggle("hidden", sceneNum !== 3);
  $("sceneFinish").classList.toggle("hidden", sceneNum !== 4);

  // Cập nhật huy hiệu khoá trên thanh tiến độ 3 chặng
  var b1 = $("badgeListen"), b2 = $("badgeChunks"), b3 = $("badgeSpeak");
  var p1 = $("phaseListen"), p2 = $("phaseChunks"), p3 = $("phaseSpeak");

  p1.classList.toggle("active", sceneNum === 1);
  p2.classList.toggle("active", sceneNum === 2);
  p3.classList.toggle("active", sceneNum === 3);

  if (sceneNum === 1) {
    b1.textContent = "🟢 Đang học"; b1.className = "phase-lock-badge";
    b2.textContent = "🔒 Đang khoá"; b2.className = "phase-lock-badge locked";
    b3.textContent = "🔒 Đang khoá"; b3.className = "phase-lock-badge locked";
  } else if (sceneNum === 2) {
    b1.textContent = "✓ ĐÃ KHOÁ"; b1.className = "phase-lock-badge done";
    b2.textContent = "🟢 Đang học"; b2.className = "phase-lock-badge";
    b3.textContent = "🔒 Đang khoá"; b3.className = "phase-lock-badge locked";
    // Tạm dừng player của Scene 1
    if (window.Player.ready && window.Player.yt) window.Player.yt.pauseVideo();
    state.isAnswerRevealed = false;
    refreshSrsUI();
  } else if (sceneNum === 3) {
    b1.textContent = "✓ ĐÃ KHOÁ"; b1.className = "phase-lock-badge done";
    b2.textContent = "✓ ĐÃ KHOÁ"; b2.className = "phase-lock-badge done";
    b3.textContent = "🟢 Đang học"; b3.className = "phase-lock-badge";

    // Di chuyển Player và Caption xuống Scene 3
    var stageInScene1 = $("scene1").querySelector(".stage");
    var shadowBox = $("playerWrapClone");
    if (stageInScene1 && shadowBox && !shadowBox.contains(stageInScene1)) {
      shadowBox.appendChild(stageInScene1);
    }
    // Ép bật A-B loop và tốc độ 0.8x cho Shadowing
    $("loopToggle").checked = true;
    window.Player.setLoop(true);
    window.Player.setRate(0.8);
    document.querySelectorAll(".rate").forEach(function (x) {
      x.classList.toggle("active", x.getAttribute("data-rate") === "0.8");
    });
  } else if (sceneNum === 4) {
    b1.textContent = "✓ HOÀN THÀNH"; b1.className = "phase-lock-badge done";
    b2.textContent = "✓ HOÀN THÀNH"; b2.className = "phase-lock-badge done";
    b3.textContent = "✓ HOÀN THÀNH"; b3.className = "phase-lock-badge done";
    finishSession();
  }
}

function transitionToNextScene() {
  var next = state.session.activeScene + 1;
  playTransitionTone();
  if (next <= 3) {
    showSceneUI(next);
  } else {
    showSceneUI(4);
  }
}

function finishSession() {
  state.session.isRunning = false;
  bumpStreak(state.todayKey);
  $("startSessionBtn").classList.remove("running");
  $("startSessionBtn").textContent = "✓ ĐÃ HOÀN THÀNH 60P HÔM NAY";
  $("startSessionBtn").disabled = true;
}

function tickSessionTimer() {
  if (!state.session.isRunning) return;

  var scene = state.session.activeScene;
  if (scene > 3) return;

  var dur = state.session.durations[scene];
  var elapsed = Date.now() - state.session.sceneStartTime;
  var remain = Math.max(0, dur - elapsed);

  // Hiển thị đếm ngược trên thanh bar trên cùng
  if (scene === 1) {
    $("phaseListenTime").textContent = fmtMs(remain) + " còn lại";
    $("phaseListenBar").style.width = Math.min(100, (elapsed / dur) * 100) + "%";
    $("scene1TimerDisplay").textContent = fmtMs(remain);
  } else if (scene === 2) {
    $("phaseListenBar").style.width = "100%";
    $("phaseChunksTime").textContent = fmtMs(remain) + " còn lại";
    $("phaseChunksBar").style.width = Math.min(100, (elapsed / dur) * 100) + "%";
    $("scene2TimerDisplay").textContent = fmtMs(remain);
  } else if (scene === 3) {
    $("phaseListenBar").style.width = "100%";
    $("phaseChunksBar").style.width = "100%";
    $("phaseSpeakTime").textContent = fmtMs(remain) + " còn lại";
    $("phaseSpeakBar").style.width = Math.min(100, (elapsed / dur) * 100) + "%";
    $("scene3TimerDisplay").textContent = fmtMs(remain);
  }

  // Cập nhật tổng thời gian trên nút Bắt đầu
  var totalElapsed = Date.now() - state.session.sessionStartTime;
  var totalRemain = Math.max(0, (60 * 60 * 1000) - totalElapsed);
  $("startSessionBtn").textContent = "⏳ ĐANG HỌC (" + fmtMs(totalRemain) + ")";

  // Khi hết thời gian scene hiện tại -> TỰ ĐỘNG CHUYỂN VÀ KHOÁ CỨNG
  if (remain <= 0) {
    transitionToNextScene();
  }
}

function bumpStreak(dayKey) {
  var s = window.Store.getStreak();
  if (s.lastDay === dayKey) return;
  var yesterday = todayKey(new Date(Date.now() - 86400000));
  s.count = (s.lastDay === yesterday) ? (s.count || 0) + 1 : 1;
  s.lastDay = dayKey;
  window.Store.setStreak(s);
  renderStreak();
}

function renderStreak() {
  var s = window.Store.getStreak();
  $("streak").textContent = "🔥 " + (s.count || 0) + " ngày";
}

/* ---------------- Controls & phím tắt ---------------- */
function bindControls() {
  $("startSessionBtn").addEventListener("click", startSession);
  var closeFinish = $("closeFinishBtn");
  if (closeFinish) {
    closeFinish.addEventListener("click", function () {
      $("sceneFinish").classList.add("hidden");
      showSceneUI(1);
      $("idleBanner").classList.remove("hidden");
    });
  }

  $("syncBtn").addEventListener("click", function () { syncNow(false); });
  $("topicFilter").addEventListener("change", function () {
    renderLessonPicker();
    var first = $("lessonSelectDropdown").value;
    if (first) selectLesson(first);
  });

  var dropdown = $("lessonSelectDropdown");
  if (dropdown) {
    dropdown.addEventListener("change", function () {
      if (dropdown.value) selectLesson(dropdown.value);
    });
  }

  $("playBtn").addEventListener("click", function () {
    window.Player.togglePlay();
  });
  $("prevBtn").addEventListener("click", function () { window.Player.prevSegment(); });
  $("nextBtn").addEventListener("click", function () { window.Player.nextSegment(); });

  document.querySelectorAll(".rate").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".rate").forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
      window.Player.setRate(parseFloat(b.getAttribute("data-rate")));
    });
  });

  $("loopToggle").addEventListener("change", function (e) {
    window.Player.setLoop(e.target.checked);
  });

  // Nút mở/đóng rèm che Lần 1 và Lần 2
  var unlockBtn = $("unlockCurtainBtn");
  if (unlockBtn) {
    unlockBtn.addEventListener("click", function () {
      setCurtainState(true);
    });
  }
  var toggleCurtain = $("toggleCurtainBtn");
  if (toggleCurtain) {
    toggleCurtain.addEventListener("click", function () {
      setCurtainState(!state.isCurtainOpen);
    });
  }

  $("showEnBtn").addEventListener("click", function () {
    setCurtainState(!state.isCurtainOpen);
  });
  $("showViBtn").addEventListener("click", function () {
    if (!state.currentSegment) return;
    showTranslation(state.currentSegment.text);
  });

  // Nút bấm trực tiếp lưu cụm đang bôi đen
  $("saveSelectionBtn").addEventListener("click", function () {
    saveSelectedTextAsChunk();
  });

  // Lắng nghe sự kiện bôi đen chuột để bắt ngay text mà không sợ bị trôi
  document.addEventListener("mouseup", updateLastSelection);
  document.addEventListener("selectionchange", updateLastSelection);

  // Nút lật thẻ flashcard SRS
  $("revealBtn").addEventListener("click", function () {
    state.isAnswerRevealed = true;
    refreshSrsUI();
  });

  // Nút xoá thẻ SRS hiện tại
  var delCardBtn = $("deleteCardBtn");
  if (delCardBtn) {
    delCardBtn.addEventListener("click", function () {
      deleteCurrentCard();
    });
  }

  // Nút nghe lại câu gốc / đoạn nhạc trong thẻ SRS
  $("reviewPlayAudioBtn").addEventListener("click", function () {
    if (!state.currentCard) return;
    var c = state.currentCard;
    if (c.youtubeId && typeof c.start === "number") {
      window.Player.playSnippet(c.youtubeId, c.start, c.end);
    }
  });

  document.querySelectorAll(".grade").forEach(function (b) {
    b.addEventListener("click", function () {
      gradeCurrent(parseInt(b.getAttribute("data-grade"), 10));
    });
  });

  $("recBtn").addEventListener("click", toggleRecording);
  $("recPlayBtn").addEventListener("click", function () { $("recAudio").play(); });
  $("recClearBtn").addEventListener("click", function () {
    $("recAudio").pause();
    $("recAudio").classList.add("hidden");
    $("recPlayBtn").disabled = true;
    $("recClearBtn").disabled = true;
    $("recStatus").textContent = "Đã xoá bản thu đang phát (bản lưu trong IndexedDB vẫn còn — xoá triệt để ở bản sau).";
    var c = $("waveform").getContext("2d");
    c.fillStyle = "#0f172a"; c.fillRect(0, 0, $("waveform").width, $("waveform").height);
  });

  window.Recorder.onTick = function (ms) { $("recTimer").textContent = fmtMs(ms); };
  window.Recorder.onStop = onRecordingStopped;
  window.Recorder.onError = function (err) {
    $("recStatus").textContent = "Lỗi ghi âm: " + err.message;
  };

  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.code === "Space") {
      e.preventDefault();
      window.Player.togglePlay();
    } else if (e.code === "Delete" || e.code === "Backspace") {
      // Phím Delete hoặc Backspace để xoá thẻ SRS đang xem
      if (state.currentCard) {
        e.preventDefault();
        deleteCurrentCard();
      }
    } else if (e.code === "KeyS" || e.key === "s" || e.key === "S") {
      // Phím tắt bôi đen + ấn S để lưu chunk vào SRS (hỗ trợ cả bộ gõ Telex macOS)
      e.preventDefault();
      saveSelectedTextAsChunk();
    } else if (e.code === "KeyR" || e.key === "r" || e.key === "R") {
      var t = $("loopToggle");
      t.checked = !t.checked;
      window.Player.setLoop(t.checked);
    } else if (e.key === "ArrowRight") {
      window.Player.nextSegment();
    } else if (e.key === "ArrowLeft") {
      window.Player.prevSegment();
    } else if (e.code === "KeyV" || e.key === "v" || e.key === "V") {
      // Bật / tắt rèm che lời thoại (Lần 1 vs Lần 2)
      setCurtainState(!state.isCurtainOpen);
    }
  });

  // Đồng hồ đếm ngược phiên học 60 phút
  setInterval(tickSessionTimer, 1000);
}
