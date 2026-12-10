# Browser Question Solver

Tiện ích Chrome/Edge Manifest V3 cho phép khoanh vùng câu hỏi trên trang web, chụp đúng vùng đã chọn và gửi trực tiếp tới **OpenAI (ChatGPT) Vision API** bằng API key của bạn — **không cần chạy backend**.

## Tính năng

- Chạy độc lập 100% trên trình duyệt bằng **OpenAI API key** (`sk-...`) hoặc các gateway/proxy tương thích OpenAI (tùy chỉnh **Base URL**, **Responses API / Chat Completions**, và **HTTP Headers bổ sung**).
- Kích hoạt nhanh bằng **Ctrl+Shift+S** (macOS: **Command+Shift+S**) hoặc nút trong popup.
- Kéo chuột khoanh vùng câu hỏi; ảnh được chụp sạch (không dính lớp phủ) và crop đúng tỉ lệ màn hình/zoom.
- Panel kết quả gọn 1 dòng (Shadow DOM), di chuột vào đáp án để xem giải thích chi tiết.
- Hỗ trợ chọn model OpenAI mới (`gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-sol`, `gpt-6-astra`, hoặc tự nhập tên model) và kiểm tra kết nối ngay trong trang Cài đặt.

## Cấu trúc

```text
browser-question-solver/
├── extension/      # Tiện ích Chrome/Edge (TypeScript + esbuild, Manifest V3)
└── backend/        # (Tùy chọn) FastAPI backend nếu muốn dùng qua server cục bộ
```

## 1. Build và cài extension

Yêu cầu Node.js 20+.

```bash
cd extension
npm install
npm run build
```

### Cài lên Chrome

1. Mở `chrome://extensions` và bật **Developer mode**.
2. Chọn **Load unpacked**.
3. Chọn thư mục `extension/dist`.

### Cài lên Edge

1. Mở `edge://extensions` và bật **Developer mode**.
2. Chọn **Load unpacked** và chọn thư mục `extension/dist`.

Nếu phím tắt bị trình duyệt/hệ điều hành chiếm, chỉnh tại `chrome://extensions/shortcuts` hoặc `edge://extensions/shortcuts`.

## 2. Cấu hình API key

1. Mở popup tiện ích → chọn **Nhập API key** (hoặc **Cài đặt API key**).
2. Nhập **Base URL**:
   - OpenAI chính chủ: giữ mặc định `https://api.openai.com/v1`.
   - Nhà cung cấp tương thích OpenAI (proxy/gateway): nhập đúng Base URL có `/v1` (ví dụ `https://api.xingchiapi.com/v1`).
3. Dán **API key** (`sk-...`), chọn **Kiểu API** (`Responses API (/responses)` mặc định hoặc `Chat Completions`), chọn **Model** (ví dụ `gpt-6.2-sol`, `gpt-6.1-sol`, `gpt-6.2-astra`), và nhập **HTTP Headers bổ sung** dạng JSON nếu nhà cung cấp yêu cầu.
4. Nhấn **Kiểm tra kết nối** (không tốn token) rồi nhấn **Lưu cài đặt**.

## 3. Sử dụng

1. Mở trang web chứa câu hỏi.
2. Nhấn **Ctrl+Shift+S** hoặc mở popup và chọn **Khoanh vùng câu hỏi**.
3. Kéo chuột bao quanh toàn bộ câu hỏi và các lựa chọn.
4. Đáp án hiện ngay trong panel nổi; di chuột lên đáp án để xem phần giải thích.

Trang hệ thống như `chrome://`, `edge://` và Chrome Web Store không cho phép extension chèn script.

## Bảo mật

- API key chỉ được lưu cục bộ trong `chrome.storage.local` trên máy của bạn và chỉ được gửi trực tiếp từ background service worker tới Base URL bạn cấu hình.
- Content script chạy trên trang web không bao giờ đọc hay tiếp xúc với API key.
- Ảnh vùng chọn được gửi tới endpoint API bạn đã cấu hình để xử lý; tránh khoanh dữ liệu nhạy cảm ngoài câu hỏi.

## Kiểm thử

```bash
cd extension
npm run typecheck
npm run build
```

Nếu dùng thêm `backend/` tùy chọn (mặc định cũng đã chuyển sang `AI_PROVIDER=openai`, `OPENAI_MODEL=gpt-6.2-sol`):

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```
