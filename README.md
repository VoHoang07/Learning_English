# En-Interview Hub

Web app học tiếng Anh luyện phỏng vấn Software Engineering: nghe video YouTube theo từng câu, học cụm từ (chunk) trong ngữ cảnh thật, ôn lặp lại cách quãng (SRS SM-2) và tự thu âm để shadowing.

60 phút/ngày chia 3 chặng: **Nghe 15p → Khung/Chunks 20p → Nói/Shadowing 25p**.

## Chạy app (máy học — MacBook Air)

Không cần build. Cách nhanh nhất: mở bằng server tĩnh tại thư mục project:

```bash
cd /Users/vohoang/Documents/Learning_English
python3 -m http.server 8000
# Mở http://localhost:8000
```

Rồi bấm **↻ Sync từ GitHub** để kéo bài học mới nhất. Dữ liệu cá nhân (tiến độ, SRS, bản ghi âm) lưu ngay trong trình duyệt — không đưa lên GitHub.

> Lưu ý quyền micro (ghi âm): trình duyệt chỉ cho thu âm trên `localhost` hoặc HTTPS. Chạy qua `http://localhost` là ổn; mở file&nbsp;`index.html` trực tiếp bằng `file://` có thể bị chặn một số tính năng.

## Thêm bài học (máy phụ — MacBook Pro 2018, chạy nền)

```bash
# Cài công cụ một lần
python3 -m pip install --user yt-dlp youtube-transcript-api

# Ingest 1 video cụ thể
python3 scripts/ingest.py --url "https://www.youtube.com/watch?v=VIDEO_ID" --topic SWE

# Hoặc xếp hàng chờ ingest tự động mỗi 6 giờ (mỗi dòng: ChủĐề|URL)
# scripts/queue.txt
SWE|https://www.youtube.com/watch?v=...
Mock Interview|https://www.youtube.com/watch?v=...
bash scripts/sync-from-secondary.sh
```

`data/lessons.json` sau đó được commit & push lên GitHub; máy học chỉ cần bấm Sync.

## Kiểm tra nhanh

```bash
bash scripts/check.sh
```

Kiểm tra cú pháp toàn bộ JS, unit test SRS, và validate `data/lessons.json`.

## Kiến trúc tóm tắt

```mermaid
flowchart LR
    subgraph secondary["Máy phụ · MacBook Pro 2018 (24/7)"]
        ING["scripts/ingest.py<br/>yt-dlp + youtube-transcript-api"]
        SYNC6["sync-from-secondary.sh · mỗi 6 giờ"]
        ING --> SYNC6
    end
    subgraph gh["GitHub"]
        LJ["data/lessons.json"]
        ACT["GitHub Actions<br/>chỉ validate JSON"]
        LJ --> ACT
    end
    subgraph primary["Máy chính · MacBook Air M5"]
        WEB["Web app học (trình duyệt)"]
        LOCAL["localStorage + IndexedDB<br/>SRS · tiến độ · ghi âm"]
        WEB --> LOCAL
    end
    SYNC6 -->|git push| LJ
    LJ -->|Sync từ GitHub| WEB
```

## Cách học đúng thiết kế

1. **Nghe (15p):** phát video, phụ đề mặc định **ẩn** — đoán ý từ ngữ cảnh trước.
2. **Khung/Chunks (20p):** bấm *Hiện phụ đề Anh* để thấy câu + highlight chunk đã lưu; **bôi đen từ/cụm từ rồi ấn phím `S`** để lưu vào SRS (hoặc click vào 1 từ).
3. **Nói/Shadowing (25p):** bật A-B Loop, nghe 0.8x rồi đuổi theo ở 1.0x; thu âm bằng nút đỏ, nghe lại để tự kiểm chứng.

**Phím tắt:** `Space` phát/dừng · `S` lưu chunk đang bôi đen vào SRS · `Delete` / `Backspace` xoá thẻ SRS đang xem · `R` bật/tắt A-B Loop · `←/→` câu trước/sau · `V` ẩn/hiện phụ đề Anh.

## Tài liệu nội bộ

- `HANDOFF.md` — bối cảnh, ý tưởng, tiến độ.
- `AGENT.md` — quy ước làm việc bắt buộc cho agent.
- `BUGS.md` — nhật ký lỗi đã gặp & cách tránh tái phạm (**đọc đầu mỗi lượt**).
- `.prompts/skills/` — quy trình chuẩn: ingest YouTube, debug hệ thống, sửa test, debug CI.
