export type WireApi = "responses" | "chat_completions";
export type ProviderMode = "ollama" | "lmstudio" | "google" | "groq" | "openai" | "custom";

export interface Settings {
  providerMode: ProviderMode;
  baseUrl: string;
  apiKey: string;
  wireApi: WireApi;
  model: string;
  extraHeaders: string;
  language: string;
}

export interface ProviderPreset {
  id: Exclude<ProviderMode, "custom">;
  label: string;
  baseUrl: string;
  wireApi: WireApi;
  model: string;
}

export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  {
    id: "ollama",
    label: "Ollama Local",
    baseUrl: "http://127.0.0.1:11434/v1",
    wireApi: "chat_completions",
    model: "qwen3.5:9b",
  },
  {
    id: "lmstudio",
    label: "LM Studio",
    baseUrl: "http://127.0.0.1:1234/v1",
    wireApi: "chat_completions",
    model: "qwen3.5:9b",
  },
  {
    id: "google",
    label: "Google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    wireApi: "chat_completions",
    model: "gemini-4-hydrogen",
  },
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    wireApi: "chat_completions",
    model: "qwen/qwen3.8-27b",
  },
  {
    id: "openai",
    label: "OpenAI API",
    baseUrl: "https://api.openai.com/v1",
    wireApi: "responses",
    model: "gpt-6.2-sol",
  },
] as const;

export const LOCAL_PRESET_MODELS = [
  { id: "qwen3.5:9b", label: "Qwen 3.5 9B — Khuyên dùng (Vision, ~6GB VRAM)" },
  { id: "qwen3.5:4b", label: "Qwen 3.5 4B — Nhẹ, nhanh cho máy cấu hình vừa" },
  { id: "qwen3-vl:8b", label: "Qwen3-VL 8B — Vision" },
  { id: "qwen3.8:27b", label: "Qwen 3.8 27B — Máy mạnh (≥ 24GB VRAM)" },
] as const;

export const GOOGLE_PRESET_MODELS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen — Khuyên dùng (có gói Free, đọc ảnh & suy luận tốt)" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite — Siêu nhanh, có gói Free" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon — Suy luận mạnh & nhanh (Paid)" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon — Suy luận sâu nhất (Paid)" },
] as const;

export const GROQ_PRESET_MODELS = [
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B — Vision + Thinking (Khuyên dùng)" },
] as const;

export const CLOUD_PRESET_MODELS = [
  { id: "gpt-6.2-sol", label: "GPT-6.2 Sol — Mới nhất, nhanh & tối ưu chi phí" },
  { id: "gpt-6.2-astra", label: "GPT-6.2 Astra — Suy luận mạnh nhất" },
  { id: "gpt-6.1-sol", label: "GPT-6.1 Sol" },
  { id: "gpt-6-astra", label: "GPT-6 Astra" },
] as const;

export const defaults: Settings = {
  providerMode: "ollama",
  baseUrl: "http://127.0.0.1:11434/v1",
  apiKey: "",
  wireApi: "chat_completions",
  model: "qwen3.5:9b",
  extraHeaders: "",
  language: "vi",
};

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return defaults.baseUrl;
  return trimmed;
}

export function inferProviderMode(baseUrl: string): ProviderMode {
  const normalized = normalizeBaseUrl(baseUrl);
  if (normalized === "http://127.0.0.1:11434/v1" || normalized === "http://localhost:11434/v1") {
    return "ollama";
  }
  if (normalized === "http://127.0.0.1:1234/v1" || normalized === "http://localhost:1234/v1") {
    return "lmstudio";
  }
  if (normalized === "https://generativelanguage.googleapis.com/v1beta/openai") {
    return "google";
  }
  if (normalized === "https://api.groq.com/openai/v1") {
    return "groq";
  }
  if (normalized === "https://api.openai.com/v1") {
    return "openai";
  }
  return "custom";
}

export function isLocalBaseUrl(raw: string): boolean {
  try {
    const url = new URL(normalizeBaseUrl(raw));
    const host = url.hostname.toLowerCase();
    return (
      url.protocol === "http:" &&
      (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host === "0.0.0.0")
    );
  } catch {
    return false;
  }
}

export function validBaseUrl(raw: string): boolean {
  try {
    const url = new URL(normalizeBaseUrl(raw));
    if (url.protocol === "https:") return true;
    return isLocalBaseUrl(raw);
  } catch {
    return false;
  }
}

export function isConfigured(
  settings: Pick<Settings, "baseUrl" | "apiKey"> & { providerMode?: ProviderMode }
): boolean {
  if (!validBaseUrl(settings.baseUrl)) return false;
  if (settings.providerMode === "ollama" || settings.providerMode === "lmstudio") return true;
  return isLocalBaseUrl(settings.baseUrl) || Boolean(settings.apiKey.trim());
}

