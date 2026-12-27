# BUGS.md — Nhật ký lỗi đã dính & cách tránh tái phạm

> **Mục đích:** Ghi lại mọi lỗi đã từng gặp trong project này kèm nguyên nhân gốc và cách phòng ngừa, để các lượt làm sau không dính lại lỗi cũ.
>
> **Cách dùng:**
> - **Mở đầu mỗi lượt làm việc:** đọc toàn bộ file này (quy ước bắt buộc nằm trong `AGENT.md`).
> - **Sau mỗi bugfix:** thêm 1 mục mới vào bảng ở mục 2, ngay trong cùng lượt đó — không để hôm sau.
> - Bug tái phát (đã có trong bảng mà vẫn dính) → đánh dấu `TÁI PHÁT` ở cột Ghi chú và xem lại nguyên nhân.
> - Bug không tái phạm sau 1 lần sửa đúng → giữ nguyên, không xóa (lịch sử này có giá trị).

---

## 1. Bug đang mở (chưa sửa xong)

| ID | Ngày phát hiện | Triệu chứng | File / module liên quan | Trạng thái |
|---|---|---|---|---|
| — | — | *(Không có bug mở ở thời điểm cập nhật gần nhất)* | — | — |

## 2. Nhật ký bug đã xử lý

| ID | Ngày | Triệu chứng | Nguyên nhân gốc | Cách sửa | Cách tránh tái phạm | Ghi chú |
|---|---|---|---|---|---|---|
| B-001 | 2026-07-14 | Ingest crash: `AttributeError: 'FetchedTranscriptSnippet' object has no attribute 'get'` | `scripts/ingest.py` dùng `item.get("text")` kiểu dict, nhưng `youtube-transcript-api >= 1.0` trả đối tượng `FetchedTranscriptSnippet` có thuộc tính `text/start/duration` | Helper `get(k)` trong `fetch_segments()`: nếu item không phải dict thì `getattr(item, k, None)`, nếu là dict thì `.get(k)` — hỗ trợ cả hai shape | Khi code với thư viện ngoài, không giả định kiểu trả về; kiểm tra thực tế bằng lần chạy ingest đầu tiên và hỗ trợ cả hai dạng nếu thư viện đổi API | Đã sửa & chạy ingest thật thành công (60 segments) |
| B-002 | 2026-07-14 | Log ingest chọn sai ngôn ngữ: `subs manual=[] auto=['dQw4w9WgXcQ', 'Deprecated']`, `chọn None` | Parser `--list-subs` trong `scripts/ingest.py` regex bắt mọi token đầu dòng, kể cả câu văn xuôi của yt-dlp (`<videoId> has no automatic captions`, `Deprecated`...) | Parse theo dòng: chỉ chấp nhận dòng có lang token + ít nhất một format quen thuộc (`vtt|srv3|srv2|srv1|ttml|json3|ass|srt`) trong phần còn lại; bỏ qua dòng header/`Language` | Khi parse output CLI, validate chặt định dạng dòng thay vì regex lỏng; log lại raw output khi debug parser | Đã sửa; ingest chạy lại chọn đúng và validate pass |
| B-003 | 2026-07-14 | Bôi đen text ấn phím S không lưu chunk vào SRS | (1) Bắt phím chỉ bằng `e.key === 's'` bị bộ gõ tiếng Việt macOS (Telex) nuốt phím/đổi thành dấu sắc. (2) `renderCaption()` chạy liên tục mỗi tick làm ghi đè `innerHTML` xóa mất selection của chuột | Dùng `e.code === "KeyS"` độc lập với bộ gõ; lưu `state.lastSelectedText` ngay khi `mouseup/selectionchange`; chỉ re-render DOM khi `currentIndex` thật sự thay đổi; bổ sung nút `➕ Lưu cụm đang bôi đen` trên UI | Phím tắt web trên máy Mac/Việt Nam phải luôn kiểm tra `e.code` (vật lý) thay vì chỉ kiểm tra `e.key`, và cung cấp nút bấm UI song song | Đã sửa & push lên GitHub Pages |
| B-004 | 2026-07-14 | `scripts/ingest.py` crash khi yt-dlp gặp lỗi YouTube SABR streaming (`The page needs to be reloaded`) | YouTube siết chặt trích xuất JSON đối với các client web | Dùng YouTube oEmbed API chính thức (`youtube.com/oembed`) để lấy title/channel đáng tin cậy 100%, không cần qua yt-dlp JSON scraper | Dùng API nhẹ chính thức của nền tảng khi có thể thay vì cào DOM/JSON nặng | Đã sửa & ingest thành công 3 video |
| B-005 | 2026-07-14 | Khung video YouTube bị đen xì trên GitHub Pages | Thiếu `origin` và `enablejsapi: 1`, host mặc định bị Cross-Origin chặn; video Rick Astley VEVO bị bản quyền chặn nhúng trên external domain | Thêm `origin: window.location.origin`, đổi host sang `youtube-nocookie.com`, nạp 3 video có quyền nhúng mở (JavaScript in 100s, Software Engineer Behavioral Interview, Maroon 5 - Sugar) | Nhúng YouTube trên domain ngoài phải luôn cấu hình origin + nocookie và test mã lỗi 101/150 | Đã sửa & cập nhật video |
| B-006 | 2026-07-14 | Transcript hiển thị "Đang tải transcript..." và dropdown bài học bị rỗng | `syncNow()` chỉ được gọi bên trong callback của `createPlayer()`; khi YouTube API bị trễ hoặc nghẽn, toàn bộ luồng load transcript bị treo theo | Tách `syncNow()` chạy độc lập ngay tại `DOMContentLoaded`; bổ sung cache offline trong `localStorage` | Không được xâu chuỗi đồng bộ dữ liệu text với lifecycle của iframe bên thứ 3 | Đã sửa & push lên GitHub Pages |
| B-007 | 2026-07-14 | Phụ đề bị đứng ở câu đầu tiên dù video đã phát đến 0:47 | (1) iframe src thiếu tham số `origin` và `widget_referrer` khiến YouTube chặn gửi postMessage -> `onReady` không chạy -> `Player.ready=false` làm hàm tick() thoát ngay. (2) `findSegmentIndex` trả về -1 khi thời gian rơi vào khoảng lặng giữa 2 câu | (1) Bổ sung `origin` và `widget_referrer` vào iframe; (2) Xây dựng PostMessage Bridge lắng nghe trực tiếp thông điệp `infoDelivery` từ YouTube; (3) Tinh chỉnh thuật toán lấy câu gần nhất không trả về -1 | Luôn xây dựng cơ chế PostMessage Bridge độc lập để lắng nghe currentTime từ video thay vì chỉ phụ thuộc vào `onReady` của SDK | Đã sửa & push lên GitHub Pages |
| B-008 | 2026-07-14 | Khung video YouTube bị đen xì trên trình duyệt do `youtube-nocookie.com` | `youtube-nocookie.com` kết hợp với tham số origin bị Chrome/Safari chặn do chính sách cookie/DRM bên thứ 3 | Chuyển hẳn sang domain embed chuẩn `https://www.youtube.com/embed/${youtubeId}?enablejsapi=1&playsinline=1` không qua nocookie proxy | Nhúng YouTube trên web tĩnh phải dùng domain embed gốc `youtube.com/embed` thay vì nocookie | Đã test trực tiếp trên browser & hoạt động 100% |

