# AGENT.md — Quy ước chung cho agent làm việc trên project này

> File này là "luật chơi" chung: mọi agent/session làm việc trên repo phải tuân thủ. Đọc file này **trước khi bắt đầu bất kỳ việc gì**.

## 0. Đọc-bắt-buộc đầu mỗi lượt làm việc

> **Trước khi bắt tay vào việc, đọc `HANDOFF.md`, file này (`AGENT.md`) và `BUGS.md` để nắm bối cảnh, quy ước và danh sách lỗi cũ cần tránh.**

Không được bỏ qua bước đọc này — nhất là `BUGS.md`: mọi bug đã ghi ở đó là lỗi **cấm tái phạm**.

## 1. Bối cảnh project (tóm tắt — chi tiết ở HANDOFF.md)

- **Tên:** En-Interview Hub — web app học tiếng Anh cho phỏng vấn Software Engineering, luyện nghe + shadowing từ video YouTube.
- **Người dùng chính:** SV năm 2 CS, Aptis B2, MacBook Air M5 15-inch, học 60 phút/ngày.
- **Kiến trúc 2 máy:**
  - MacBook Pro 2018 (24/7): Python `yt-dlp` + `youtube-transcript-api` cào video + transcript có timestamp → `data/lessons.json` → `git push` GitHub mỗi 6 giờ.
  - GitHub Actions: chỉ validate JSON. **Không** chạy scraper trên Actions (YouTube chặn IP server).
  - MacBook Air: mở web học, bấm "Sync từ GitHub". Dữ liệu cá nhân (tiến độ, SRS, ghi âm) lưu **local** trình duyệt (`localStorage` + `IndexedDB`).

## 2. Luồng làm việc chuẩn (không bỏ bước)

1. **Understand & Investigate** — đọc code thật bằng tool tìm kiếm/đọc file, đối chiếu `BUGS.md` xem có lỗi cũ liên quan không.
2. **Plan & Implement** — thay đổi nhỏ, đúng phạm vi yêu cầu, có mục tiêu rõ. Tham chiếu dạng `file_path:line_number`.
3. **Validate & Test** — build/lint pass 100%, chạy test liên quan, viết test mới khi thêm tính năng. Chưa pass thì không được coi là xong.
4. **Final Review** — tự review lại diff trước khi kết thúc; nếu phát hiện bug mới → ghi vào `BUGS.md` (mục 2) trước khi kết thúc lượt.

## 3. Quy ước kỹ thuật

- **Minimal diff:** chỉ sửa những gì được yêu cầu hoặc rõ ràng cần thiết. Không refactor opportunistically, không đổi behavior ngoài phạm vi.
- **Read before edit:** luôn đọc file trước khi sửa; sửa bằng targeted replacements, không patch qua shell.
- **Kết thúc sạch:** không để code comment-out, scaffolding thừa, debug log sót lại; tree luôn ở trạng thái build được.
- **Bảo mật:** không commit secret/token; redact secret khỏi log trước khi in/chia sẻ; sửa lỗi XSS/injection/path-traversal ngay khi phát hiện.
- **Git:** chỉ commit khi được yêu cầu; không tự push/force-push; không commit `.env`.
- **Trả lời:** tiếng Việt khi user dùng tiếng Việt; ngắn gọn, nêu file đã đổi + kết quả validate.

## 4. Phương pháp học phải giữ nguyên trong mọi tính năng (đã chốt)

1. **Comprehensible Input (i+1) & Lexical Approach:** học theo cụm từ (chunk) gắn ngữ cảnh SWE + E-commerce.
2. **Progressive Disclosure:** mặc định ẩn phụ đề → hiện Anh + highlight chunk → bấm mới dịch Việt. Không tự động hiện bản dịch.
3. **Shadowing A-B Loop:** lặp từng câu theo timestamp ở `0.8x` → `1.0x`.
4. **SRS SM-2 + Forced Output:** chỉ tính `Mastered` khi qua 3 lần *"Nói trôi chảy"* liên tiếp; phải có thu âm để tự kiểm chứng.

## 5. Skill của project — dùng đúng lúc

Skill nằm ở `.prompts/skills/<tên>/SKILL.md`, tạo/sửa qua tool `manageProjectSkill`. Khi công việc khớp mô tả thì **nạp skill đó trước khi làm**:

| Tình huống | Skill phải nạp |
|---|---|
| Cào video/transcript YouTube, xuất `lessons.json` | `youtube-lesson-ingestion` |
| Gặp bug/test fail/hành vi lạ (trước khi đề xuất fix) | `systematic-debugging` |
| Bug mơ hồ/khó chưa rõ nguyên nhân | `bug-hunt-swarm` (điều tra read-only song song, rồi mới sửa) |
| Suite test fail, cần sửa hệ thống theo nhóm lỗi | `test-fixing` |
| GitHub Actions fail | `github-actions-debugger` |

> Lưu ý nguồn gốc: các skill trên được tuyển/chỉnh biên từ repo `sickn33/agentic-awesome-skills` — khi phân phối lại phải giữ attribution + license của upstream.

## 6. Năm module bắt buộc của bản v1 (không tự ý bỏ/đổi phạm vi)

1. **A-B Loop & Shadowing Engine** — lặp theo timestamp từng câu.
2. **Click-to-Chunk + API dịch miễn phí** — (dự kiến MyMemory), lưu cụm từ kèm timestamp câu gốc.
3. **SRS SM-2** — 3 mức: *Quên/Dịch thầm*, *Hơi khựng*, *Nói trôi chảy*.
4. **Voice Recorder & Audio Journal** — thu `.webm` lưu `IndexedDB`, có sóng âm.
5. **GitHub Sync & Bộ lọc chủ đề** — `SWE`, `Mock Interview`, `E-commerce`.

UI: nền sáng, gọn, tối ưu MacBook 15"; thanh tiến độ 3 chặng 60 phút (15p Nghe – 20p Khung/Chunks – 25p Nói/Shadowing), Streak, phím tắt `Space`, `R`, `←/→`, `V`.

## 7. Nhật ký lỗi — BUGS.md là bắt buộc

- Sau **mỗi** bugfix, thêm 1 dòng vào bảng ở `BUGS.md` mục 2 trong cùng lượt: triệu chứng → nguyên nhân gốc → cách sửa → cách tránh tái phạm.
- Bug còn đang mở → ghi ở mục 1 của `BUGS.md`, không để trôi.
- Lỗi lặp lại ≥ 2 lần → nâng thành quy tắc cứng, ghi thêm vào file này và cân nhắc chuyển thành skill.

## 8. Ranh giới

- Project mới, chưa chốt stack: **không tự ý viết code khi user chưa yêu cầu** (trừ khi user đã xác nhận bắt đầu triển khai).
- Yêu cầu mơ hồ thật sự → hỏi ngắn gọn một câu rồi tiếp tục; không hỏi xác nhận ở các bước trung gian.
