import { getSettings } from "../shared/settings";

document.addEventListener("DOMContentLoaded", async () => {
  const status = document.querySelector<HTMLDivElement>("#status")!;
  const statusText = status.querySelector("span")!;
  const selectButton = document.querySelector<HTMLButtonElement>("#select")!;
  const optionsButton = document.querySelector<HTMLButtonElement>("#options")!;

  const settings = await getSettings();
  const hasKey = Boolean(settings.apiKey);

  if (hasKey) {
    status.className = "status ok";
    let hostSuffix = "";
    try {
      const host = new URL(settings.baseUrl).host;
      if (host !== "api.openai.com") hostSuffix = ` · ${host}`;
    } catch {
      // Ignore malformed URL display
    }
    statusText.textContent = `Sẵn sàng · ${settings.model}${hostSuffix}`;
  } else {
    status.className = "status bad";
    statusText.textContent = "Chưa nhập API key";
    optionsButton.textContent = "Nhập API key";
  }

  selectButton.onclick = () => {
    if (!hasKey) {
      void chrome.runtime.openOptionsPage();
      return;
    }
    chrome.runtime.sendMessage({ type: "START_SELECTION" }, (response?: { ok?: boolean; error?: string }) => {
      const err = chrome.runtime.lastError?.message;
      if (err || !response?.ok) {
        status.className = "status bad";
        statusText.textContent = response?.error || err || "Không thể bắt đầu khoanh vùng trên trang này.";
        return;
      }
      window.close();
    });
  };

  optionsButton.onclick = () => void chrome.runtime.openOptionsPage();
});
