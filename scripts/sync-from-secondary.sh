#!/usr/bin/env bash
# Chạy trên máy phụ (MacBook Pro 2018, 24/7) bằng launchd/cron mỗi 6 giờ:
#   0 【/6 * * * * /path/to/scripts/sync-from-secondary.sh
# Script chỉ ingest các URL trong scripts/queue.txt (nếu có) rồi commit & push
# data/lessons.json lên GitHub. GitHub Actions chỉ validate JSON — không scrape.
set -euo pipefail

cd "$(dirname "$0")/.." || exit 1

QUEUE="scripts/queue.txt"
if [ -f "$QUEUE" ]; then
  while IFS= read -r line; do
    # Bỏ dòng trống và comment.
    case "$line" in
      ''|'#'*) continue ;;
    esac
    # Định dạng: <topic>|<youtube-url>
    topic="${line%%|*}"
    url="${line#*|}"
    if [ "$topic" = "$url" ]; then
      topic="SWE"; url="$line"
    fi
    python3 scripts/ingest.py --url "$url" --topic "$topic" --file data/lessons.json
  done < "$QUEUE"
fi

python3 scripts/validate_lessons.py data/lessons.json

if git diff --quiet -- data/lessons.json; then
  echo "[info] Không có thay đổi mới."
  exit 0
fi

# Chống race: pull trước, nếu xung đột lessons.json thì resolve bằng file mới nhất phía ta.
git pull --rebase --autostash origin main || true
git add data/lessons.json
git commit -m "data: sync lessons ($(date '+%Y-%m-%d %H:%M'))"
git push origin main
echo "[ok] Đã push lessons mới lên GitHub."
