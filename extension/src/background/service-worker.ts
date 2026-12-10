import {
  PROVIDER_LABELS,
  SHORTCUT_SLOTS,
  defaults,
  getSettings,
  isConfigured,
  isLocalBaseUrl,
  normalizeBaseUrl,
  parseExtraHeaders,
  switchProviderMode,
  validBaseUrl,
  type ProviderMode,
  type WireApi,
} from "../shared/settings";

interface RuntimeMessage {
  type: string;
  image?: string;
  baseUrl?: string;
  apiKey?: string;
  wireApi?: WireApi;
  model?: string;
  extraHeaders?: string;
}

interface SolveResult {
  answer: string;
  explanation: string;
  confidence: number;
  provider: string;
  model: string;
}

interface OpenAIErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
  message?: string;
}

interface OpenAIChatResponse extends OpenAIErrorBody {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
      refusal?: string | null;
    };
  }>;
}

interface OpenAIResponsesOutputPart {
  type?: string;
  text?: string;
  refusal?: string;
}

interface OpenAIResponsesResponse extends OpenAIErrorBody {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: OpenAIResponsesOutputPart[];
  }>;
}

interface OpenAIModelsListResponse extends OpenAIErrorBody {
  data?: Array<{ id?: string }>;
}

const SOLVE_JSON_SCHEMA = {
  type: "object",
  properties: {
    answer: { type: "string" },
    explanation: { type: "string" },
    confidence: { type: "number" },
  },
  required: ["answer", "explanation", "confidence"],
  additionalProperties: false,
} as const;

const CHAT_SOLVE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "solve_result",
    strict: true,
    schema: SOLVE_JSON_SCHEMA,
  },
} as const;

const RESPONSES_SOLVE_FORMAT = {
  format: {
    type: "json_schema",
    name: "solve_result",
    strict: true,
    schema: SOLVE_JSON_SCHEMA,
  },
} as const;

let badgeTimer: ReturnType<typeof setTimeout> | null = null;

chrome.commands.onCommand.addListener((command) => {
  if (command === "start-selection") {
    void handleShortcutSelection();
    return;
  }
  const slot = SHORTCUT_SLOTS.find((item) => item.command === command);
  if (slot) {
    void handleQuickSwitch(slot.mode, slot.slot);
  }
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, respond) => {
  if (message.type === "START_SELECTION") {
    startSelection().then(
      () => respond({ ok: true }),
      (error) => respond({ ok: false, error: readable(error) })
    );
    return true;
  }

  if (message.type === "CAPTURE") {
    const windowId = sender.tab?.windowId;
    const callback = (dataUrl?: string) => {
      const error = chrome.runtime.lastError?.message;
      respond(
        error || !dataUrl
          ? { ok: false, error: error || "Không chụp được màn hình." }
          : { ok: true, dataUrl }
      );
    };
    if (typeof windowId === "number") {
      chrome.tabs.captureVisibleTab(windowId, { format: "png" }, callback);
    } else {
      chrome.tabs.captureVisibleTab({ format: "png" }, callback);
    }
    return true;
  }

  if (message.type === "SOLVE") {
    solveQuestion(message.image).then(
      (data) => respond({ ok: true, data }),
      (error) => respond({ ok: false, error: readable(error) })
    );
    return true;
  }

  if (message.type === "TEST_KEY") {
    testConnection({
      baseUrl: message.baseUrl || defaults.baseUrl,
      apiKey: message.apiKey || "",
      model: message.model || defaults.model,
      extraHeaders: message.extraHeaders || "",
    }).then(
      (detail) => respond({ ok: true, detail }),
      (error) => respond({ ok: false, error: readable(error) })
    );
    return true;
  }

  return undefined;
});

async function handleShortcutSelection(): Promise<void> {
  const settings = await getSettings();
  if (!isConfigured(settings)) {
    await chrome.runtime.openOptionsPage();
    return;
  }
  try {
    await startSelection();
  } catch {
    // Shortcut cannot display inline UI on restricted browser pages (e.g. chrome://).
  }
}

async function handleQuickSwitch(mode: ProviderMode, slot: number): Promise<void> {
  const next = await switchProviderMode(mode);
  const ready = isConfigured(next);
  const label = PROVIDER_LABELS[mode];

  if (chrome.action?.setBadgeText) {
    try {
      await chrome.action.setBadgeBackgroundColor({ color: ready ? "#0071e3" : "#d93025" });
      await chrome.action.setBadgeText({ text: String(slot) });
      if (badgeTimer) clearTimeout(badgeTimer);
      badgeTimer = setTimeout(() => {
        void chrome.action.setBadgeText({ text: "" });
      }, 2200);
    } catch {
      // Ignore badge failures in restricted contexts
    }
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (
      !tab?.id ||
      !tab.url ||
      /^(chrome|edge|about|chrome-extension|edge-extension|view-source):/i.test(tab.url) ||
      /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i.test(tab.url)
    ) {
      return;
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "PING" });
    } catch {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    }
    await chrome.tabs.sendMessage(tab.id, {
      type: "TOAST",
      title: `#${slot} ${label}`,
      subtitle: ready ? next.model : "Chưa nhập API key — mở Cài đặt để thêm",
      warn: !ready,
    });
  } catch {
    // Ignore toast injection failures on protected tabs
  }
}

