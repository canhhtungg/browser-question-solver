interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Result {
  answer: string;
  explanation: string;
  confidence: number;
  model: string;
}

let host: HTMLDivElement | null = null;
let toastHost: HTMLDivElement | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message.type === "PING") respond({ ok: true });
  if (message.type === "SELECT") {
    startSelection();
    respond({ ok: true });
  }
  if (message.type === "TOAST") {
    showToast(String(message.title || ""), String(message.subtitle || ""), Boolean(message.warn));
    respond({ ok: true });
  }
});

function startSelection(): void {
  host?.remove();
  host = document.createElement("div");
  host.id = "bqs-host";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${styles}</style><div class="shade"><div class="hint">Kéo để khoanh câu hỏi · ESC để hủy</div><div class="box"></div></div>`;
  document.documentElement.append(host);

  const shade = root.querySelector<HTMLDivElement>(".shade")!;
  const box = root.querySelector<HTMLDivElement>(".box")!;
  let start: { x: number; y: number } | null = null;

  const cleanup = () => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("mousemove", onMove, true);
    window.removeEventListener("mouseup", onUp, true);
  };
  const cancel = () => {
    cleanup();
    host?.remove();
    host = null;
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") cancel();
  };
  const onMove = (event: MouseEvent) => {
    if (!start) return;
    const rect = toRect(start.x, start.y, event.clientX, event.clientY);
    Object.assign(box.style, {
      left: `${rect.x}px`,
      top: `${rect.y}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
  };
  const onUp = async (event: MouseEvent) => {
    if (!start) return;
    const rect = toRect(start.x, start.y, event.clientX, event.clientY);
    start = null;
    cleanup();
    host?.remove();
    host = null;
    if (rect.width < 20 || rect.height < 20) return;
    await process(rect);
  };

  window.addEventListener("keydown", onKey, true);
  window.addEventListener("mousemove", onMove, true);
  window.addEventListener("mouseup", onUp, true);

  shade.onmousedown = (event) => {
    event.preventDefault();
    start = { x: event.clientX, y: event.clientY };
    box.style.display = "block";
    Object.assign(box.style, { left: `${start.x}px`, top: `${start.y}px`, width: "0px", height: "0px" });
  };
}

const toRect = (x1: number, y1: number, x2: number, y2: number): Rect => ({
  x: Math.min(x1, x2),
  y: Math.min(y1, y2),
  width: Math.abs(x2 - x1),
  height: Math.abs(y2 - y1),
});

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

async function process(rect: Rect): Promise<void> {
  try {
    // Wait for the browser to repaint after removing the selection overlay before capturing.
    await nextFrame();
    await nextFrame();

    const captured = await send<{ ok: boolean; dataUrl?: string; error?: string }>({ type: "CAPTURE" });
    if (!captured.ok || !captured.dataUrl) {
      throw new Error(captured.error || "Không chụp được màn hình.");
    }

    showPanel(rect, `<div class="loading"><i></i>Đang phân tích câu hỏi…</div>`);

    const image = await crop(captured.dataUrl, rect);
    const solved = await send<{ ok: boolean; data?: Result; error?: string }>({
      type: "SOLVE",
      image,
    });
    if (!solved.ok || !solved.data) {
      throw new Error(solved.error || "AI không trả về kết quả.");
    }
    renderResult(rect, solved.data);
  } catch (error) {
    showError(rect, error instanceof Error ? error.message : "Đã xảy ra lỗi.");
  }
}

function send<T>(message: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      const err = chrome.runtime.lastError;
      if (err) {
        reject(new Error(err.message || "Không thể giao tiếp với tiện ích."));
        return;
      }
      resolve(response as T);
    });
  });
}

async function crop(dataUrl: string, rect: Rect): Promise<string> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();

  const sx = image.naturalWidth / innerWidth;
  const sy = image.naturalHeight / innerHeight;
  const x = Math.max(0, Math.round(rect.x * sx));
  const y = Math.max(0, Math.round(rect.y * sy));
  const sw = Math.min(image.naturalWidth - x, Math.round(rect.width * sx));
  const sh = Math.min(image.naturalHeight - y, Math.round(rect.height * sy));
  if (sw <= 0 || sh <= 0) {
    throw new Error("Vùng chọn không hợp lệ.");
  }

  const scale = Math.min(1, 1600 / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  canvas.getContext("2d")!.drawImage(image, x, y, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.88);
}

