import { defaults, getSettings } from "../shared/settings";

interface RuntimeMessage {
  type: string;
  image?: string;
  apiKey?: string;
  model?: string;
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

const OPENAI_API_BASE = "https://api.openai.com/v1";

const SOLVE_SCHEMA = {
  type: "json_schema",
  json_schema: {
    name: "solve_result",
    strict: true,
    schema: {
      type: "object",
      properties: {
        answer: { type: "string" },
        explanation: { type: "string" },
        confidence: { type: "number" },
      },
      required: ["answer", "explanation", "confidence"],
      additionalProperties: false,
    },
  },
} as const;

chrome.commands.onCommand.addListener((command) => {
  if (command === "start-selection") {
    void handleShortcutSelection();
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
    solveWithOpenAI(message.image).then(
      (data) => respond({ ok: true, data }),
      (error) => respond({ ok: false, error: readable(error) })
    );
    return true;
  }

  if (message.type === "TEST_KEY") {
    testOpenAIKey(message.apiKey || "", message.model || "").then(
      (detail) => respond({ ok: true, detail }),
      (error) => respond({ ok: false, error: readable(error) })
    );
    return true;
  }

  return undefined;
});

async function handleShortcutSelection(): Promise<void> {
  const settings = await getSettings();
  if (!settings.apiKey) {
    await chrome.runtime.openOptionsPage();
    return;
  }
  try {
    await startSelection();
  } catch {
    // Shortcut cannot display inline UI on restricted browser pages (e.g. chrome://).
  }
}

async function startSelection(): Promise<void> {
  const settings = await getSettings();
  if (!settings.apiKey) {
    throw new Error("Chưa nhập OpenAI API key. Hãy mở Cài đặt để thêm key.");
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

async function solveWithOpenAI(image?: string): Promise<SolveResult> {
  if (!image || !image.startsWith("data:image/")) {
    throw new Error("Không có dữ liệu ảnh hợp lệ để phân tích.");
  }

  const { apiKey, model, language } = await getSettings();
  if (!apiKey) {
    throw new Error("Chưa nhập OpenAI API key. Hãy mở Cài đặt để thêm key.");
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

  const payload = await callChatCompletions(apiKey, model, messages, SOLVE_SCHEMA);
  const choice = payload.choices?.[0];
  const message = choice?.message;

  if (message?.refusal) {
    throw new Error(`OpenAI từ chối yêu cầu: ${message.refusal}`);
  }

  const rawText = extractMessageText(message?.content);
  if (!rawText) {
    if (choice?.finish_reason === "length") {
      throw new Error("Model vượt quá giới hạn token suy luận trước khi trả lời. Hãy thử lại hoặc chọn ảnh rõ hơn.");
    }
    throw new Error("OpenAI không trả về nội dung lời giải.");
  }

  const parsed = parseSolveJson(rawText);
  return {
    answer: parsed.answer,
    explanation: parsed.explanation,
    confidence: parsed.confidence,
    provider: "openai",
    model,
  };
}

async function callChatCompletions(
  apiKey: string,
  model: string,
  messages: unknown[],
  responseFormat: unknown
): Promise<OpenAIChatResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(`${OPENAI_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        response_format: responseFormat,
        max_completion_tokens: 4096,
      }),
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => ({}))) as OpenAIChatResponse;

    if (!response.ok) {
      const errorMsg = body.error?.message || "";
      // Fallback to json_object if a custom/older model does not support strict json_schema.
      if (
        response.status === 400 &&
        responseFormat === SOLVE_SCHEMA &&
        /json_schema|response_format/i.test(errorMsg)
      ) {
        return await callChatCompletions(apiKey, model, messages, { type: "json_object" });
      }
      throw new Error(formatOpenAIError(response.status, body, model));
    }

    return body;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Không thể kết nối tới api.openai.com. Hãy kiểm tra kết nối mạng.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function testOpenAIKey(rawKey: string, rawModel: string): Promise<string> {
  const apiKey = rawKey.trim();
  const model = rawModel.trim() || defaults.model;

  if (!apiKey) {
    throw new Error("Vui lòng nhập OpenAI API key trước khi kiểm tra.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(`${OPENAI_API_BASE}/models/${encodeURIComponent(model)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => ({}))) as OpenAIErrorBody;

    if (response.ok) {
      return `API key hợp lệ · Model "${model}" sẵn sàng.`;
    }

    if (response.status === 404) {
      const listResp = await fetch(`${OPENAI_API_BASE}/models`, {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
      });
      if (listResp.ok) {
        throw new Error(`API key hợp lệ nhưng model "${model}" không khả dụng trên tài khoản này.`);
      }
    }

    throw new Error(formatOpenAIError(response.status, body, model));
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Không thể kết nối tới api.openai.com. Hãy kiểm tra kết nối mạng.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function extractMessageText(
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
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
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
    // Graceful fallback if a custom model ignored JSON formatting
    return {
      answer: cleaned.slice(0, 4000),
      explanation: cleaned.slice(0, 12000),
      confidence: 0.5,
    };
  }
}

function formatOpenAIError(status: number, body: OpenAIErrorBody, model: string): string {
  const code = body.error?.code || "";
  const message = body.error?.message || "";

  if (status === 401) {
    return "OpenAI API key không hợp lệ hoặc đã bị thu hồi. Hãy kiểm tra lại trong Cài đặt.";
  }
  if (status === 429) {
    if (code === "insufficient_quota" || /quota|billing/i.test(message)) {
      return "Tài khoản OpenAI đã hết hạn mức (insufficient_quota). Hãy kiểm tra billing trên platform.openai.com.";
    }
    return "OpenAI đang giới hạn tốc độ yêu cầu (429). Hãy thử lại sau vài giây.";
  }
  if (status === 404) {
    return `Model "${model}" không tồn tại hoặc tài khoản chưa có quyền truy cập.`;
  }
  if (status === 403) {
    return message ? `OpenAI từ chối quyền truy cập: ${message}` : "API key không có quyền truy cập model này.";
  }
  if (status >= 500) {
    return "Máy chủ OpenAI đang gặp sự cố tạm thời. Hãy thử lại sau.";
  }
  return message ? `Lỗi OpenAI (${status}): ${message}` : `OpenAI trả về lỗi ${status}.`;
}

function readable(error: unknown): string {
  if (error instanceof DOMException && error.name === "AbortError") {
    return "OpenAI phản hồi quá thời gian. Hãy thử lại.";
  }
  return error instanceof Error ? error.message : "Đã xảy ra lỗi không xác định.";
}