export function parseExtraHeaders(raw: string): Record<string, string> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('HTTP Headers bổ sung phải là JSON hợp lệ, ví dụ: {"X-Custom-Header": "value"}');
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error('HTTP Headers bổ sung phải là JSON object dạng {"Tên-Header": "Giá trị"}.');
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    const k = key.trim();
    if (!k) continue;
    if (typeof value !== "string") {
      throw new Error(`Giá trị của header "${k}" phải là chuỗi.`);
    }
    result[k] = value;
  }
  return result;
}

export async function getSettings(): Promise<Settings> {
  const saved = await chrome.storage.local.get([
    "providerMode",
    "baseUrl",
    "apiKey",
    "wireApi",
    "model",
    "extraHeaders",
    "language",
  ]);
  const baseUrl =
    typeof saved.baseUrl === "string" && saved.baseUrl.trim()
      ? normalizeBaseUrl(saved.baseUrl)
      : defaults.baseUrl;
  const providerMode: ProviderMode =
    saved.providerMode === "ollama" ||
    saved.providerMode === "lmstudio" ||
    saved.providerMode === "google" ||
    saved.providerMode === "groq" ||
    saved.providerMode === "openai" ||
    saved.providerMode === "custom"
      ? saved.providerMode
      : inferProviderMode(baseUrl);
  const apiKey = typeof saved.apiKey === "string" ? saved.apiKey.trim() : "";
  const wireApi: WireApi = saved.wireApi === "responses" ? "responses" : "chat_completions";
  const model =
    typeof saved.model === "string" && saved.model.trim() ? saved.model.trim() : defaults.model;
  const extraHeaders = typeof saved.extraHeaders === "string" ? saved.extraHeaders.trim() : "";
  const language =
    typeof saved.language === "string" && saved.language.trim()
      ? saved.language.trim()
      : defaults.language;
  return { providerMode, baseUrl, apiKey, wireApi, model, extraHeaders, language };
}

export async function saveSettings(partial: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const baseUrl =
    partial.baseUrl !== undefined ? normalizeBaseUrl(partial.baseUrl) : current.baseUrl;
  const providerMode: ProviderMode =
    partial.providerMode ?? (partial.baseUrl !== undefined ? inferProviderMode(baseUrl) : current.providerMode);
  const next: Settings = {
    providerMode,
    baseUrl,
    apiKey: partial.apiKey !== undefined ? partial.apiKey.trim() : current.apiKey,
    wireApi:
      partial.wireApi === "chat_completions" || partial.wireApi === "responses"
        ? partial.wireApi
        : current.wireApi,
    model:
      partial.model !== undefined && partial.model.trim() ? partial.model.trim() : current.model,
    extraHeaders:
      partial.extraHeaders !== undefined ? partial.extraHeaders.trim() : current.extraHeaders,
    language:
      partial.language !== undefined && partial.language.trim()
        ? partial.language.trim()
        : current.language,
  };
  await chrome.storage.local.set(next);
  return next;
}

export async function getActiveShortcut(): Promise<string> {
  if (!chrome.commands?.getAll) return "";
  try {
    const commands = await chrome.commands.getAll();
    const cmd = commands.find((item) => item.name === "start-selection");
    return cmd?.shortcut?.trim() || "";
  } catch {
    return "";
  }
}

export function parseShortcutTokens(shortcut: string): string[] {
  const trimmed = shortcut.trim();
  if (!trimmed) return [];
  if (trimmed.includes("+")) {
    return trimmed
      .split("+")
      .map((part) => part.trim())
      .filter(Boolean);
  }
  // macOS chrome.commands often returns compact symbols like "⌘⇧S" or "⌃⇧S"
  const symbols = new Set(["⌘", "⇧", "⌥", "⌃"]);
  const tokens: string[] = [];
  let rest = "";
  for (const ch of Array.from(trimmed)) {
    if (symbols.has(ch)) {
      if (rest) {
        tokens.push(rest);
        rest = "";
      }
      tokens.push(ch);
    } else {
      rest += ch;
    }
  }
  if (rest) tokens.push(rest);
  return tokens;
}

export function getShortcutsPageUrl(): string {
  const isEdge = typeof navigator !== "undefined" && /\bEdg\//.test(navigator.userAgent);
  return isEdge ? "edge://extensions/shortcuts" : "chrome://extensions/shortcuts";
}

export async function openShortcutsPage(): Promise<void> {
  const url = getShortcutsPageUrl();
  if (chrome.tabs?.create) {
    await chrome.tabs.create({ url });
  }
}