function showPanel(rect: Rect, html: string): ShadowRoot {
  host?.remove();
  host = document.createElement("div");
  host.id = "bqs-result";
  Object.assign(host.style, {
    position: "fixed",
    zIndex: "2147483647",
    left: `${Math.max(12, Math.min(rect.x, innerWidth - 420))}px`,
    top: `${Math.max(12, Math.min(innerHeight - 64, rect.y + rect.height + 10))}px`,
  });
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${styles}</style><section class="panel">${html}</section>`;
  document.documentElement.append(host);
  return root;
}

function renderResult(rect: Rect, result: Result): void {
  const root = showPanel(
    rect,
    `<div class="compact"><span class="dot" aria-hidden="true"></span><span class="brand">Lời giải</span><strong class="answer"></strong><button id="copy" class="icon-btn" title="Sao chép đáp án" aria-label="Sao chép đáp án"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button><button id="close" class="icon-btn" aria-label="Đóng">×</button></div>`
  );
  const answer = root.querySelector<HTMLElement>(".answer")!;
  answer.textContent = result.answer;
  answer.title = `Giải thích: ${result.explanation}`;

  const copyBtn = root.querySelector<HTMLButtonElement>("#copy")!;
  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(result.answer);
      copyBtn.classList.add("copied");
      copyBtn.textContent = "✓";
      setTimeout(() => {
        copyBtn.classList.remove("copied");
        copyBtn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
      }, 1200);
    } catch {
      // Clipboard may be blocked on non-HTTPS pages
    }
  };

  root.querySelector<HTMLButtonElement>("#close")!.onclick = () => {
    host?.remove();
    host = null;
  };
}

function showError(rect: Rect, message: string): void {
  const root = showPanel(
    rect,
    `<div class="compact error-row"><span class="error">Không thể giải</span><span class="message"></span><button id="close" class="icon-btn" aria-label="Đóng">×</button></div>`
  );
  root.querySelector<HTMLElement>(".panel")!.classList.add("is-error");
  const msg = root.querySelector<HTMLElement>(".message")!;
  msg.textContent = message;
  msg.title = message;
  root.querySelector<HTMLButtonElement>("#close")!.onclick = () => {
    host?.remove();
    host = null;
  };
}

function showToast(title: string, subtitle: string, warn = false): void {
  if (toastTimer) clearTimeout(toastTimer);
  toastHost?.remove();
  toastHost = document.createElement("div");
  toastHost.id = "bqs-toast";
  Object.assign(toastHost.style, {
    position: "fixed",
    top: "16px",
    right: "16px",
    zIndex: "2147483647",
    pointerEvents: "none",
  });
  const root = toastHost.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${styles}</style><div class="toast${warn ? " warn" : ""}"><span class="toast-dot"></span><strong class="toast-title"></strong><span class="toast-sub"></span></div>`;
  root.querySelector(".toast-title")!.textContent = title;
  root.querySelector(".toast-sub")!.textContent = subtitle;
  document.documentElement.append(toastHost);
  toastTimer = setTimeout(() => {
    toastHost?.remove();
    toastHost = null;
  }, 2000);
}

const styles = `
*{box-sizing:border-box}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.18);cursor:crosshair;user-select:none;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif}
.hint{position:fixed;top:20px;left:50%;transform:translateX(-50%);padding:6px 12px;border-radius:999px;background:#fff;color:#1d1d1f;border:1px solid rgba(0,0,0,.09);font:550 12px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.12);pointer-events:none}
.box{display:none;position:fixed;border:1.5px solid #0071e3;border-radius:4px;background:rgba(0,113,227,.07);box-shadow:0 0 0 9999px rgba(0,0,0,.18);pointer-events:none}
.panel{display:block;width:max-content;max-width:min(460px,calc(100vw - 24px));background:#fff;color:#1d1d1f;border:1px solid rgba(0,0,0,.1);border-radius:999px;box-shadow:0 2px 6px rgba(0,0,0,.06),0 10px 28px -8px rgba(0,0,0,.16);font:13px/1.3 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;animation:pop .14s cubic-bezier(.16,1,.3,1)}
.panel.is-error{border-radius:12px}
@keyframes pop{from{opacity:0;transform:translateY(4px) scale(.98)}}
.compact{display:flex;align-items:center;gap:7px;min-height:36px;padding:5px 7px 5px 12px}
.error-row{align-items:flex-start;padding:9px 9px 9px 13px}
.dot{flex:none;width:7px;height:7px;border-radius:50%;background:#0071e3}
.brand{flex:none;color:#6e6e73;font-size:11.5px;font-weight:550}
.answer{min-width:18px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#1d1d1f;font-size:13.5px;font-weight:650;letter-spacing:-.01em}
.message{max-width:300px;white-space:normal;word-break:break-word;line-height:1.42;color:#3a3a3c;user-select:text}
.error{flex:none;color:#c92a2a;font-weight:650;padding-top:1px}
.icon-btn{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:transparent;color:#6e6e73;padding:0;cursor:pointer;font-size:15px;display:grid;place-items:center;transition:background .12s ease,color .12s ease}
.icon-btn:hover{background:#f2f2f5;color:#1d1d1f}
.icon-btn.copied{color:#0071e3;font-size:13px;font-weight:700}
.loading{padding:9px 13px;display:flex;align-items:center;gap:8px;white-space:nowrap;color:#3a3a3c;font-weight:500}
.loading i{width:13px;height:13px;border:2px solid #e5e5ea;border-top-color:#0071e3;border-radius:50%;animation:spin .75s linear infinite}
.toast{display:inline-flex;align-items:center;gap:7px;padding:8px 13px;border-radius:999px;background:#fff;color:#1d1d1f;border:1px solid rgba(0,0,0,.1);box-shadow:0 4px 18px rgba(0,0,0,.14);font:12.5px/1.2 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;animation:pop .14s cubic-bezier(.16,1,.3,1)}
.toast-dot{width:7px;height:7px;border-radius:50%;background:#0071e3;flex:none}
.toast.warn .toast-dot{background:#d93025}
.toast-title{font-weight:650;color:#1d1d1f}
.toast-sub{color:#6e6e73;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@keyframes spin{to{transform:rotate(360deg)}}`;
