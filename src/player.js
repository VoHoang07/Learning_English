"use strict";
/**
 * YouTube IFrame Player + A-B Loop theo timestamp từng câu (segment).
 * - A-B Loop: khi thời gian phát chạm cuối segment hiện tại mà loop bật
 *   -> tua về đầu segment và phát tiếp (shadowing đuổi theo giọng mẫu).
 * - Theo dõi segment hiện tại theo thời gian phát để đồng bộ phụ đề.
 */
(function (global) {
  var Player = {
    yt: null,
    ready: false,
    isPlaying: false,
    playbackRate: 1.0,
    currentTime: 0,
    lastClockTick: 0,
    segments: [],
    currentIndex: -1,
    loop: false,
    lastCurrentTime: 0,
    onSegmentChange: null,
    onLoop: null,
    _timer: null,
    _apiPromise: null
  };

  // Gán ngay lập tức vào global để không bao giờ bị undefined
  global.Player = Player;

  function ensureApi() {
    if (global.YT && global.YT.Player) {
      return Promise.resolve(global.YT);
    }
    if (Player._apiPromise) return Player._apiPromise;
    Player._apiPromise = new Promise(function (resolve) {
      if (global.YT && global.YT.Player) return resolve(global.YT);
      var prev = global.onYouTubeIframeAPIReady;
      global.onYouTubeIframeAPIReady = function () {
        if (prev) prev();
        resolve(global.YT);
      };
      // Poll nhẹ mỗi 100ms kiểm tra YT (tối đa 3s)
      var count = 0;
      var poll = setInterval(function () {
        count++;
        if (global.YT && global.YT.Player) {
          clearInterval(poll);
          resolve(global.YT);
        } else if (count >= 30) {
          clearInterval(poll);
          resolve(null);
        }
      }, 100);
    });
    return Player._apiPromise;
  }

  function createPlayer(containerId) {
    // Luôn khởi động PostMessage Bridge để nhận thời gian phát kể cả khi API chưa ready
    setupPostMessageBridge();

    return ensureApi().then(function (YT) {
      if (!YT) return null;
      return new Promise(function (resolve) {
        try {
          var iframe = document.getElementById(containerId);
          Player.yt = new YT.Player(iframe || containerId, {
            events: {
              onReady: function () {
                Player.ready = true;
                startTicker();
                resolve(Player.yt);
              },
              onStateChange: function (ev) {
                // Khi video bắt đầu phát, chắc chắn ticker đang chạy
                if (ev.data === 1) {
                  Player.ready = true;
                  startTicker();
                }
              },
              onError: function (e) {
                console.warn("[Player] YouTube error code:", e && e.data);
                var fb = document.getElementById("playerFallback");
                if (fb) fb.classList.remove("hidden");
                resolve(null);
              }
            }
          });
        } catch (err) {
          console.error("[Player] init error:", err);
          resolve(null);
        }
      });
    });
  }

  // Tầng dự phòng: Lắng nghe postMessage trực tiếp từ YouTube iframe
  function setupPostMessageBridge() {
    if (Player._bridgeActive) return;
    Player._bridgeActive = true;

    global.addEventListener("message", function (event) {
      if (!event || !event.data) return;
      var data = event.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch (e) { return; }
      }
      if (typeof data !== "object") return;

      // YouTube gửi infoDelivery chứa currentTime hoặc playerState
      if (data.event === "infoDelivery" && data.info) {
        Player.ready = true;
        if (typeof data.info.currentTime === "number" && !isNaN(data.info.currentTime)) {
          Player.lastCurrentTime = data.info.currentTime;
          handleTimeUpdate(data.info.currentTime);
        }
        if (typeof data.info.playerState === "number") {
          Player.lastPlayerState = data.info.playerState;
        }
      }
    });
  }

  function pingIframe() {
    var iframe = document.getElementById("player");
    if (!iframe || !iframe.contentWindow) return;
    try {
      // Kích hoạt YouTube gửi lại infoDelivery
      iframe.contentWindow.postMessage(JSON.stringify({ event: "listening" }), "*");
      iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func: "getCurrentTime", args: "" }), "*");
    } catch (e) {}
  }

  function loadLesson(youtubeId, segments) {
    Player.segments = segments || [];
    Player.currentIndex = -1;
    Player.currentTime = Player.segments[0] ? Player.segments[0].start : 0;
    Player.lastClockTick = performance.now();
    Player.isPlaying = false;
    var iframe = document.getElementById("player");
    var origin = global.location.origin || "https://vohoang07.github.io";

    if (iframe) {
      // Giữ nguyên origin không encode để YouTube nhận diện đúng
      iframe.src = "https://www.youtube-nocookie.com/embed/" + youtubeId +
        "?enablejsapi=1&origin=" + origin +
        "&playsinline=1&rel=0&modestbranding=1&widget_referrer=" + origin;
    }

    if (Player.yt && Player.ready && typeof Player.yt.loadVideoById === "function") {
      try {
        Player.yt.loadVideoById({
          videoId: youtubeId,
          startSeconds: Player.currentTime
        });
      } catch (err) {}
    }

    stopTicker();
    startTicker();
    handleTimeUpdate(Player.currentTime);
  }

  function startTicker() {
    if (Player._timer) return;
    Player.lastClockTick = performance.now();
    Player._timer = setInterval(tick, 100);
  }
  function stopTicker() {
    if (Player._timer) { clearInterval(Player._timer); Player._timer = null; }
  }

  function tick() {
    if (!Player.segments || !Player.segments.length) return;
    pingIframe();

    var now = performance.now();
    var deltaSec = (now - Player.lastClockTick) / 1000;
    Player.lastClockTick = now;

    var ytTime = -1;

    // 1. Thử lấy thời gian từ YouTube API nếu có
    if (Player.yt && typeof Player.yt.getCurrentTime === "function") {
      try {
        var cur = Player.yt.getCurrentTime();
        if (typeof cur === "number" && !isNaN(cur) && cur >= 0) ytTime = cur;
      } catch (e) {}
    }

    // 2. Thử lấy từ postMessage bridge
    if (ytTime < 0 && Player.lastCurrentTime > 0) {
      ytTime = Player.lastCurrentTime;
    }

    // Nếu YouTube trả về thời gian thực và chênh lệch trên 1.5s -> hiệu chỉnh lại đồng hồ nội bộ
    if (ytTime >= 0) {
      if (Math.abs(Player.currentTime - ytTime) > 1.2) {
        Player.currentTime = ytTime;
      }
    } else if (Player.isPlaying) {
      // Khi YouTube không trả thời gian, đồng hồ nội bộ tự tăng chính xác theo thời gian thực
      Player.currentTime += deltaSec * (Player.playbackRate || 1.0);
    }

    handleTimeUpdate(Player.currentTime);
  }

  function handleTimeUpdate(t) {
    var idx = findSegmentIndex(t);
    if (idx !== Player.currentIndex) {
      Player.currentIndex = idx;
      if (idx >= 0 && Player.onSegmentChange) {
        Player.onSegmentChange(idx, Player.segments[idx]);
      }
    }

    if (Player.loop && idx >= 0) {
      var seg = Player.segments[idx];
      // Chạm mép cuối segment (trừ 0.05s) -> lặp lại đầu câu.
      if (t >= seg.end - 0.05) {
        if (Player.yt && typeof Player.yt.seekTo === "function") {
          Player.yt.seekTo(seg.start, true);
        }
        if (Player.onLoop) Player.onLoop(seg);
      }
    }
  }

  // Thuật toán tìm segment thông minh: không bao giờ bị đứng ở khoảng lặng giữa 2 câu
  function findSegmentIndex(t) {
    var segs = Player.segments;
    if (!segs || !segs.length) return -1;
    if (t < segs[0].start) return 0;
    if (t >= segs[segs.length - 1].end) return segs.length - 1;

    for (var i = 0; i < segs.length; i++) {
      // Trường hợp rơi đúng vào khoảng câu
      if (t >= segs[i].start && t < segs[i].end) return i;
      // Trường hợp rơi vào khoảng lặng giữa câu i và câu i+1
      if (i < segs.length - 1 && t >= segs[i].end && t < segs[i + 1].start) {
        // Nếu gần câu i+1 hơn (cách dưới 0.3s) thì đón đầu câu i+1, ngược lại giữ câu i
        return (segs[i + 1].start - t <= 0.3) ? (i + 1) : i;
      }
    }
    return Player.currentIndex >= 0 ? Player.currentIndex : 0;
  }

  function seekToSegment(index) {
    var seg = Player.segments[index];
    if (!seg || !Player.yt || !Player.ready) return;
    Player.yt.seekTo(seg.start, true);
    Player.currentIndex = index;
    if (Player.onSegmentChange) Player.onSegmentChange(index, seg);
  }

  function togglePlay() {
    Player.isPlaying = !Player.isPlaying;
    Player.lastClockTick = performance.now();

    var iframe = document.getElementById("player");
    var func = Player.isPlaying ? "playVideo" : "pauseVideo";

    // 1. Thử qua YT.Player API
    if (Player.yt && typeof Player.yt[func] === "function") {
      try { Player.yt[func](); } catch (e) {}
    }

    // 2. Gửi lệnh qua postMessage tới iframe
    if (iframe && iframe.contentWindow) {
      try {
        iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func: func, args: "" }), "*");
      } catch (e) {}
    }

    // Cập nhật text nút phát
    var playBtn = document.getElementById("playBtn");
    if (playBtn) {
      playBtn.innerHTML = Player.isPlaying
        ? '⏸ Tạm dừng <kbd>Space</kbd>'
        : '▶ Phát <kbd>Space</kbd>';
    }
  }

  function seekToSegment(index) {
    var seg = Player.segments[index];
    if (!seg) return;

    Player.currentTime = seg.start;
    Player.currentIndex = index;
    Player.lastClockTick = performance.now();

    var iframe = document.getElementById("player");
    // 1. Qua YT.Player API
    if (Player.yt && typeof Player.yt.seekTo === "function") {
      try { Player.yt.seekTo(seg.start, true); } catch (e) {}
    }
    // 2. Qua postMessage
    if (iframe && iframe.contentWindow) {
      try {
        iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func: "seekTo", args: [seg.start, true] }), "*");
      } catch (e) {}
    }

    handleTimeUpdate(seg.start);
  }

  function setRate(rate) {
    Player.playbackRate = rate || 1.0;
    if (Player.yt && typeof Player.yt.setPlaybackRate === "function") {
      try { Player.yt.setPlaybackRate(rate); } catch (e) {}
    }
    var iframe = document.getElementById("player");
    if (iframe && iframe.contentWindow) {
      try {
        iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func: "setPlaybackRate", args: [rate] }), "*");
      } catch (e) {}
    }
  }

  function setLoop(on) {
    Player.loop = !!on;
  }

  function nextSegment() {
    var segs = Player.segments;
    if (!segs || !segs.length) return;
    var n = Math.min(segs.length - 1, (Player.currentIndex >= 0 ? Player.currentIndex : 0) + 1);
    seekToSegment(n);
  }

  function prevSegment() {
    var segs = Player.segments;
    if (!segs || !segs.length) return;
    var p = Math.max(0, (Player.currentIndex >= 0 ? Player.currentIndex : 0) - 1);
    seekToSegment(p);
  }

  var _snippetTimer = null;
  function playSnippet(youtubeId, start, end) {
    if (!Player.yt || !Player.ready) return;
    if (_snippetTimer) { clearTimeout(_snippetTimer); _snippetTimer = null; }

    var s = Math.max(0, (typeof start === "number" ? start : 0));
    var e = (typeof end === "number" && end > s) ? end : s + 4;
    var durationMs = Math.max(800, (e - s) * 1000);

    // Kiểm tra video hiện tại trên player
    var curUrl = (Player.yt.getVideoUrl && Player.yt.getVideoUrl()) || "";
    var matchesCurrent = youtubeId && curUrl.indexOf(youtubeId) !== -1;

    if (matchesCurrent) {
      Player.yt.seekTo(s, true);
      Player.yt.playVideo();
    } else if (youtubeId) {
      Player.yt.loadVideoById({ videoId: youtubeId, startSeconds: s });
      Player.yt.playVideo();
    } else {
      Player.yt.seekTo(s, true);
      Player.yt.playVideo();
    }

    _snippetTimer = setTimeout(function () {
      if (Player.yt && Player.ready && Player.yt.getPlayerState() === 1) {
        Player.yt.pauseVideo();
      }
    }, durationMs + 200);
  }

  global.Player = Object.assign(Player, {
    createPlayer: createPlayer,
    loadLesson: loadLesson,
    seekToSegment: seekToSegment,
    togglePlay: togglePlay,
    setRate: setRate,
    setLoop: setLoop,
    nextSegment: nextSegment,
    prevSegment: prevSegment,
    findSegmentIndex: findSegmentIndex,
    handleTimeUpdate: handleTimeUpdate,
    playSnippet: playSnippet
  });
})(window);
