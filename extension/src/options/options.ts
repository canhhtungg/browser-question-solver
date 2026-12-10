import {
  defaults,
  getSettings,
  isPresetModel,
  normalizeBaseUrl,
  parseExtraHeaders,
  saveSettings,
  validBaseUrl,
  type WireApi,
} from "../shared/settings";

const CUSTOM_VALUE = "__custom__";

document.addEventListener("DOMContentLoaded", async () => {
  const baseUrlInput = document.querySelector<HTMLInputElement>("#baseUrl")!;
  const apiKeyInput = document.querySelector<HTMLInputElement>("#apiKey")!;
  const toggleKeyButton = document.querySelector<HTMLButtonElement>("#toggleKey")!;
  const wireApiSelect = document.querySelector<HTMLSelectElement>("#wireApi")!;
  const modelSelect = document.querySelector<HTMLSelectElement>("#model")!;
  const customModelWrap = document.querySelector<HTMLLabelElement>("#customModelWrap")!;
  const customModelInput = document.querySelector<HTMLInputElement>("#customModel")!;
  const extraHeadersInput = document.querySelector<HTMLTextAreaElement>("#extraHeaders")!;
  const languageSelect = document.querySelector<HTMLSelectElement>("#language")!;
  const testButton = document.querySelector<HTMLButtonElement>("#test")!;
  const clearButton = document.querySelector<HTMLButtonElement>("#clear")!;
  const message = document.querySelector<HTMLDivElement>("#message")!;

  const report = (text: string, error = false) => {
    message.textContent = text;
    message.className = error ? "error" : "";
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

  const saved = await getSettings();
  baseUrlInput.value = saved.baseUrl;
  apiKeyInput.value = saved.apiKey;
  wireApiSelect.value = saved.wireApi;
  extraHeadersInput.value = saved.extraHeaders;
  languageSelect.value = saved.language;

  if (isPresetModel(saved.model)) {
    modelSelect.value = saved.model;
  } else {
    modelSelect.value = CUSTOM_VALUE;
    customModelInput.value = saved.model;
  }
  syncCustomVisibility();

  modelSelect.addEventListener("change", syncCustomVisibility);

  toggleKeyButton.onclick = () => {
    const showing = apiKeyInput.type === "text";
    apiKeyInput.type = showing ? "password" : "text";
    toggleKeyButton.textContent = showing ? "Hiện" : "Ẩn";
  };

  document.querySelector("form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const baseUrl = normalizeBaseUrl(baseUrlInput.value);
    const apiKey = apiKeyInput.value.trim();
    const wireApi: WireApi = wireApiSelect.value === "chat_completions" ? "chat_completions" : "responses";
    const model = resolveModel();
    const extraHeaders = extraHeadersInput.value.trim();

    if (!validBaseUrl(baseUrl)) {
      report("Base URL phải là địa chỉ HTTPS hợp lệ (hoặc HTTP localhost).", true);
      return;
    }
    if (!apiKey) {
      report("Vui lòng nhập API key.", true);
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
    report("Đã lưu cài đặt.");
  });

  testButton.onclick = () => {
    const baseUrl = normalizeBaseUrl(baseUrlInput.value);
    const apiKey = apiKeyInput.value.trim();
    const model = resolveModel() || defaults.model;
    const extraHeaders = extraHeadersInput.value.trim();

    if (!validBaseUrl(baseUrl)) {
      report("Base URL không hợp lệ.", true);
      return;
    }
    if (!apiKey) {
      report("Vui lòng nhập API key trước khi kiểm tra.", true);
      return;
    }
    try {
      parseExtraHeaders(extraHeaders);
    } catch (error) {
      report(error instanceof Error ? error.message : "HTTP Headers bổ sung không hợp lệ.", true);
      return;
    }

    report("Đang kiểm tra kết nối và API key…");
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