async function startSelection(): Promise<void> {
  const settings = await getSettings();
  if (!isConfigured(settings)) {
    throw new Error("Chưa cấu hình API key. Hãy mở Cài đặt để thiết lập.");
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (
    !tab?.id ||
    !tab.url ||
    /^(chrome|edge|about|chrome-extension|edge-extension|view-source):/i.test(tab.url) ||
    /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i.test(tab.url)
  ) {
    throw new Error("Trang này không cho phép tiện ích chạy.");
  }

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "PING" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  }
  await chrome.tabs.sendMessage(tab.id, { type: "SELECT" });
}

function buildHeaders(apiKey: string, extraHeadersRaw: string, json = false): Record<string, string> {
  const extra = parseExtraHeaders(extraHeadersRaw);
  const headers: Record<string, string> = { ...extra };
  if (json) {
    headers["Content-Type"] = "application/json";
  }
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return headers;
}

async function solveQuestion(image?: string): Promise<SolveResult> {
  if (!image || !image.startsWith("data:image/")) {
    throw new Error("Không có dữ liệu ảnh hợp lệ để phân tích.");
  }

  const settings = await getSettings();
  const { baseUrl, apiKey, wireApi, model, extraHeaders, language } = settings;

  if (!validBaseUrl(baseUrl)) {
    throw new Error("Base URL không hợp lệ. Hãy kiểm tra lại trong Cài đặt.");
  }
  if (!isConfigured(settings)) {
    throw new Error("Chưa nhập API key cho máy chủ từ xa. Hãy mở Cài đặt để thêm key.");
  }

  const langLabel = language === "en" ? "English" : "Tiếng Việt";
  const systemPrompt =
    "Bạn giải câu hỏi từ ảnh chính xác và ngắn gọn. Xác định rõ câu hỏi, kể cả công thức " +
    "và các lựa chọn trắc nghiệm. Trả lời đúng ngôn ngữ được yêu cầu. Nếu ảnh mờ hoặc thiếu " +
    "dữ kiện, hãy nói rõ trong answer/explanation và giảm confidence. Không bịa nội dung ngoài ảnh. " +
    "Chỉ trả về JSON hợp lệ gồm: answer (đáp án ngắn gọn), explanation (giải thích ngắn gọn), confidence (số từ 0 đến 1).";

  const userPrompt =
    `Giải chính xác câu hỏi trong ảnh này. Trả lời bằng ${langLabel}. ` +
    `Trả về JSON với 3 trường: answer, explanation, confidence.`;

  const headers = buildHeaders(apiKey, extraHeaders, true);
  const timeoutMs = isLocalBaseUrl(baseUrl) ? 120_000 : 90_000;

  const rawText =
    wireApi === "responses"
      ? await solveViaResponses(baseUrl, headers, model, systemPrompt, userPrompt, image, timeoutMs)
      : await solveViaChatCompletions(
          baseUrl,
          headers,
          model,
          systemPrompt,
          userPrompt,
          image,
          timeoutMs
        );

  const parsed = parseSolveJson(rawText);
  return {
    answer: parsed.answer,
    explanation: parsed.explanation,
    confidence: parsed.confidence,
    provider: isLocalBaseUrl(baseUrl) ? "local" : "openai",
    model,
  };
}

