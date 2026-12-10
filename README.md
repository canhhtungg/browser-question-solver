# Browser Question Solver

Tiện ích Chrome/Edge Manifest V3 cho phép khoanh vùng câu hỏi trên trang web, chụp đúng vùng đã chọn và giải trực tiếp bằng **AI Local (Ollama / LM Studio)** hoặc **OpenAI API** — không cần chạy backend trung gian.

## Tính năng

- **Chọn nhanh 1 chạm nguồn AI** trong Cài đặt:
  - **Ollama Local** (`http://127.0.0.1:11434/v1`, mặc định `qwen3.5:9b`, **không cần API key**).
  - **LM Studio** (`http://127.0.0.1:1234/v1`, **không cần API key**).
  - **OpenAI API** (`https://api.openai.com/v1`, hỗ trợ `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-sol`, `gpt-6-astra` và mọi gateway OpenAI-compatible).
- Kích hoạt nhanh bằng **Ctrl+Shift+S** (macOS: **Command+Shift+S**) hoặc nút trong popup.
- Kéo chuột khoanh vùng câu hỏi; ảnh được chụp sạch (không dính lớp phủ) và crop đúng tỉ lệ màn hình/zoom.
- Panel kết quả gọn 1 dòng có nút sao chép nhanh đáp án, di chuột lên đáp án để xem giải thích chi tiết.
- Hỗ trợ cả **Chat Completions (`/chat/completions`)** lẫn **Responses API (`/responses`)**, tự động dọn thẻ `<think>...</think>` từ model suy luận local.

## Cấu trúc

```text
browser-question-solver/
├── extension/      # Tiện ích Chrome/Edge (TypeScript + esbuild, Manifest V3)
└── backend/        # (Tùy chọn) FastAPI backend
```

## 1. Build và cài extension

Yêu cầu Node.js 20+.

```bash
cd extension
npm install
npm run build
```

1. Mở `chrome://extensions` (hoặc `edge://extensions`) và bật **Developer mode**.
2. Chọn **Load unpacked** → trỏ tới thư mục `extension/dist`.
3. Nếu phím tắt bị trùng, chỉnh tại `chrome://extensions/shortcuts`.

## 2. Cấu hình AI

### Cách A: Chạy AI Local miễn phí với Ollama (`qwen3.5:9b`)

1. Cài [Ollama](https://ollama.com/download) và tải model đọc ảnh:
   ```bash
   ollama pull qwen3.5:9b
   ```
2. Bật CORS để extension gọi được vào Ollama:
   - **Windows (PowerShell):**
     ```powershell
     [System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "*", "User")
     ```
     Sau đó tắt hẳn Ollama ở khay hệ thống và mở lại.
   - **macOS:** `launchctl setenv OLLAMA_ORIGINS "*"` rồi khởi động lại Ollama.
   - **Linux:** chạy `OLLAMA_ORIGINS="*" ollama serve`.
3. Mở **Cài đặt** tiện ích → chọn tab **Ollama Local** (có thể để trống API key) → **Kiểm tra kết nối** → **Lưu cài đặt**.

### Cách B: Dùng OpenAI API (hoặc gateway tương thích OpenAI)

1. Mở **Cài đặt** tiện ích → chọn tab **OpenAI API**.
2. Dán API key (`sk-...`), chọn model (`gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-sol`, `gpt-6-astra`, hoặc tự nhập).
3. Bấm **Kiểm tra kết nối** → **Lưu cài đặt**.

## 3. Sử dụng

1. Mở trang web chứa câu hỏi.
2. Nhấn **Ctrl+Shift+S** hoặc mở popup → **Khoanh vùng câu hỏi**.
3. Kéo chuột bao quanh câu hỏi và các lựa chọn.
4. Xem đáp án trên panel nổi (bấm biểu tượng copy để sao chép, di chuột vào đáp án để xem giải thích).

## Kiểm thử

```bash
cd extension
npm run typecheck
npm run build
```
