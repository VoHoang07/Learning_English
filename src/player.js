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
    segments: [],
    currentIndex: -1,
    loop: true,
    onSegmentChange: null, // callback(index, segment)
    onLoop: null,          // callback(segment) khi lặp lại
    _timer: null,
    _apiPromise: null

  };

  function ensureApi() {
    if (Player._apiPromise) return Player._apiPromise;
    Player._apiPromise = new Promise(function (resolve) {
      if (global.YT && global.YT.Player) return resolve(global.YT);
      var prev = global.onYouTubeIframeAPIReady;
      global.onYouTubeIframeAPIReady = function () {
        if (prev) prev();
        resolve(global.YT);
      };
      // Phòng khi script iframe_api lỗi/không tải được: sau 6s coi như không có API.
      setTimeout(function () { resolve(global.YT || null); }, 6000);
    });
    return Player._apiPromise;
  }

  function createPlayer(containerId) {
    return ensureApi().then(function (YT) {
      if (!YT) return null;
      return new Promise(function (resolve) {
        try {
          var iframe = document.getElementById(containerId);
          // Gắn thẳng YT.Player vào thẻ iframe có sẵn
          Player.yt = new YT.Player(iframe || containerId, {
            events: {
              onReady: function () {
                Player.ready = true;
                resolve(Player.yt);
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

  function loadLesson(youtubeId, segments) {
    Player.segments = segments || [];
    Player.currentIndex = -1;
    var iframe = document.getElementById("player");

    if (Player.yt && Player.ready && typeof Player.yt.loadVideoById === "function") {
      try {
        Player.yt.loadVideoById({
          videoId: youtubeId,
          startSeconds: Player.segments[0] ? Player.segments[0].start : 0
        });
      } catch (err) {
        console.warn("[Player] loadVideoById error, falling back to iframe src:", err);
        if (iframe) {
          iframe.src = "https://www.youtube-nocookie.com/embed/" + youtubeId + "?enablejsapi=1&playsinline=1&rel=0&modestbranding=1";
        }
      }
    } else if (iframe) {
      // Khi YT.Player chưa ready, cập nhật thẳng src của iframe để không bao giờ bị đen
      iframe.src = "https://www.youtube-nocookie.com/embed/" + youtubeId + "?enablejsapi=1&playsinline=1&rel=0&modestbranding=1";
    }

    stopTicker();
    startTicker();
  }

  function startTicker() {
    if (Player._timer) return;
    Player._timer = setInterval(tick, 120);
  }
  function stopTicker() {
    if (Player._timer) { clearInterval(Player._timer); Player._timer = null; }
  }

  function tick() {
    if (!Player.yt || !Player.ready || !Player.segments.length) return;
    var t = Player.yt.getCurrentTime();
    if (typeof t !== "number" || isNaN(t)) return;

    var idx = findSegmentIndex(t);
    if (idx !== Player.currentIndex) {
      Player.currentIndex = idx;
      if (idx >= 0 && Player.onSegmentChange) Player.onSegmentChange(idx, Player.segments[idx]);
    }

    if (Player.loop && idx >= 0) {
      var seg = Player.segments[idx];
      // Chạm mép cuối segment (trừ 0.05s) -> lặp lại đầu câu.
      if (t >= seg.end - 0.05 && Player.yt.getPlayerState() === 1) {
        Player.yt.seekTo(seg.start, true);
        if (Player.onLoop) Player.onLoop(seg);
      }
    }
  }

  function findSegmentIndex(t) {
    for (var i = 0; i < Player.segments.length; i++) {
      if (t >= Player.segments[i].start && t < Player.segments[i].end) return i;
    }
    return -1;
  }

  function seekToSegment(index) {
    var seg = Player.segments[index];
    if (!seg || !Player.yt || !Player.ready) return;
    Player.yt.seekTo(seg.start, true);
    Player.currentIndex = index;
    if (Player.onSegmentChange) Player.onSegmentChange(index, seg);
  }

  function togglePlay() {
    if (!Player.yt || !Player.ready) return;
    if (Player.yt.getPlayerState() === 1) Player.yt.pauseVideo();
    else Player.yt.playVideo();
  }

  function setRate(rate) {
    if (Player.yt && Player.ready) Player.yt.setPlaybackRate(rate);
  }

  function setLoop(on) { Player.loop = !!on; }

  function nextSegment() {
    var n = Math.min(Player.segments.length - 1, Player.currentIndex + 1);
    if (n >= 0) seekToSegment(n);
  }
  function prevSegment() {
    var p = Math.max(0, Player.currentIndex - 1);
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
    playSnippet: playSnippet
  });
})(window);