async function solveViaResponses(
  baseUrl: string,
  headers: Record<string, string>,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  image: string,
  timeoutMs: number,
  useStructuredFormat = true
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const requestBody: Record<string, unknown> = {
    model,
    instructions: systemPrompt,
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: userPrompt },
          { type: "input_image", image_url: image, detail: "high" },
        ],
      },
    ],
    max_output_tokens: 4096,
  };
  if (useStructuredFormat) {
    requestBody.text = RESPONSES_SOLVE_FORMAT;
  }

  try {
    const response = await fetch(`${baseUrl}/responses`, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => ({}))) as OpenAIResponsesResponse;

    if (!response.ok) {
      const errorMsg = body.error?.message || body.message || "";
      if (
        response.status === 400 &&
        useStructuredFormat &&
        /json_schema|text\.format|format/i.test(errorMsg)
      ) {
        return await solveViaResponses(
          baseUrl,
          headers,
          model,
          systemPrompt,
          userPrompt,
          image,
          timeoutMs,
          false
        );
      }
      throw new Error(formatApiError(response.status, body, model, baseUrl));
    }

    const { text, refusal } = extractResponsesOutput(body);
    if (refusal) {
      throw new Error(`API từ chối yêu cầu: ${refusal}`);
    }
    if (!text) {
      if (body.status === "incomplete" && body.incomplete_details?.reason === "max_output_tokens") {
        throw new Error("Model vượt quá giới hạn token suy luận trước khi trả lời. Hãy thử lại hoặc chọn ảnh rõ hơn.");
      }
      throw new Error("API không trả về nội dung lời giải.");
    }
    return text;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(formatNetworkError(baseUrl));
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function solveViaChatCompletions(
  baseUrl: string,
  headers: Record<string, string>,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  image: string,
  timeoutMs: number,
  options: { formatMode: "schema" | "json_object" | "none"; tokenField: "max_completion_tokens" | "max_tokens" } = {
    formatMode: "schema",
    tokenField: "max_completion_tokens",
  }
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const messages = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        { type: "text", text: userPrompt },
        { type: "image_url", image_url: { url: image, detail: "high" } },
      ],
    },
  ];

  const payload: Record<string, unknown> = {
    model,
    messages,
    [options.tokenField]: 8192,
  };
  if (options.formatMode === "schema") {
    payload.response_format = CHAT_SOLVE_FORMAT;
  } else if (options.formatMode === "json_object") {
    payload.response_format = { type: "json_object" };
  }

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => ({}))) as OpenAIChatResponse;

    if (!response.ok) {
      const errorMsg = body.error?.message || body.message || "";
      if (response.status === 400) {
        if (options.tokenField === "max_completion_tokens" && /max_completion_tokens/i.test(errorMsg)) {
          return await solveViaChatCompletions(baseUrl, headers, model, systemPrompt, userPrompt, image, timeoutMs, {
            ...options,
            tokenField: "max_tokens",
          });
        }
        if (options.formatMode === "schema" && /json_schema|response_format/i.test(errorMsg)) {
          return await solveViaChatCompletions(baseUrl, headers, model, systemPrompt, userPrompt, image, timeoutMs, {
            ...options,
            formatMode: "json_object",
          });
        }
        if (options.formatMode === "json_object" && /response_format|json_object/i.test(errorMsg)) {
          return await solveViaChatCompletions(baseUrl, headers, model, systemPrompt, userPrompt, image, timeoutMs, {
            ...options,
            formatMode: "none",
          });
        }
      }
      throw new Error(formatApiError(response.status, body, model, baseUrl));
    }

    const choice = body.choices?.[0];
    const message = choice?.message;
    if (message?.refusal) {
      throw new Error(`API từ chối yêu cầu: ${message.refusal}`);
    }

    const rawText = extractChatMessageText(message?.content);
    if (!rawText) {
      if (choice?.finish_reason === "length") {
        throw new Error("Model vượt quá giới hạn token suy luận trước khi trả lời. Hãy thử lại hoặc chọn ảnh rõ hơn.");
      }
      throw new Error("API không trả về nội dung lời giải.");
    }
    return rawText;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(formatNetworkError(baseUrl));
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function testConnection(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  extraHeaders: string;
}): Promise<string> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const apiKey = params.apiKey.trim();
  const model = params.model.trim() || defaults.model;
  const local = isLocalBaseUrl(baseUrl);

  if (!validBaseUrl(baseUrl)) {
    throw new Error("Base URL phải là địa chỉ HTTPS hợp lệ hoặc HTTP localhost.");
  }
  if (!local && !apiKey) {
    throw new Error("Vui lòng nhập API key trước khi kiểm tra.");
  }

  const headers = buildHeaders(apiKey, params.extraHeaders, false);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(`${baseUrl}/models`, {
      method: "GET",
      headers,
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => ({}))) as OpenAIModelsListResponse;

    if (response.ok) {
      const models = Array.isArray(body.data) ? body.data : [];
      if (models.length === 0) {
        return `Kết nối ${safeHost(baseUrl)} thành công · Sẵn sàng.`;
      }
      const found = models.some(
        (item) =>
          item?.id === model ||
          item?.id === `models/${model}` ||
          item?.id === `${model}:latest`
      );
      if (found) {
        return `Kết nối ${safeHost(baseUrl)} thành công · Model "${model}" sẵn sàng.`;
      }
      if (local) {
        const available = models
          .map((item) => item?.id)
          .filter((id): id is string => Boolean(id))
          .slice(0, 4)
          .join(", ");
        const hint = available ? ` Model hiện có: ${available}.` : "";
        return `Đã kết nối ${safeHost(baseUrl)} nhưng chưa thấy "${model}".${hint}`;
      }
      return `API key hợp lệ trên ${safeHost(baseUrl)} (không thấy "${model}" trong /models, bạn vẫn có thể thử gọi trực tiếp).`;
    }

    if (response.status === 404 || response.status === 405) {
      const singleResp = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });
      const singleBody = (await singleResp.json().catch(() => ({}))) as OpenAIErrorBody;
      if (singleResp.ok) {
        return `Kết nối ${safeHost(baseUrl)} thành công · Model "${model}" sẵn sàng.`;
      }
      throw new Error(formatApiError(singleResp.status, singleBody, model, baseUrl));
    }

    throw new Error(formatApiError(response.status, body, model, baseUrl));
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(formatNetworkError(baseUrl));
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function extractResponsesOutput(body: OpenAIResponsesResponse): { text: string; refusal: string } {
  if (typeof body.output_text === "string" && body.output_text.trim()) {
    return { text: body.output_text.trim(), refusal: "" };
  }
  const texts: string[] = [];
  let refusal = "";
  if (Array.isArray(body.output)) {
    for (const item of body.output) {
      if (!Array.isArray(item.content)) continue;
      for (const part of item.content) {
        if (part.type === "refusal" && typeof part.refusal === "string" && part.refusal.trim()) {
          refusal = part.refusal.trim();
        } else if (typeof part.text === "string" && part.text) {
          texts.push(part.text);
        }
      }
    }
  }
  return { text: texts.join("").trim(), refusal };
}

