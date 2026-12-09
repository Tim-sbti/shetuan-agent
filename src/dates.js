'use strict';
// Date helpers that work on plain "YYYY-MM-DD" strings so results never shift with the server's timezone.

const DAY = 86400000;

function pad(n) { return String(n).padStart(2, '0'); }

function toUTC(s) {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUTC(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function addDays(s, n) { return fromUTC(toUTC(s) + n * DAY); }
function diffDays(a, b) { return Math.round((toUTC(a) - toUTC(b)) / DAY); } // a - b
function weekday(s) { return new Date(toUTC(s)).getUTCDay(); } // 0 = Sunday

/** Today's date in the given IANA timezone (default Malaysia). */
function today(tz = 'Asia/Kuala_Lumpur') {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return parts; // en-CA formats as YYYY-MM-DD
}

function makeDate(y, m, d) {
  const s = `${y}-${pad(m)}-${pad(d)}`;
  return isValidDate(s) ? s : null;
}

function timeToMin(t) {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}
function minToTime(min) {
  min = Math.max(0, Math.min(min, 23 * 60 + 59));
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

module.exports = { addDays, diffDays, weekday, today, isValidDate, makeDate, pad, timeToMin, minToTime, toUTC, fromUTC };
