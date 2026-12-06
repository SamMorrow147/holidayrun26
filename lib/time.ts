const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, opts: Intl.DateTimeFormatOptions) {
  const key = tz + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts });
    cache.set(key, f);
  }
  return f;
}

export const fmtTime = (ms: number, tz: string) =>
  fmt(tz, { hour: "numeric", minute: "2-digit" }).format(ms);

export function tzAbbr(ms: number, tz: string): string {
  const part = fmt(tz, { timeZoneName: "short" }).formatToParts(ms).find((p) => p.type === "timeZoneName");
  return part?.value ?? "";
}

export const fmtTimeTz = (ms: number, tz: string) => `${fmtTime(ms, tz)} ${tzAbbr(ms, tz)}`;

/** HH:MM (24h) in a zone, used to compare with opening hours */
export function hhmm(ms: number, tz: string): string {
  const parts = fmt(tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms);
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

export const ymd = (ms: number, tz: string) =>
  fmt(tz, { year: "numeric", month: "2-digit", day: "2-digit" }).format(ms).replace(/(\d+)\/(\d+)\/(\d+)/, "$3-$1-$2");

export function fmtDur(sec: number): string {
  const m = Math.round(sec / 60);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h === 0) return `${mm}m`;
  return mm ? `${h}h ${mm}m` : `${h}h`;
}

export function fmtDelta(min: number): string {
  const a = Math.abs(min);
  const txt = a >= 60 ? `${Math.floor(a / 60)}H ${a % 60}M` : `${a} MIN`;
  return txt;
}

export const to12h = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
};
