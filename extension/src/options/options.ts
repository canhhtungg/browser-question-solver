import {
  CLOUD_PRESET_MODELS,
  GOOGLE_PRESET_MODELS,
  GROQ_PRESET_MODELS,
  LOCAL_PRESET_MODELS,
  PROVIDER_PRESETS,
  defaults,
  getActiveShortcut,
  getSettings,
  isLocalBaseUrl,
  normalizeBaseUrl,
  openShortcutsPage,
  parseExtraHeaders,
  parseShortcutTokens,
  saveSettings,
  validBaseUrl,
  type ProviderMode,
  type WireApi,
} from "../shared/settings";

const CUSTOM_VALUE = "__custom__";

document.addEventListener("DOMContentLoaded", async () => {
  const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".seg-item"));
  const langButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".pill-btn"));

  const localNote = document.querySelector<HTMLDivElement>("#localNote")!;
  const localNoteBody = document.querySelector<HTMLDivElement>("#localNoteBody")!;

  const baseUrlField = document.querySelector<HTMLDivElement>("#baseUrlField")!;
  const baseUrlInput = document.querySelector<HTMLInputElement>("#baseUrl")!;

  const apiKeyField = document.querySelector<HTMLDivElement>("#apiKeyField")!;
  const apiKeyInput = document.querySelector<HTMLInputElement>("#apiKey")!;
  const apiKeyHint = document.querySelector<HTMLParagraphElement>("#apiKeyHint")!;
  const toggleKeyButton = document.querySelector<HTMLButtonElement>("#toggleKey")!;
  const clearKeyButton = document.querySelector<HTMLButtonElement>("#clearKey")!;

  const modelSelect = document.querySelector<HTMLSelectElement>("#model")!;
  const customModelField = document.querySelector<HTMLDivElement>("#customModelField")!;
  const customModelInput = document.querySelector<HTMLInputElement>("#customModel")!;

  const wireApiField = document.querySelector<HTMLDivElement>("#wireApiField")!;
  const wireApiSelect = document.querySelector<HTMLSelectElement>("#wireApi")!;

  const shortcutDisplay = document.querySelector<HTMLSpanElement>("#shortcutDisplay")!;
  const changeShortcutButton = document.querySelector<HTMLButtonElement>("#changeShortcut")!;

  const advancedBox = document.querySelector<HTMLDetailsElement>("#advancedBox")!;
  const advBaseUrlWrap = document.querySelector<HTMLDivElement>("#advBaseUrlWrap")!;
  const advBaseUrlInput = document.querySelector<HTMLInputElement>("#advBaseUrl")!;
  const advWireApiWrap = document.querySelector<HTMLDivElement>("#advWireApiWrap")!;
  const advWireApiSelect = document.querySelector<HTMLSelectElement>("#advWireApi")!;
  const extraHeadersInput = document.querySelector<HTMLTextAreaElement>("#extraHeaders")!;

  const testButton = document.querySelector<HTMLButtonElement>("#test")!;
  const message = document.querySelector<HTMLDivElement>("#message")!;

  let activeMode: ProviderMode = "ollama";
  let activeLang = "vi";

  const report = (text: string, error = false) => {
    message.hidden = false;
    message.textContent = text;
    message.className = error ? "feedback error" : "feedback";
  };

  const syncClearButton = () => {
    clearKeyButton.hidden = !apiKeyInput.value.trim();
  };

  const syncLangButtons = () => {
    for (const btn of langButtons) {
      const selected = btn.dataset.lang === activeLang;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-checked", String(selected));
    }
  };

  const syncCustomModel = () => {
    const isCustom = modelSelect.value === CUSTOM_VALUE;
    customModelField.hidden = !isCustom;
    customModelInput.required = isCustom;
  };

  const populateModelOptions = (mode: ProviderMode, selectedModel: string) => {
    modelSelect.innerHTML = "";

    const addOption = (value: string, label: string) => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      modelSelect.append(opt);
    };

    if (mode === "ollama" || mode === "lmstudio") {
      for (const m of LOCAL_PRESET_MODELS) addOption(m.id, m.label);
    } else if (mode === "google") {
      for (const m of GOOGLE_PRESET_MODELS) addOption(m.id, m.label);
    } else if (mode === "groq") {
      for (const m of GROQ_PRESET_MODELS) addOption(m.id, m.label);
    } else if (mode === "openai") {
      for (const m of CLOUD_PRESET_MODELS) addOption(m.id, m.label);
    } else {
      for (const m of GOOGLE_PRESET_MODELS) addOption(m.id, m.label);
      for (const m of CLOUD_PRESET_MODELS) addOption(m.id, m.label);
      for (const m of GROQ_PRESET_MODELS) addOption(m.id, m.label);
      for (const m of LOCAL_PRESET_MODELS) addOption(m.id, m.label);
    }
    addOption(CUSTOM_VALUE, "Model khác (tự nhập)…");

    const hasPreset = Array.from(modelSelect.options).some((opt) => opt.value === selectedModel);
    if (hasPreset) {
      modelSelect.value = selectedModel;
    } else {
      modelSelect.value = CUSTOM_VALUE;
      customModelInput.value = selectedModel;
    }
    syncCustomModel();
  };

  const getCurrentBaseUrl = (): string => {
    const raw = activeMode === "custom" ? baseUrlInput.value : advBaseUrlInput.value;
    return normalizeBaseUrl(raw);
  };

  const getCurrentWireApi = (): WireApi => {
    const val = activeMode === "custom" ? wireApiSelect.value : advWireApiSelect.value;
    return val === "responses" ? "responses" : "chat_completions";
  };

  const resolveModel = (): string => {
    return modelSelect.value === CUSTOM_VALUE ? customModelInput.value.trim() : modelSelect.value;
  };

  const applyModeUI = (mode: ProviderMode, options: { resetToPreset?: boolean; currentModel?: string } = {}) => {
    activeMode = mode;

    for (const btn of modeButtons) {
      const selected = btn.dataset.mode === mode;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-selected", String(selected));
    }

    const preset = PROVIDER_PRESETS.find((p) => p.id === mode);
    if (options.resetToPreset && preset) {
      advBaseUrlInput.value = preset.baseUrl;
      baseUrlInput.value = preset.baseUrl;
      advWireApiSelect.value = preset.wireApi;
      wireApiSelect.value = preset.wireApi;
      extraHeadersInput.value = "";
      advancedBox.open = false;
    }

    const isLocalMode = mode === "ollama" || mode === "lmstudio";
    const isCustomMode = mode === "custom";

    // Only show what's relevant for each provider mode!
    baseUrlField.hidden = !isCustomMode;
    wireApiField.hidden = !isCustomMode;
    apiKeyField.hidden = isLocalMode;

    // Advanced drawer exposes hidden technical fields for preset modes, and only extraHeaders for custom mode.
    advBaseUrlWrap.hidden = isCustomMode;
    advWireApiWrap.hidden = isCustomMode;

    if (mode === "ollama") {
      localNote.hidden = false;
      localNoteBody.innerHTML =
        `<p>Chạy miễn phí trên máy — không cần API key.</p>` +
        `<p>Tải model: <code>ollama pull qwen3.5:9b</code> · Bật CORS: <code>OLLAMA_ORIGINS=*</code></p>`;
    } else if (mode === "lmstudio") {
      localNote.hidden = false;
      localNoteBody.innerHTML =
        `<p>Chạy miễn phí qua LM Studio — không cần API key.</p>` +
        `<p>Mở <strong>Developer → Local Server</strong>, bật <strong>Enable CORS</strong> và nhấn <strong>Start Server</strong>.</p>`;
    } else {
      localNote.hidden = true;
    }

    if (isCustomMode) {
      const localCustom = isLocalBaseUrl(baseUrlInput.value);
      apiKeyInput.placeholder = localCustom ? "Không bắt buộc với localhost" : "sk-...";
      apiKeyHint.textContent = localCustom
        ? "Để trống nếu máy chủ local không yêu cầu xác thực."
        : "Lưu cục bộ trong trình duyệt, chỉ gửi tới Base URL ở trên.";
    } else if (mode === "google") {
      apiKeyInput.placeholder = "AIza...";
      apiKeyHint.textContent = "Tạo miễn phí tại aistudio.google.com/apikey · Chỉ lưu cục bộ trên máy bạn.";
    } else if (mode === "groq") {
      apiKeyInput.placeholder = "gsk_...";
      apiKeyHint.textContent = "Tạo miễn phí tại console.groq.com/keys · Chỉ lưu cục bộ trên máy bạn.";
    } else {
      apiKeyInput.placeholder = "sk-...";
      apiKeyHint.textContent = "Tạo tại platform.openai.com/api-keys · Chỉ lưu cục bộ trên máy bạn.";
    }

    const nextModel = options.resetToPreset && preset
      ? preset.model
      : options.currentModel ?? resolveModel();
    populateModelOptions(mode, nextModel);
    syncClearButton();
  };

  // Load initial settings
  const saved = await getSettings();
  baseUrlInput.value = saved.baseUrl;
  advBaseUrlInput.value = saved.baseUrl;
  apiKeyInput.value = saved.apiKey;
  wireApiSelect.value = saved.wireApi;
  advWireApiSelect.value = saved.wireApi;
  extraHeadersInput.value = saved.extraHeaders;
  activeLang = saved.language === "en" ? "en" : "vi";
  if (saved.extraHeaders) {
    advancedBox.open = true;
  }

  const refreshShortcut = async () => {
    const shortcut = await getActiveShortcut();
    const tokens = parseShortcutTokens(shortcut);
    shortcutDisplay.innerHTML = "";
    if (tokens.length === 0) {
      const empty = document.createElement("span");
      empty.className = "shortcut-empty";
      empty.textContent = "Chưa đặt";
      shortcutDisplay.append(empty);
      return;
    }
    for (const token of tokens) {
      const kbd = document.createElement("kbd");
      kbd.textContent = token;
      shortcutDisplay.append(kbd);
    }
  };

  syncLangButtons();
  applyModeUI(saved.providerMode, { currentModel: saved.model });
  await refreshShortcut();

  window.addEventListener("focus", () => void refreshShortcut());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void refreshShortcut();
  });

  changeShortcutButton.onclick = () => {
    void openShortcutsPage();
  };

  // Events
  for (const btn of modeButtons) {
    btn.onclick = () => {
      const nextMode = btn.dataset.mode as ProviderMode;
      if (nextMode === activeMode) return;
      applyModeUI(nextMode, { resetToPreset: nextMode !== "custom" });
      message.hidden = true;
    };
  }

  for (const btn of langButtons) {
    btn.onclick = () => {
      activeLang = btn.dataset.lang === "en" ? "en" : "vi";
      syncLangButtons();
    };
  }

  baseUrlInput.addEventListener("input", () => {
    advBaseUrlInput.value = baseUrlInput.value;
    if (activeMode === "custom") {
      const localCustom = isLocalBaseUrl(baseUrlInput.value);
      apiKeyInput.placeholder = localCustom ? "Không bắt buộc với localhost" : "sk-...";
    }
  });
  advBaseUrlInput.addEventListener("input", () => {
    baseUrlInput.value = advBaseUrlInput.value;
  });
  wireApiSelect.addEventListener("change", () => {
    advWireApiSelect.value = wireApiSelect.value;
  });
  advWireApiSelect.addEventListener("change", () => {
    wireApiSelect.value = advWireApiSelect.value;
  });

  apiKeyInput.addEventListener("input", syncClearButton);
  modelSelect.addEventListener("change", syncCustomModel);

  toggleKeyButton.onclick = () => {
    const showing = apiKeyInput.type === "text";
    apiKeyInput.type = showing ? "password" : "text";
    toggleKeyButton.textContent = showing ? "Hiện" : "Ẩn";
  };

  clearKeyButton.onclick = async () => {
    apiKeyInput.value = "";
    syncClearButton();
    await saveSettings({ apiKey: "" });
    report("Đã xóa API key khỏi trình duyệt.");
  };

  document.querySelector("#settingsForm")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const baseUrl = getCurrentBaseUrl();
    const isLocalMode = activeMode === "ollama" || activeMode === "lmstudio" || isLocalBaseUrl(baseUrl);
    const apiKey = activeMode === "ollama" || activeMode === "lmstudio" ? "" : apiKeyInput.value.trim();
    const wireApi = getCurrentWireApi();
    const model = resolveModel();
    const extraHeaders = extraHeadersInput.value.trim();

    if (!validBaseUrl(baseUrl)) {
      report("Base URL phải là địa chỉ HTTPS hợp lệ hoặc HTTP localhost.", true);
      return;
    }
    if (!isLocalMode && !apiKey) {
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
    advBaseUrlInput.value = baseUrl;
    await saveSettings({
      providerMode: activeMode,
      baseUrl,
      apiKey,
      wireApi,
      model,
      extraHeaders,
      language: activeLang,
    });
    report("Đã lưu cài đặt.");
  });

  testButton.onclick = async () => {
    const baseUrl = getCurrentBaseUrl();
    const isLocalMode = activeMode === "ollama" || activeMode === "lmstudio" || isLocalBaseUrl(baseUrl);
    const apiKey = activeMode === "ollama" || activeMode === "lmstudio" ? "" : apiKeyInput.value.trim();
    const model = resolveModel() || defaults.model;
    const extraHeadersRaw = extraHeadersInput.value.trim();

    if (!validBaseUrl(baseUrl)) {
      report("Base URL không hợp lệ.", true);
      return;
    }
    if (!isLocalMode && !apiKey) {
      report("Vui lòng nhập API key trước khi kiểm tra.", true);
      return;
    }

    let parsedHeaders: Record<string, string>;
    try {
      parsedHeaders = parseExtraHeaders(extraHeadersRaw);
    } catch (error) {
      report(error instanceof Error ? error.message : "HTTP Headers bổ sung không hợp lệ.", true);
      return;
    }

    report("Đang kiểm tra kết nối…");
    testButton.disabled = true;

    const headers: Record<string, string> = { ...parsedHeaders };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const host = (() => {
      try {
        return new URL(baseUrl).host;
      } catch {
        return baseUrl;
      }
    })();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await fetch(`${baseUrl}/models`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });
      const body = (await response.json().catch(() => ({}))) as {
        data?: Array<{ id?: string }>;
        error?: { message?: string };
        message?: string;
      };

      if (response.ok) {
        baseUrlInput.value = baseUrl;
        advBaseUrlInput.value = baseUrl;
        await saveSettings({
          providerMode: activeMode,
          baseUrl,
          apiKey,
          wireApi: getCurrentWireApi(),
          model,
          extraHeaders: extraHeadersRaw,
          language: activeLang,
        });

        const models = Array.isArray(body.data) ? body.data : [];
        if (models.length === 0) {
          report(`Kết nối ${host} thành công · Đã lưu cài đặt.`);
          return;
        }
        const found = models.some(
          (item) =>
            item?.id === model ||
            item?.id === `models/${model}` ||
            item?.id === `${model}:latest`
        );
        if (found) {
          report(`Kết nối ${host} thành công · Model "${model}" sẵn sàng (đã lưu).`);
          return;
        }
        if (isLocalMode) {
          const available = models
            .map((item) => item?.id)
            .filter((id): id is string => Boolean(id))
            .slice(0, 4)
            .join(", ");
          const hint = available ? ` Model hiện có: ${available}.` : "";
          report(`Đã kết nối ${host} (đã lưu), nhưng chưa thấy "${model}".${hint}`);
          return;
        }
        report(`Kết nối ${host} thành công (đã lưu; không thấy "${model}" trong /models nhưng vẫn có thể thử gọi trực tiếp).`);
        return;
      }

      if (response.status === 401) {
        report(`API key bị từ chối bởi ${host} (401). Hãy kiểm tra lại API key.`, true);
      } else if (response.status === 403 && isLocalMode) {
        report(`Máy chủ local (${host}) từ chối truy cập (403 CORS). Nếu dùng Ollama, đặt OLLAMA_ORIGINS=* rồi khởi động lại Ollama.`, true);
      } else if (response.status === 403) {
        const msg = body.error?.message || body.message || "";
        report(msg ? `Từ chối quyền truy cập (${host}): ${msg}` : `Không có quyền truy cập (${host}, 403).`, true);
      } else {
        const msg = body.error?.message || body.message || "";
        report(msg ? `Lỗi (${response.status}): ${msg}` : `Máy chủ ${host} trả về lỗi ${response.status}.`, true);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        report("Kiểm tra kết nối quá thời gian.", true);
      } else if (isLocalMode) {
        report(`Không kết nối được máy chủ local (${host}). Hãy đảm bảo Ollama hoặc LM Studio đang chạy.`, true);
      } else {
        report(`Không thể kết nối tới ${host}. Hãy kiểm tra Base URL hoặc kết nối mạng.`, true);
      }
    } finally {
      clearTimeout(timer);
      testButton.disabled = false;
    }
  };
});
