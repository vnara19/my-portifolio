/** Shared daily chart tooltip date, independent of the browser time zone. */
export function formatChartDay(day: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(day));
}
