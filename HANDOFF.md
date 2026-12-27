# HANDOFF — Learning_English (En-Interview Hub)

> File này là "bộ nhớ" chính của project: ai (hoặc session AI nào) quay lại cũng nắm được bối cảnh, luồng làm việc và các quyết định đã chốt mà không phải hỏi lại.

---

## 1. Tổng quan project

| Mục | Nội dung |
|---|---|
| Tên | **En-Interview Hub** (thư mục workspace: `Learning_English`) |
| Loại | Web app học tiếng Anh cho phỏng vấn Software Engineering — luyện nghe + shadowing từ video YouTube |
| Trạng thái | **Bản v1 đã code xong và kiểm thử tối thiểu** (xem mục 5) |
| Người học | SV năm 2 CS, Aptis B2, MacBook Air M5 15-inch, 60 phút/ngày |
| Ngày khởi tạo | 2026-07-14 |

## 2. Luồng làm việc chuẩn

1. **Understand & Investigate** — đọc code thật, đối chiếu `BUGS.md`.
2. **Plan & Implement** — thay đổi nhỏ, đúng phạm vi, tham chiếu `file_path:line_number`.
3. **Validate & Test** — `bash scripts/check.sh` phải pass trước khi kết thúc lượt.
4. **Final Review** — tự review diff; bug fix xong phải ghi 1 dòng vào `BUGS.md` mục 2.

Chi tiết bắt buộc nằm ở `AGENT.md` (đọc đầu mỗi lượt). Lỗi cũ nằm ở `BUGS.md`.

## 3. Ý tưởng chính

| # | Ý tưởng | Trạng thái | Ghi chú |
|---|---|---|---|
| 1 | Học theo chunk (lexical approach) gắn ngữ cảnh SWE/E-commerce, i+1 | ✅ Chốt | Progressive disclosure 3 nấc chống dịch thầm |
| 2 | Shadowing A-B Loop theo timestamp từng câu (0.8x → 1.0x) | ✅ Chốt | |
| 3 | SRS SM-2 + forced output (mastered khi 3 lần "trôi chảy" liên tiếp) | ✅ Chốt | `src/srs.js` |
| 4 | Ghi âm bản thân, lưu `IndexedDB`, sóng âm đối chiếu | ✅ Chốt | `src/recorder.js` |
| 5 | Kiến trúc 2 máy: máy phụ cào transcript 24/7 → push GitHub 6h/lần; máy chính chỉ học | ✅ Chốt | `scripts/ingest.py`, `scripts/sync-from-secondary.sh` |
| 6 | GitHub Actions chỉ validate `data/lessons.json`, không scrape | ✅ Chốt | `.github/workflows/validate-lessons.yml` |

## 4. Quyết định & lý do

| Ngày | Quyết định | Lý do |
|---|---|---|
| 2026-07-14 | Dùng HANDOFF.md làm bộ nhớ trung tâm + AGENT.md là luật chơi + BUGS.md là nhật ký lỗi | Tránh lặp lỗi cũ qua các session |
| 2026-07-14 | Stack v1: HTML/CSS/JS thuần (không framework) + YouTube IFrame API + MyMemory API | Nhẹ, chạy local/Pages không cần build; đủ 5 module |
| 2026-07-14 | Dữ liệu cá nhân (SRS/tiến độ/ghi âm) chỉ ở trình duyệt (`localStorage` + `IndexedDB`) | Riêng tư, không đồng bộ GitHub |
| 2026-07-14 | Pipeline ingest chạy máy phụ bằng `yt-dlp` + `youtube-transcript-api`; Actions chỉ validate | YouTube chặn IP server của GitHub Actions |
| 2026-07-14 | Thẻ ôn SRS nâng cấp thành flashcard 2 mặt (Mặt 1: Nghĩa Việt + Cloze che từ; Mặt 2: Chunk + Nút nghe lại audio gốc) | Ép retrieval tự bật ra tiếng Anh từ nghĩa, có neo âm thanh câu hát/nói gốc |
| 2026-07-14 | Bổ sung chủ đề `Music` vào pipeline ingest và bộ lọc | Cho phép dùng bài hát làm nguồn luyện chunk tự nhiên |
| 2026-07-14 | 60-Minute Hard-Lock Protocol: 3 Scene tách rời hoàn toàn (15p Nghe -> 20p SRS -> 25p Shadowing) | Đếm ngược không thể dừng (no pause); tự chuyển cảnh và khoá cứng màn cũ; giải quyết dứt điểm vấn đề học quá giờ gây burn out |
| 2026-07-14 | Bố cục khoa học Dual-Focus: Sub Focus Bar 22px sát đáy video + Cột 3 câu liên tiếp (quá khứ - hiện tại - tương lai) & Khay Chunks đã nhặt | Tránh mỏi mắt do đảo mắt liên tục (split attention) và loại bỏ pre-reading quá tải |

## 5. Cấu trúc hiện tại & tiến độ v1

```
Learning_English/
├── index.html                  # App shell
├── src/
│   ├── styles.css              # Light theme, tối ưu 15"
│   ├── srs.js                  # SM-2 + quy tắc mastered 3 lần liên tiếp
│   ├── store.js                # localStorage + IndexedDB
│   ├── translate.js            # MyMemory API (có cache)
│   ├── sync.js                 # Kéo lessons.json từ GitHub/local
│   ├── player.js               # YouTube IFrame + A-B loop theo segment
│   ├── recorder.js             # getUserMedia/MediaRecorder + waveform
│   └── main.js                 # Nối UI: thư viện, phụ đề 3 nấc, phím tắt, phases
├── data/lessons.json           # 1 bài mẫu đã ingest thật (demo — thay bằng bài SWE thật sau)
├── scripts/
│   ├── ingest.py               # Cào 1 video -> lessons.json (dedupe + validate)
│   ├── validate_lessons.py     # Kiểm tra schema/timing — dùng ở máy phụ + Actions
│   ├── sync-from-secondary.sh  # Máy phụ: ingest queue -> validate -> commit -> push
│   └── check.sh                # node --check + SRS test + validate
├── tests/srs.test.cjs          # Unit test bất biến SRS
├── .github/workflows/validate-lessons.yml
├── AGENT.md / BUGS.md / HANDOFF.md
└── .prompts/skills/            # 5 skill: youtube-lesson-ingestion, systematic-debugging,
                                # test-fixing, github-actions-debugger, bug-hunt-swarm
```

**Đã kiểm thử:** `bash scripts/check.sh` → ALL PASS (syntax JS, SRS test, validate JSON).

## 6. Việc cần làm tiếp theo

- [ ] Điền `GITHUB_SLUG` trong `src/sync.js` sau khi repo lên GitHub + bật GitHub Pages (hoặc cấu hình `.prompts` Sync URL).
- [ ] Ingest bài học thật chủ đề SWE / Mock Interview / E-commerce (thay bài demo).
- [ ] Cài `scripts/queue.txt` + lịch chạy `sync-from-secondary.sh` mỗi 6 giờ trên MacBook Pro 2018.
- [ ] Kiểm thử tay trên MacBook Air: A-B loop, shadowing 0.8x→1.0x, ghi âm, phím tắt `Space/R/←/→/V`.
- [ ] (Sau v1) Đồng bộ dữ liệu cá nhân tuỳ chọn, PWA/offline, xuất Playwright QA.
