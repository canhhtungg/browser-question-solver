import { defaults, getSettings, isPresetModel, saveSettings } from "../shared/settings";

const CUSTOM_VALUE = "__custom__";

document.addEventListener("DOMContentLoaded", async () => {
  const apiKeyInput = document.querySelector<HTMLInputElement>("#apiKey")!;
  const toggleKeyButton = document.querySelector<HTMLButtonElement>("#toggleKey")!;
  const modelSelect = document.querySelector<HTMLSelectElement>("#model")!;
  const customModelWrap = document.querySelector<HTMLLabelElement>("#customModelWrap")!;
  const customModelInput = document.querySelector<HTMLInputElement>("#customModel")!;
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
  apiKeyInput.value = saved.apiKey;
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
    const apiKey = apiKeyInput.value.trim();
    const model = resolveModel();

    if (!apiKey) {
      report("Vui lòng nhập OpenAI API key (bắt đầu bằng sk-).", true);
      return;
    }
    if (!model) {
      report("Vui lòng chọn hoặc nhập tên model OpenAI.", true);
      return;
    }

    await saveSettings({ apiKey, model, language: languageSelect.value });
    const warn = apiKey.startsWith("sk-") ? "" : " (Lưu ý: API key OpenAI thường bắt đầu bằng sk-.)";
    report(`Đã lưu cài đặt.${warn}`);
  });

  testButton.onclick = () => {
    const apiKey = apiKeyInput.value.trim();
    const model = resolveModel() || defaults.model;
    if (!apiKey) {
      report("Vui lòng nhập OpenAI API key trước khi kiểm tra.", true);
      return;
    }
    report("Đang kiểm tra API key với OpenAI…");
    testButton.disabled = true;

    chrome.runtime.sendMessage(
      { type: "TEST_KEY", apiKey, model },
      (response?: { ok?: boolean; detail?: string; error?: string }) => {
        testButton.disabled = false;
        const err = chrome.runtime.lastError?.message;
        if (err || !response?.ok) {
          report(response?.error || err || "Kiểm tra API key thất bại.", true);
          return;
        }
        report(response.detail || "API key hợp lệ.");
      }
    );
  };

  clearButton.onclick = async () => {
    apiKeyInput.value = "";
    await saveSettings({ apiKey: "" });
    report("Đã xóa OpenAI API key khỏi trình duyệt.");
  };
});
