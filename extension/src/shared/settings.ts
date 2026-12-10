export type WireApi = "responses" | "chat_completions";
export type ProviderMode = "ollama" | "lmstudio" | "google" | "groq" | "openai" | "custom";

export interface ProviderProfile {
  baseUrl: string;
  apiKey: string;
  wireApi: WireApi;
  model: string;
  extraHeaders: string;
}

export interface Settings extends ProviderProfile {
  providerMode: ProviderMode;
  language: string;
  profiles: Record<ProviderMode, ProviderProfile>;
}

export interface ProviderPreset {
  id: Exclude<ProviderMode, "custom">;
  label: string;
  shortLabel: string;
  baseUrl: string;
  wireApi: WireApi;
  model: string;
}

export const PROVIDER_ORDER: readonly ProviderMode[] = [
  "ollama",
  "google",
  "groq",
  "openai",
  "lmstudio",
  "custom",
] as const;

export const SHORTCUT_SLOTS: readonly {
  slot: number;
  command: string;
  mode: ProviderMode;
  label: string;
}[] = [
  { slot: 1, command: "switch-provider-1", mode: "ollama", label: "Ollama" },
  { slot: 2, command: "switch-provider-2", mode: "google", label: "Google" },
  { slot: 3, command: "switch-provider-3", mode: "groq", label: "Groq" },
  { slot: 4, command: "switch-provider-4", mode: "openai", label: "OpenAI" },
  { slot: 5, command: "switch-provider-5", mode: "lmstudio", label: "LM Studio" },
] as const;

export const PROVIDER_LABELS: Record<ProviderMode, string> = {
  ollama: "Ollama",
  google: "Google",
  groq: "Groq",
  openai: "OpenAI",
  lmstudio: "LM Studio",
  custom: "Tùy chỉnh",
};

export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  {
    id: "ollama",
    label: "Ollama Local",
    shortLabel: "Ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
    wireApi: "chat_completions",
    model: "qwen3.5:9b",
  },
  {
    id: "lmstudio",
    label: "LM Studio",
    shortLabel: "LM Studio",
    baseUrl: "http://127.0.0.1:1234/v1",
    wireApi: "chat_completions",
    model: "qwen3.5:9b",
  },
  {
    id: "google",
    label: "Google",
    shortLabel: "Google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    wireApi: "chat_completions",
    model: "gemini-4-hydrogen",
  },
  {
    id: "groq",
    label: "Groq",
    shortLabel: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    wireApi: "chat_completions",
    model: "qwen/qwen3.8-27b",
  },
  {
    id: "openai",
    label: "OpenAI API",
    shortLabel: "OpenAI",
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

export function getPresetModelsForMode(mode: ProviderMode): readonly { id: string; label: string }[] {
  if (mode === "ollama" || mode === "lmstudio") return LOCAL_PRESET_MODELS;
  if (mode === "google") return GOOGLE_PRESET_MODELS;
  if (mode === "groq") return GROQ_PRESET_MODELS;
  if (mode === "openai") return CLOUD_PRESET_MODELS;
  return [
    ...GOOGLE_PRESET_MODELS,
    ...CLOUD_PRESET_MODELS,
    ...GROQ_PRESET_MODELS,
    ...LOCAL_PRESET_MODELS,
  ];
}

export function createDefaultProfiles(): Record<ProviderMode, ProviderProfile> {
  return {
    ollama: {
      baseUrl: "http://127.0.0.1:11434/v1",
      apiKey: "",
      wireApi: "chat_completions",
      model: "qwen3.5:9b",
      extraHeaders: "",
    },
    lmstudio: {
      baseUrl: "http://127.0.0.1:1234/v1",
      apiKey: "",
      wireApi: "chat_completions",
      model: "qwen3.5:9b",
      extraHeaders: "",
    },
    google: {
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: "",
      wireApi: "chat_completions",
      model: "gemini-4-hydrogen",
      extraHeaders: "",
    },
    groq: {
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey: "",
      wireApi: "chat_completions",
      model: "qwen/qwen3.8-27b",
      extraHeaders: "",
    },
    openai: {
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      wireApi: "responses",
      model: "gpt-6.2-sol",
      extraHeaders: "",
    },
    custom: {
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      wireApi: "chat_completions",
      model: "gpt-6.2-sol",
      extraHeaders: "",
    },
  };
}

export const defaults: Omit<Settings, "profiles"> = {
  providerMode: "ollama",
  baseUrl: "http://127.0.0.1:11434/v1",
  apiKey: "",
  wireApi: "chat_completions",
  model: "qwen3.5:9b",
  extraHeaders: "",
  language: "vi",
};

export function isProviderMode(value: unknown): value is ProviderMode {
  return (
    value === "ollama" ||
    value === "lmstudio" ||
    value === "google" ||
    value === "groq" ||
    value === "openai" ||
    value === "custom"
  );
}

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

export function isProfileConfigured(mode: ProviderMode, profile: Pick<ProviderProfile, "baseUrl" | "apiKey">): boolean {
  if (!validBaseUrl(profile.baseUrl)) return false;
  if (mode === "ollama" || mode === "lmstudio") return true;
  return isLocalBaseUrl(profile.baseUrl) || Boolean(profile.apiKey.trim());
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

function sanitizeProfile(raw: unknown, fallback: ProviderProfile): ProviderProfile {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    baseUrl:
      typeof obj.baseUrl === "string" && obj.baseUrl.trim()
        ? normalizeBaseUrl(obj.baseUrl)
        : fallback.baseUrl,
    apiKey: typeof obj.apiKey === "string" ? obj.apiKey.trim() : fallback.apiKey,
    wireApi:
      obj.wireApi === "responses" || obj.wireApi === "chat_completions"
        ? obj.wireApi
        : fallback.wireApi,
    model: typeof obj.model === "string" && obj.model.trim() ? obj.model.trim() : fallback.model,
    extraHeaders:
      typeof obj.extraHeaders === "string" ? obj.extraHeaders.trim() : fallback.extraHeaders,
  };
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
    "profiles",
  ]);

  const defaultProfiles = createDefaultProfiles();
  const savedProfiles =
    saved.profiles && typeof saved.profiles === "object"
      ? (saved.profiles as Record<string, unknown>)
      : null;

  const profiles: Record<ProviderMode, ProviderProfile> = {
    ollama: sanitizeProfile(savedProfiles?.ollama, defaultProfiles.ollama),
    lmstudio: sanitizeProfile(savedProfiles?.lmstudio, defaultProfiles.lmstudio),
    google: sanitizeProfile(savedProfiles?.google, defaultProfiles.google),
    groq: sanitizeProfile(savedProfiles?.groq, defaultProfiles.groq),
    openai: sanitizeProfile(savedProfiles?.openai, defaultProfiles.openai),
    custom: sanitizeProfile(savedProfiles?.custom, defaultProfiles.custom),
  };

  const legacyBaseUrl =
    typeof saved.baseUrl === "string" && saved.baseUrl.trim()
      ? normalizeBaseUrl(saved.baseUrl)
      : defaults.baseUrl;

  const providerMode: ProviderMode = isProviderMode(saved.providerMode)
    ? saved.providerMode
    : inferProviderMode(legacyBaseUrl);

  // Migrate legacy flat fields into the active profile if profiles weren't saved yet.
  if (!savedProfiles) {
    profiles[providerMode] = sanitizeProfile(
      {
        baseUrl: saved.baseUrl,
        apiKey: saved.apiKey,
        wireApi: saved.wireApi,
        model: saved.model,
        extraHeaders: saved.extraHeaders,
      },
      profiles[providerMode]
    );
  }

  const active = profiles[providerMode];
  const language =
    typeof saved.language === "string" && saved.language.trim()
      ? saved.language.trim()
      : defaults.language;

  return {
    providerMode,
    ...active,
    language,
    profiles,
  };
}

