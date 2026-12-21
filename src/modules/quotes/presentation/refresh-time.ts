import { createTranslator } from "@/lib/i18n/messages";
import { intlLocale, type AppLocale } from "@/lib/i18n/locale";

/** Show relative update age within an hour and absolute browser-local time for older updates. */
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export type RefreshTimeLabel = { long: string; short: string; absolute: string };


export function formatRefreshDateTime(iso: string, locale: AppLocale = "en") {
  const fullFormat = new Intl.DateTimeFormat(intlLocale(locale), {dateStyle: "short", timeStyle: "short"});
  return fullFormat.format(new Date(iso)).replace(", ", locale === "pt-BR" ? " às " : " at ");
}


export function describeRefreshTime(iso: string, now: number, locale: AppLocale = "en"): RefreshTimeLabel {
  const tr = createTranslator(locale);
  const timeFormat = new Intl.DateTimeFormat(intlLocale(locale), {hour: "2-digit", minute: "2-digit"});
  const dayFormat = new Intl.DateTimeFormat(intlLocale(locale), {day: "2-digit", month: "2-digit"});
  const date = new Date(iso);
  const elapsed = now - date.getTime();
  const absolute = formatRefreshDateTime(iso, locale);

  if (elapsed < MINUTE) {
    return { long: tr("Updated just now"), short: tr("just now"), absolute };
  }

  if (elapsed < HOUR) {
    const minutes = Math.floor(elapsed / MINUTE);
    return { long: tr("Updated {0} min ago", {0: minutes}), short: `${minutes} min`, absolute };
  }

  const time = timeFormat.format(date);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return { long: tr("Updated at {0}", {0: time}), short: time, absolute };
  }

  if (date.toDateString() === yesterday.toDateString()) {
    return { long: tr("Updated yesterday at {0}", {0: time}), short: tr("yesterday"), absolute };
  }

  const day = dayFormat.format(date);
  return { long: tr("Updated on {0} at {1}", {0: day, 1: time}), short: day, absolute };
}

/** Compact elapsed age for the header, with a one-minute minimum. */
export function compactRefreshAge(iso: string, now: number): string {
  const minutes = Math.max(1, Math.floor((now - new Date(iso).getTime()) / MINUTE));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}
