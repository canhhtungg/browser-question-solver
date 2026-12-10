export interface Settings {
  apiKey: string;
  model: string;
  language: string;
}

export const PRESET_MODELS = [
  "gpt-6.2-sol",
  "gpt-6.2-astra",
  "gpt-6.1-sol",
  "gpt-6-astra",
] as const;

export const defaults: Settings = {
  apiKey: "",
  model: "gpt-6.2-sol",
  language: "vi",
};

export async function getSettings(): Promise<Settings> {
  const saved = await chrome.storage.local.get({ ...defaults });
  const apiKey = typeof saved.apiKey === "string" ? saved.apiKey.trim() : "";
  const model = typeof saved.model === "string" && saved.model.trim() ? saved.model.trim() : defaults.model;
  const language = typeof saved.language === "string" && saved.language.trim() ? saved.language.trim() : defaults.language;
  return { apiKey, model, language };
}

export async function saveSettings(partial: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next: Settings = {
    apiKey: partial.apiKey !== undefined ? partial.apiKey.trim() : current.apiKey,
    model: partial.model !== undefined && partial.model.trim() ? partial.model.trim() : current.model,
    language: partial.language !== undefined && partial.language.trim() ? partial.language.trim() : current.language,
  };
  await chrome.storage.local.set(next);
  return next;
}

export function isPresetModel(model: string): boolean {
  return (PRESET_MODELS as readonly string[]).includes(model);
}
