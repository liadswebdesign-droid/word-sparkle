// Israel-local calendar days as 'YYYY-MM-DD' strings. Every "day" in the engine (mastery, reviews, the daily record)
// means a day in Asia/Jerusalem, whatever the device's own time zone is.
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The Israel-local date of an instant (ms since epoch or a Date). */
export function israelDate(t) {
  const ms = +t;
  if (!Number.isFinite(ms)) throw new TypeError(`israelDate: not a time: ${t}`);
  return fmt.format(new Date(ms));
}

function check(date) {
  if (typeof date !== 'string' || !DATE_RE.test(date)) throw new TypeError(`not a YYYY-MM-DD date: ${date}`);
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** date + n calendar days (calendar arithmetic, so DST changes cannot shift it). */
export function addDays(date, n) {
  return new Date(check(date) + n * 86400000).toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a, b) {
  return Math.round((check(b) - check(a)) / 86400000);
}

/** Every date from `from` to `to`, inclusive. Empty when to < from. */
export function dateRange(from, to) {
  const n = daysBetween(from, to);
  return Array.from({ length: Math.max(0, n + 1) }, (_, i) => addDays(from, i));
}
