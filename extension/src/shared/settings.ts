export type WireApi = "responses" | "chat_completions";

export interface Settings {
  baseUrl: string;
  apiKey: string;
  wireApi: WireApi;
  model: string;
  extraHeaders: string;
  language: string;
}

export const PRESET_MODELS = [
  "gpt-6.2-sol",
  "gpt-6.2-astra",
  "gpt-6.1-sol",
  "gpt-6-astra",
] as const;

export const defaults: Settings = {
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  wireApi: "responses",
  model: "gpt-6.2-sol",
  extraHeaders: "",
  language: "vi",
};

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return defaults.baseUrl;
  return trimmed;
}

export function validBaseUrl(raw: string): boolean {
  try {
    const url = new URL(normalizeBaseUrl(raw));
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  } catch {
    return false;
  }
}

export function parseExtraHeaders(raw: string): Record<string, string> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("HTTP Headers bổ sung phải là JSON hợp lệ, ví dụ: {\"x-openai-actor-authorization\": \"local-image-extension\"}");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("HTTP Headers bổ sung phải là một JSON object dạng {\"Tên-Header\": \"Giá trị\"}.");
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
  const saved = await chrome.storage.local.get({ ...defaults });
  const baseUrl = typeof saved.baseUrl === "string" && saved.baseUrl.trim()
    ? normalizeBaseUrl(saved.baseUrl)
    : defaults.baseUrl;
  const apiKey = typeof saved.apiKey === "string" ? saved.apiKey.trim() : "";
  const wireApi: WireApi = saved.wireApi === "chat_completions" ? "chat_completions" : "responses";
  const model = typeof saved.model === "string" && saved.model.trim() ? saved.model.trim() : defaults.model;
  const extraHeaders = typeof saved.extraHeaders === "string" ? saved.extraHeaders.trim() : "";
  const language = typeof saved.language === "string" && saved.language.trim() ? saved.language.trim() : defaults.language;
  return { baseUrl, apiKey, wireApi, model, extraHeaders, language };
}

export async function saveSettings(partial: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next: Settings = {
    baseUrl: partial.baseUrl !== undefined ? normalizeBaseUrl(partial.baseUrl) : current.baseUrl,
    apiKey: partial.apiKey !== undefined ? partial.apiKey.trim() : current.apiKey,
    wireApi: partial.wireApi === "chat_completions" || partial.wireApi === "responses"
      ? partial.wireApi
      : current.wireApi,
    model: partial.model !== undefined && partial.model.trim() ? partial.model.trim() : current.model,
    extraHeaders: partial.extraHeaders !== undefined ? partial.extraHeaders.trim() : current.extraHeaders,
    language: partial.language !== undefined && partial.language.trim() ? partial.language.trim() : current.language,
  };
  await chrome.storage.local.set(next);
  return next;
}

export function isPresetModel(model: string): boolean {
  return (PRESET_MODELS as readonly string[]).includes(model);
}