export async function saveSettings(
  partial: Partial<Omit<Settings, "profiles">> & {
    profiles?: Partial<Record<ProviderMode, Partial<ProviderProfile>>>;
  }
): Promise<Settings> {
  const current = await getSettings();
  const profiles: Record<ProviderMode, ProviderProfile> = {
    ollama: { ...current.profiles.ollama },
    lmstudio: { ...current.profiles.lmstudio },
    google: { ...current.profiles.google },
    groq: { ...current.profiles.groq },
    openai: { ...current.profiles.openai },
    custom: { ...current.profiles.custom },
  };

  if (partial.profiles) {
    for (const mode of PROVIDER_ORDER) {
      const override = partial.profiles[mode];
      if (override) {
        profiles[mode] = sanitizeProfile({ ...profiles[mode], ...override }, profiles[mode]);
      }
    }
  }

  const targetMode: ProviderMode = isProviderMode(partial.providerMode)
    ? partial.providerMode
    : partial.baseUrl !== undefined
      ? inferProviderMode(partial.baseUrl)
      : current.providerMode;

  const hasDirectProfileFields =
    partial.baseUrl !== undefined ||
    partial.apiKey !== undefined ||
    partial.wireApi !== undefined ||
    partial.model !== undefined ||
    partial.extraHeaders !== undefined;

  if (hasDirectProfileFields) {
    const base = profiles[targetMode];
    profiles[targetMode] = {
      baseUrl: partial.baseUrl !== undefined ? normalizeBaseUrl(partial.baseUrl) : base.baseUrl,
      apiKey: partial.apiKey !== undefined ? partial.apiKey.trim() : base.apiKey,
      wireApi:
        partial.wireApi === "chat_completions" || partial.wireApi === "responses"
          ? partial.wireApi
          : base.wireApi,
      model: partial.model !== undefined && partial.model.trim() ? partial.model.trim() : base.model,
      extraHeaders:
        partial.extraHeaders !== undefined ? partial.extraHeaders.trim() : base.extraHeaders,
    };
  }

  const active = profiles[targetMode];
  const language =
    partial.language !== undefined && partial.language.trim()
      ? partial.language.trim()
      : current.language;

  const next: Settings = {
    providerMode: targetMode,
    ...active,
    language,
    profiles,
  };

  await chrome.storage.local.set(next);
  return next;
}

export async function switchProviderMode(mode: ProviderMode): Promise<Settings> {
  return await saveSettings({ providerMode: mode });
}

export async function getAllCommandShortcuts(): Promise<Record<string, string>> {
  if (!chrome.commands?.getAll) return {};
  try {
    const commands = await chrome.commands.getAll();
    const map: Record<string, string> = {};
    for (const item of commands) {
      if (item.name) map[item.name] = item.shortcut?.trim() || "";
    }
    return map;
  } catch {
    return {};
  }
}

export async function getActiveShortcut(commandName = "start-selection"): Promise<string> {
  const map = await getAllCommandShortcuts();
  return map[commandName] || "";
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
