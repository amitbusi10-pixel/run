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

// ---------- צילום מסך או צילום של פרטים → אירוע ----------
// הקריאה נעשית בטלפון עצמו (Tesseract, קוד פתוח). רק קובצי המנוע יורדים מהאתר שלנו, והתמונה לא נשלחת לשום מקום.
const HE_MON = ['ינואר', 'פברואר', 'מרץ|מרס', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const EN_MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const HE_DOW = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const NOTHEB = '(?<![א-ת])', ENDHEB = '(?![א-ת])';

// כל התאריכים שכתובים בשורה: [{y, m, d, at, score}]
function datesIn(line, now) {
  const base = new Date(now), Y = base.getFullYear(), out = [];
  const ok = (y, m, d) => { const t = new Date(y, m - 1, d); return m >= 1 && m <= 12 && d >= 1 && t.getMonth() === m - 1; };
  const year = (y, m, d) => (y ? (+y < 100 ? 2000 + +y : +y) : new Date(Y, m - 1, d, 23, 59).getTime() < now - 864e5 ? Y + 1 : Y); // בלי שנה ותאריך שעבר: השנה הבאה
  const add = (y, m, d, at, score) => { m = +m; d = +d; const yy = year(y, m, d); if (ok(yy, m, d) && Math.abs(yy - Y) <= 5) out.push({ y: yy, m, d, at, score }); };
  const taken = []; const free = (i) => !taken.some(([a, b]) => i >= a && i < b);
  const scan = (re, fn) => { for (const x of line.matchAll(re)) if (free(x.index)) { fn(x); taken.push([x.index, x.index + x[0].length]); } };
  scan(/(?<!\d)(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/g, (x) => add(x[1], x[2], x[3], x.index, 5));
  scan(/(?<![\d.\/:-])(\d{1,2})\s?[.\/-]\s?(\d{1,2})\s?[.\/-]\s?(20\d\d|\d\d)(?![\d:])/g, (x) => add(x[3], x[2], x[1], x.index, 5));
  HE_MON.forEach((n, i) => scan(new RegExp(`(?<!\\d)(\\d{1,2})\\s*(?:ב|ל|-|־)?\\s*(?:${n})${ENDHEB}[,\\s]*(20\\d\\d)?`, 'g'), (x) => add(x[2], i + 1, x[1], x.index, 5)));
  EN_MON.forEach((n, i) => {
    scan(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${n}[a-z]*\\.?[,\\s]*(20\\d\\d)?`, 'gi'), (x) => add(x[2], i + 1, x[1], x.index, 5));
    scan(new RegExp(`\\b${n}[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:)[,\\s]*(20\\d\\d)?`, 'gi'), (x) => add(x[2], i + 1, x[1], x.index, 5));
  });
  scan(/(?<![\d.\/:,₪-])(\d{1,2})[.\/](\d{1,2})(?![\d.\/:%₪]|\s?(?:₪|ש["״']ח|ק["״']מ|%))/g, (x) => add('', x[2], x[1], x.index, 3));
  // מילים: היום, מחר, מחרתיים, "יום שלישי" (הקרוב)
  const rel = (n, at, score) => { const t = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n); out.push({ y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), at, score, word: true }); };
  let x;
  if ((x = new RegExp(`${NOTHEB}(?:ל|ש)?מחרתיים${ENDHEB}`).exec(line))) rel(2, x.index, 2); else if ((x = new RegExp(`${NOTHEB}(?:ל|ש|ו)?מחר${ENDHEB}`).exec(line))) rel(1, x.index, 2);
  else if ((x = new RegExp(`${NOTHEB}(?:היום|הערב)${ENDHEB}`).exec(line))) rel(0, x.index, 1);
  if ((x = new RegExp(`${NOTHEB}(?:ב?יום|ב|מיום|שביום)\\s*(${HE_DOW.join('|')})${ENDHEB}`).exec(line))) rel(((HE_DOW.indexOf(x[1]) - base.getDay() + 7) % 7) || 7, x.index, 1);
  return out;
}

// כל השעות שבשורה: [{h, mi, h2, mi2, at, score}]
function timesIn(line) {
  const out = [], T = '([01]?\\d|2[0-3])\\s?[:.]\\s?([0-5]\\d)';
  // שעה כמו 18.30 (עם נקודה) נחשבת רק ליד מילת שעה או בטווח, אחרת זה תאריך או מחיר
  const word = /(?:בשעות|בשעה|שעה|שעות|משעה|החל מ|מתחילים|התחלה|קבלת פנים|חופה|פתיחת דלתות|\bat\b|\btime\b)[\s:־-]*$/i;
  const range = new RegExp(`(?<![\\d.\\/:])${T}\\s*(am|pm)?\\s*(?:-|–|—|־|עד|to|ל-?)+\\s*(?:השעה\\s*)?${T}\\s*(am|pm)?(?![\\d:\\/]|\\.\\d)`, 'gi');
  const pm = (h, s) => (/pm/i.test(s || '') && h < 12 ? h + 12 : /am/i.test(s || '') && h === 12 ? 0 : h);
  const used = [];
  for (const x of line.matchAll(range)) {
    let a = pm(+x[1], x[3] || x[6]) * 60 + +x[2], b = pm(+x[4], x[6]) * 60 + +x[5];
    // בעברית הטווח נקרא לפעמים הפוך. סיום לפני התחלה: או אירוע שעובר חצות (עד 8 שעות) או טווח הפוך
    if (b < a && b + 1440 - a > 480) [a, b] = [b, a];
    out.push({ h: Math.floor(a / 60), mi: a % 60, h2: Math.floor(b / 60), mi2: b % 60, at: x.index, score: 4 });
    used.push([x.index, x.index + x[0].length]);
  }
  for (const x of line.matchAll(new RegExp(`(?<![\\d.\\/:])${T}\\s*(am|pm)?(?![\\d:\\/]|\\.\\d|\\s?(?:₪|ש["״']ח|%))`, 'gi'))) {
    if (used.some(([a, b]) => x.index >= a && x.index < b)) continue;
    const before = line.slice(0, x.index), key = word.test(before), dot = /\./.test(x[0]);
    if (dot && !key) continue;
    out.push({ h: pm(+x[1], x[3]), mi: +x[2], at: x.index, score: key ? 4 : /(?:^|\s)(?:ב|מ|ל)[\s־-]*$/.test(before) ? 3 : 1 });
  }
  // "בשעה 8", "at 7pm", "8 בערב"
  if (!out.length) {
    let x = /(?:בשעה|שעה)[\s:]*(\d{1,2})(?![\d.:\/])\s*(בערב|בצהריים|אחה"צ|אחר הצהריים|בלילה|בבוקר)?/.exec(line) || /(?<![\d.:\/])(\d{1,2})\s*(בערב|בצהריים|אחר הצהריים|בלילה|בבוקר)/.exec(line);
    if (x && +x[1] < 24) { let h = +x[1]; if (h < 12 && x[2] && !/בוקר/.test(x[2])) h += 12; out.push({ h, mi: 0, at: x.index, score: 3 }); }
    else if ((x = /\b(\d{1,2})\s?(am|pm)\b/i.exec(line)) && +x[1] <= 12) out.push({ h: pm(+x[1], x[2]), mi: 0, at: x.index, score: 3 });
  }
  return out;
}

const PLACE_KEY = /^[\s•·*\-|]*(?:כתובת|מיקום|מקום|היכן|איפה|אולם|location|address|where)(?:\s+(?:האירוע|המרפאה|המפגש|הסניף|הבדיקה))?\s*[:.\-–]\s*(.+)$/i;
const STREET = /(?:^|[\s,(])(?:ב?רחוב|ברח['׳]|רח['׳]|שד['׳]|שדרות|דרך|סמטת|כיכר)\s+[א-ת"׳'\s]{2,30}\s*\d{0,4}/;
const NAME_KEY = /^[\s•·*\-|]*(?:נושא|שם האירוע|כותרת|אירוע|(?:סוג (?:ה)?)?(?:תור|בדיקה|טיפול|שירות)|subject|title|event|what)\s*[:\-–]\s*(.{2,})$/i;
const NAME_HINT = /(?:^|[\s,.!:])((?:הזמנה ל|תור (?:ל|אצל |עם )|פגיש(?:ה|ת) |בדיקת |ביקור |טיפול |יום הולדת|בר מצו?וה|בת מצו?וה|חתונ(?:ה|ת)|ברית(?:ה)? |מסיב(?:ה|ת) |הופע(?:ה|ת) |הרצא(?:ה|ת) |ישיב(?:ה|ת) |אסיפ(?:ה|ת) |ראיון |טיסה |שיעור |חוג |סדנ(?:ה|ת) |כנס |מפגש |תזכורת ל)[^.!?\n]{0,60})/;
const NOISE = /^(?:(?:ה|ב)?(?:תאריך|מועד|שעה|שעות|מקום|מיקום|כתובת|טלפון)[\s:.]*|date|time|location|[\d\s:.,%+\-/|()✓•·]*|.{0,2}|(?:היום|אתמול|today|yesterday|הודעה|הקלדת הודעה|message|מקוון|online|sms|imessage|whatsapp|הוספה ליומן|פרטים נוספים|אישור|ביטול|שלום.{0,20}|היי.{0,15}|hello.{0,15}|hi.{0,15}|לקוח יקר.{0,20}))$/i;
const clean = (t) => t.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[|~_=<>\\^{}©®°»«]+/g, ' ').replace(/\s+/g, ' ').trim();

/** lines: [{t, h?, conf?}] או טקסט רגיל. מחזיר שדות לטופס, ורשימה של מה שנמצא (found). */
export function eventFromImage(src, now = Date.now()) {
  const L = (Array.isArray(src) ? src : String(src || '').split(/\r?\n/).map((t) => ({ t }))).map((x) => ({ ...x, t: clean(x.t || '') })).filter((x) => x.t && (x.conf === undefined || x.conf > 25));
  if (!L.length) return null;
  // שורה שנשברה באמצע: "בשעה 7" ואז "בערב", או "בשעה" ואז "08:20"
  for (let i = 0; i + 1 < L.length; i++) {
    const x = /^(בערב|בצהריים|אחה"צ|אחר הצהריים|בלילה|בבוקר)(?![א-ת])/.exec(L[i + 1].t);
    if (x && /(?:בשעה|שעה)[\s:]*\d{1,2}(?::\d\d)?$/.test(L[i].t)) { L[i].t += ' ' + x[1]; L[i + 1].t = L[i + 1].t.slice(x[0].length).trim() || '-'; }
  }
  // טווח שנשבר בין שורות: "11:00 -" ואז "12:30"
  for (let i = 0; i + 1 < L.length; i++) {
    const x = /^(?:[-–—]\s*)?((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:am|pm))?)(?![\d:\/])/i.exec(L[i + 1].t);
    if (x && /(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:am|pm))?\s*[-–—]$/i.test(L[i].t)) { L[i].t += ' ' + x[1]; L[i + 1].t = L[i + 1].t.slice(x[0].length).trim() || '-'; }
  }
  const tail = (i, re) => i > 0 && re.test(L[i - 1].t);
  const today0 = new Date(now); today0.setHours(0, 0, 0, 0);
  const dates = [], times = [];
  L.forEach((l, i) => {
    for (const d of datesIn(l.t, now)) {
      let s = d.score; const past = new Date(d.y, d.m - 1, d.d) < today0;
      if (past) s -= 4; if (/תאריך|מועד|נקבע|ביום|יתקיים|date|when/i.test(l.t)) s += 2;
      if (/תאריך לידה|הונפק|נשלח|עודכן|הודפס|בתוקף|birth|issued/i.test(l.t)) s -= 5;
      if (d.at < 3 && tail(i, /(?:בתאריך|תאריך|מועד|ביום)[\s:]*$/)) s += 2;
      if (timesIn(l.t).length) s += 1; dates.push({ ...d, i, s });
    }
    const rest = l.t.replace(/[\d:.,\s✓\/ap m-]/gi, '');
    for (const t of timesIn(l.t)) times.push({ ...t, i, s: (t.at < 3 && tail(i, /(?:בשעה|בשעות|שעה|שעות)[\s:]*$/) ? Math.max(4, t.score) : t.score) - (rest.length < 2 && t.h2 === undefined ? 1 : 0) - (/✓|נשלח|נראה|עודכן|sent|seen/i.test(l.t) ? 2 : 0) });
  });
  dates.sort((a, b) => b.s - a.s || a.i - b.i);
  const D = dates[0] && dates[0].s > -2 ? dates[0] : null;
  if (D) for (const t of times) { if (t.i === D.i) t.s += 2; else if (Math.abs(t.i - D.i) <= 2) t.s += 1; }
  times.sort((a, b) => b.s - a.s || a.i - b.i);
  const T = times[0] && times[0].s >= 1 ? times[0] : null;
  // "התחלה 18:00" ו"סיום 20:00" בשתי שורות
  let end2 = null;
  if (T && T.h2 === undefined) { const e = times.find((t) => t !== T && /סיום|עד|end|until/i.test(L[t.i].t.slice(0, t.at)) && t.h * 60 + t.mi > T.h * 60 + T.mi); if (e) end2 = e; }

  // מקום
  let loc = '', locI = -1;
  for (let i = 0; i < L.length && !loc; i++) { const x = PLACE_KEY.exec(L[i].t); if (x && x[1].length > 2 && !timesIn(x[1]).length) { loc = x[1]; locI = i; } }
  for (let i = 0; i < L.length && !loc; i++) { const x = STREET.exec(L[i].t); if (x) { loc = L[i].t.length < 60 ? L[i].t.replace(/^.*?(?=ב?רחוב|ב?רח['׳]|שד['׳]|שדרות|דרך|סמטת|כיכר)/, '') : x[0]; loc = loc.replace(/^ב(?=רחוב|רח['׳])/, ''); locI = i; } }
  loc = loc.replace(/^[\s,.:-]+|[\s,.:-]+$/g, '').slice(0, 120);

  // שם: שדה מפורש, אחר כך ניסוח מוכר ("תור ל...", "הזמנה ל..."), אחר כך השורה הכי גדולה בתמונה
  const bare = (t) => clean(t.replace(/(?:ב?יום\s+)?(?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)?,?\s*(?:ה-?)?\d{1,2}[.\/]\d{1,2}(?:[.\/]\d{2,4})?/g, ' ').replace(/(?:בשעה|בשעות|שעה)?\s*[:]?\s*\d{1,2}:\d\d(?:\s*[-–]\s*\d{1,2}:\d\d)?/g, ' ')).replace(/^(?:הזמנה\s+)(?=ל)/, 'הזמנה ').replace(/[\s,.:;\-–]+$|^[\s,.:;\-–]+/g, '').replace(/\s(?:ב|בתאריך|ביום|בשעה|נקבע|נקבעה|ל|עם|ה)$/g, '');
  let title = '', how = 0;
  for (const l of L) { const x = NAME_KEY.exec(l.t); if (x && !NOISE.test(x[1])) { title = bare(x[1]); how = 3; if (title) break; } }
  if (!title) for (const l of L) {
    const x = NAME_HINT.exec(l.t); if (!x) continue;
    const cut = bare(x[1].split(/\s(?=ב?תאריך|ביום|ב-?\d|בשעה|נקבע|יתקיים|תתקיים|ברחוב|בכתובת|בתאריך|מחר|היום)/)[0]).replace(/^תזכורת ל/, '');
    if (cut.length > 3) { title = cut; how = 2; break; }
  }
  if (!title) {
    const big = Math.max(...L.map((l) => l.h || 0)) || 1;
    let best = -9;
    L.forEach((l, i) => {
      const t = bare(l.t), letters = (t.match(/[א-תa-z]/gi) || []).length;
      if (NOISE.test(t) || letters < 3 || letters < t.length * 0.5 || i === locI || /https?:|www\.|@/.test(l.t)) return;
      const s = ((l.h || 0) / big) * 6 + (l.conf ? l.conf / 50 : 0) - i * 0.15 - (t.length > 45 ? 3 : 0) - (/[:]$/.test(l.t) ? 1 : 0);
      if (s > best) { best = s; title = t; how = 1; }
    });
  }
  title = title.slice(0, 80);
  const found = [title && 'שם', D && 'תאריך', T && 'שעה', loc && 'מקום'].filter(Boolean);
  const notes = L.map((l) => l.t).join('\n').slice(0, 2000), out = { title, location: loc, notes, rrule: '', found, sure: how >= 2 };
  const b = D ? [D.y, D.m, D.d] : null, n0 = new Date(now), [y, m, d] = b || [n0.getFullYear(), n0.getMonth() + 1, n0.getDate()];
  if (!T) return { ...out, dated: !!D, allDay: !!D, begin: Date.UTC(y, m - 1, d), end: Date.UTC(y, m - 1, d) + DAY };
  const begin = new Date(y, m - 1, d, T.h, T.mi).getTime(), e = T.h2 !== undefined ? [T.h2, T.mi2] : end2 ? [end2.h, end2.mi] : null;
  let end = e ? new Date(y, m - 1, d, e[0], e[1]).getTime() : begin + 3600000;
  if (end <= begin) end += DAY;
  return { ...out, dated: !!D, timed: true, allDay: false, begin, end };
}

// הכנת התמונה: גודל נוח לקריאה, שחור על לבן, ובצילום מסך בלי שורת המצב של הטלפון (השעון שם הוא לא שעת האירוע)
async function prepare(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    const W = im.naturalWidth, H = im.naturalHeight, top = H / W > 1.7 ? Math.round(H * 0.035) : 0, h0 = H - top;
    const k = Math.min(Math.max(1, 1500 / W), Math.sqrt(6e6 / (W * h0)), 3), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(h0 * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, top, W, h0, 0, 0, w, h);
    // אפור, ומצב לילה (רוב התמונה כהה) הופך לטקסט כהה על רקע בהיר
    const px = x.getImageData(0, 0, w, h), p = px.data; let sum = 0;
    for (let i = 0; i < p.length; i += 4) { const v = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8; p[i] = p[i + 1] = p[i + 2] = v; sum += v; }
    const inv = sum / (p.length / 4) < 115; // ובועות הודעה וצללים מתלבנים, אחרת הטקסט נבלע ברקע שלהם
    const hist = new Uint32Array(256); for (let i = 0; i < p.length; i += 4) hist[inv ? 255 - p[i] : p[i]]++;
    let mid = 0; for (let n = 0; n < p.length / 8 && mid < 255; mid++) n += hist[mid]; // גוון הרקע: האמצע של כל הנקודות
    const white = Math.max(90, Math.min(190, mid * 0.92)), k2 = 255 / (white - 30);
    for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = ((inv ? 255 - p[i] : p[i]) - 30) * k2;
    x.putImageData(px, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

const linesOf = (data) => {
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) out.push({ t: l.text.trim(), h: l.bbox.y1 - l.bbox.y0, y: l.bbox.y0, conf: l.confidence, words: (l.words || []).map((x) => ({ t: x.text, conf: x.confidence, x0: x.bbox.x0, x1: x.bbox.x1 })) });
  // שורה עברית שמספר מתוכה נקרא ",40" בתחילתה: הסדר התהפך. מסדרים מימין לשמאל לפי המקום בתמונה
  for (const l of out) if (l.words.some((x) => /^[,.]\d/.test(x.t)) && /[א-ת]{2}/.test(l.t) && !/[a-z]{2}/i.test(l.t)) {
    l.words = [...l.words].sort((x, y) => y.x1 - x.x1).map((x) => ({ ...x, t: x.t.replace(/^([,.])(\d+)$/, '$2$1') })); l.t = l.words.map((x) => x.t).join(' ');
  }
  return out;
};
const NUM = /(?<![\d.\/:])(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:\s?[-–]\s?(?:[01]?\d|2[0-3]):[0-5]\d)?|(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])(?:\/(?:20)?\d\d)?|(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.(?:20)?\d\d)(?![\d\/:])/;
/** משלים בשורות העברית תאריכים ושעות שנקראו רק בקריאת המספרים, במקום הנכון בשורה */
export function addNumbers(heb, eng) {
  for (const e of eng) for (const n of e.words) {
    const nt = n.t.replace(/^[.,;]+(?=\d)/, ''), short = n.conf >= 70 && /^(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])(?=[.,;]?$)/.exec(nt); // סימן פיסוק נדבק למספר: .08:20
    const m = NUM.exec(nt) || short; if (!m) continue;
    const mid = e.y + e.h / 2, l = heb.find((x) => mid > x.y && mid < x.y + x.h); if (!l || !l.words.length) continue;
    const flat = (t) => t.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\s]/g, ''); if (flat(l.t).includes(flat(m[0]))) continue;
    const over = (x) => Math.min(x.x1, n.x1) - Math.max(x.x0, n.x0) > 0.4 * Math.min(x.x1 - x.x0, n.x1 - n.x0), hit = l.words.filter(over);
    // תאריך קצר (14.1) נראה גם כמו מחיר: רק אם בעברית נשאר ממנו שבר באותו מקום
    if (m === short && !(hit.length === 1 && /^[.,]?\d{1,2}[.,]?$/.test(flat(hit[0].t)))) continue;
    // ביטחון נמוך: רק אם המבנה מלא (08:20) ובעברית נקרא באותו מקום שבר של מספר
    if (n.conf < 55 && !(m[0].length >= 5 && hit.length && hit.every((x) => /^[\d.,:\/\-]{1,4}$/.test(flat(x.t))))) continue;
    // באותו מקום כבר נקרא תאריך או שעה בביטחון גבוה יותר, או מילה בעברית: לא נוגעים
    if (hit.some((x) => (NUM.test(x.t) && x.conf >= n.conf) || (x.t.match(/[א-ת]/g) || []).length > 2)) continue;
    const c = (n.x0 + n.x1) / 2, rtl = /[א-ת]/.test(l.t), rest = l.words.filter((x) => !hit.includes(x)); let at = rest.findIndex((x) => (rtl ? (x.x0 + x.x1) / 2 < c : (x.x0 + x.x1) / 2 > c)); if (at < 0) at = rest.length;
    rest.splice(at, 0, { t: m[0], conf: n.conf, x0: n.x0, x1: n.x1 }); l.words = rest; l.t = rest.map((x) => x.t).join(' ');
  }
}
let ocrWorker = null;
/** קורא את הטקסט שבתמונה. base: הכתובת של קובצי המנוע. onStep(0..100) להתקדמות. */
export async function readImage(file, base, onStep = () => {}) {
  const canvas = await prepare(file);
  if (!ocrWorker) {
    ocrWorker = (async () => {
      const m = await import(base + 'tesseract.esm.min.js'), T = m.default || m;
      const w = await T.createWorker(['heb', 'eng'], 1, { workerPath: base + 'worker.min.js', corePath: base.replace(/\/$/, ''), langPath: base.replace(/\/$/, ''), gzip: true, logger: (x) => w0.log(x), errorHandler: () => {} });
      return w;
    })();
    ocrWorker.catch(() => { ocrWorker = null; });
  }
  let from = 30, len = 40; w0.log = (x) => onStep(x.status === 'recognizing text' ? from + Math.round(x.progress * len) : Math.min(from, Math.round((x.progress || 0) * 25)));
  const w = await ocrWorker, { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  const lines = linesOf(data);
  // קריאה שנייה, למספרים בלבד: קורא העברית מפספס לפעמים תאריך או שעה בתחילת שורה, וקורא האנגלית קורא אותם נכון
  try {
    from = 70; len = 30; await w.reinitialize('eng');
    addNumbers(lines, linesOf((await w.recognize(canvas, {}, { text: true, blocks: true })).data));
    await w.reinitialize(['heb', 'eng']);
  } catch (e) { ocrWorker = null; w.terminate().catch(() => {}); }
  clearTimeout(w0.off); w0.off = setTimeout(() => { const k = ocrWorker; ocrWorker = null; k && k.then((z) => z.terminate()).catch(() => {}); }, 60000); // משחררים זיכרון אחרי דקה
  return lines.length ? lines : String(data.text || '').split('\n').map((t) => ({ t }));
}
const w0 = { log: () => {}, off: 0 };
