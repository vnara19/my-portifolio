/** Shared daily chart tooltip date, independent of the browser time zone. */
export function formatChartDay(day: string, locale = "en-GB") {
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(day));
}
