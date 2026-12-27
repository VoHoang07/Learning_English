#!/usr/bin/env python3
"""
Validate data/lessons.json — dùng chung cho máy phụ (ingest) và GitHub Actions.
Kiểm tra: có mảng lessons, id/youtubeId duy nhất, segments có text,
timing hợp lệ (end > start, không chồng lấn).

Usage: python3 scripts/validate_lessons.py [path/to/lessons.json]
"""
import json
import sys
from pathlib import Path

VALID_TOPICS = {"SWE", "Mock Interview", "E-commerce", "Music"}


def validate_data(data):
    errors = []
    if not isinstance(data, dict):
        raise ValueError("Root phải là object")
    lessons = data.get("lessons")
    if not isinstance(lessons, list):
        raise ValueError("Thiếu mảng 'lessons'")

    ids = set()
    for li, lesson in enumerate(lessons):
        where = f"lessons[{li}]"
        if not isinstance(lesson, dict):
            errors.append(f"{where}: không phải object")
            continue
        lid = lesson.get("id")
        yid = lesson.get("youtubeId")
        if not lid or not yid:
            errors.append(f"{where}: thiếu id/youtubeId")
            continue
        if lid in ids:
            errors.append(f"{where}: trùng id {lid}")
        ids.add(lid)
        if lesson.get("topic") not in VALID_TOPICS:
            errors.append(f"{where} ({lid}): topic không hợp lệ: {lesson.get('topic')!r}")
        segments = lesson.get("segments")
        if not isinstance(segments, list) or not segments:
            errors.append(f"{where} ({lid}): không có segments")
            continue
        prev_end = -1.0
        for si, seg in enumerate(segments):
            swhere = f"{where} ({lid}) segments[{si}]"
            start, end, text = seg.get("start"), seg.get("end"), seg.get("text")
            if not isinstance(start, (int, float)) or not isinstance(end, (int, float)):
                errors.append(f"{swhere}: start/end không phải số")
                continue
            if end <= start:
                errors.append(f"{swhere}: end <= start (start={start}, end={end})")
            if start < prev_end - 0.001:
                errors.append(f"{swhere}: chồng lấn (start={start} < prevEnd={prev_end})")
            prev_end = max(prev_end, float(end))
            if not text or not str(text).strip():
                errors.append(f"{swhere}: thiếu text")

    if errors:
        raise ValueError("lessons.json không hợp lệ:\n- " + "\n- ".join(errors))
    return True


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "data/lessons.json"
    p = Path(path)
    if not p.exists():
        print(f"[error] Không tìm thấy {path}", file=sys.stderr)
        sys.exit(1)
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:
        print(f"[error] JSON hỏng: {e}", file=sys.stderr)
        sys.exit(1)
    try:
        validate_data(data)
    except ValueError as e:
        print(f"[error] {e}", file=sys.stderr)
        sys.exit(1)
    print(f"[ok] {path} hợp lệ: {len(data['lessons'])} lesson(s)")


if __name__ == "__main__":
    main()
