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

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message.type === "PING") respond({ ok: true });
  if (message.type === "SELECT") {
    startSelection();
    respond({ ok: true });
  }
});

function startSelection(): void {
  host?.remove();
  host = document.createElement("div");
  host.id = "bqs-host";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${styles}</style><div class="shade"><div class="hint">Kéo để chọn câu hỏi · ESC để hủy</div><div class="box"></div></div>`;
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
      throw new Error(solved.error || "OpenAI không trả về kết quả.");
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
    left: `${Math.max(12, Math.min(rect.x, innerWidth - 400))}px`,
    top: `${Math.max(12, Math.min(innerHeight - 60, rect.y + rect.height + 10))}px`,
  });
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${styles}</style><section class="panel">${html}</section>`;
  document.documentElement.append(host);
  return root;
}

function renderResult(rect: Rect, result: Result): void {
  const root = showPanel(
    rect,
    `<div class="compact"><span class="brand">Lời giải</span><strong class="answer"></strong><button id="close" aria-label="Đóng">×</button></div>`
  );
  const answer = root.querySelector<HTMLElement>(".answer")!;
  answer.textContent = result.answer;
  answer.title = `Giải thích: ${result.explanation}`;
  root.querySelector<HTMLButtonElement>("#close")!.onclick = () => {
    host?.remove();
    host = null;
  };
}

function showError(rect: Rect, message: string): void {
  const root = showPanel(
    rect,
    `<div class="compact error-row"><span class="error">Không thể giải</span><span class="message"></span><button id="close" aria-label="Đóng">×</button></div>`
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

const styles = `
*{box-sizing:border-box}.shade{position:fixed;inset:0;background:rgba(15,23,42,.24);cursor:crosshair;user-select:none;z-index:2147483647;font-family:Arial,system-ui,sans-serif}.hint{position:fixed;top:20px;left:50%;transform:translateX(-50%);padding:7px 11px;border-radius:999px;background:#fff;color:#475569;border:1px solid #dbe2ea;font:600 12px Arial,system-ui,sans-serif;box-shadow:0 3px 12px rgba(15,23,42,.12);pointer-events:none}.box{display:none;position:fixed;border:2px solid #2563eb;background:rgba(37,99,235,.07);box-shadow:0 0 0 9999px rgba(15,23,42,.2);pointer-events:none}.panel{display:block;width:max-content;max-width:min(440px,calc(100vw - 24px));background:#fff;color:#1f2937;border:1px solid #d7dde5;border-radius:999px;box-shadow:0 5px 16px rgba(15,23,42,.14);font:13px/1.25 Arial,system-ui,sans-serif;animation:pop .12s ease-out}.panel.is-error{border-radius:12px}@keyframes pop{from{opacity:0;transform:translateY(3px)}}.compact{display:flex;align-items:center;gap:8px;min-height:34px;padding:5px 6px 5px 11px}.error-row{align-items:flex-start;padding:8px 8px 8px 12px}.brand{flex:none;color:#64748b;font-size:11px;font-weight:600}.answer{min-width:18px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#111827;font-size:14px;font-weight:750}.message{max-width:300px;white-space:normal;word-break:break-word;line-height:1.4;color:#374151;user-select:text}.error{flex:none;color:#b91c1c;font-weight:700;padding-top:1px}button{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:transparent;color:#64748b;padding:0;cursor:pointer;font-size:16px;line-height:24px}button:hover{background:#f1f5f9}.loading{padding:9px 12px;display:flex;align-items:center;gap:8px;white-space:nowrap}.loading i{width:12px;height:12px;border:2px solid #cbd5e1;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}`;
