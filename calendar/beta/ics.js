// אירוע שמגיע מאפליקציה או מאתר אחר: קובץ ‎.ics, או השדות של "הוספה ליומן" באנדרואיד.
const DAY = 86400000;

// שעה "לפי אזור זמן" (TZID) לזמן אמיתי
function inZone(y, m, d, h, mi, tz) {
  const want = Date.UTC(y, m - 1, d, h, mi);
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const wall = (t) => { const p = {}; for (const x of f.formatToParts(new Date(t))) p[x.type] = +x.value; return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
    const t = want - (wall(want) - want);
    return t - (wall(t) - want);
  } catch (e) { return new Date(y, m - 1, d, h, mi).getTime(); } // אזור זמן לא מוכר: שעה מקומית
}

function when(p) {
  if (!p) return null;
  const x = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d*(Z)?)?/.exec(p.value.trim());
  if (!x) return null;
  const [y, m, d, h, mi] = [1, 2, 3, 4, 5].map((i) => +x[i] || 0);
  if (!x[4]) return { t: Date.UTC(y, m - 1, d), allDay: true };
  if (x[6]) return { t: Date.UTC(y, m - 1, d, h, mi), allDay: false };
  const tz = /TZID="?([^;":]+)/i.exec(p.params);
  return { t: tz ? inZone(y, m, d, h, mi, tz[1]) : new Date(y, m - 1, d, h, mi).getTime(), allDay: false };
}

const length = (v) => {
  const x = /P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v || '');
  return x ? ((+x[1] || 0) * 7 + (+x[2] || 0)) * DAY + (+x[3] || 0) * 3600000 + (+x[4] || 0) * 60000 : 0;
};
const text = (p) => (p ? p.value.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c)).trim() : '');

export function parseIcs(src) {
  const lines = String(src || '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const f = {};
  let inside = false, sub = 0;
  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) { inside = true; continue; }
    if (!inside) continue;
    if (/^END:VEVENT/i.test(line)) break; // רק האירוע הראשון
    if (/^BEGIN:/i.test(line)) { sub++; continue; }
    if (/^END:/i.test(line)) { sub--; continue; }
    const x = /^([A-Za-z-]+)((?:;[^:"]*(?:"[^"]*")?)*):(.*)$/.exec(line);
    if (x && !sub) f[x[1].toUpperCase()] = { params: x[2], value: x[3] };
  }
  const s = when(f.DTSTART);
  if (!s) return null;
  const e = when(f.DTEND);
  const end = e ? e.t : s.t + (length(f.DURATION && f.DURATION.value) || (s.allDay ? DAY : 3600000));
  return { title: text(f.SUMMARY), location: text(f.LOCATION), notes: text(f.DESCRIPTION), rrule: f.RRULE ? f.RRULE.value.trim() : '', allDay: s.allDay, begin: s.t, end: Math.max(end, s.t + (s.allDay ? DAY : 0)) };
}

// קישור "הוספה ליומן Google": כל הפרטים נמצאים בכתובת
function googleLink(src) {
  const x = /https:\/\/(?:www\.)?(?:calendar\.google\.com|google\.com\/calendar)\/[^\s]*action=TEMPLATE[^\s]*/i.exec(src);
  if (!x) return null;
  let q;
  try { q = new URL(x[0]).searchParams; } catch (e) { return null; }
  const [a, b] = String(q.get('dates') || '').split('/');
  if (!a) return null;
  const tz = q.get('ctz') ? `;TZID=${q.get('ctz')}` : '';
  const s = when({ value: a, params: tz }), e = b && when({ value: b, params: tz });
  if (!s) return null;
  return { title: q.get('text') || '', location: q.get('location') || '', notes: q.get('details') || '', rrule: (q.get('recur') || '').replace(/^RRULE:/, ''), allDay: s.allDay, begin: s.t, end: e ? e.t : s.t + (s.allDay ? DAY : 3600000) };
}

// טקסט ששותף: השורה הראשונה היא השם, ואם כתובים בו תאריך (20.12 או 20/12/2026) ושעה (18:30) הם נקלטים
function fromText(text, subject, now) {
  const src = String(text || '').trim();
  const g = googleLink(src);
  if (g) return g;
  const first = String(subject || '').trim() || src.split(/\r?\n/).map((l) => l.replace(/https?:\/\/\S+/g, '').trim()).find(Boolean) || 'אירוע';
  const rest = src.replace(/https?:\/\/\S+/g, ' ');
  const dm = /(?<![\d.\/])(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{4}|\d\d))?(?![\d.\/])/.exec(rest);
  const tm = /(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/.exec(rest);
  const base = new Date(now);
  let y = base.getFullYear(), m = base.getMonth() + 1, d = base.getDate(), dated = false;
  if (dm && +dm[1] >= 1 && +dm[1] <= 31 && +dm[2] >= 1 && +dm[2] <= 12) {
    d = +dm[1]; m = +dm[2]; dated = true;
    if (dm[3]) y = dm[3].length === 2 ? 2000 + +dm[3] : +dm[3];
    else if (new Date(y, m - 1, d, 23, 59).getTime() < now) y++; // תאריך שעבר: הכוונה לשנה הבאה
  }
  const out = { title: first.slice(0, 80), location: '', notes: src, rrule: '' };
  if (dated && !tm) { const t = Date.UTC(y, m - 1, d); return { ...out, allDay: true, begin: t, end: t + DAY }; }
  const begin = tm ? new Date(y, m - 1, d, +tm[1], +tm[2]).getTime() : Math.ceil(now / 3600000) * 3600000;
  return { ...out, allDay: false, begin, end: begin + 3600000 };
}

// מה שהגיע מהטלפון → שדות לעורך האירוע. null אם אין מה לקרוא.
export function incomingEvent(d, now = Date.now()) {
  if (!d) return null;
  if (d.ics !== undefined) return parseIcs(d.ics);
  if (d.text !== undefined) return fromText(d.text, d.subject, now);
  const allDay = !!d.allDay;
  let begin = d.begin || Math.ceil(now / 3600000) * 3600000;
  let end = d.end || begin + (allDay ? DAY : 3600000);
  if (allDay) {
    // יש ששולחים חצות מקומית ויש חצות UTC: חצי יום קדימה נותן את התאריך הנכון בשני המקרים
    const date = (t) => Math.floor((t + DAY / 2) / DAY) * DAY;
    begin = date(begin); end = Math.max(date(end), begin + DAY);
  } else if (end <= begin) end = begin + 3600000;
  return { title: d.title || '', location: d.location || '', notes: d.notes || '', rrule: d.rrule || '', allDay, begin, end };
}
