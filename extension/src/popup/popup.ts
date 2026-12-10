import { getSettings, isConfigured, isLocalBaseUrl } from "../shared/settings";

document.addEventListener("DOMContentLoaded", async () => {
  const status = document.querySelector<HTMLElement>("#status")!;
  const statusTitle = document.querySelector<HTMLElement>("#statusTitle")!;
  const statusMeta = document.querySelector<HTMLElement>("#statusMeta")!;
  const modeLabel = document.querySelector<HTMLElement>("#modeLabel")!;
  const modeBadge = document.querySelector<HTMLElement>("#modeBadge")!;
  const selectButton = document.querySelector<HTMLButtonElement>("#select")!;
  const optionsButton = document.querySelector<HTMLButtonElement>("#options")!;
  const optionsButtonLabel = optionsButton.querySelector("span")!;

  const settings = await getSettings();
  const local = isLocalBaseUrl(settings.baseUrl);
  const ready = isConfigured(settings);

  let host = settings.baseUrl;
  try {
    host = new URL(settings.baseUrl).host;
  } catch {
    // Keep raw value on malformed URL
  }

  modeBadge.textContent = local ? "Local" : "Cloud";
  modeBadge.className = local ? "mode-badge" : "mode-badge cloud";
  modeLabel.textContent = local ? "AI Local · Miễn phí" : "OpenAI-compatible API";

  if (ready) {
    status.className = "status ok";
    statusTitle.textContent = `Sẵn sàng · ${settings.model}`;
    statusMeta.textContent = local ? `Local server · ${host}` : host;
  } else {
    status.className = "status bad";
    statusTitle.textContent = "Chưa nhập API key";
    statusMeta.textContent = `Cần key cho ${host}`;
    optionsButtonLabel.textContent = "Thiết lập API key / AI Local";
  }

  selectButton.onclick = () => {
    if (!ready) {
      void chrome.runtime.openOptionsPage();
      return;
    }
    chrome.runtime.sendMessage(
      { type: "START_SELECTION" },
      (response?: { ok?: boolean; error?: string }) => {
        const err = chrome.runtime.lastError?.message;
        if (err || !response?.ok) {
          status.className = "status bad";
          statusTitle.textContent = "Không thể khoanh vùng";
          statusMeta.textContent =
            response?.error || err || "Trang hiện tại không hỗ trợ chạy tiện ích.";
          return;
        }
        window.close();
      }
    );
  };

  optionsButton.onclick = () => void chrome.runtime.openOptionsPage();
});
