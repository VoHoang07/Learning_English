#!/usr/bin/env python3
"""
Ingest YouTube -> data/lessons.json (chạy trên máy phụ 24/7).

Luồng: yt-dlp lấy metadata + danh sách phụ đề -> chọn phụ đề Anh (manual > auto)
-> youtube-transcript-api lấy segments có timestamp -> chuẩn hoá (dedupe câu lặp
của auto-caption, gộp khoảng trắng) -> ghi đè lessons.json một cách idempotent
(theo youtubeId) và validate lại trước khi ghi.

Usage:
  python3 ingest.py --url https://www.youtube.com/watch?v=VIDEO_ID --topic SWE
  python3 ingest.py --url VIDEO_ID --topic "Mock Interview" --file data/lessons.json
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

VALID_TOPICS = ("SWE", "Mock Interview", "E-commerce", "Music")


def fail(msg):
    print(f"[error] {msg}", file=sys.stderr)
    sys.exit(1)


def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        fail(f"Lệnh thất bại: {' '.join(cmd)}\n{p.stderr.strip()[-1200:]}")
    return p.stdout


def get_metadata(url):
    import urllib.request
    # Thử oEmbed chính thức của YouTube trước (nhanh, nhẹ, không bao giờ bị chặn IP/SABR)
    try:
        oe_url = f"https://www.youtube.com/oembed?url={url}&format=json"
        req = urllib.request.Request(oe_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=8) as r:
            data = json.loads(r.read().decode())
            return {
                "title": data.get("title", ""),
                "channel": data.get("author_name", ""),
                "duration": 0
            }
    except Exception as e:
        print(f"[warn] oEmbed lỗi ({e}), thử yt-dlp...")

    try:
        out = run(["yt-dlp", "--skip-download", "--print-json", "--", url])
        return json.loads(out)
    except Exception as e:
        print(f"[warn] yt-dlp lỗi ({e}), dùng fallback rỗng")
        return {}


def list_subs(url):
    """Trả về (manual_langs, auto_langs) từ yt-dlp --list-subs."""
    try:
        p = subprocess.run(
            ["yt-dlp", "--ignore-config", "--list-subs", "--", url],
            capture_output=True, text=True, timeout=15
        )
        text = (p.stdout or "") + (p.stderr or "")
    except Exception:
        return [], []
    manual, auto = [], []
    # yt-dlp in 2 mục: "[info] ... subtitles for the video:" / "automatic captions".
    # Định dạng mỗi dòng: "<lang> <formats...>" — lang là token đầu, và chỉ lấy khi
    # phần còn lại của dòng chứa format (vd "vtt", "srv3", "ttml", "json3"...),
    # để không bắt nhầm câu văn xuôi trong output (lỗi ingest lần đầu).
    import re as _re
    current = None
    for line in text.splitlines():
        s = line.strip()
        if "automatic captions" in s:
            current = auto
            continue
        if "subtitles for the video" in s:
            current = manual
            continue
        if current is None or not s or s.startswith("---"):
            continue
        m = _re.match(r"^([A-Za-z0-9_-]+)\s+(.+)$", s)
        if not m:
            continue
        lang, rest = m.group(1), m.group(2)
        if lang in ("Language", "Available"):
            continue
        # Dòng lang hợp lệ phải có ít nhất một format quen thuộc.
        if not _re.search(r"\b(vtt|srv3|srv2|srv1|ttml|json3|ass|srt)\b", rest):
            continue
        current.append(lang)
    return manual, auto


def pick_lang(manual, auto):
    for pool, kind in ((manual, "manual"), (auto, "auto")):
        for pref in ("en", "en-US", "en-GB"):
            if pref in pool:
                return pref, kind
        # Bắt đầu bằng "en"
        for lang in pool:
            if lang.lower().startswith("en"):
                return lang, kind
    return None, "none"


def fetch_segments(video_id):
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError:
        fail("Chưa cài youtube-transcript-api: pip3 install --user youtube-transcript-api")
    api = YouTubeTranscriptApi()
    try:
        transcript_list = api.list(video_id)
    except Exception as e:  # noqa: BLE001 - báo rõ để debug ở máy phụ
        fail(f"youtube-transcript-api list lỗi: {e}")
    # Ưu tiên English (manual trước vì list trả manual trước trong find_transcript)
    transcript = None
    for finder in (
        lambda: transcript_list.find_manually_created_transcript(["en"]),
        lambda: transcript_list.find_generated_transcript(["en"]),
        lambda: transcript_list.find_transcript(["en"]),
    ):
        try:
            transcript = finder()
            break
        except Exception:
            continue
    if transcript is None:
        fail("Video không có phụ đề tiếng Anh")
    raw = transcript.fetch()
    segments = []
    for item in raw:
        # youtube-transcript-api >= 1.0 trả FetchedTranscriptSnippet (có thuộc tính),
        # bản cũ trả dict. Hỗ trợ cả hai để không dính lại lỗi AttributeError.
        get = (lambda k: getattr(item, k, None)) if not isinstance(item, dict) else (lambda k: item.get(k))
        text = re.sub(r"\s+", " ", (get("text") or "")).strip()
        if not text:
            continue
        start = float(get("start") or 0)
        duration = float(get("duration") or 0)
        segments.append({"start": round(start, 3), "end": round(start + duration, 3), "text": text})
    return segments


def dedupe(segments):
    """Auto-caption VTT/yt API hay lặp lại câu trước — loại các segment text
    giống hệt liên tiếp và sửa chồng lấp thời gian nếu có."""
    out = []
    for seg in segments:
        if out and out[-1]["text"].lower() == seg["text"].lower():
            out[-1]["end"] = max(out[-1]["end"], seg["end"])
            continue
        if out and seg["start"] < out[-1]["end"]:
            seg = dict(seg)
            seg["start"] = out[-1]["end"]
            if seg["end"] <= seg["start"]:
                continue
        out.append(seg)
    return out


def load_existing(path):
    p = Path(path)
    if p.exists():
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("lessons"), list):
                return data
        except Exception:
            print("[warn] lessons.json hiện tại hỏng — sẽ tạo mới", file=sys.stderr)
    return {"lessons": []}


def upsert(data, lesson):
    lessons = data["lessons"]
    for i, old in enumerate(lessons):
        if old.get("youtubeId") == lesson["youtubeId"]:
            lessons[i] = lesson
            return "updated"
    lessons.append(lesson)
    return "added"


def write_and_validate(path, data):
    # Import validator dùng chung với GitHub Actions.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from validate_lessons import validate_data  # noqa: E402

    validate_data(data)  # raise nếu lỗi -> không ghi file
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)


def main():
    ap = argparse.ArgumentParser(description="Ingest một video YouTube vào lessons.json")
    ap.add_argument("--url", required=True, help="YouTube URL hoặc video ID")
    ap.add_argument("--topic", default="SWE", choices=VALID_TOPICS)
    ap.add_argument("--file", default="data/lessons.json")
    args = ap.parse_args()

    url = args.url
    if "v=" in url:
        video_id = url.split("v=")[1].split("&")[0].split("/")[0]
    elif len(url) == 11 and "/" not in url and " " not in url:
        video_id = url
        url = f"https://www.youtube.com/watch?v={video_id}"
    else:
        video_id = None  # để yt-dlp xác định

    meta = get_metadata(url)
    video_id = meta.get("id") or video_id
    if not video_id:
        fail("Không xác định được video ID")
    url = f"https://www.youtube.com/watch?v={video_id}"

    manual, auto = list_subs(url)
    lang, kind = pick_lang(manual, auto)
    print(f"[info] {video_id} · subs manual={manual[:5]} auto={auto[:5]} · chọn {lang} ({kind})")

    segments = dedupe(fetch_segments(video_id))
    if not segments:
        fail("Transcript rỗng sau chuẩn hoá")

    lesson = {
        "id": f"yt-{video_id}",
        "youtubeId": video_id,
        "url": url,
        "title": meta.get("title") or video_id,
        "channel": meta.get("channel") or meta.get("uploader") or "",
        "topic": args.topic,
        "durationSeconds": int(meta.get("duration") or roundsafe(segments)),
        "language": lang or "en",
        "segments": segments,
    }

    data = load_existing(args.file)
    result = upsert(data, lesson)
    write_and_validate(args.file, data)
    print(f"[ok] {result} lesson {lesson['id']} ({len(segments)} segments) -> {args.file}")


def roundsafe(segments):
    return segments[-1]["end"] if segments else 0


if __name__ == "__main__":
    main()
