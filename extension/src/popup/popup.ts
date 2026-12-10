import {
  PROVIDER_LABELS,
  PROVIDER_ORDER,
  SHORTCUT_SLOTS,
  getAllCommandShortcuts,
  getPresetModelsForMode,
  getSettings,
  isConfigured,
  isProfileConfigured,
  parseShortcutTokens,
  saveSettings,
  switchProviderMode,
  type ProviderMode,
  type Settings,
} from "../shared/settings";

document.addEventListener("DOMContentLoaded", async () => {
  const statusMeta = document.querySelector<HTMLElement>("#statusMeta")!;
  const statusDot = document.querySelector<HTMLElement>("#statusDot")!;
  const providerGrid = document.querySelector<HTMLElement>("#providerGrid")!;
  const switchHint = document.querySelector<HTMLElement>("#switchHint")!;
  const modelSelect = document.querySelector<HTMLSelectElement>("#modelSelect")!;
  const shortcutKeys = document.querySelector<HTMLElement>("#shortcutKeys")!;
  const selectButton = document.querySelector<HTMLButtonElement>("#select")!;
  const optionsButton = document.querySelector<HTMLButtonElement>("#options")!;
  const optionsLabel = optionsButton.querySelector("span")!;

  let currentSettings: Settings = await getSettings();
  const shortcuts = await getAllCommandShortcuts();

  // Render live start-selection shortcut keycaps
  const startTokens = parseShortcutTokens(shortcuts["start-selection"] || "");
  shortcutKeys.innerHTML = "";
  for (const token of startTokens) {
    const kbd = document.createElement("kbd");
    kbd.textContent = token;
    shortcutKeys.append(kbd);
  }
  shortcutKeys.hidden = startTokens.length === 0;

  // Show shortcut hint matching OS (macOS vs Windows/Linux)
  const slot1Key = shortcuts["switch-provider-1"];
  if (slot1Key) {
    switchHint.textContent = slot1Key.replace(/1$/, "1–3");
  }

  const slotByMode = new Map<ProviderMode, number>();
  for (const s of SHORTCUT_SLOTS) {
    slotByMode.set(s.mode, s.slot);
  }

  const renderModels = (settings: Settings) => {
    const presets = getPresetModelsForMode(settings.providerMode);
    modelSelect.innerHTML = "";

    let hasActive = false;
    for (const item of presets) {
      const opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = item.id;
      if (item.id === settings.model) hasActive = true;
      modelSelect.append(opt);
    }

    if (!hasActive && settings.model) {
      const customOpt = document.createElement("option");
      customOpt.value = settings.model;
      customOpt.textContent = settings.model;
      modelSelect.prepend(customOpt);
    }

    modelSelect.value = settings.model;
  };

  const renderUI = (settings: Settings) => {
    currentSettings = settings;
    const ready = isConfigured(settings);

    let host = settings.baseUrl;
    try {
      host = new URL(settings.baseUrl).host;
    } catch {
      // Keep raw host string
    }

    if (ready) {
      statusDot.className = "status-dot ok";
      statusMeta.className = "";
      statusMeta.textContent = `Sẵn sàng · ${host}`;
      optionsLabel.textContent = "Cài đặt API & phím tắt";
    } else {
      statusDot.className = "status-dot bad";
      statusMeta.className = "error";
      statusMeta.textContent = `${PROVIDER_LABELS[settings.providerMode]} chưa có API key`;
      optionsLabel.textContent = `Nhập API key cho ${PROVIDER_LABELS[settings.providerMode]}`;
    }

    providerGrid.innerHTML = "";
    for (const mode of PROVIDER_ORDER) {
      const profile = settings.profiles[mode];
      const profileReady = isProfileConfigured(mode, profile);
      const slot = slotByMode.get(mode);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `provider-btn${mode === settings.providerMode ? " active" : ""}`;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(mode === settings.providerMode));

      const shortcutForMode = slot ? shortcuts[`switch-provider-${slot}`] : "";
      btn.title = shortcutForMode
        ? `${PROVIDER_LABELS[mode]} (${profile.model}) · Phím tắt: ${shortcutForMode}`
        : `${PROVIDER_LABELS[mode]} (${profile.model})`;

      const left = document.createElement("span");
      left.className = "p-left";
      if (slot) {
        const badge = document.createElement("span");
        badge.className = "p-slot";
        badge.textContent = String(slot);
        left.append(badge);
      }
      const name = document.createElement("span");
      name.className = "p-name";
      name.textContent = PROVIDER_LABELS[mode];
      left.append(name);

      const dot = document.createElement("span");
      dot.className = `p-dot${profileReady ? " ready" : ""}`;

      btn.append(left, dot);
      btn.onclick = async () => {
        if (mode === currentSettings.providerMode) return;
        const updated = await switchProviderMode(mode);
        renderUI(updated);
      };
      providerGrid.append(btn);
    }

    renderModels(settings);
  };

  renderUI(currentSettings);

  modelSelect.addEventListener("change", async () => {
    const chosen = modelSelect.value.trim();
    if (!chosen || chosen === currentSettings.model) return;
    const updated = await saveSettings({
      providerMode: currentSettings.providerMode,
      model: chosen,
    });
    renderUI(updated);
  });

  selectButton.onclick = () => {
    if (!isConfigured(currentSettings)) {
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
