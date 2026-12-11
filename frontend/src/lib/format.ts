const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Platform currency for every booking price, payment and refund (PAY-04); matches the backend. */
export const PLATFORM_CURRENCY = "EGP";

/** "1234.5" -> "1,234.50 EGP". All booking prices use the platform currency (PAY-04). */
export function money(amount: number, currency = PLATFORM_CURRENCY): string {
  return `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

/**
 * Formats a local wall-clock time "YYYY-MM-DDTHH:mm" as given by the backend for an airport
 * (GEN-06). No time-zone conversion happens here: the value is already local.
 */
export function localDateTime(value: string): string {
  const [date, time] = value.split("T");
  return `${shortDate(date)}, ${time}`;
}

/** "2027-01-20" -> "20 Jan 2027". */
export function shortDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Time of a UTC instant in an IANA time zone, e.g. an airport's (GEN-06). */
export function inZone(utc: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utc));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")}`;
}

/** 270 -> "4h 30m". */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

/** Today's date in the browser's/server's local calendar as YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