function extractChatMessageText(
  content: string | Array<{ type?: string; text?: string }> | null | undefined
): string {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  return "";
}

function parseSolveJson(raw: string): { answer: string; explanation: string; confidence: number } {
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const answer = typeof parsed.answer === "string" ? parsed.answer.trim() : "";
    const explanation = typeof parsed.explanation === "string" ? parsed.explanation.trim() : "";
    const rawConfidence = typeof parsed.confidence === "number" ? parsed.confidence : Number(parsed.confidence);
    const confidence = Number.isFinite(rawConfidence)
      ? Math.max(0, Math.min(1, rawConfidence))
      : 0.7;

    if (!answer) {
      throw new Error("Missing answer");
    }
    return {
      answer,
      explanation: explanation || answer,
      confidence,
    };
  } catch {
    return {
      answer: cleaned.slice(0, 4000),
      explanation: cleaned.slice(0, 12000),
      confidence: 0.5,
    };
  }
}

function safeHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

function formatNetworkError(baseUrl: string): string {
  const host = safeHost(baseUrl);
  if (isLocalBaseUrl(baseUrl)) {
    return `Không kết nối được máy chủ local (${host}). Hãy đảm bảo Ollama hoặc LM Studio đang chạy.`;
  }
  return `Không thể kết nối tới ${host}. Hãy kiểm tra Base URL hoặc kết nối mạng.`;
}

function formatApiError(status: number, body: OpenAIErrorBody, model: string, baseUrl: string): string {
  const code = body.error?.code || "";
  const message = body.error?.message || body.message || "";
  const host = safeHost(baseUrl);
  const local = isLocalBaseUrl(baseUrl);

  if (status === 401) {
    return `API key bị từ chối bởi ${host} (401). Hãy kiểm tra lại API key và Base URL trong Cài đặt.`;
  }
  if (status === 429) {
    if (code === "insufficient_quota" || /quota|billing|balance/i.test(message)) {
      return `Tài khoản trên ${host} đã hết hạn mức/số dư (insufficient_quota).`;
    }
    return `Máy chủ ${host} đang giới hạn tốc độ yêu cầu (429). Hãy thử lại sau vài giây.`;
  }
  if (status === 404) {
    if (local) {
      return `Không tìm thấy model "${model}" trên ${host} (404). Nếu dùng Ollama, hãy chạy: ollama pull ${model}`;
    }
    return `Endpoint hoặc model "${model}" không tồn tại trên ${host} (404). Hãy kiểm tra Base URL và Kiểu API.`;
  }
  if (status === 403) {
    if (local) {
      return `Máy chủ local (${host}) từ chối truy cập (403 CORS). Nếu dùng Ollama, đặt OLLAMA_ORIGINS=* rồi khởi động lại Ollama.`;
    }
    return message ? `Từ chối quyền truy cập (${host}): ${message}` : `API key không có quyền truy cập model này trên ${host}.`;
  }
  if (status >= 500) {
    return `Máy chủ ${host} đang gặp sự cố tạm thời (${status}). Hãy thử lại sau.`;
  }
  return message ? `Lỗi API (${status}): ${message}` : `Máy chủ ${host} trả về lỗi ${status}.`;
}

function readable(error: unknown): string {
  if (error instanceof DOMException && error.name === "AbortError") {
    return "API phản hồi quá thời gian. Hãy thử lại hoặc chọn model nhẹ hơn.";
  }
  return error instanceof Error ? error.message : "Đã xảy ra lỗi không xác định.";
}
