"use strict";
/**
 * Voice Recorder & Audio Journal.
 * - Thu âm bằng getUserMedia + MediaRecorder (định dạng .webm trên Chrome/Safari mới).
 * - Lưu Blob vào IndexedDB (qua Store) kèm ngữ cảnh bài + câu hiện tại.
 * - Vẽ sóng âm (waveform) trực tiếp từ AnalyserNode khi đang thu,
 *   và vẽ lại từ AudioBuffer khi phát lại.
 * Bắt buộc xin quyền micro một cách tường minh bằng nút bấm của user.
 */
(function (global) {
  var Recorder = {
    stream: null,
    mediaRecorder: null,
    chunks: [],
    startedAt: 0,
    timer: null,
    audioCtx: null,
    analyser: null,
    rafId: null,
    isRecording: false,
    currentBlob: null,
    currentUrl: null,
    // callbacks do main.js gán
    onTick: null,    // (elapsedMs)
    onStop: null,    // (blob, durationMs)
    onError: null    // (err)
  };

  function ensureCtx() {
    if (!Recorder.audioCtx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      Recorder.audioCtx = new AC();
      Recorder.analyser = Recorder.audioCtx.createAnalyser();
      Recorder.analyser.fftSize = 2048;
    }
    return Recorder.audioCtx;
  }

  function startWaveform(canvas) {
    if (!Recorder.analyser || !canvas) return;
    var ctx = canvas.getContext("2d");
    var data = new Uint8Array(Recorder.analyser.fftSize);
    function draw() {
      Recorder.rafId = global.requestAnimationFrame(draw);
      Recorder.analyser.getByteTimeDomainData(data);
      var w = canvas.width, h = canvas.height;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#4ade80";
      ctx.beginPath();
      var slice = w / data.length;
      var x = 0;
      for (var i = 0; i < data.length; i++) {
        var v = data[i] / 128.0;
        var y = (v * h) / 2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        x += slice;
      }
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    }
    draw();
  }

  function stopWaveform() {
    if (Recorder.rafId) global.cancelAnimationFrame(Recorder.rafId);
    Recorder.rafId = null;
  }

  function pickMimeType() {
    var candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", ""];
    for (var i = 0; i < candidates.length; i++) {
      var t = candidates[i];
      if (t && global.MediaRecorder && MediaRecorder.isTypeSupported(t)) return t;
    }
    return "";
  }

  function start(canvas) {
    if (Recorder.isRecording) return Promise.resolve();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error("Trình duyệt không hỗ trợ getUserMedia"));
    }
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      Recorder.stream = stream;
      var ctx = ensureCtx();
      var source = ctx.createMediaStreamSource(stream);
      source.connect(Recorder.analyser);
      startWaveform(canvas);

      Recorder.chunks = [];
      var mime = pickMimeType();
      Recorder.mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      Recorder.mediaRecorder.ondataavailable = function (e) {
        if (e.data && e.data.size) Recorder.chunks.push(e.data);
      };
      Recorder.mediaRecorder.onstop = function () {
        stopWaveform();
        var type = mime || "audio/webm";
        var blob = new Blob(Recorder.chunks, { type: type });
        var durationMs = Date.now() - Recorder.startedAt;
        Recorder.isRecording = false;
        if (Recorder.onStop) Recorder.onStop(blob, durationMs);
      };
      Recorder.mediaRecorder.start(200);
      Recorder.isRecording = true;
      Recorder.startedAt = Date.now();
      Recorder.timer = setInterval(function () {
        if (Recorder.onTick) Recorder.onTick(Date.now() - Recorder.startedAt);
      }, 250);
      if (stream.getTracks) stream.getTracks().forEach(function (tr) { /* giữ stream để stopTracks khi cần */ });
    });
  }

  function stop() {
    if (Recorder.timer) { clearInterval(Recorder.timer); Recorder.timer = null; }
    if (Recorder.mediaRecorder && Recorder.mediaRecorder.state !== "inactive") {
      Recorder.mediaRecorder.stop();
    }
    if (Recorder.stream) {
      Recorder.stream.getTracks().forEach(function (tr) { tr.stop(); });
      Recorder.stream = null;
    }
  }

  function drawWaveformFromBuffer(canvas, buffer) {
    if (!canvas || !buffer) return;
    var ctx2d = canvas.getContext("2d");
    var w = canvas.width, h = canvas.height;
    ctx2d.fillStyle = "#0f172a";
    ctx2d.fillRect(0, 0, w, h);
    var data = buffer.getChannelData(0);
    ctx2d.strokeStyle = "#93c5fd";
    ctx2d.lineWidth = 1.5;
    ctx2d.beginPath();
    var step = Math.max(1, Math.floor(data.length / w));
    for (var x = 0; x < w; x++) {
      var idx = x * step;
      var v = data[idx] || 0;
      var y = h / 2 + v * (h / 2) * 0.9;
      if (x === 0) ctx2d.moveTo(x, y); else ctx2d.lineTo(x, y);
    }
    ctx2d.stroke();
  }

  // Phát lại: giải mã blob và vẽ waveform tĩnh (đủ để user tự đối chiếu giọng).
  function previewToCanvas(blob, canvas) {
    var ctx = ensureCtx();
    return blob.arrayBuffer().then(function (buf) {
      return ctx.decodeAudioData(buf);
    }).then(function (buffer) {
      drawWaveformFromBuffer(canvas, buffer);
    });
  }

  global.Recorder = Object.assign(Recorder, {
    start: start,
    stop: stop,
    previewToCanvas: previewToCanvas,
    get isRecordingNow() { return Recorder.isRecording; }
  });
})(window);
