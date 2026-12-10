import {
  PROVIDER_PRESETS,
  defaults,
  getSettings,
  isLocalBaseUrl,
  isPresetModel,
  normalizeBaseUrl,
  parseExtraHeaders,
  saveSettings,
  validBaseUrl,
  type WireApi,
} from "../shared/settings";

const CUSTOM_VALUE = "__custom__";

document.addEventListener("DOMContentLoaded", async () => {
  const presetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".seg-btn"));
  const localGuide = document.querySelector<HTMLDivElement>("#localGuide")!;
  const localGuideTitle = document.querySelector<HTMLSpanElement>("#localGuideTitle")!;
  const localGuideBody = document.querySelector<HTMLDivElement>("#localGuideBody")!;
  const baseUrlInput = document.querySelector<HTMLInputElement>("#baseUrl")!;
  const apiKeyInput = document.querySelector<HTMLInputElement>("#apiKey")!;
  const apiKeyBadge = document.querySelector<HTMLSpanElement>("#apiKeyBadge")!;
  const toggleKeyButton = document.querySelector<HTMLButtonElement>("#toggleKey")!;
  const wireApiSelect = document.querySelector<HTMLSelectElement>("#wireApi")!;
  const modelSelect = document.querySelector<HTMLSelectElement>("#model")!;
  const customModelWrap = document.querySelector<HTMLDivElement>("#customModelWrap")!;
  const customModelInput = document.querySelector<HTMLInputElement>("#customModel")!;
  const advancedBox = document.querySelector<HTMLDetailsElement>("#advancedBox")!;
  const extraHeadersInput = document.querySelector<HTMLTextAreaElement>("#extraHeaders")!;
  const languageSelect = document.querySelector<HTMLSelectElement>("#language")!;
  const testButton = document.querySelector<HTMLButtonElement>("#test")!;
  const clearButton = document.querySelector<HTMLButtonElement>("#clear")!;
  const message = document.querySelector<HTMLDivElement>("#message")!;

  const report = (text: string, error = false) => {
    message.hidden = false;
    message.textContent = text;
    message.className = error ? "feedback error" : "feedback";
  };

  const syncCustomVisibility = () => {
    const isCustom = modelSelect.value === CUSTOM_VALUE;
    customModelWrap.hidden = !isCustom;
    customModelInput.required = isCustom;
  };

  const resolveModel = (): string => {
    if (modelSelect.value === CUSTOM_VALUE) {
      return customModelInput.value.trim();
    }
    return modelSelect.value;
  };

  const setModelValue = (model: string) => {
    if (isPresetModel(model)) {
      modelSelect.value = model;
    } else {
      modelSelect.value = CUSTOM_VALUE;
      customModelInput.value = model;
    }
    syncCustomVisibility();
  };

  const syncEndpointUI = () => {
    const normalized = normalizeBaseUrl(baseUrlInput.value);
    const local = isLocalBaseUrl(normalized);

    if (local) {
      apiKeyBadge.textContent = "Tùy chọn khi chạy local";
      apiKeyBadge.className = "field-tag";
      apiKeyInput.placeholder = "Để trống nếu chạy Ollama / LM Studio";
    } else {
      apiKeyBadge.textContent = "Bắt buộc";
      apiKeyBadge.className = "field-tag required";
      apiKeyInput.placeholder = "sk-...";
    }

    const activePreset = PROVIDER_PRESETS.find((p) => p.baseUrl === normalized)?.id ?? null;
    for (const button of presetButtons) {
      const selected = button.dataset.preset === activePreset;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
    }

    if (normalized.includes(":11434")) {
      localGuide.hidden = false;
      localGuideTitle.textContent = "Thiết lập nhanh Ollama Local";
      localGuideBody.innerHTML =
        `<p>1. Tải model đọc ảnh: <code>ollama pull qwen3.5:9b</code></p>` +
        `<p>2. Bật CORS cho extension: đặt biến môi trường <code>OLLAMA_ORIGINS=*</code> rồi khởi động lại Ollama.</p>`;
    } else if (normalized.includes(":1234")) {
      localGuide.hidden = false;
      localGuideTitle.textContent = "Thiết lập nhanh LM Studio";
      localGuideBody.innerHTML =
        `<p>1. Tải và load model Vision (ví dụ <code>Qwen3.5-9B</code>) trong LM Studio.</p>` +
        `<p>2. Vào tab <strong>Developer → Local Server</strong>, bật <strong>Enable CORS</strong> và nhấn <strong>Start Server</strong>.</p>`;
    } else {
      localGuide.hidden = true;
    }
  };

  const saved = await getSettings();
  baseUrlInput.value = saved.baseUrl;
  apiKeyInput.value = saved.apiKey;
  wireApiSelect.value = saved.wireApi;
  extraHeadersInput.value = saved.extraHeaders;
  languageSelect.value = saved.language;
  setModelValue(saved.model);
  if (saved.extraHeaders) {
    advancedBox.open = true;
  }
  syncEndpointUI();

  for (const button of presetButtons) {
    button.onclick = () => {
      const preset = PROVIDER_PRESETS.find((p) => p.id === button.dataset.preset);
      if (!preset) return;
      baseUrlInput.value = preset.baseUrl;
      wireApiSelect.value = preset.wireApi;
      setModelValue(preset.model);
      syncEndpointUI();
      message.hidden = true;
    };
  }

  baseUrlInput.addEventListener("input", syncEndpointUI);
  modelSelect.addEventListener("change", syncCustomVisibility);

  toggleKeyButton.onclick = () => {
    const showing = apiKeyInput.type === "text";
    apiKeyInput.type = showing ? "password" : "text";
    toggleKeyButton.textContent = showing ? "Hiện" : "Ẩn";
  };

  document.querySelector("#settingsForm")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const baseUrl = normalizeBaseUrl(baseUrlInput.value);
    const apiKey = apiKeyInput.value.trim();
    const wireApi: WireApi = wireApiSelect.value === "responses" ? "responses" : "chat_completions";
    const model = resolveModel();
    const extraHeaders = extraHeadersInput.value.trim();
    const local = isLocalBaseUrl(baseUrl);

    if (!validBaseUrl(baseUrl)) {
      report("Base URL phải là địa chỉ HTTPS hợp lệ hoặc HTTP localhost.", true);
      return;
    }
    if (!local && !apiKey) {
      report("Vui lòng nhập API key cho máy chủ từ xa.", true);
      return;
    }
    if (!model) {
      report("Vui lòng chọn hoặc nhập tên model.", true);
      return;
    }
    try {
      parseExtraHeaders(extraHeaders);
    } catch (error) {
      report(error instanceof Error ? error.message : "HTTP Headers bổ sung không hợp lệ.", true);
      return;
    }

    baseUrlInput.value = baseUrl;
    await saveSettings({
      baseUrl,
      apiKey,
      wireApi,
      model,
      extraHeaders,
      language: languageSelect.value,
    });
    syncEndpointUI();
    report("Đã lưu cài đặt thành công.");
  });

  testButton.onclick = () => {
    const baseUrl = normalizeBaseUrl(baseUrlInput.value);
    const apiKey = apiKeyInput.value.trim();
    const model = resolveModel() || defaults.model;
    const extraHeaders = extraHeadersInput.value.trim();
    const local = isLocalBaseUrl(baseUrl);

    if (!validBaseUrl(baseUrl)) {
      report("Base URL không hợp lệ.", true);
      return;
    }
    if (!local && !apiKey) {
      report("Vui lòng nhập API key trước khi kiểm tra.", true);
      return;
    }
    try {
      parseExtraHeaders(extraHeaders);
    } catch (error) {
      report(error instanceof Error ? error.message : "HTTP Headers bổ sung không hợp lệ.", true);
      return;
    }

    report("Đang kiểm tra kết nối…");
    testButton.disabled = true;

    chrome.runtime.sendMessage(
      { type: "TEST_KEY", baseUrl, apiKey, model, extraHeaders },
      (response?: { ok?: boolean; detail?: string; error?: string }) => {
        testButton.disabled = false;
        const err = chrome.runtime.lastError?.message;
        if (err || !response?.ok) {
          report(response?.error || err || "Kiểm tra kết nối thất bại.", true);
          return;
        }
        report(response.detail || "Kết nối thành công.");
      }
    );
  };

  clearButton.onclick = async () => {
    apiKeyInput.value = "";
    await saveSettings({ apiKey: "" });
    report("Đã xóa API key khỏi trình duyệt.");
  };
});
