export const APP_LOCALES = ["en", "pt-BR"] as const;
export type AppLocale = typeof APP_LOCALES[number];
export const DEFAULT_LOCALE: AppLocale = "en";
export function parseAppLocale(value: unknown): AppLocale { return value === "pt-BR" ? "pt-BR" : "en"; }
export function intlLocale(locale: AppLocale) { return locale === "pt-BR" ? "pt-BR" : "en-GB"; }