## 3. Bẫy quen thuộc cần đặc biệt cảnh giác (ghi sẵn, cập nhật dần)

- **YouTube chặn IP server:** Không chạy scraper trực tiếp trên GitHub Actions — chỉ validate JSON trên Actions; cào video/transcript chạy trên MacBook Pro 2018 (24/7) rồi `git push` lên GitHub mỗi 6 giờ.
- **Transcript tự sinh (auto-captions) bị trùng dòng:** VTT auto-caption thường lặp mỗi câu 2 lần — khi chuẩn hoá phải dedupe, nếu không `lessons.json` sẽ có câu lặp và sai timing A-B Loop.
- **"Đã xem = đã thuộc" (ảo giác thành thạo):** Chỉ tính `Mastered` khi qua 3 lần *"Nói trôi chảy"* liên tiếp trong SRS — không đánh dấu mastered sớm hơn.
- **Dịch thầm:** Mặc định phải ẩn phụ đề Việt; chỉ hiện khi user bấm chủ động (progressive disclosure 3 nấc).
- **Lộ secret trong log:** Khi debug/CI, redact token/API key trước khi in log hoặc dán vào chat.
- *(Tiếp tục bổ sung khi gặp bẫy mới)*

## 4. Quy tắc vận hành file này

1. Mỗi bugfix xong phải có dòng trong mục 2 trước khi kết thúc lượt.
2. Nguyên nhân gốc phải viết cụ thể (file + cơ chế gây lỗi), cấm viết chung chung kiểu "do code sai".
3. Một lỗi lặp lại ≥ 2 lần → nâng lên thành quy tắc cứng trong `AGENT.md`.
