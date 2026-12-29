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
  scan(/(?<![\d.\/:]|\d\s?-)(\d{1,2})\s?[.\/-]\s?(\d{1,2})\s?[.\/-]\s?(20\d\d|\d\d)(?![\d:])/g, (x) => add(x[3], x[2], x[1], x.index, 5));
  HE_MON.forEach((n, i) => scan(new RegExp(`(?<!\\d)(\\d{1,2})\\s*(?:ב|ל|-|־)?\\s*(?:${n})${ENDHEB}[,\\s]*(20\\d\\d)?`, 'g'), (x) => add(x[2], i + 1, x[1], x.index, 5)));
  EN_MON.forEach((n, i) => {
    scan(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${n}[a-z]*\\.?[,\\s]*(20\\d\\d)?`, 'gi'), (x) => add(x[2], i + 1, x[1], x.index, 5));
    scan(new RegExp(`\\b${n}[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:)[,\\s]*(20\\d\\d)?`, 'gi'), (x) => add(x[2], i + 1, x[1], x.index, 5));
  });
  scan(/(?<![\d.\/:,₪]|\d\s?-)(\d{1,2})[.\/](\d{1,2})(?![\d.\/:%₪]|\s?(?:₪|ש["״']ח|ק["״']מ|%))/g, (x) => add('', x[2], x[1], x.index, 3));
  // מילים: היום, מחר, מחרתיים, "יום שלישי" (הקרוב)
  const rel = (n, at, score) => { const t = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n); out.push({ y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), at, score, word: true }); };
  let x;
  if ((x = new RegExp(`${NOTHEB}(?:ל|ש)?מחרתיים${ENDHEB}`).exec(line))) rel(2, x.index, 2); else if ((x = new RegExp(`${NOTHEB}(?:ל|ש|ו)?מחר${ENDHEB}`).exec(line))) rel(1, x.index, 2);
  else if ((x = new RegExp(`${NOTHEB}(?:היום|הערב)${ENDHEB}`).exec(line))) rel(0, x.index, 1);
  else if ((x = /\bday after tomorrow\b/i.exec(line))) rel(2, x.index, 2); else if ((x = /\btomorrow\b/i.exec(line))) rel(1, x.index, 2); else if ((x = /\b(?:today|tonight)\b/i.exec(line))) rel(0, x.index, 1);
  if ((x = new RegExp(`${NOTHEB}(?:ב?יום|ב|מיום|שביום)\\s*(${HE_DOW.join('|')})${ENDHEB}`).exec(line))) rel(((HE_DOW.indexOf(x[1]) - base.getDay() + 7) % 7) || 7, x.index, 1);
  return out;
}

// כל השעות שבשורה: [{h, mi, h2, mi2, at, score}]
function timesIn(line) {
  const out = [], T = '([01]?\\d|2[0-3])\\s?[:.]\\s?([0-5]\\d)';
  // שעה כמו 18.30 (עם נקודה) נחשבת רק ליד מילת שעה או בטווח, אחרת זה תאריך או מחיר
  const word = /(?:בשעות|בשעה|שעה|שעות|משעה|החל מ|מתחילים|התחלה|קבלת פנים|חופה|\bat\b|\btime\b)[\s:־-]*$/i;
  const range = new RegExp(`(?<![\\d.\\/:])${T}\\s*(am|pm)?\\s*(?:(?:-|–|—|־|עד|to|ל-?)+|(?<=[ap]m\\s+))\\s*(?:השעה\\s*)?${T}\\s*(am|pm)?(?![\\d:\\/]|\\.\\d)`, 'gi');
  const pm = (h, s) => (/pm/i.test(s || '') && h < 12 ? h + 12 : /am/i.test(s || '') && h === 12 ? 0 : h);
  const used = [];
  for (const x of line.matchAll(range)) {
    let a = pm(+x[1], x[3] || x[6]) * 60 + +x[2], b = pm(+x[4], x[6]) * 60 + +x[5];
    if (b < a && /pm/i.test(x[3] || '') && !x[6] && b + 720 > a) b += 720; // ה-PM של הסיום ירד לשורה הבאה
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

const PLACE_KEY = /^[\s•·*\-|]*(?:ה?כתובת|ה?מיקום|ב?מקום|היכן|איפה|אולם|סניף|נקודת (?:מפגש|איסוף)|location|address|where|venue)(?:\s+(?:האירוע|המרפאה|המפגש|הסניף|הבדיקה))?\s*[:.\-–]\s*(.+)$/i;
const STREET = /(?:^|[\s,(])(?:ב?רחוב|ברח['׳]|רח['׳]|שד['׳]|ב?שדרות|ב?דרך|סמטת|ב?כיכר)\s+[א-ת"׳'\s]{2,30}\s*\d{0,4}/;
const NAME_KEY = /^[\s•·*\-|]*(?:נושא|שם האירוע|כותרת|אירוע|(?:סוג (?:ה)?)?(?:תור|בדיקה|טיפול|שירות)|subject|title|topic|event|what)\s*[:\-–]\s*(.{2,})$/i;
// סוגי אירועים. אחריהם באים הפרטים ("של...", "עם...", "ל...")
const EVENT_WORD = 'תור|פגיש(?:ה|ת)|בדיק(?:ה|ת)|ביקור|טיפול|יום ה?הולדת|בר ה?מצו?וה|בת ה?מצו?וה|חתונ(?:ה|ת|תם|תנו)|אירוסין|חינה|ברית(?:ה)?|מסיב(?:ה|ת)|הופע(?:ה|ת)|הצג(?:ה|ת)|קונצרט|מופע|הרצא(?:ה|ת)|ישיב(?:ה|ת)|אסיפ(?:ה|ת)|ראיון|טיסה|רכבת|שיעור|חוג|סדנ(?:ה|ת)|קורס|כנס|מפגש|חזר(?:ה|ת)|אימון|משחק|כדורגל|כדורסל|טיול|מרוץ|מבחן|בחינ(?:ה|ת)|משמר(?:ת)|תורנות|תספורת|חיסון|ניתוח|צילום|טסט|ארוח(?:ה|ת)|אזכר(?:ה|ת)|לווי(?:ה|ת)|טקס|השק(?:ה|ת)|משלוח|התקנ(?:ה|ת)|טכנאי|שיח(?:ה|ת)|וובינר|שמאי|סיור|פיזיותרפיה|הדרכ(?:ה|ת)|מניקור|פדיקור|עיסוי|אולטרסאונד|יום כיף|יום הורים';
const NAME_HINT = new RegExp('(?:^|[\\s,.!:(])(?:תזכורת[: ]\\s*|הזמנה\\s|זימון\\s)?[לה]?((?:' + EVENT_WORD + ')(?![א-ת])(?:[^.!?\\n]|\\.(?=\\d)){0,80})');
const HINT_EN = /(?:reminder (?:about|for|of) (?:your |the )?|invited to (?:the |our |a )?|your (?=[a-z ]{3,30}(?:appointment|service|meeting|class|lesson)))([a-z][^.!?\n,]{2,60})/i;
// כאן נגמר השם ומתחילים הזמן, המקום או סתם המשך המשפט
const NAME_END = /\s(?:ב(?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?![א-ת])|החל מ|ב?תאריך|ב?שבת \d|(?:ב|ל)?יום (?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת|[אבגדהו]['׳])|[במל]-?\s?\d|בשע(?:ה|ות)|בין השעות|(?:ש)?(?:נקבע|יתקיי|תתקיי|יתקיים|תתקיים|יערך|תערך|ייערך|תיערך|מתקיי|יגיע|תגיע|יחול|תחול)|ברחוב|בכתובת|ב?מקום|(?:ש)?(?:מחר|מחרתיים|היום|הערב|הבוקר)|אצלנו|on (?:mon|tue|wed|thu|fri|sat|sun|\d)|at \d|\d{1,2}[:.\/]\d)[^]*$/i;
// משפטים שאינם שם של אירוע: ברכות, אישורים וכותרות של אפליקציות
const NOISE = /^(?:(?:ה|ב)?(?:תאריך|מועד|שעה|שעות|מקום|מיקום|כתובת|טלפון)[\s:.]*|date|time|location|[\d\s:.,%+\-/|()✓•·]*|.{0,2}|(?:היום|אתמול|today|yesterday|הודעה|הקלדת הודעה|message|מקוון|online|sms|imessage|whatsapp|הוספה ליומן|פרטים נוספים|אישור|ביטול|שלום.{0,20}|היי.{0,15}|hello.{0,15}|hi.{0,15}|לקוח יקר.{0,20}))$/i;
const FILLER = /^(?:(?:תחילת|סיום|משך|שעת|מועד|מיקום|נושא) ה[א-ת]+.*|(?:אנחנו |אנו )?מתחתנים|save the date|מזל טוב|בשעה טובה.*|(?:קבלת פנים|חופה)(?![א-ת]).*|(?:ה|ו)?(?:תור|הזמנה|פגישה|בקשה|תשלום|הרשמה)(?: שלך)? (?:נקבע|אושר|התקבל|בוצע|נקלט|אישור)\S*|אישור (?:הזמנ|תור|הרשמ)\S*(?: תור)?|זימון(?: תור)?|פרטי ה?(?:תור|הזמנה|אירוע|פגישה)|ה?כרטיס(?:ים)? שלי|ה?הזמנ(?:ה|ות) שלי|הנ(?:כם|ך|כן) מוזמנ\S*|(?:אתם |הינכם )?מוזמנים|הזמנה|תזכורת|(?:הורים|דיירים|לקוחות|חברים|תושבים|אורחים|עובדים) יקרים.*|ב(?:שמחה|התרגשות|רגש).*|לחגוג .*|נשמח ל.*|בברכה|בתודה|בהצלחה|להתראות|יאללה.*|אוקיי?|מעולה.*|סגור|סבבה|מאושר|אל: ?.*|מאת: ?.*|boarding pass|e-?ticket|your (?:appointment|booking|reservation|order) (?:is|has been|.{1,2}) .*|(?:appointment|booking|order) (?:confirmed|confirmation)|.*meeting invitation|reminder|confirmation|join: ?.*|you(?:'|’)?re invited.*|\d+ (?:סועדים|אורחים|כרטיסים|מתעניינים).*|(?:מספר|קוד) הזמנה.*|מרצה: ?.*)[\s!.,:]*$/i;
// מקומות: שם שעומד לבד, ומילים כלליות שהן מקום רק עם "ב" לפניהן או עם מספר
const VENUE = 'סניף|מרכז (?:ה?כנסים|ה?רפואי|ה?קהילתי|ה?מסחרי|ה?ספורט|ה?צעירים|ה?מבקרים)|אולמי|אולמות|אולם האירועים|היכל|גן אירועים|גני אירועים|מתחם|מרפא(?:ה|ת)|קליניק(?:ה|ת)|מכון|מעבד(?:ה|ת)|בי(?:ת|"ח|״ח) ?(?:חולים|ה?ספר|ה?כנסת|ה?קפה|ה?עלמין|ה?קברות|ה?עם|ה?ספרייה|האמנים|התרבות)?|מתנ["״׳\']?ס|אצטדיון|איצטדיון|אמפי(?:תיאטרון|פארק|תאטרון)|תיאטרון|מוזיאון|ספרי(?:ית|יית|יה|ייה)|מספר(?:ת|ה)|מסעד(?:ת|ה)|מועדון|קניון|מלון|אוניברסיטת|לשכת|אודיטוריום|מכללת|תחנת|סטודיו|מוסך|קאנטרי';
const AREA = 'חדר|מגרש|גן|פארק|קפה|פאב|משרדי|משרד|סניף|כיתה|חוף|לובי|לוב[\'׳]|מרכז|קומה|בניין|מגדל|מגדלי|נמל|רחבת|חצר|אולם|גלרי(?:ה|ת)|בריכ(?:ה|ת)|יער|שער|רציף|טרמינל|מועדון|סינמה';
const PLACE_STOP = /\s(?:ל?גילאי|מחיר|כרטיסים|פתיחת|בשע(?:ה|ות)|בתאריך|ב?יום|מחר|היום|הערב|נא|יש|לפרטים|לאישור|לביטול|להגיע|טלפון|טל['׳]|נשמח|נתראה|בין השעות|ב-?\s?\d|מ-?\s?\d|\d{1,2}[:.\/]\d|שורה|כיסא|מושב|seat|row|on (?:mon|tue|wed|thu|fri|sat|sun)|at \d)[^]*$/i;
const START_PLACE = new RegExp('(?:^|[\\s,(])ב?((?:' + VENUE + ')(?![א-ת])(?=[\\s,]|$)[^]*)'), IN_PLACE = new RegExp('(?:^|[\\s,(])(?:[במ]|ל(?=סניף|משרד))((?:' + AREA + ')(?![א-ת])\\s[^]*)'), NUM_PLACE = new RegExp('(?:^|[\\s,(])ב?((?:חדר|כיתה|אולם|קומה|בניין|שער|רציף|טרמינל|קומת) ?\\d[^]*)');
const PLACE_EN = /(?:^|[\s,(])(terminal \w+|gate \w+|room \w+|hall \w+)/i, VENUE_EN = /(?:^|[\s,(@])((?:[A-Z][\w'’&]*\s){1,4}(?:Stadium|Arena|Hall|Theat(?:er|re)|Cent(?:er|re)|Caf[eé]|Restaurant|Hotel|Museum|Park|Club|Hospital|Clinic|School|Library|Studio|Gym|Bar)(?:,\s*[A-Z][\w'’]*(?:\s[A-Z][\w'’]*)?)?)(?=$|[\s,.)])/, STREET_EN = /\d+\s+[A-Z][\w'’]*(?:\s[A-Z][\w'’]*)*\s(?:st|street|ave|avenue|rd|road|blvd|square)\b/i;
const MORE_PLACE = new RegExp('^(?:ליד|מול|מאחורי|פינת|קומה|חדר|אולם|בניין|כניסה|שער|רציף|אגף|דירה|room|floor|building|suite|' + VENUE + '|' + AREA + ')(?![א-ת])', 'i');
const DANGLING = /(?:^|\s)(?:של|עם|את|אל|אצל|על|to|of|with|for|at|the|from)$/i;
// ח שנקראת ה בגופן שמן. רק מילים שאין להן משמעות אחרת
const FIX_WORD = [[/(?<![א-ת])הנוכה(?![א-ת])/g, 'חנוכה'], [/(?<![א-ת])התונ(ה|ת)(?![א-ת])/g, 'חתונ$1'], [/(?<![א-ת])הוג(?![א-ת])/g, 'חוג']];
// הקורא מחליף לפעמים ב׳ (וגם ל׳) ב-כ׳. מתקנים רק כשהמילה שנקראה לא קיימת והמילה המתוקנת מוכרת
const KNOWN = new Set('לקבוע בטיחות הבטיחות עבודה בעבודה לבקש לקבל מכון רכה הכילה שכך כתובת רחוב לביטול ביטול בשמחה שמחה ובהתרגשות בהתרגשות רבה קבלת קבלה בדיקה בדיקת לבדיקה לבדיקת מבחן במבחן חברה החברה הבכור לבננו לבתנו בננו בתנו הבריאות לבריאות בריאות ישיבה ישיבת מסיבה מסיבת למסיבה למסיבת בניין הבניין אביב תל רבין הרצל לכבוד בברכה להתראות לאישור מקבלים בלבד להביא הביאו לבוש חובה רכבת הרכבת לרכב ברכב רכב שלישי רביעי לציון בלובי לובי הלב לב בין השעות מרכבה טבת שבט אלול כסלו תשלום לתשלום לקוחות לקוח שלום שלך שלכם שלנו לכם לך לכיתה לכיתות כיתה חולים לילה הלילה כללית לאומית מכבי בכניסה כניסה הכניסה חלב סבתא סבא הסבא טובות טובה בוקר הבוקר בערב ערב הערב יחל תחל מלון המלון גלריה תרבות התרבות ביקור לביקור ספרייה טיפול לטיפול רופא לרופא במרפאת במרפאה מרפאת מרפאה'.split(' '));
const swaps = (w) => { let out = ['']; for (const ch of w) out = out.flatMap((x) => (ch === 'כ' && out.length < 200 ? [x + 'כ', x + 'ב', x + 'ל'] : [x + ch])); return out; };
const PLACE_WORD = new RegExp('(?<![א-ת])כ(?=(?:' + VENUE + '|' + AREA + '|רחוב|שדרות)(?![א-ת]))', 'g'), KAF_WORD = new RegExp('(?<![א-ת])(?:' + EVENT_WORD + ')(?![א-ת])');
// מספרים שהקורא טועה בהם בקביעות
function fixNumbers(t, now) {
  const Y = new Date(now).getFullYear();
  return t
    // שנה רחוקה שנבדלת בספרה אחת מהשנה או מהשנה הבאה: 2077 → 2027
    .replace(/(?<!\d)20\d\d(?!\d)/g, (y) => (Math.abs(+y - Y) <= 5 ? y : String([Y + 1, Y].find((g) => [...String(g)].filter((ch, i) => ch !== y[i]).length === 1) || y)))
    // קו מפריד שנקרא כספרה: 21:30128.1.2027
    .replace(/((?:[01]\d|2[0-3]):[0-5]\d)[1Il](\d{1,2}[.\/]\d{1,2}[.\/]20\d\d)/g, '$1 | $2')
    // טווח שהמקף שלו נדד לתחילת השורה, או נעלם: "- 15:15 14:30"
    .replace(/^[-–—\s]*(\d{1,2}:[0-5]\d)\s+(\d{1,2}:[0-5]\d)[-–—\s]*$/, '$1 - $2')
    // "ביום שישי 1. 22": התאריך התהפך
    .replace(/(יום [א-ו]['׳]?[א-ת]*,? )(1[0-2]|[1-9])\. (\d{1,2})(?![\d:.\/])/g, '$1$3.$2')
    .replace(/(?<![א-ת])כליום(?![א-ת])/g, 'כל יום')
    // מספר שנדבק למילה (שער3), "ל-" שנקרא "כ-" בין שתי שעות, ומקף של טווח באנגלית שנקרא כאותיות
    .replace(/([א-ת]{2})(\d{1,3})(?![\d:.\/])/g, '$1 $2')
    .replace(/(\d{1,2}:[0-5]\d) כ-(?=\d{1,2}:[0-5]\d)/g, '$1 ל-')
    .replace(/(\d{1,2}:[0-5]\d) [א-ת]{1,2} (?=\d{1,2}:[0-5]\d(?:\s?[ap]m|$))/gi, '$1 - ')
    // ץ׳ שנקראה ככוכבית: "יוע*"
    .replace(/([א-ת]{2})\*/g, '$1ץ');
}
function fixLetters(t, c) {
  t = t.replace(/(?<![א-ת])[א-ת]{2,}ך(?![א-ת])/g, (w) => { const x = w.slice(0, -1) + 'ן'; return c.words.has(x) || c.set.has(x) ? x : w; }).replace(/רמת גך/g, 'רמת גן');
  t = t.replace(/(?<![א-ת])דייר(?= (?!יקר)[א-ת])/g, 'ד"ר').replace(/(?<![א-ת])([להבו]?)ד['׳"״]י?ר(?= [א-ת])/g, '$1ד"ר').replace(/(?<![א-ת])([להבו]?)עו['׳"״]?יד(?= [א-ת])/g, '$1עו"ד').replace(/(?<![א-ת])ושותי(?![א-ת])/g, "ושות'").replace(/(?<![א-ת])(ב?יום) ([א-ו])י(?![א-ת])/g, "$1 $2'").replace(/(?<![א-ת])(מניקור|פדיקור|לק) גיל(?![א-ת])/g, "$1 ג'ל").replace(/(?<![א-ת])(ב?)מתנייס(?![א-ת])/g, '$1מתנ"ס').replace(/(כית(?:ה|ות)) ([א-ו])י(?![א-ת])/g, "$1 $2'").replace(/(?<![א-ת])גיודו(?![א-ת])/g, "ג'ודו").replace(/(?<![א-ת])ביתה(?= \d)/g, 'כיתה').replace(/(?<!\d)([0-5]\d) :(\d{1,2})(?![\d:])/g, (a, m, h) => (+h < 24 ? h + ':' + m : a));
  // רבבת, בתובת, בניסה: ב׳ במקום כ׳, רק כשהמילה המתוקנת מוכרת
  t = t.replace(/(?<![א-ת])[א-ת]{4,}(?![א-ת"״])/g, (w) => { if (!w.includes('ב') || KNOWN.has(w) || c.words.has(w) || /^ל?ביתה$/.test(w)) return w; for (let i = 0; i < w.length; i++) if (w[i] === 'ב') { const x = w.slice(0, i) + 'כ' + w.slice(i + 1); if (KNOWN.has(x)) return x; } return w; });
  // "עם" ו"יום" שנקראו כאותיות באנגלית בתוך משפט בעברית
  t = t.replace(/(?<=^|[א-ת] )(?:oy|DY|OY|ay|ny)(?= [א-ת])/g, (w, i) => (HE_DOW.some((d) => t.slice(i + 3).startsWith(d)) ? 'יום' : i ? 'עם' : w));
  if (!t.includes('כ')) return t;
  t = t.replace(/(?<![א-ת])[א-ת]+(?![א-ת"״])/g, (w) => {
    if (!w.includes('כ') || w.length < 3) return w; const v = w.replace(/כ$/, 'ב'); // מילה לא נגמרת ב-כ׳ רגילה
    if (KNOWN.has(w) || c.words.has(w) || KAF_WORD.test(w)) return w;
    const good = swaps(w.replace(/^כ(?=יום$|שעה$)/, 'כ')).find((x) => x !== w && (KNOWN.has(x) || c.words.has(x) || (x.length > 3 && KAF_WORD.test(x) && x.match(KAF_WORD)[0].length === x.length)));
    return good && w !== 'כרית' ? good : v;
  });
  return t.replace(/(?<![א-ת])כשעה(?=\s*:?\s*\d)/g, 'בשעה').replace(/(?<![א-ת])כתאריך(?=\s*:?\s*\d)/g, 'בתאריך').replace(/(?<![א-ת])כיום(?=\s+(?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת|[אבגדהו]['׳]))/g, 'ביום').replace(/(?<![א-ת])כרית(?= מילה)/g, 'ברית').replace(/(?<![א-ת])(ל?)כ(ר|ת)(?= ה?מצו?וה)/g, '$1ב$2').replace(/(?<![א-ת])כית(?![א-ת])/g, 'בית').replace(/תל אכי[בכ]/g, 'תל אביב').replace(PLACE_WORD, 'ב');
}
let cityCache = null;
/** רשימת היישובים מהאפליקציה ("שם|רוחב|אורך;..."), מסודרת לפי גודל */
function cityList(places) {
  if (cityCache && cityCache.src === places) return cityCache;
  const names = (Array.isArray(places) ? places.map((x) => x.name || x[0] || x) : String(places || '').split(';').map((x) => x.split('|')[0])).map((x) => String(x).trim()).filter(Boolean);
  if (names.length) for (const x of ['יפו', 'תל אביב']) if (!names.includes(x)) names.unshift(x);
  return (cityCache = { src: places, names, set: new Set(names.map((x) => x.replace(/^קריית/, 'קרית'))), words: new Set(names.slice(0, 400).flatMap((x) => x.split(/[\s-]/)).filter((x) => x.length > 2)) });
}
const isCity = (t, c) => c.set.has(t.replace(/^קריית/, 'קרית'));
// "רמת 2[": העיר נקראה משובש. משלימים רק אם יש בה תו שלא יכול להיות בשם של עיר, ורק לעיר באותו אורך שמתחילה אותו דבר
function fixCity(t, c) {
  if (!/[\[\]{}\d$#@*]/.test(t) || !/^[א-ת]{2,}/.test(t) || /\d{2,}/.test(t)) return t;
  const near = c.names.find((n) => n.length === t.length && [...n].every((ch, i) => ch === t[i] || !/[א-ת\s"׳']/.test(t[i])));
  return near || t;
}
const clean = (t) => t.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[|~_=<>\\^{}©®°»«]+/g, ' ').replace(/\s+/g, ' ').trim();

// מחברים שורות שנשברו באמצע משפט, כדי שמקום או שם לא ייחתכו. [{t, i}]
const onlyWhen = (t) => /[א-תa-z\d]/i.test(t) && (t.match(/[א-תa-z]{2,}/gi) || []).every((w) => /^(?:ב?שע(?:ה|ות)|ב?תאריך|ב?יום|ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת|ה?קרוב|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|satur|sat)(?:day)?|am|pm|at|on|st|nd|rd|th)$/i.test(w) || HE_MON.some((m) => new RegExp('^[בל]?(?:' + m + ')$').test(w)) || EN_MON.some((m) => w.toLowerCase().startsWith(m)));
function sentences(L) {
  const max = Math.max(...L.map((l) => l.t.length)), wd = L.filter((l) => l.words && l.words.length), L0 = Math.min(...wd.map((l) => Math.min(...l.words.map((x) => x.x0)))), R0 = Math.max(...wd.map((l) => Math.max(...l.words.map((x) => x.x1)))), out = [], own = (t) => PLACE_KEY.test(t) || NAME_KEY.test(t) || /^[^\s:]{2,12}(?:\s[^\s:]{2,10})?:\s/.test(t);
  // השורה נשברה כי המילה הבאה לא נכנסה: אין לידה מקום פנוי ברוחב של המילה הראשונה בשורה הבאה
  const wrapped = (a, b) => { if (!a.words || !a.words.length || !b.words || !b.words.length) return null; const used = Math.max(...a.words.map((x) => x.x1)) - Math.min(...a.words.map((x) => x.x0)), w = b.words[0]; return R0 - L0 - used < (w.x1 - w.x0) * 1.15 && Math.abs(a.h - b.h) < 0.45 * Math.max(a.h, b.h); };
  L.forEach((l, i) => {
    const p = out[out.length - 1], last = p && p.last, fit = i && p ? wrapped(L[i - 1], l) : null;
    const go = p && !own(l.t) && (/^[a-z]/.test(l.t) && !/[.!?:]$/.test(last) || !FILLER.test(l.t) && !(FILLER.test(last) && !DANGLING.test(last))) && !/^(?:שלום|היי|הי|לקוח|hi|hello|dear)(?![א-תa-z])/i.test(l.t) && !(/^[A-Z]/.test(l.t) && !DANGLING.test(last) && !/,$/.test(last) && !(fit && (/,/.test(last) || PLACE_KEY.test(p.t)))) && (DANGLING.test(last) || (/,$/.test(last) && !/^(?:הורים|דיירים|שלום|היי|hi|hello|dear)/i.test(last)) || /(?:^|\s)(?:בשעה|ביום|בתאריך|ב)$/.test(last) || (STREET.test(' ' + last) && !/\d/.test(last) && /^\d{1,3}(?:[,.]|$)/.test(l.t)) || (/(?:^|[\s,])ב?(?:קומה|חדר|כיתה|בניין|אולם|שער)$/.test(last) && /^\d/.test(l.t)) || (/^[a-z]/.test(l.t) && !/[.!?:]$/.test(last)) || (!/[.!?:]$/.test(last) && !onlyWhen(l.t) && !onlyWhen(last) && (fit === null ? last.length >= 24 && !own(last) && last.length >= max * 0.72 : fit)));
    if (go) { p.t += ' ' + l.t; p.last = l.t; p.n++; } else out.push({ t: l.t, last: l.t, i, n: 1 });
  });
  return out;
}
const trimP = (t) => t.replace(/\s['׳"״]?[א-ת]?['׳"״]?[א-ת]?$/, (x) => (/['׳"״]/.test(x) && x.trim().length < 3 && !/[א-ת]['׳]$/.test(x) ? '' : x)).replace(/^[\s,.:;\-–)]+|[\s,.:;\-–(]+$/g, '').replace(/\s+/g, ' ');
// שם המקום, ואחריו רק חלקים שהם באמת כתובת: רחוב ומספר, עיר, קומה, חדר
function placeParts(text, c) {
  const end = text.search(/(?:[!?]|\.(?!\d))(?:\s|$)|\s\|\s/), parts = (end >= 0 ? text.slice(0, end) : text).split(/,\s*/), out = [];
  for (const [k, raw] of parts.entries()) {
    let p = trimP((' ' + raw).replace(PLACE_STOP, '')); p = fixCity(p, c); if (!p) break;
    if (k && !(isCity(p, c) || MORE_PLACE.test(p) || STREET.test(' ' + p) || STREET_EN.test(p) || /^[א-ת"׳'\s\-]{2,25}\s\d{1,4}[א-ת]?(?:\s[א-ת\s]{2,20})?$/.test(p) || /^[A-Z][a-z]+(?: [A-Z][a-z]+)?$/.test(p))) break;
    out.push(p); if (trimP(raw) !== p && !/[\[\]{}]/.test(raw)) break; // אחרי הפרט הזה כבר מתחיל משהו אחר
  }
  return out.join(', ');
}
function findPlace(S, c) {
  // שדה מפורש. "מקום" ו"כתובת" בשתי שורות: שניהם
  const keys = []; for (const s of S) { const x = PLACE_KEY.exec(s.t); if (x && x[1].length > 2 && !timesIn(x[1]).length && !/https?:|www\./i.test(x[1])) { const parts = x[1].split(/,\s*/).map((p) => fixCity(trimP((' ' + p).replace(/\s(?:טלפון|טל['׳]|לפרטים|לביטול|לאישור|שורה \d|כיסא|מושב|seat|row|יש|נא|להגיע|להביא)(?![א-ת])[^]*$/, '')), c)).filter(Boolean).join(', '); if (parts && !keys.some((k) => k.includes(parts))) keys.push(parts); } }
  if (keys.length) return keys.slice(0, 2).join(', ').slice(0, 120);
  let best = null; const put = (t, s) => { if (t && t.length > 2 && (!best || s > best.s)) best = { t, s }; };
  S.forEach((s, i) => {
    if (/https?:|www\.|@/.test(s.t)) return;
    // שורה שכולה כתובת: "שם המקום, רחוב 12, עיר", גם בלי המילה רחוב
    const w = /^([^,\d:|]{3,40}, )?((?:ב?רחוב |שדרות |דרך |שד['׳] |רח['׳] )?[א-ת][א-ת"׳'\s-]{2,24} \d{1,3}[א-ת]?)(?:,\s*|\s)([א-ת][א-ת\s-]{1,18}?)(?:[.,]\s*((?:קומה|בניין|כניסה|דירה) [^,.]{1,8}))?[.!]?$/.exec(s.t);
    if (w && isCity(w[3].trim(), c) && !onlyWhen(w[2].replace(/\d/g, '')) && !(w[1] && (timesIn(w[1]).length || NAME_HINT.test(' ' + w[1]))) && !NAME_HINT.test(' ' + w[2])) { put(trimP(s.t).replace(/^ב(?=[א-ת]{3})/, (b) => (new RegExp('^(?:' + VENUE + '|' + AREA + '|רחוב)(?![א-ת])').test(trimP(s.t).slice(1)) ? '' : b)), 6 - i * 0.01); s.place = trimP(s.t); return; }
    let x = START_PLACE.exec(s.t) || NUM_PLACE.exec(s.t); const y = IN_PLACE.exec(s.t); if (y && (!x || y.index < x.index)) x = y;
    let t = x ? placeParts(x[1], c) : '', v = x ? 3 : 0;
    // שם כללי בלי פרט ("בית") הוא לא מקום
    if (t && !/\s|\d/.test(t) && !(/^(?:קליניק|מרפאה|מספרה|מסעדה)/.test(t) && STREET.test(s.t))) { t = ''; v = 0; }
    const st = STREET.exec(s.t); if (st) { const a = placeParts(s.t.slice(st.index).replace(/^[\s,(]+/, '').replace(/^ב(?=רחוב|רח['׳]|שדרות|דרך|כיכר)/, ''), c); if (!t) { t = a; v = 3; } else { if (!t.includes(a)) t = t.split(', ').filter((q) => !a.includes(q)).concat(a).join(', '); v = 5; } }
    if (!t && STREET_EN.test(s.t)) { const ps = s.t.split(/,\s*/), k = ps.findIndex((p) => STREET_EN.test(p)); ps[Math.max(0, k - 1)] = ps[Math.max(0, k - 1)].replace(/^.*\bat\s+(?=\D)/i, ''); t = trimP(ps.slice(Math.max(0, k - 1), k + 3).join(', ').replace(PLACE_STOP, '')); v = 4; }
    if (!t && (x = VENUE_EN.exec(s.t)) && !/^(?:sun|mon|tue|wed|thu|fri|sat)/i.test(x[1])) { t = x[1]; v = 3; }
    if (!t && (x = PLACE_EN.exec(s.t))) { t = x[1]; v = 2; }
    if (t) { if (/\d/.test(t)) v += 0.5; if (t.split(',').some((p) => isCity(p.trim(), c))) v += 1; put(t, v - i * 0.01); s.place = t; }
  });
  // שם המקום בשורה אחת, והרחוב והעיר בשורה אחרת
  if (best) { const other = S.map((s) => s.place).filter((t) => t && t !== best.t && !best.t.includes(t)), street = STREET.test(' ' + best.t), join = !(street && START_PLACE.test(' ' + best.t)) && other.find((t) => STREET.test(' ' + t) !== street && (street || STREET.test(' ' + t)) && !/^(?:terminal|gate|room)/i.test(t)); if (join) best.t = street ? join + ', ' + best.t : best.t + ', ' + join; }
  return best ? best.t.slice(0, 120) : '';
}
function findTitle(S, L0, loc) {
  // גובה האות עצמה: ל׳ עולה מעל השורה ו-ן׳ יורדת מתחתיה, ושורה כזאת נראית "גדולה" בלי שהיא כותרת
  const L = L0.map((l) => (l.h ? { ...l, h: l.h / (1 + (/[לa-zA-Z\d]/.test(l.t) ? 0.22 : 0) + (/[ןךףץקgjpqy]/.test(l.t) ? 0.22 : 0)) } : l));
  const bare = (t) => clean((' ' + t).replace(NAME_END, '')).replace(/[\s,.:;!\-–]+$|^[\s,.:;!\-–]+/g, '').replace(/\s(?:ב|בתאריך|ביום|בשעה|נקבע|נקבעה|ל|עם|ה|הקרוב|on|at)$/g, '');
  // חתונתם של → חתונה של; "זימון לבדיקה" → "בדיקה"
  const nice = (t) => FIX_WORD.reduce((a, [r, w]) => a.replace(r, w), t.replace(/^(?:(?:אפשר|אולי|בוא|בואו|צריך|רציתי|רוצה|אשמח)\s)*לקבוע\s+/, '').replace(/^(?:reminder|(?:updated )?invitation|accepted)[:\s]+(?=\S)/i, '').replace(/^חתונת(?:ם|נו|ן)(?= של)/, 'חתונה').replace(/^(?:תזכורת[: ]\s*(?:ל(?=[א-ת]))?|תזכורת$)/, '').replace(/^(?:ה?זימון|(?:ה?נכם |ה?נך |הינכם |אתם )?מוזמנ(?:ים|ות|ת)?|הזמנה) ל(?=(?:יום ה?הולדת|[א-ת]{3,}))/, '')).trim();
  for (const s of S) { const x = NAME_KEY.exec(s.t); if (x && !NOISE.test(x[1])) { const t = nice(bare(x[1])); if (t) return { title: t.slice(0, 80), how: 3 }; } }
  const hs = L.map((l) => l.h || 0).filter(Boolean).sort((a, b) => a - b), ws = L.filter((l) => (l.t.match(/[א-תa-z]{2,}/gi) || []).length > 1).map((l) => l.h || 0).filter(Boolean).sort((a, b) => a - b), mid = Math.max(hs[hs.length >> 1] || 0, ws[ws.length >> 1] || 0), big = hs[hs.length - 1] || 0; let best = null;
  const put = (t, s, how) => { t = nice(t); if (t.length > 2 && !NOISE.test(t) && !FILLER.test(t) && (!best || s > best.s)) best = { t, s, how }; };
  const skip = (t) => onlyWhen(t) || NOISE.test(t) || FILLER.test(t) || /https?:|www\.|@/.test(t) || PLACE_KEY.test(t);
  // כותרת: שורה שגדולה בבירור מהשאר. "הזמנה מעוצבת" מתחילה לפעמים בברכה גדולה, ולכן ברכות לא נספרות
  // כותרת שנמשכת על שתי שורות גדולות: לוקחים את שתיהן
  const large = (l) => mid && l.h >= mid * 1.3 && l.h >= big * 0.7, used = new Set();
  S.forEach((s) => { const g = L.slice(s.i, s.i + s.n); if (s.n > 1 && g.every(large)) { g.forEach((_, k) => used.add(s.i + k)); if (!skip(s.t) && !STREET.test(' ' + s.t)) put(bare(s.t), 70 + s.i * -0.5, 2); } });
  L.forEach((l, i) => { if (!used.has(i) && mid && l.h >= mid * 1.3 && l.h >= big * 0.75 && !skip(l.t) && !DANGLING.test(l.t) && !timesIn(l.t).length && !STREET.test(' ' + l.t) && !new RegExp('^ב(?:' + VENUE + '|' + AREA + ')(?![א-ת])').test(l.t) && (l.t.match(/[א-תa-z]/gi) || []).length > 2) put(bare(l.t), (loc && loc.startsWith(bare(l.t)) ? 18 : 60) + (l.h / big) * 10 - i * 0.5, 2); });
  const head = best;
  S.forEach((s, i) => {
    if (/https?:|www\.|@/.test(s.t) || (FILLER.test(s.t) && s.t.split(' ').length < 4)) return;
    let x = PLACE_KEY.test(s.t) ? null : NAME_HINT.exec(s.t); if (x) { let t = bare(x[1].replace(/([א-ת0-9"׳'])[,:](?=\s)[^]*$/, (a, b) => { const r = trimP(bare(a.slice(b.length + 1))), few = r.split(' ').length <= 5 && !/\d/.test(r) && !onlyWhen(r) && !START_PLACE.test(' ' + r) && !STREET.test(' ' + r); // "הצגה: כיפה אדומה", "תור לד"ר מזרחי, אף אוזן גרון"
      return few && (a[b.length] === ':' || (/^(?:תור|בדיק)/.test(x[1]) && !/(?:^|\s)(?:נא|יש|לא|ת[א-ת]{4,})(?:\s|$)/.test(r))) ? b + a[b.length] + ' ' + r : b; })); const v = START_PLACE.exec(t) || IN_PLACE.exec(t); if (v && v.index > 3 && /^[\s,(]ב/.test(t.slice(v.index))) t = trimP(t.slice(0, v.index)); put(t, (head && t.length > head.t.length && t.includes(head.t) ? 90 : 50) - i * 0.5 + (/\s/.test(t) ? 4 : 0), 2); }
    if ((x = HINT_EN.exec(s.t))) put(bare(x[1]), 48 - i * 0.5, 2);
  });
  if (best) return { title: best.t.slice(0, 80), how: best.how };
  // בלי סימן ברור: השורה הראשונה שיש בה מילים והיא לא ברכה, לא זמן ולא המקום
  S.forEach((s, i) => { const t = bare(s.t), n = (t.match(/[א-תa-z]/gi) || []).length, l = L[s.i]; if (skip(s.t) || skip(t) || n < 3 || n < t.length * 0.5) return; put(t, 20 - i * 1.2 + (big && l.h > mid * 1.18 ? (l.h / big) * 8 : 0) - (loc && loc.startsWith(t) ? 8 : 0) - (STREET.test(' ' + s.t) || STREET_EN.test(s.t) ? 9 : 0) - (t.length > 45 ? 4 : 0) - (/[:]$/.test(s.t) ? 2 : 0) + (l.conf ? l.conf / 50 : 0), 1); });
  return best ? { title: best.t.slice(0, 80), how: 1 } : { title: '', how: 0 };
}

/** lines: [{t, h?, conf?}] או טקסט רגיל. מחזיר שדות לטופס, ורשימה של מה שנמצא (found). */
export function eventFromImage(src, now = Date.now(), places = '') {
  const L = (Array.isArray(src) ? src : String(src || '').split(/\r?\n/).map((t) => ({ t }))).map((x) => ({ ...x, t: clean(x.t || '').replace(/(^|\s)[.,;]+(?=(?:[01]?\d|2[0-3]):[0-5]\d(?!\d))/g, '$1') })).filter((x) => x.t && (x.conf === undefined || x.conf > 25)); // סוף משפט שנדבק לשעה: .08:20
  if (!L.length) return null;
  for (const l of L) l.t = fixNumbers(fixLetters(l.t, cityList(places)), now);
  // "ביום" בסוף שורה ו"שישי" או תאריך בתחילת הבאה
  for (let i = 0; i + 1 < L.length; i++) {
    const x = /(?:^|\s)(ל?ב?יום|ב?תאריך)$/.exec(L[i].t);
    if (x && new RegExp('^(?:' + HE_DOW.join('|') + ')(?![א-ת])|^\\d{1,2}[./]\\d').test(L[i + 1].t)) { L[i].t = L[i].t.slice(0, x.index).trim() || '-'; L[i + 1].t = x[1] + ' ' + L[i + 1].t; }
  }
  // שורה שנשברה באמצע: "בשעה 7" ואז "בערב", או "בשעה" ואז "08:20"
  for (let i = 0; i + 1 < L.length; i++) {
    const x = /^(בערב|בצהריים|אחה"צ|אחר הצהריים|בלילה|בבוקר)(?![א-ת])/.exec(L[i + 1].t);
    if (x && /(?:בשעה|שעה)[\s:]*\d{1,2}(?::\d\d)?$/.test(L[i].t)) { L[i].t += ' ' + x[1]; L[i + 1].t = L[i + 1].t.slice(x[0].length).trim() || '-'; }
  }
  // המקף של הטווח קפץ לפני השעה בסוף השורה: "-10:00" ואז "12:00"
  for (let i = 0; i + 1 < L.length; i++) if (/^\d{1,2}:[0-5]\d(?!\d)/.test(L[i + 1].t) && !/\d:\d\d.*[-–]\s?\d{1,2}:\d\d$/.test(L[i].t)) L[i].t = L[i].t.replace(/(?<=^|\s)[-–]\s?(\d{1,2}:[0-5]\d)$/, '$1 -');
  // טווח שנשבר בין שורות: "11:00 -" ואז "12:30"
  for (let i = 0; i + 1 < L.length; i++) {
    const x = /^(?:(?:[-–—]|ל-?|עד)\s*)?((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:am|pm))?)(?![\d:\/])/i.exec(L[i + 1].t);
    if (x && /(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:am|pm))?\s*[-–—]$/i.test(L[i].t) || (x && /^(?:ל|עד)/.test(L[i + 1].t) && /(?:[01]?\d|2[0-3]):[0-5]\d$/.test(L[i].t))) { L[i].t += (/[-–—]$/.test(L[i].t) ? ' ' : ' - ') + x[1]; L[i + 1].t = L[i + 1].t.slice(x[0].length).trim() || '-'; }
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
    for (const t of timesIn(l.t)) times.push({ ...t, i, s: (t.at < 3 && tail(i, /(?:בשעה|בשעות|שעה|שעות)[\s:]*$/) ? Math.max(4, t.score) : t.score) - (rest.length < 2 && t.h2 === undefined ? 1 : 0) - (/✓|נשלח|נראה|עודכן|sent|seen/i.test(l.t) ? 2 : 0) + (/תחילת|מתחיל|departure|depart|המראה|starts/i.test(l.t.slice(0, t.at)) ? 3 : /שערים|דלתות|doors|gate|boarding|להגיע/i.test(l.t.slice(0, t.at)) ? -2 : 0) });
  });
  dates.sort((a, b) => b.s - a.s || a.i - b.i);
  const D = dates[0] && dates[0].s > -2 ? dates[0] : null;
  // בדיקה עצמית: היום בשבוע שכתוב ליד התאריך חייב להתאים. "יום שישי, 9 בינואר" כשה-9 הוא שבת: ספרה נבלעה (29)
  let clash = false;
  if (D && !D.word) {
    const near = L[D.i].t + (D.at < 3 && D.i ? ' ' + L[D.i - 1].t : ''), x = new RegExp(NOTHEB + '(?:ל|ב)?יום\\s*(' + HE_DOW.join('|') + '|[א-ו][\'׳])').exec(near), dow = x ? (HE_DOW.includes(x[1]) ? HE_DOW.indexOf(x[1]) : 'אבגדהו'.indexOf(x[1][0])) : -1;
    if (dow >= 0 && new Date(D.y, D.m - 1, D.d).getDay() !== dow) {
      clash = true; const fit = Array.isArray(src) && D.d < 10 ? [10, 20, 30].map((k) => k + D.d).filter((d) => { const t = new Date(D.y, D.m - 1, d); return t.getMonth() === D.m - 1 && t.getDay() === dow; }) : [];
      if (fit.length === 1) D.d = fit[0];
    }
  }
  if (D) for (const t of times) { if (t.i === D.i) t.s += 2; else if (Math.abs(t.i - D.i) <= 2) t.s += 1; }
  times.sort((a, b) => b.s - a.s || a.i - b.i);
  // כתוב "בשעה" ואחריה מספר שלא נקרא נכון: עדיף בלי שעה מאשר שעה אחרת מהצילום (למשל שעת השליחה של המייל)
  const lost = L.some((l) => /(?:בשעה|בשעות|שעה|שעות)[\s:]*\d[\d.,:]*[:.]\d/.test(l.t) && !timesIn(l.t).length);
  const T = times[0] && times[0].s >= 1 && !(lost && times[0].score < 4) ? times[0] : null;
  // "התחלה 18:00" ו"סיום 20:00" בשתי שורות
  let end2 = null;
  if (T && T.h2 === undefined) { const e = times.find((t) => t !== T && /סיום|עד|end|until|arriv|נחיתה/i.test(L[t.i].t.slice(0, t.at)) && t.h * 60 + t.mi > T.h * 60 + T.mi); if (e) end2 = e; }

  const S = sentences(L), cities = cityList(places), loc = findPlace(S, cities), { title, how } = findTitle(S, L, loc);
  const found = [title && 'שם', D && 'תאריך', T && 'שעה', loc && 'מקום'].filter(Boolean);
  const notes = L.map((l) => l.t).join('\n').slice(0, 2000), out = { title, location: loc, notes, rrule: '', found, clash, sure: how >= 2 };
  const b = D ? [D.y, D.m, D.d] : null, n0 = new Date(now), [y, m, d] = b || [n0.getFullYear(), n0.getMonth() + 1, n0.getDate()];
  if (!T) return { ...out, dated: !!D, allDay: !!D, begin: Date.UTC(y, m - 1, d), end: Date.UTC(y, m - 1, d) + DAY };
  const begin = new Date(y, m - 1, d, T.h, T.mi).getTime(), e = T.h2 !== undefined ? [T.h2, T.mi2] : end2 ? [end2.h, end2.mi] : null;
  const len = /(?:משך|למשך|duration)[^\d]{0,14}(\d{1,3})\s*(דק|שע|min|h)/i.exec(L.map((l) => l.t).join(' ')), span = len && +len[1] ? +len[1] * (/דק|min/i.test(len[2]) ? 60000 : 3600000) : 0;
  let end = e ? new Date(y, m - 1, d, e[0], e[1]).getTime() : begin + (span && span <= 12 * 3600000 ? span : 3600000);
  if (end <= begin) end += DAY;
  return { ...out, dated: !!D, timed: true, allDay: false, begin, end };
}

// הכנת התמונה, בכל גודל שמבקשים (k, ביחס למקור): שחור על לבן, ובצילום מסך בלי שורת המצב של הטלפון (השעון שם הוא לא שעת האירוע)
async function prepare(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    const W = im.naturalWidth, H = im.naturalHeight, top = H / W > 1.7 ? Math.round(H * 0.035) : 0, h0 = H - top;
    return { W, H: h0, make: (k, soft) => draw(im, W, h0, top, k, soft) };
  } finally { URL.revokeObjectURL(url); }
}
// soft: בלי הלבנה, רק אפור (והיפוך של מצב לילה). שתי הקריאות טועות במקומות שונים, ולכן ביחד הן מדויקות יותר
function draw(im, W, h0, top, k0, soft) {
    const k = Math.min(k0, Math.sqrt(6e6 / (W * h0))), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(h0 * k));
    // הקטנה גדולה בבת אחת מוחקת קווים דקים (הזנב של ב׳): מקטינים בחצאים
    let from = im, sy = top, sw = W, sh = h0;
    while (sw / w > 2) { const q = document.createElement('canvas'); q.width = Math.round(sw / 2); q.height = Math.round(sh / 2); const z = q.getContext('2d'); z.imageSmoothingQuality = 'high'; z.fillStyle = '#fff'; z.fillRect(0, 0, q.width, q.height); z.drawImage(from, 0, sy, sw, sh, 0, 0, q.width, q.height); from = q; sy = 0; sw = q.width; sh = q.height; }
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(from, 0, sy, sw, sh, 0, 0, w, h);
    // אפור, ומצב לילה (רוב התמונה כהה) הופך לטקסט כהה על רקע בהיר
    const px = x.getImageData(0, 0, w, h), p = px.data; let sum = 0;
    for (let i = 0; i < p.length; i += 4) { const v = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8; p[i] = p[i + 1] = p[i + 2] = v; sum += v; }
    const inv = sum / (p.length / 4) < 115; // ובועות הודעה וצללים מתלבנים, אחרת הטקסט נבלע ברקע שלהם
    if (soft) { if (inv) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i]; x.putImageData(px, 0, 0); c.k = k; return c; }
    const hist = new Uint32Array(256); for (let i = 0; i < p.length; i += 4) hist[inv ? 255 - p[i] : p[i]]++;
    let mid = 0; for (let n = 0; n < p.length / 8 && mid < 255; mid++) n += hist[mid]; // גוון הרקע: האמצע של כל הנקודות
    const white = Math.max(90, Math.min(190, mid * 0.92)), k2 = 255 / (white - 30);
    for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = ((inv ? 255 - p[i] : p[i]) - 30) * k2;
    x.putImageData(px, 0, 0); c.k = k;
    return c;
}

const order = (l) => { if (l.words && /[א-ת]{2}/.test(l.t) && !/[a-z]{2}/i.test(l.t) && l.words.filter((x) => /\d/.test(x.t)).length < 2) { const w = [...l.words].sort((x, y) => y.x1 - x.x1); if (w.some((x, i) => x !== l.words[i])) { l.words = w; l.t = w.map((x) => x.t).join(' '); } } };
// ביטחון של שורה: ממוצע לפי אורך המילים. מילה אחת מטושטשת לא מוחקת שורה שלמה
const sure = (l) => { const n = l.words.reduce((a, x) => a + x.t.length, 0); if (n) l.conf = l.words.reduce((a, x) => a + x.conf * x.t.length, 0) / n; };
const linesOf = (data, k = 1) => {
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) out.push({ t: l.text.trim(), h: (l.bbox.y1 - l.bbox.y0) / k, y: l.bbox.y0 / k, conf: l.confidence, words: (l.words || []).map((x) => ({ t: x.text, conf: x.confidence, x0: x.bbox.x0 / k, x1: x.bbox.x1 / k, y: x.bbox.y0 / k, h: (x.bbox.y1 - x.bbox.y0) / k })) });
  // שורה עברית שמספר מתוכה נקרא ",40" בתחילתה: הסדר התהפך. מסדרים מימין לשמאל לפי המקום בתמונה
  for (const l of out) if (l.words.some((x) => /^[,.]\d/.test(x.t)) && /[א-ת]{2}/.test(l.t) && !/[a-z]{2}/i.test(l.t)) {
    l.words = [...l.words].sort((x, y) => y.x1 - x.x1).map((x) => ({ ...x, t: x.t.replace(/^([,.])(\d+)$/, '$2$1') })); l.t = l.words.map((x) => x.t).join(' ');
  }
  // שורה עברית עם מספר אחד לכל היותר: הסדר הנכון הוא תמיד מימין לשמאל, לפי המקום בתמונה
  for (const l of out) {
    // שעה שנקראה בשתי מילים: "08:" ו"20"
    for (let i = 0; i + 1 < l.words.length; i++) { const [a, b] = [l.words[i], l.words[i + 1]].sort((p, q) => p.x0 - q.x0); if (/^(?:[01]?\d|2[0-3]):$/.test(a.t) && /^[0-5]\d$/.test(b.t) && b.x0 - a.x1 < a.x1 - a.x0) { l.words.splice(i, 2, { ...a, t: a.t + b.t, conf: Math.min(a.conf, b.conf), x1: b.x1 }); l.t = l.words.map((x) => x.t).join(' '); } }
    // שעה ותאריך שנדבקו למילה אחת: "13:00,10.01.2027"
    l.words = l.words.flatMap((x) => { const g = /^(\d{1,2}:\d\d),(\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4})$|^(\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}),(\d{1,2}:\d\d)$/.exec(x.t); if (!g) return [x]; const p = g[1] || g[3], q = g[2] || g[4], m = x.x0 + (x.x1 - x.x0) * (p.length + 0.5) / x.t.length; return [{ ...x, t: p, x1: m }, { ...x, t: q, x0: m }]; });
  }
  out.forEach(order); out.forEach(sure);
  // ספרה בודדת שעומדת בקצה השמאלי של שורה עברית היא סוף השורה, גם אם המנוע כתב אותה ראשונה
  for (const l of out) if (l.words.length > 2 && /^\d{1,2}[.,]?$/.test(l.words[0].t) && /[א-ת]{2}/.test(l.t) && l.words.slice(1).every((x) => x.x0 > l.words[0].x0)) { l.words.push(l.words.shift()); l.t = l.words.map((x) => x.t).join(' '); }
  return out;
};
const NUM = /(?<![\d.\/:])(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:\s?[-–]\s?(?:[01]?\d|2[0-3]):[0-5]\d)?|(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])(?:\/(?:20)?\d\d)?|(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.(?:20)?\d\d)(?![\d\/:])/;
/** משלים בשורות העברית תאריכים ושעות שנקראו רק בקריאת המספרים, במקום הנכון בשורה */
export function addNumbers(heb, eng) {
  for (const e of eng) for (const n of e.words) {
    // מספר בית שנקרא כאות בודדת (5 → פ): רק אחרי רחוב, ורק כשהקריאה של המספרים בטוחה
    if (n.conf > 70 && /^\d{1,3}[.,]?$/.test(n.t)) { const my = e.y + e.h / 2, hl = heb.find((x) => my > x.y && my < x.y + x.h), one = hl && hl.words.find((x) => /^[א-ת][.,]?$/.test(x.t) && Math.min(x.x1, n.x1) - Math.max(x.x0, n.x0) > 0.5 * (n.x1 - n.x0)); if (one && STREET.test(' ' + hl.t)) { one.t = n.t.replace(/[.,]$/, '') + (/[.,]$/.exec(one.t) || [''])[0]; hl.t = hl.words.map((x) => x.t).join(' '); } }
    const nt = n.t.replace(/^[.,;]+(?=\d)/, ''), short = /^(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])(?=[.,;]?$)/.exec(nt); // סימן פיסוק נדבק למספר: .08:20
    const m = NUM.exec(nt) || short; if (!m) continue;
    const mid = e.y + e.h / 2, l = heb.find((x) => mid > x.y && mid < x.y + x.h); if (!l || !l.words.length) continue;
    const flat = (t) => t.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\s]/g, ''); if (flat(l.t).includes(flat(m[0]))) continue;
    const over = (x) => Math.min(x.x1, n.x1) - Math.max(x.x0, n.x0) > 0.4 * Math.min(x.x1 - x.x0, n.x1 - n.x0), hit = l.words.filter((x) => over(x) && !((x.t.match(/[א-ת]/g) || []).length > 2 && Math.min(x.x1, n.x1) - Math.max(x.x0, n.x0) < 0.35 * (x.x1 - x.x0)));
    // תאריך קצר (14.1) נראה גם כמו מחיר: רק אם בעברית נשאר ממנו שבר באותו מקום
    // "ביום חמישי, 7.1, בשעה 19:00" שנקרא "1, בשעה": גם בביטחון נמוך, אם זה בדיוק אותו מקום, הספרה מופיעה בתאריך, ויש לידו יום או שעה
    if (m === short && n.conf < 70) { const h = hit[0], d = hit.length === 1 && flat(h.t).replace(/\D/g, ''), pre = heb[heb.indexOf(l) - 1], same = d && Math.min(h.x1, n.x1) - Math.max(h.x0, n.x0) > 0.85 * Math.max(h.x1 - h.x0, n.x1 - n.x0); if (!(same && m[0].replace('.', '').includes(d) && new RegExp('בשעה|' + HE_DOW.join('|')).test(l.t + ' ' + (pre ? pre.t : '')))) continue; }
    if (m === short && !(hit.length === 1 && /^[.,]?\d{1,2}[.,]?$/.test(flat(hit[0].t)))) continue;
    // ביטחון נמוך: רק אם המבנה מלא (08:20) ובעברית נקרא באותו מקום שבר של מספר
    if (m !== short && n.conf < 55 && !(m[0].length >= 5 && hit.length && hit.every((x) => /^[\d.,:\/\-]{1,5}$/.test(flat(x.t)) || (/^(?:\d{3,}[:.]\d\d|\d+\/\d+\/\d+)[.,;]?$/.test(flat(x.t)) && !NUM.test(flat(x.t)))))) continue; // או שעה או תאריך שלא קיימים: 1393:15, 20/702/2027
    // באותו מקום כבר נקרא תאריך או שעה בביטחון גבוה יותר, או מילה בעברית: לא נוגעים
    if (hit.some((x) => (NUM.test(x.t) && x.conf >= n.conf) || (x.t.match(/[א-ת]/g) || []).length > 2)) continue;
    const c = (n.x0 + n.x1) / 2, rtl = /[א-ת]/.test(l.t), rest = l.words.filter((x) => !hit.includes(x) || (/^[-–]$/.test(x.t) && timesIn(l.t).length)); // המקף של טווח נשאר
    let at = rest.findIndex((x) => (rtl ? (x.x0 + x.x1) / 2 < c : (x.x0 + x.x1) / 2 > c)); if (at < 0) at = rest.length;
    rest.splice(at, 0, { t: m[0], conf: n.conf, x0: n.x0, x1: n.x1 }); l.words = rest; l.t = rest.map((x) => x.t).join(' ');
  }
}
/** שתי קריאות של אותה תמונה בשני גדלים: לכל מילה נשארת הקריאה הבטוחה יותר */
export function mergeReads(a, b) {
  for (const l of b) {
    const mid = l.y + l.h / 2, to = a.find((x) => mid > x.y && mid < x.y + x.h && x.y + x.h / 2 > l.y && x.y + x.h / 2 < l.y + l.h) || a.find((x) => x.conf < l.conf - 20 && Math.min(x.y + x.h, l.y + l.h) - Math.max(x.y, l.y) > 0.5 * Math.min(x.h, l.h));
    if (!to) { if (l.conf > 65 && !a.some((x) => mid > x.y && mid < x.y + x.h)) { const at = a.findIndex((x) => x.y > l.y); a.splice(at < 0 ? a.length : at, 0, l); } continue; }
    if (l.conf > 70 && l.conf > to.conf + 20) { Object.assign(to, l); continue; } // כל השורה נקראה טוב בהרבה בקריאה האחרת
    let hit = false;
    // מספר שלם בקריאה אחת, ושברים של מספר באחרת: "22.1" מול "1." ו"22"
    for (const w of l.words) if ((NUM.test(w.t) || /^\d{1,2}\.\d{1,2}$/.test(w.t)) && w.conf > 80) { const p = to.words.filter((x) => Math.min(x.x1, w.x1) - Math.max(x.x0, w.x0) > 0.6 * (x.x1 - x.x0)); if (p.length && p.every((x) => /^[\d.,:\/-]{1,5}$/.test(x.t) && !NUM.test(x.t)) && p.reduce((n, x) => n + x.t.replace(/\D/g, '').length, 0) <= w.t.replace(/\D/g, '').length + 1) { to.words.splice(to.words.indexOf(p[0]), 1, { ...w }); to.words = to.words.filter((x) => !p.includes(x)); hit = true; } }
    for (const w of l.words) {
      const same = to.words.filter((x) => Math.min(x.x1, w.x1) - Math.max(x.x0, w.x0) > 0.7 * Math.max(x.x1 - x.x0, w.x1 - w.x0));
      const en = /^[a-z][a-z'’.,]*$/i.test(w.t); // מילה באנגלית מתוך הקריאה הדו-לשונית
      const good = (t) => { const x = NUM.exec(t); return !!x && (!/20\d\d/.test(t) || /20[23]\d/.test(t)); };
      if (same.length === 1 && w.t !== same[0].t && (good(w.t) && w.conf > 60 && /^[\d.,:\/-]{1,}$/.test(same[0].t) && !good(same[0].t)) ) { Object.assign(same[0], w); hit = true; continue; }
      if (same.length === 1 && w.t !== same[0].t && !(good(same[0].t) && !good(w.t)) && (en ? w.conf > 85 && w.t.length > 2 && same[0].conf < 70 : w.conf > same[0].conf + 15 || /[a-z]{2}/i.test(same[0].t))) { Object.assign(same[0], w); hit = true; }
    }
    if (hit) { to.t = to.words.map((x) => x.t).join(' '); order(to); sure(to); }
  }
  return a;
}
const BODY = 16, FIRST = 620; // גובה מילה (בפיקסלים) שבו הקורא הכי מדויק, ורוחב לקריאה הראשונה
let ocrWorker = null;
/** קורא את הטקסט שבתמונה. base: הכתובת של קובצי המנוע. onStep(0..100) להתקדמות. */
export async function readImage(file, base, onStep = () => {}) {
  const pic = await prepare(file);
  if (!ocrWorker) {
    ocrWorker = (async () => {
      const m = await import(base + 'tesseract.esm.min.js'), T = m.default || m;
      const w = await T.createWorker(['heb', 'eng'], 1, { workerPath: base + 'worker.min.js', corePath: base.replace(/\/$/, ''), langPath: base.replace(/\/$/, ''), gzip: true, logger: (x) => w0.log(x), errorHandler: () => {} });
      return w;
    })();
    ocrWorker.catch(() => { ocrWorker = null; });
  }
  let from = 25, len = 25; w0.log = (x) => onStep(x.status === 'recognizing text' ? from + Math.round(x.progress * len) : Math.min(from, Math.round((x.progress || 0) * 25)));
  const w = await ocrWorker, read = async (c) => { const { data } = await w.recognize(c, {}, { text: true, blocks: true }); return { data, lines: linesOf(data, c.k) }; };
  const c1 = pic.make(Math.min(3, FIRST / Math.min(pic.W, pic.H * 1.2))), first = await read(c1), hs = first.lines.flatMap((l) => l.words.filter((x) => x.conf > 50 && /[א-תa-z]{2}/i.test(x.t)).map((x) => x.h)).sort((p, q) => p - q), data = first.data;
  // קריאה שנייה בגודל שמתאים לכתב שבתמונה הזאת: כתב קטן מוגדל, פלייר גדול מוקטן
  let k2 = hs.length ? Math.min(3, BODY / hs[hs.length >> 1]) : c1.k * 1.6; if (Math.abs(k2 / c1.k - 1) < 0.12) k2 = c1.k * (k2 > c1.k ? 1.2 : 0.82);
  // ברוב הצילומים הטקסט בעברית: הקריאה השנייה בעברית בלבד, כדי שמילים קצרות (יום, עם) לא ייקראו כאותיות באנגלית
  const all = first.lines.map((l) => l.t).join(''), heb = (all.match(/[א-ת]/g) || []).length > 2 * (all.match(/[a-z]/gi) || []).length;
  from = 50; if (heb) await w.reinitialize('heb'); const sum = (r) => r.lines.reduce((n, l) => n + l.words.reduce((m, x) => m + (x.conf > 60 ? x.t.length : 0), 0), 0);
  const seen = first.lines.map((l) => ({ y: l.y, h: l.h, words: l.words.map((x) => ({ ...x })) }));
  let c2 = pic.make(k2, true), second = await read(c2);
  if (sum(second) < sum(first) * 0.7) { c2 = pic.make(k2); const again = await read(c2); if (sum(again) > sum(second)) second = again; } // הרקע הפריע: קוראים שוב אחרי הלבנה
  const lines = heb && sum(second) > sum(first) * 0.7 || sum(second) >= sum(first) ? mergeReads(second.lines, first.lines) : mergeReads(first.lines, second.lines);
  // נשארה מילה מטושטשת (גופן מעוטר, כתב גדול): קוראים שוב בגודל אחר ומשלימים רק אותה
  if (heb && lines.some((l) => l.words.some((x) => x.conf < 60 && (x.t.match(/[א-ת]/g) || []).length > 2))) mergeReads(lines, (await read(pic.make(Math.min(3, k2 * 1.7)))).lines);
  // קריאה אחרונה, למספרים בלבד: קורא העברית מפספס לפעמים תאריך או שעה בתחילת שורה, וקורא האנגלית קורא אותם נכון
  try {
    from = 75; await w.reinitialize('eng');
    const en = (await read(sum(second) >= sum(first) ? c2 : c1)).lines; addNumbers(lines, en);
    // מילה באנגלית בתוך עברית (MRI, Zoom): רק אם גם הקריאה הדו-לשונית וגם קריאת האנגלית קראו אותה אותו דבר, באותו מקום
    const at = (list, x, y) => { for (const l of list) if (y > l.y && y < l.y + l.h) for (const w of l.words) if (Math.min(w.x1, x.x1) - Math.max(w.x0, x.x0) > 0.5 * (x.x1 - x.x0)) return [w, l]; return []; };
    for (const l of en) for (const x of l.words) if (/^[A-Z][a-z]+$|^[A-Z]{2,}$/.test(x.t) && x.conf > (x.t.length > 2 ? 40 : 55)) { const y = l.y + l.h / 2, [b] = at(seen, x, y), [w, to] = at(lines, x, y); if (w && w.t !== x.t && ((b && b.t.replace(/[\u200e\u200f]/g, '') === x.t && b.conf > 40) || (/[א-ת]\d[א-ת]|\d[א-ת]{2}|[א-ת]{2}\d/.test(w.t) && x.t.length > 2)) && !(w.conf > 60 && /^[א-ת"'׳״.,]+$/.test(w.t))) { w.t = x.t; to.t = to.words.map((z) => z.t).join(' '); } }
    // מספר בית (או חדר, קומה) שנקרא כאות בודדת או כספרה אחת: קוראים שוב רק את המקום הזה, רק ספרות
    const odd = lines.filter((l, i) => STREET.test(' ' + l.t) || (i && /^\d[.,]?(?:\s|$)/.test(l.t) && STREET.test(' ' + lines[i - 1].t)) || NUM_PLACE.test(l.t) || /(?:כיתה|חדר|קומה) [א-ת](?:$|[\s,.])/.test(l.t)).flatMap((l) => l.words.filter((x, i) => x.h && (/^[א-ת][.,]?$/.test(x.t) ? i && x.conf < 75 : /^\d[.,]?$/.test(x.t))).map((x) => [l, x])).slice(0, 4);
    if (odd.length) {
      await w.setParameters({ tessedit_char_whitelist: '0123456789.,', tessedit_pageseg_mode: '7' });
      const votes = odd.map(() => ({}));
      for (const [px, soft] of [[24, true], [34, false], [34, true], [48, true]]) {
        const c3 = pic.make(Math.min(3, px / odd[0][1].h), soft);
        for (const [k, [, x]] of odd.entries()) {
          const g = x.h * 0.35, r = { left: Math.max(0, Math.round((x.x0 - g) * c3.k)), top: Math.max(0, Math.round((x.y - g) * c3.k)) }; r.width = Math.min(c3.width - r.left, Math.round((x.x1 - x.x0 + 2 * g) * c3.k)); r.height = Math.min(c3.height - r.top, Math.round((x.h + 2 * g) * c3.k));
          // עם שוליים לבנים: בלי שוליים הקורא טועה בספרה בודדת
          const c4 = document.createElement('canvas'), m = Math.round(r.height * 0.6); c4.width = r.width + 2 * m; c4.height = r.height + 2 * m; const z = c4.getContext('2d'); z.fillStyle = '#fff'; z.fillRect(0, 0, c4.width, c4.height); z.drawImage(c3, r.left, r.top, r.width, r.height, m, m, r.width, r.height);
          const { data: q } = await w.recognize(c4), n = (q.text || '').replace(/[\s.,]/g, ''); if (/^\d{1,3}$/.test(n)) votes[k][n] = (votes[k][n] || 0) + 1;
        }
      }
      // רק אם רוב הקריאות החוזרות מסכימות על אותו מספר
      odd.forEach(([l, x], k) => { const [n, c] = Object.entries(votes[k]).sort((p, q) => q[1] - p[1])[0] || [], old = x.t.replace(/[.,]$/, ''); if (c >= 2 && (/\d/.test(old) ? n.length > 1 && n.includes(old) && c >= 3 : true)) { x.t = n + (/[.,]$/.exec(x.t) || [''])[0]; l.t = l.words.map((y) => y.t).join(' '); } });
      await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
    }
    await w.reinitialize(['heb', 'eng']);
  } catch (e) { ocrWorker = null; w.terminate().catch(() => {}); }
  clearTimeout(w0.off); w0.off = setTimeout(() => { const k = ocrWorker; ocrWorker = null; k && k.then((z) => z.terminate()).catch(() => {}); }, 60000); // משחררים זיכרון אחרי דקה
  return lines.length ? lines : String(data.text || '').split('\n').map((t) => ({ t }));
}
const w0 = { log: () => {}, off: 0 };
