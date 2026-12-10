import {
  getActiveShortcut,
  getSettings,
  isConfigured,
  isLocalBaseUrl,
  parseShortcutTokens,
} from "../shared/settings";

document.addEventListener("DOMContentLoaded", async () => {
  const statusMeta = document.querySelector<HTMLElement>("#statusMeta")!;
  const statusDot = document.querySelector<HTMLElement>("#statusDot")!;
  const modeBadge = document.querySelector<HTMLElement>("#modeBadge")!;
  const modelLabel = document.querySelector<HTMLElement>("#modelLabel")!;
  const shortcutKeys = document.querySelector<HTMLElement>("#shortcutKeys")!;
  const selectButton = document.querySelector<HTMLButtonElement>("#select")!;
  const optionsButton = document.querySelector<HTMLButtonElement>("#options")!;
  const optionsLabel = optionsButton.querySelector("span")!;

  const [settings, activeShortcut] = await Promise.all([getSettings(), getActiveShortcut()]);
  const local = isLocalBaseUrl(settings.baseUrl);
  const ready = isConfigured(settings);

  const tokens = parseShortcutTokens(activeShortcut);
  shortcutKeys.innerHTML = "";
  for (const token of tokens) {
    const kbd = document.createElement("kbd");
    kbd.textContent = token;
    shortcutKeys.append(kbd);
  }
  shortcutKeys.hidden = tokens.length === 0;

  const modeNames: Record<string, string> = {
    ollama: "Ollama",
    lmstudio: "LM Studio",
    google: "Google",
    groq: "Groq",
    openai: "OpenAI",
    custom: local ? "Local" : "Custom",
  };

  let host = settings.baseUrl;
  try {
    host = new URL(settings.baseUrl).host;
  } catch {
    // Keep raw host text
  }

  modeBadge.textContent = modeNames[settings.providerMode] || (local ? "Local" : "API");
  modelLabel.textContent = settings.model;

  if (ready) {
    statusDot.className = "status-dot ok";
    statusMeta.className = "";
    statusMeta.textContent = `Sẵn sàng · ${host}`;
  } else {
    statusDot.className = "status-dot bad";
    statusMeta.className = "error";
    statusMeta.textContent = "Chưa nhập API key";
    optionsLabel.textContent = "Thiết lập kết nối";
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
          statusDot.className = "status-dot bad";
          statusMeta.className = "error";
          statusMeta.textContent = response?.error || err || "Không hỗ trợ trên trang này.";
          return;
        }
        window.close();
      }
    );
  };

  optionsButton.onclick = () => void chrome.runtime.openOptionsPage();
});
