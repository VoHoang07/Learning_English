#!/usr/bin/env bash
# Kiểm tra nhanh toàn bộ JS (syntax) + chạy unit test SRS + validate dữ liệu.
# Dùng trước khi push / kết thúc lượt làm việc.
set -euo pipefail

for f in src/*.js; do
  node --check "$f" && echo "[ok] $f"
done
node tests/srs.test.cjs
python3 scripts/validate_lessons.py data/lessons.json
echo "ALL CHECKS PASS"
