import { PLACES } from './places.js';
import { incomingEvent, eventFromImage, readImage } from './ics.js';
import { holidaysOf, hebDate, gematria, HE_MONTH, TYPE_COLOR } from './holidays.js';
import * as cal from './bridge.js';
import { CITIES, dayMarks } from './zmanim.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const MONTHS_SHORT = ['בינו׳', 'בפבר׳', 'במרץ', 'באפר׳', 'במאי', 'ביוני', 'ביולי', 'באוג׳', 'בספט׳', 'באוק׳', 'בנוב׳', 'בדצמ׳'];
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DOW_SHORT = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
const PALETTE = ['#d9534f', '#e0852e', '#c79b1c', '#3e9b6a', '#2f9aa0', '#2f86b5', '#8d63c9', '#7d8a85'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ls = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch (e) { return def; } };
let tplCache = null;
let bkReady = false;
const lsSet = (k, v) => { if (k === 'tpl') tplCache = null; localStorage.setItem(k, JSON.stringify(v)); if (bkReady && (k === 'tpl' || k === 'prefs')) bkSoon(); };

const now = new Date();
const today = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
const DEFAULTS = { theme: 3, fs: 1, heb: true, hol: true, erev: true, mod: true, fast: true, rc: true, more: true, scroll: 'swipe', startView: 'month', pinch: true, wk0: 0, zSh: false, zHo: false, zFast: false, parPos: 'under', hStyle: 'band', zPar: true, zRt: false, zStyle: 'line', zCitySh: '', zCityHo: '', zCityFa: '', auto: false, slots: 3, yy: true, pk: true, tips: true, nOn: true, nBefore: '60', nHol: true, nSound: 'default', nTime: '08:00', nSum: false, nSumTime: '07:00', v: 3 };
if (ls('calVisV', 0) < 2) { localStorage.removeItem('calVis'); localStorage.setItem('calVisV', '2'); } // איפוס חד-פעמי של בחירות יומנים ישנות
const hm0 = /^#(\d{4})-(\d{1,2})$/.exec(location.hash);
const st = {
  view: 'month', y: hm0 ? +hm0[1] : today.y, m: hm0 ? +hm0[2] : today.m, sel: hm0 ? { y: +hm0[1], m: +hm0[2], d: 1 } : { ...today },
  events: [], cals: [], granted: false, prefs: loadPrefs(ls('prefs', {})),
  calVis: ls('calVis', {}), mainAcct: ls('mainAcct', null),
};
const savePrefs = () => lsSet('prefs', st.prefs);
function loadPrefs(raw) { if (raw && Object.keys(raw).length && (raw.v || 0) < 3) { raw = { ...raw, scroll: 'swipe' }; } const p = { ...DEFAULTS, ...raw, v: 3 }; p.fs = p.fs < 0.95 ? 0.9 : p.fs > 1.05 ? 1.18 : 1; /* שלושה גדלים */ if (!p.n1) { if (p.nBefore === '1440,60') p.nBefore = '60'; p.n1 = true; } if (!p.lv5) { if (typeof p.lvl === 'number') p.lvl = [0, 1, 2, 4][p.lvl] ?? 2; p.lv5 = true; } /* חמש מדרגות גובה */ localStorage.setItem('prefs', JSON.stringify(p)); return p; }
const key = (y, m, d) => y * 10000 + m * 100 + d;
const utc = (y, m, d) => Date.UTC(y, m - 1, d);
const addDays = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const wkdow = (y, m, d) => (dow(y, m, d) - st.prefs.wk0 + 7) % 7; // 0 = היום הראשון בשבוע
const weekStart = (y, m, d) => addDays(y, m, d, -wkdow(y, m, d));
const diffDays = (a, b) => Math.round((utc(b.y, b.m, b.d) - utc(a.y, a.m, a.d)) / 864e5);
const same = (a, b) => key(a.y, a.m, a.d) === key(b.y, b.m, b.d);

function toastUndo(msg, undo) { toast(msg); const t = $('toast'), b = document.createElement('button'); b.textContent = 'להחזיר'; b.onclick = () => { t.hidden = true; undo(); }; t.append(b); clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 9000); }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2800); }
function hebYear(n) {
  const r = n % 1000, H = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'], T = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], O = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const t = r % 100; const s = H[Math.floor(r / 100)] + (t === 15 ? 'טו' : t === 16 ? 'טז' : T[Math.floor(t / 10)] + O[t % 10]);
  return 'ה' + s.slice(0, -1) + '״' + s.slice(-1);
}

// ---------- זמני שבת, חג וצום ----------
// עיר: שם מהרשימה, או { n, c } לעיר אחרת. ריק: עיר מזג האוויר אם היא ברשימה, אחרת ירושלים
function cityOf(v) {
  if (v && v.c) return v;
  const n = CITIES[v] ? v : st.prefs.city && CITIES[st.prefs.city.name] ? st.prefs.city.name : 'ירושלים';
  return { n, c: CITIES[n] };
}
const zOpt = () => { const p = st.prefs; return { sh: p.zSh, ho: p.zHo, fa: p.zFast, par: p.zPar, rt: p.zRt, city: { sh: cityOf(p.zCitySh), ho: cityOf(p.zCityHo), fa: cityOf(p.zCityFa) } }; };
const marksCache = new Map(); // חישוב שמש פעם אחת ליום, כדי שהגרירה תהיה חלקה
const marksOf = (y, m, d) => { const k = y * 10000 + m * 100 + d; let r = marksCache.get(k); if (!r) marksCache.set(k, (r = dayMarks(y, m, d, zOpt()))); return r; };
const Z_LABEL = { nr: 'נרות', in: 'כניסה', out: 'יציאה', fs: 'צום', fe: 'סוף', rt: 'ר״ת', par: '' };
// שורות במשבצת: קודם השעה (שישי ושבת באותו גובה), ואחריה הפרשה. פרשה כפולה נשברת לשתי שורות
const zTimes = (marks) => { const yk = marks.some((x) => x.kind === 'fs' && /כיפור/.test(x.text)); return marks.filter((x) => !['rt', 'par', 'fs', 'fe'].includes(x.kind) && !(yk && x.kind === 'in')); }; // ערב כיפור: במשבצת רק תחילת הצום, הנרות בכרטיס למטה
// צום: השעות בתחתית המשבצת, כמו הפרשה, ובקטן המילה "צום" שיבינו על מה השעות
const fastFoot = (marks) => {
  const fs = marks.find((x) => x.kind === 'fs'), fe = marks.find((x) => x.kind === 'fe');
  if (!fs && !fe) return '';
  // כותרת קטנה שאומרת מה השעה: "צום" (מתחיל ונגמר באותו יום), "תחילת צום" (ערב) או "סוף צום" (בסוף הצום)
  const t = fs && fe ? '\u2066' + fs.t + '–' + fe.t + '\u2069' : (fe || fs).t, lbl = fs && fe ? 'צום' : fe ? 'סוף צום' : 'תחילת צום';
  return `<i class="zl z-fast lbl" style="font-size:${fitPx(lbl, 8.5 * st.prefs.fs, cellW() - 2)}px;letter-spacing:-.3px">${lbl}</i><i class="zl z-fast" style="font-size:${fitPx(t, 9.5 * st.prefs.fs, cellW() - 4)}px">${t}</i>`;
};
// אין מקום לשתי שורות: שורה אחת קטנה, "צום מ־18:38" או "צום עד 19:04"
const fastOne = (marks) => {
  const fs = marks.find((x) => x.kind === 'fs'), fe = marks.find((x) => x.kind === 'fe');
  const t = fs && fe ? 'צום \u2066' + fs.t + '–' + fe.t + '\u2069' : fe ? 'צום עד \u2066' + fe.t + '\u2069' : 'צום מ־\u2066' + fs.t + '\u2069';
  const w = cellW() - 4, f = fitPx(t, 9.5 * st.prefs.fs, w);
  if (f >= 7.5) return `<i class="zl z-fast" style="font-size:${f}px">${t}</i>`;
  const t1 = t.replace(/^צום (עד |מ־)/, 'צום '), f1 = fitPx(t1, 9.5 * st.prefs.fs, w); // קצר יותר: "צום 18:38"
  if (f1 >= 7.5) return `<i class="zl z-fast" style="font-size:${f1}px">${t1}</i>`;
  const t2 = t.replace(/^צום (עד |מ־)?/, ''); // מסך צר מאוד: רק השעות
  return `<i class="zl z-fast" style="font-size:${fitPx(t2, 9.5 * st.prefs.fs, w)}px">${t2}</i>`;
};
const zPars = (marks) => marks.filter((x) => x.kind === 'par').flatMap((x) => x.text.split('־'));
const zTimeHtml = (x) => x.kind === 'fast' ? `<i class="zl z-fast" style="font-size:${fitPx(x.t, 8.5 * st.prefs.fs, cellW() - 4)}px">${x.t}</i>` : `<i class="zl z-${x.kind}${/החג/.test(x.text || '') ? ' ho' : ''} s-${st.prefs.zStyle}"${st.prefs.zStyle === 'words' ? ` style="font-size:${fitPx(Z_LABEL[x.kind] + ' ' + x.t, 9.5 * st.prefs.fs, cellW() - 5)}px;letter-spacing:-.3px"` : ''}>${st.prefs.zStyle === 'words' ? `<b>${Z_LABEL[x.kind]}</b> ` : ''}${x.t}</i>`;
// שם ארוך מוקטן בדיוק עד שנכנס ברוחב המשבצת
const fitPx = (t, base, room) => Math.min(base, (base * room) / (textW(t) * 1.14 * (base / (9.5 * st.prefs.fs)))).toFixed(1);
const parHtml = (t) => `<i class="zl z-par" style="font-size:${fitPx(t, 9.5 * st.prefs.fs, cellW() - 4)}px">${esc(t)}</i>`;
const zCellHtml = (marks) => zTimes(marks).map(zTimeHtml).join('') + (st.prefs.parPos === 'bottom' ? '' : zPars(marks).map(parHtml).join(''));
let zRows = 0, pRows = 0; // שורות שמורות בראש ובתחתית כל משבצת (כדי ששום דבר לא ייבלע, וכל המשבצות באותו גובה)
function countZRows(weeks) {
  let n = 0, p = 0;
  const o = zOpt(), foot = st.prefs.parPos === 'bottom';
  for (const w of weeks) for (let i = 0; i < 7; i++) {
    const c = addDays(w.y, w.m, w.d, i), marks = dayMarks(c.y, c.m, c.d, o), pn = zPars(marks).length;
    n = Math.max(n, zTimes(marks).length + (foot ? 0 : pn));
    if (foot) p = Math.max(p, pn);
  }
  pRows = p;
  return n;
}
const ZLINE = () => 12.5 * st.prefs.fs;
const zRow = (x) => `<div class="ev zrow" style="cursor:default"><i class="z-${x.kind}"></i><div class="evx"><div class="tt">${x.kind === 'par' ? 'פרשת ' + esc(x.text) : esc(x.text)}</div>${x.city ? `<div class="tm">${esc(x.city)}</div>` : ''}</div>${x.t ? `<b class="ztime">${x.t}</b>` : ''}</div>`;
// כרטיס אחד לשבת (פרשה, כניסה ויציאה) ואחד לצום (התחלה וסוף), במקום שורה לכל דבר
const zCard = (kind, title, cols, city) => `<div class="ev zcard ${kind}" style="cursor:default"><div class="zhead"><b>${esc(title)}</b>${city ? `<small>${esc(city)}</small>` : ''}</div>${cols.length ? `<div class="zcols">${cols.map(([cls, label, t]) => `<span class="${cls}"><small>${label}</small><b>${t}</b></span>`).join('')}</div>` : ''}</div>`;
const nextDay = (y, m, d, n) => { const x = addDays(y, m, d, n); return marksOf(x.y, x.m, x.d); };
function zRowsHtml(y, m, d) {
  let marks = marksOf(y, m, d), html = '';
  const w = dow(y, m, d), one = (list, k) => list.find((x) => x.kind === k);
  if (w === 5 || w === 6) {
    const fri = w === 5 ? marks : nextDay(y, m, d, -1), sat = w === 6 ? marks : nextDay(y, m, d, 1);
    const par = one(sat, 'par'), inn = one(fri, 'in'), out = one(sat, 'out'), rt = one(sat, 'rt'), nr = one(marks, 'nr');
    if (par || inn || out || nr) {
      const cols = [inn && ['in', 'כניסה', inn.t], nr && ['nr', 'הדלקת נרות', nr.t], out && ['out', 'יציאה', out.t], rt && ['rt', 'ר״ת', rt.t]].filter(Boolean);
      html += zCard('shabbat', par ? 'שבת פרשת ' + par.text : 'שבת', cols, (inn || out || {}).city);
      marks = marks.filter((x) => x.kind !== 'par' && x !== inn && x !== out && x !== rt && x !== nr);
    }
  }
  // צום: כל יום מציג רק את שלו (בצום שחוצה לילה: ביום הראשון התחלה, ביום השני סוף), עם שם הצום בשני הימים
  const fe = one(marks, 'fe'), fs = one(marks, 'fs'), nfe = fs && !fe ? one(nextDay(y, m, d, 1), 'fe') : null;
  if (fs || fe) {
    const title = fe ? fe.text.replace(/^סוף /, '') : nfe ? nfe.text.replace(/^סוף /, '') : fs.text.replace(/^תחילת /, '');
    // יום כיפור: מדליקים נרות רק בערב החג (היום שבו הצום מתחיל), לפי העיר של חג או שבת
    const cn = fs && /כיפור/.test(title) ? one(marks, 'in') : null, fc = (fe || fs).city;
    html += zCard('fast', title, [cn && ['in', 'נרות' + (cn.city && cn.city !== fc ? ' (' + cn.city + ')' : ''), cn.t], fs && ['fs', 'תחילה', fs.t], fe && ['fe', 'סוף', fe.t]].filter(Boolean), fc);
    marks = marks.filter((x) => x.kind !== 'fs' && x.kind !== 'fe' && x !== cn);
  }
  // כניסה ויציאה של חג (לא שבת): כרטיס אחד כמו של שבת, בצבע החג
  const hm = marks.filter((x) => ['in', 'nr', 'out', 'rt'].includes(x.kind));
  if (hm.length) {
    const lab = { in: 'כניסה', nr: 'הדלקת נרות', out: 'יציאה', rt: 'ר״ת' }, only = hm.length === 1 ? hm[0].kind : '';
    html += zCard('chag', only === 'out' ? 'צאת החג' : only === 'in' ? 'כניסת החג' : 'חג', hm.map((x) => [x.kind + ' ho', lab[x.kind], x.t]), hm[0].city);
    marks = marks.filter((x) => !hm.includes(x));
  }
  return html + marks.map(zRow).join('');
}

// ---------- מראה ----------
const darkQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
if (darkQ && darkQ.addEventListener) darkQ.addEventListener('change', () => { if (st.prefs.auto) applyLook(); });
function applyLook() {
  const theme = st.prefs.auto && darkQ ? (darkQ.matches ? 3 : 4) : st.prefs.theme;
  document.body.className = 't' + theme;
  document.documentElement.style.setProperty('--fs', st.prefs.fs);
  document.documentElement.style.setProperty('--ufs', st.prefs.fs);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = { 1: '#a9bbb1', 2: '#7f948a', 3: '#2b3833', 4: '#f4f6f5' }[theme];
}

// ---------- יומנים נראים ----------
const googleAccounts = () => [...new Set(st.cals.map((c) => c.account).filter((a) => a && a.includes('@')))];
const mask = (a) => (a.length > 6 && a.includes('@') ? a.slice(0, 3) + '•••' + a.slice(a.indexOf('@')) : a);
function calVisible(c) {
  if (c.id in st.calVis) return st.calVis[c.id];
  if (!googleAccounts().length) return true; // בלי חשבונות גוגל (בדיקה בדפדפן): הכול נראה
  if (!st.mainAcct) return false; // מחכים לבחירת החשבון הראשי
  // כל היומנים של החשבון הראשי ושל הטלפון עצמו, חוץ מחגים, ימי הולדת ותאריכים אוטומטיים
  const noise = /holiday|חגים|birthday|ימי הולדת|contacts|אנשי קשר|תאריכים חשובים|מופעי|ירח|moon|weather|מזג אוויר|sport|ספורט/i.test(c.name || '') || /samsungbirthday/i.test(c.account || '');
  return !noise && (c.account === st.mainAcct || !String(c.account || '').includes('@'));
}
const visibleCals = () => st.cals.filter(calVisible);

// ---------- אירועים ליום ----------
function evDays(e) {
  const s = new Date(e.begin), f = new Date(Math.max(e.begin, e.end - 1));
  const a = e.allDay ? [s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate()] : [s.getFullYear(), s.getMonth() + 1, s.getDate()];
  const b = e.allDay ? [f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate()] : [f.getFullYear(), f.getMonth() + 1, f.getDate()];
  const out = []; let c = { y: a[0], m: a[1], d: a[2] };
  for (let i = 0; i < 62; i++) { out.push(key(c.y, c.m, c.d)); if (key(c.y, c.m, c.d) >= key(b[0], b[1], b[2])) break; c = addDays(c.y, c.m, c.d, 1); }
  return out;
}
const timeStr = (ms) => { const t = new Date(ms); return pad(t.getHours()) + ':' + pad(t.getMinutes()); };
const evTime = (e) => (e.allDay ? 'יום שלם' : timeStr(e.begin) + ' – ' + timeStr(e.end));
let byDay = new Map();
const holName = (t) => String(t || '').replace(/ר[״"]ח/g, 'ראש חודש').replace(/[״"׳'·:\-]/g, ' ').replace(/\s+/g, ' ').trim();
function repeatsHoliday(e, k) {
  if (!e.allDay) return false;
  const t = holName(e.title);
  return holsOf(Math.floor(k / 10000), Math.floor(k / 100) % 100, k % 100).some((h) => (h.type === 'rc' && t.startsWith('ראש חודש')) || [h.name, h.short, h.grpName].some((n) => n && holName(n) === t));
}
function indexEvents() {
  byDay = new Map();
  const vis = new Set(visibleCals().map((c) => c.id));
  for (const e of st.events) {
    if (e.title === BK_TITLE || (st.cals.length && !vis.has(e.calendarId))) continue;
    for (const k of evDays(e)) { if (repeatsHoliday(e, k)) continue; if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(e); }
  }
  for (const l of byDay.values()) l.sort((a, b) => (b.allDay - a.allDay) || a.begin - b.begin);
}
// ---------- קריאה ומחיקה: מקום אחד לכל האפליקציה ----------
// מחיקה היא לתמיד, בהחלקה, בלחיצה ארוכה ומהטופס. הסנכרון עם גוגל יכול להחזיר אירוע שנמחק, וגוגל גם יוצרת אירועים לבד ממיילים.
// לכן כל מחיקה נרשמת בלי תפוגה, ואירוע שחזר לא מוצג ונמחק שוב. אותם כללים כתובים גם ב-native/Gone.java, לזמן שהאפליקציה סגורה.
const GONE_MAX = 2000;
const goneList = () => ls('gone', []);
const goneSave = (l) => { const c = l.slice(-GONE_MAX); lsSet('gone', c); cal.goneData(c); };
const fromMail = (e) => /g\.co\/calendar/.test(e.notes || ''); // המשפט שגוגל מוסיפה לכל אירוע שנוצר ממייל
const goneKey = (g, e) => g.cal === e.calendarId && g.title === (e.title || '') && g.allDay === !!e.allDay && !g.rrule === !e.rrule && (!!g.rrule || g.begin === e.begin);
// sid: המספר הקבוע בשרת. '' = עוד לא סונכרן, undefined = התקנה ישנה שלא יודעת
function goneHit(g, e, sid) {
  if (!goneKey(g, e)) return false;
  if (g.id === e.id || (sid && sid === g.sid)) return true;
  if (e.id < g.id || (g.keep || []).includes(e.id) || (sid && (g.ksid || []).includes(sid))) return false; // היה ביומן עוד לפני המחיקה: אירוע אחר
  if (g.gm && fromMail(e)) return true; // גוגל יצרה אותו שוב מאותו מייל, או ממייל כפול
  // נמחק לפני שהספיק להסתנכרן, או שאין מספר להשוות: רק עותק זהה, ורק ביממה הראשונה
  return !(sid && g.sid) && Date.now() - g.at < 864e5 && g.loc === (e.location || '') && g.rrule === (e.rrule || '') && (!!g.rrule || g.end === e.end);
}
let goneBusy = false;
async function readEvents(s, e) {
  const list = await cal.events(s, e), gone = goneList(); if (!gone.length) return list;
  const names = new Set(gone.map((g) => g.title)), sus = list.filter((x) => names.has(x.title || '') && gone.some((g) => goneKey(g, x)));
  if (!sus.length) return list;
  const sids = (await cal.syncIds([...new Set(sus.map((x) => x.id))])) || {}, back = new Set(sus.filter((x) => gone.some((g) => goneHit(g, x, sids[x.id]))));
  if (back.size) goneBack([...back], sids);
  return list.filter((x) => !back.has(x));
}
// מוחק שוב מהיומן. ניסיון חוזר מתרחק (4 דקות, 16, 64, עד יממה), כדי לא להיכנס ללולאה מול השרת. בינתיים האירוע פשוט לא מוצג
async function goneBack(back, sids) {
  if (goneBusy) return; goneBusy = true;
  try {
    const ids = new Set(), wait = new Map(); // ההמתנה נקבעת פעם אחת לכל מחיקה, כדי שכל העותקים שחזרו ירדו יחד
    for (const x of back) {
      if (ids.has(x.id)) continue; ids.add(x.id);
      const hit = goneList().filter((g) => goneHit(g, x, sids[x.id])), g = hit.find((y) => y.id === x.id) || hit[0]; if (!g) continue;
      const gk = g.id + '|' + g.at; if (!wait.has(gk)) wait.set(gk, !!g.tries && Date.now() - (g.last || 0) < Math.min(864e5, 6e4 * 4 ** g.tries));
      if (wait.get(gk)) continue;
      const other = x.id !== g.id && !(sids[x.id] && sids[x.id] === g.sid);
      if (other && !g.told && document.hidden) continue; // נמחק כשהמסך פתוח, כדי שתראה את ההודעה
      let full = null; try { full = await cal.getEvent(x.id); } catch (e) { /* כבר ירד */ }
      try { await cal.remove(x.id); } catch (e) { continue; } // ננסה שוב בקריאה הבאה
      goneSave(goneList().map((y) => (y.id === g.id && y.at === g.at ? { ...y, tries: (y.tries || 0) + 1, last: Date.now(), told: y.told || other } : y)));
      // עותק עם מספר אחר יכול להיות גם תור חדש באותה שעה: מודיעים פעם אחת ואפשר להחזיר
      if (other && !g.told && full) toastUndo(`"${full.title || 'האירוע'}" שמחקת חזר, ונמחק שוב`, async () => {
        const p = { calendarId: full.calendarId, title: full.title, start: full.begin, end: full.end, allDay: full.allDay, location: full.location, notes: full.notes, rrule: full.rrule || '', alerts: full.alerts || [] };
        try { await cal.save(p); ungone(p); toast('האירוע הוחזר'); } catch (e) { toast('ההחזרה נכשלה'); } planNow(); render();
      });
    }
  } finally { goneBusy = false; }
}
const calOf = (id) => st.cals.find((c) => c.id === id);
const readOnly = (ev) => { const c = ev && calOf(ev.calendarId); return !!c && !c.writable; };
// מחזיר true רק אחרי שנבדק שהאירוע באמת ירד מהיומן
async function deleteEvent(id) {
  let ev = null; try { ev = await cal.getEvent(id); } catch (e) { /* כבר לא קיים */ }
  if (readOnly(ev)) { toast('היומן הזה לקריאה בלבד, אי אפשר למחוק ממנו'); return false; }
  let sids = null, keep = [];
  if (ev) try { // אירועים אחרים באותו שם ובאותה שעה שכבר קיימים: הם לא חלק מהמחיקה
    keep = [...new Set((await cal.events(ev.begin - 1000, Math.max(ev.end, ev.begin + 6e4) + 1000)).filter((x) => x.id !== id && x.calendarId === ev.calendarId && (x.title || '') === (ev.title || '') && x.begin === ev.begin).map((x) => x.id))];
    sids = await cal.syncIds([id, ...keep]);
  } catch (e) { /* בלי מספרים: משווים לפי הפרטים */ }
  try {
    await cal.remove(id);
    if (ev && (await cal.events(ev.begin - 1000, Math.max(ev.end, ev.begin + 6e4) + 1000)).some((x) => x.id === id)) { await cal.remove(id); if ((await cal.events(ev.begin - 1000, Math.max(ev.end, ev.begin + 6e4) + 1000)).some((x) => x.id === id)) throw new Error('עדיין קיים'); }
  } catch (e) { toast('המחיקה נכשלה'); return false; }
  if (ev) goneSave([...goneList().filter((g) => g.id !== id), { id, sid: (sids || {})[id] || '', cal: ev.calendarId, title: ev.title || '', begin: ev.begin, end: ev.end, allDay: !!ev.allDay, rrule: ev.rrule || '', loc: ev.location || '', gm: fromMail(ev), keep, ksid: keep.map((k) => (sids || {})[k]).filter(Boolean), at: Date.now(), tries: 0 }]);
  const own = ls('nOwn', {}); if (own[id]) { delete own[id]; lsSet('nOwn', own); }
  st.events = st.events.filter((x) => x.id !== id); // יורד מהמסך מיד, לפני הקריאה מהיומן
  attSet(id, []); toast('נמחק'); planNow(); await render();
  return true;
}
// נשמר אירוע זהה למה שנמחק: זו כוונה, לא סנכרון. שוכחים את המחיקה
const ungone = (p, id) => { const l = goneList(), n = l.filter((g) => g.id !== id && !(g.title === p.title && g.begin === p.start)); if (n.length !== l.length) goneSave(n); };
// ---------- גיבוי: אירוע נסתר בשנת 2000 ביומן הראשי; גוגל מסנכרן אותו, ובמכשיר חדש האפליקציה קוראת אותו ----------
const BK_TITLE = '⚙ גיבוי לוח שנה (לא למחוק)', BK_DAY = Date.UTC(2000, 0, 1);
let bkTimer = 0;
const bkPayload = () => JSON.stringify({ v: 1, prefs: st.prefs, tpl: tpls(), done: ls('done', []).slice(-200), travel: ls('travel', {}) });
function bkCal() { const a = st.mainAcct, w = st.cals.filter((c) => c.writable); return w.find((c) => c.name === c.account && c.account === a) || w.find((c) => c.account === a && c.primary) || w.find((c) => c.account === a) || w.find((c) => c.primary) || w[0]; }
async function bkFind() { const e = (await cal.events(BK_DAY - 864e5, BK_DAY + 3 * 864e5)).find((x) => x.title === BK_TITLE); return e ? { id: e.id, calId: e.calendarId } : { id: null, calId: (bkCal() || {}).id }; }
async function bkPush(manual) {
  if (window.__WEBAPP) return;
  try {
    if (!st.granted) return;
    const f = await bkFind(), body = bkPayload(); if (!f.calId) return;
    if (!manual && ls('bkHash', '') === body) return;
    await cal.save({ id: f.id || undefined, calendarId: f.calId, title: BK_TITLE, start: BK_DAY, end: BK_DAY + 864e5, allDay: true, location: '', notes: body, rrule: '', alerts: [] });
    lsSet('bkHash', body); lsSet('bkAt', Date.now()); if (manual) toast('הגיבוי נשמר ביומן');
  } catch (e) { if (manual) toast('הגיבוי נכשל'); }
}
const bkSoon = () => { clearTimeout(bkTimer); bkTimer = setTimeout(() => bkPush(false), 4000); };
async function bkPull() {
  try {
    const f = await bkFind(); if (!f.id) return false;
    const ev = await cal.getEvent(f.id), j = JSON.parse(ev.notes);
    if (!j || j.v !== 1) return false;
    st.prefs = loadPrefs(j.prefs || {}); lsSet('tpl', j.tpl || {}); if (j.done) lsSet('done', j.done); if (j.travel) lsSet('travel', j.travel); lsSet('tplClean1', true); lsSet('tplSeeded2', true); lsSet('bkHash', ev.notes);
    applyLook(); return true;
  } catch (e) { return false; }
}
const hcache = new Map();
function holsOf(y, m, d) {
  const k = key(y, m, d);
  let r = hcache.get(k);
  if (!r) { r = holidaysOf(y, m, d); hcache.set(k, r); }
  const p = st.prefs;
  return r.filter((h) => (h.type === 'rc' ? p.rc : h.type === 'mem' || h.type === 'ind' ? p.mod : h.type === 'mod' ? (h.key === 'YY' ? p.yy : p.pk) : h.type === 'fast' ? p.fast : h.type === 'erev' ? p.hol && p.erev : p.hol));
}
const hebLabel = (y, m, d, first) => { const h = hebDate(y, m, d); return h.day === 1 || first ? (HE_MONTH[h.month] || gematria(h.day)) : gematria(h.day); };
const BASEPX = () => 24 * st.prefs.fs, HEADPX = () => BASEPX() + zRows * ZLINE(), FOOTPX = () => pRows * ZLINE(), SLOTPX = () => 14 * st.prefs.fs + 1;
// ---------- טקסט שנכנס בדיוק במשבצת ----------
let mctx = null;
const twCache = new Map();
const textW = (t) => { const k = st.prefs.fs + '|' + t; let v = twCache.get(k); if (v == null) { mctx = mctx || document.createElement('canvas').getContext('2d'); mctx.font = `500 ${9.5 * st.prefs.fs}px Rubik, sans-serif`; v = mctx.measureText(t).width; if (twCache.size > 3000) twCache.clear(); twCache.set(k, v); } return v; };
let cwCache = 0; // רוחב משבצת לא משתנה בזמן גרירה: מודדים פעם אחת, וזה חוסך עשרות מדידות בכל פריים
const cellW = () => { if (cwCache) return cwCache; const c = document.querySelector('#g .c'); if (c && c.clientWidth) return (cwCache = c.clientWidth); return (window.innerWidth - 16 - 24) / 7; };
const chipRoom = () => cellW() - 4 - 4 - 1; // שוליים, ריפוד ועוד קצת מקום ביטחון
function fitText(t, room = chipRoom()) { t = String(t); if (textW(t) <= room) return t; let r = t; while (r.length > 1 && textW(r) > room) r = r.slice(0, -1); return r.trimEnd(); }
function fitWords(t) {
  t = String(t); const room = chipRoom(); if (textW(t) <= room) return t;
  let r = '';
  for (const w of t.split(/\s+/)) { const n = r ? r + ' ' + w : w; if (textW(n) > room) break; r = n; }
  return r || fitText(t, room);
}
const holLabel = (t) => (textW(t) <= chipRoom() ? t : t.startsWith('ערב ') ? 'ערב חג' : /^(צום|תענית)/.test(t) ? 'צום' : fitWords(t));
const BAND_SHORT = { 'ראש השנה': 'ר״ה', 'יום כיפור': 'כיפור' };
function bandLabel(name, cells) { // פס שנחתך לסוף שבוע יכול להיות צר: מקצרים לשם מוכר
  const room = cells * (cellW() + 4) - 14; if (textW(name) <= room) return name;
  return BAND_SHORT[name] && textW(BAND_SHORT[name]) <= room ? BAND_SHORT[name] : fitWords(name);
}
const chipLabel = (title) => { const t = (tpls()[title] || {}).short; return t ? fitText(t) : fitWords(title); };
function chipFit(title) {
  const short = (tpls()[title] || {}).short, full = short || title, room = chipRoom(), w = textW(full);
  if (w > room && w * 0.78 <= room) return { t: full, fs: ((9.5 * st.prefs.fs * room) / w).toFixed(1) };
  return { t: chipLabel(title) };
}
const PADPX = 4; // מרווח בתחתית המשבצת, שהפס התחתון לא ייגע בקצה
const rhFor = (n) => HEADPX() + n * SLOTPX() + FOOTPX() + PADPX;
// ארבעה גבהים קבועים: מנקודות ופס אחד ועד מילוי המסך, במרווחים שווים
// חמש מדרגות: ארבע במרווחים שווים עד הגובה שעוד משאיר ברשימת היום מקום נוח לשני אירועים, והחמישית ממלאת את המסך
const PANEL_MIN = 150;
const levels = () => {
  const lo = Math.round(BASEPX() + 18), hi = Math.max(lo, Math.floor(rhFor(mv.nmax))), W = (mv.weeks || []).length || 5;
  const mid = Math.max(lo, Math.min(hi - 6, Math.floor((availGridHeight() - 6 - PANEL_MIN) / W) - 4));
  return [0, 1, 2, 3].map((i) => Math.round(lo + ((mid - lo) * i) / 3)).concat(hi);
};
const curLevel = () => { const v = st.prefs.lvl; return v >= 0 && v <= 4 ? v : 2; };
const capFor = (rh) => Math.max(0, Math.floor((rh - PADPX - FOOTPX() - HEADPX()) / SLOTPX() + 0.02));

// ---------- ציור משותף: תא יום ושורת שבוע ----------
function cellHtml(c) {
  let rcDay = false; // בראש חודש: ר״ח במקום התאריך העברי
  const dw = dow(c.y, c.m, c.d);
  const cls = ['c', st.prefs.scroll !== 'cont' && c.m !== st.m ? 'out' : '', dw === 5 ? 'f' : '', dw === 6 ? 's' : '', same(c, today) ? 'tod' : '', same(c, st.sel) ? 'sel' : ''].join(' ');
  return `<div class="${cls}" data-k="${key(c.y, c.m, c.d)}" data-y="${c.y}" data-mo="${c.m}" data-d="${c.d}"><div class="top"><span class="n">${c.d}</span>${(rcDay = holsOf(c.y, c.m, c.d).some((h) => h.type === 'rc')) ? '<span class="rcm">ר״ח</span>' : ''}${st.prefs.heb && !rcDay ? ((l) => `<span class="h" style="font-size:${fitPx(l, 9.5 * st.prefs.fs, cellW() - 24 * st.prefs.fs - 3)}px">${l}</span>`)(hebLabel(c.y, c.m, c.d)) : ''}</div><div class="zm"></div><div class="chips"></div><div class="foot"></div></div>`;
}
// כל משבצת מחליטה לעצמה מה נכנס בה: קודם פס מלא, אחר כך פס נמוך עם כתב קטן, אחר כך קו צבע, ובסוף נקודה.
// משבצת עם משימה אחת שומרת אותה גם כשאחרת, עמוסה יותר, כבר מצטמצמת.
const FULL = () => 14 * st.prefs.fs + 1, MINI = () => 10.5 * st.prefs.fs + 1, BAR = 5;
function cellPlan(n, space) {
  if (!n) return [];
  if (n * FULL() <= space) return Array(n).fill('');
  if (n * MINI() <= space) return Array(n).fill('m');
  const k = Math.floor(space / MINI()); // כמה פסים עם שם נכנסים
  if (k >= 1) {
    // שמות לראשונים, והשאר כקווי צבע מתחתם
    for (let named = Math.min(k, n); named >= 1; named--) if (named * MINI() + (n - named) * BAR <= space) return [...Array(named).fill('m'), ...Array(n - named).fill('br')];
    return k >= 2 ? [...Array(k - 1).fill('m'), 'more'] : ['m']; // שורה אחת: השם, ופס תחתון שמרמז שיש עוד
  }
  const bars = Math.max(0, Math.floor(space / BAR));
  return bars ? (n <= bars ? Array(n).fill('br') : Array(bars).fill('br')) : ['dots'];
}
// הסדר בכל משבצת קבוע: חגים (פס בראש), ראש חודש מתחתם, זמני שבת וצום, ואז האירועים שלי
function fillRow(row) {
  const cells = [...row.querySelectorAll(':scope > .c')], rh = mv.rh, base = BASEPX(), line = ZLINE();
  const hs = cells.map((el) => holsOf(+el.dataset.y, +el.dataset.mo, +el.dataset.d));
  // כל חג הוא פס; חג (או ראש חודש) של כמה ימים הוא פס אחד רצוף
  const segs = [], open = {};
  cells.forEach((el, i) => {
    const here = hs[i].filter((h) => h.type !== 'rc' && !((h.type === 'fast' || h.key === 'YK' || h.key === 'EYK') && st.prefs.zFast)).map((h) => {
      const rc = h.type === 'rc', multi = h.grp || (rc && h.name.includes('מתוך 2'));
      return { id: multi ? h.grp || h.short : i + h.short, rc, name: h.grp ? h.grpName : rc ? h.short.replace('ר״ח', 'ראש חודש') : h.name, short: h.short, c: h.grp ? TYPE_COLOR.hol : TYPE_COLOR[h.type] };
    });
    for (const id of Object.keys(open)) if (!here.some((h) => h.id === id)) { segs.push(open[id]); delete open[id]; }
    for (const h of here) { if (open[h.id]) open[h.id].b = i; else open[h.id] = { ...h, a: i, b: i }; }
  });
  segs.push(...Object.values(open));
  // חגים תופסים את השורות העליונות; ראש חודש תמיד מתחת לחג שחופף לו
  const over = (u, v) => !(u.b < v.a || u.a > v.b), used = [];
  for (const sg of segs.sort((x, y) => x.rc - y.rc || x.a - y.a)) {
    let k = sg.rc ? Math.max(-1, ...used.filter((u) => !u.rc && over(u, sg)).map((u) => u.slot)) + 1 : 0;
    while (used.some((u) => u.slot === k && over(u, sg))) k++;
    sg.slot = k; used.push(sg);
  }
  const rows = segs.reduce((mx, x) => Math.max(mx, x.slot + 1), 0);
  // אין מקום לשמות: הפסים נשארים רצופים, רק דקים
  const hsty = 'edge', // קו בתחתית כל משבצת עם שם החג בקטן: הסגנון היחיד, לכל החגים והצומות
    step0 = hsty === 'line' ? 5 : hsty === 'text' ? MINI() + 3 : hsty === 'slim' ? 9 * st.prefs.fs + 1.5 : hsty === 'tint' || hsty === 'edge' ? 0 : FULL();
  const edge = hsty === 'edge'; // קו תחתון בכל משבצת ושם החג בקטן למטה, בלי פס ארוך
  const hlOf = (i) => (edge ? segs.filter((x) => i >= x.a && i <= x.b && !x.rc) : []);
  const depth = edge ? cells.map(() => 0) : cells.map((el, i) => segs.reduce((mx, x) => (i >= x.a && i <= x.b ? Math.max(mx, x.slot + 1) : mx), 0));
  const times = cells.map((el) => {
    const marks = marksOf(+el.dataset.y, +el.dataset.mo, +el.dataset.d);
    return { marks, under: zTimes(marks).length + (st.prefs.parPos === 'bottom' ? 0 : zPars(marks).length), below: (st.prefs.parPos === 'bottom' ? zPars(marks).length : 0) + (marks.some((x) => x.kind === 'fs' || x.kind === 'fe') ? 2 : 0) };
  });
  // זמני שבת וצום תמיד ראשונים בראש המשבצת; חגים וראש חודש מתחתם. אין מקום: קודם נופלת הפרשה, ואז השעות
  const fN = (t) => (t.marks.some((x) => x.kind === 'fs' || x.kind === 'fe') ? 1 : 0); // שורה לשעת צום, למקרה שאין מקום לה למטה
  const hrsN = Math.max(0, ...times.map((t) => zTimes(t.marks).length + fN(t))), allN = Math.max(0, ...times.map((t) => t.under + fN(t)));
  const tlN = rh >= base + allN * line + rows * step0 ? allN : rh >= base + hrsN * line + rows * step0 ? hrsN : rh >= base + hrsN * line + 2 ? hrsN : 0, tl = tlN * line;
  const thin = hsty === 'line' || base + tl + rows * step0 > rh, step = thin ? Math.max(2, Math.min(5, Math.floor((rh - base - tl - 1) / Math.max(1, rows)))) : step0;
  let ov = row.querySelector(':scope > .bands');
  if (!ov) { ov = document.createElement('div'); ov.className = 'bands'; row.appendChild(ov); }
  ov.innerHTML = edge ? '' : segs.map((x) => `<i class="band${thin ? ' thin' : ''}${hsty === 'slim' && !thin ? ' slim' : ''}${hsty === 'tint' ? ' tint' : ''}${hsty === 'text' && !thin ? ' txt' : ''}${x.rc ? ' rc' : ''}" style="--bc:${x.c};grid-column:${x.a + 1}/${x.b + 2};margin-top:${base + tl + x.slot * step + 1}px;background:${x.c}">${thin ? '' : esc(x.b > x.a ? bandLabel(x.name, x.b - x.a + 1) : holLabel(x.short))}</i>`).join('');
  cells.forEach((el, i) => {
    const y = +el.dataset.y, mo = +el.dataset.mo, d = +el.dataset.d, { marks, under, below } = times[i];
    const hrsI = zTimes(marks).length, ownN = tlN >= under ? under : tlN >= hrsI ? hrsI : 0;
    const bandH = depth[i] ? tl + depth[i] * step : ownN * line; // בלי חג: האירועים צמודים למספר ולשעות של אותו יום
    const hl = hlOf(i), fastDay = edge && marks.some((x) => x.kind === 'fs' || x.kind === 'fe'), hlPx = hl.length ? hl.length * 9.5 * st.prefs.fs + 3 : 0;
    const fits = tlN >= under && rh >= base + bandH + below * line + hlPx;
    const hlOn = hl.length && (fits || rh >= base + bandH + hlPx);
    el.classList.toggle('hedge', !!(hl.length || fastDay)); el.style.setProperty('--hb', hl.length ? hl[0].c : TYPE_COLOR.fast);
    const oneLn = !fits && marks.some((x) => x.kind === 'fs' || x.kind === 'fe') && rh >= base + bandH + line + 2;
    const top = base + bandH - (!depth[i] && !ownN ? 1.5 * st.prefs.fs : 0), foot = (fits ? below * line : oneLn ? line : 0) + (hlOn ? hlPx : 0) + (hl.length || fastDay ? 4 : 0); // הקו התחתון מעלה את הכיתוב, ושמור לו מקום
    const zm = el.querySelector('.zm');
    // אין מקום גם לפרשה: נשארות השעות בלבד, כדי שיום שישי ושבת ייראו אותו דבר
    const hours = zTimes(marks), onlyHours = !fits && hours.length && tlN >= hours.length;
    zm.style.marginTop = '';
    zm.innerHTML = fits ? zCellHtml(marks) : onlyHours ? hours.map(zTimeHtml).join('') : '';
    if (!fits && !oneLn && depth[i] && tlN > hrsI && marks.some((x) => x.kind === 'fs' || x.kind === 'fe')) zm.innerHTML += fastOne(marks); // בשורה הפנויה למעלה, כשאין מקום למטה
    el.querySelector('.foot').innerHTML = fits ? (st.prefs.parPos === 'bottom' ? zPars(marks).map(parHtml).join('') : '') + fastFoot(marks) : oneLn ? fastOne(marks) : '';
    if (hl.length || fastDay) el.querySelector('.foot').insertAdjacentHTML('beforeend', `<b class="hbar" style="background:${hl.length ? hl[0].c : TYPE_COLOR.fast}"></b>`);
    if (hlOn) el.querySelector('.foot').insertAdjacentHTML('beforeend', hl.map((x) => { const t = holLabel(x.short); return `<i class="hl" style="color:${x.c};font-size:${fitPx(t, 7.8 * st.prefs.fs, cellW() - 4)}px">${t}</i>`; }).join(''));
    el.querySelector(':scope > .dots')?.remove(); el.querySelector(':scope > .mk')?.remove();
    const items = (byDay.get(key(y, mo, d)) || []).map((e) => ({ ...chipFit(e.title || '(ללא כותרת)'), c: e.color, done: isDone(e) }));
    const plan = cellPlan(items.length, rh - top - foot - 1 - (foot ? 3 : 0)); // שומרים 3 פיקסלים בין האירועים לכיתוב התחתון
    const named = plan.filter((x) => x === '' || x === 'm' || x === 'br').length, rest = items.length - named;
    const box = el.querySelector('.chips');
    box.style.top = top + 'px';
    box.innerHTML = plan.map((p, k) => (p === '' || p === 'm' || p === 'br' ? `<i class="chip ${p}${items[k].done ? ' done' : ''}${k === named - 1 && rest && !plan.includes('more') ? ' stack' : ''}" style="background:${items[k].c}${items[k].fs ? `;font-size:${items[k].fs}px;letter-spacing:-.2px` : ''}${k === named - 1 && rest ? `;--c2:${items[named].c}` : ''}">${p === 'br' ? '' : esc(items[k].t)}</i>` : p === 'more' ? `<i class="more m">+${rest}</i>` : '')).join('');
    if (plan.includes('dots') && rh - top - foot >= 4) el.insertAdjacentHTML('beforeend', `<b class="dots${rh - top - foot < 8 ? ' sm' : ''}"${hl.length || fastDay ? ` style="bottom:${foot + 1}px"` : ''} aria-label="${items.length} אירועים">${items.slice(0, 4).map((x) => `<i style="background:${x.c}"></i>`).join('')}</b>`);
  });
}
const fillAll = (root, cap) => root.querySelectorAll('.wk').forEach((row) => fillRow(row, cap));

// ---------- תצוגת חודש (גלילה רציפה או דפדוף) ----------
const W_BEFORE = 60, W_AFTER = 60;
const mv = { weeks: [], stride: 100, rh: 90, anchor: null, tick: 0, req: 0 };
const firstOfMonthWeek = (y, m) => weekStart(y, m, 1);
function monthRows(y, m) {
  const s = firstOfMonthWeek(y, m);
  const lead = Math.round((Date.UTC(y, m - 1, 1) - Date.UTC(s.y, s.m - 1, s.d)) / 864e5);
  const n = Math.ceil((lead + new Date(y, m, 0).getDate()) / 7); // רק שבועות שיש בהם ימים של החודש (4 עד 6)
  return Array.from({ length: n }, (_, i) => addDays(s.y, s.m, s.d, i * 7));
}
const gridH = (rows) => 6 + rows * (mv.rh + 4);
const EASE = 'cubic-bezier(.22,.7,.25,1)';
function availGridHeight() {
  const app = $('app'), h = (id) => ($(id).style.display === 'none' ? 0 : $(id).offsetHeight);
  return app.clientHeight - document.querySelector('header').offsetHeight - h('sub') - h('dow') - h('hdl') - document.querySelector('footer').offsetHeight;
}
function setRh(rh, rows, fast) {
  const g = $('g'); mv.rh = rh; mv.stride = rh + 4;
  if (fast) { // באמצע גרירה: רק גובה השורות והלוח. בלי משתנה שיורש לכל התאים, ובלי קריאות פריסה
    g.querySelectorAll('.wk').forEach((r) => { r.style.height = rh + 'px'; });
    if (st.prefs.scroll !== 'cont') g.style.height = (6 + rows * (rh + 4)) + 'px';
    return;
  }
  g.querySelectorAll('.wk[style]').forEach((r) => { r.style.height = ''; });
  g.style.setProperty('--rh', rh + 'px');
  g.style.setProperty('--hd', HEADPX() + 'px');
  requestAnimationFrame(() => { const d = $('d'), t = d.querySelector(':scope > .dt'), l = d.querySelector('.list'); if (t) t.style.visibility = d.clientHeight < 30 ? 'hidden' : ''; if (l) l.style.visibility = d.clientHeight < 62 ? 'hidden' : ''; }); // לוח מורחב עד הסוף: לא מציגים רשימה חתוכה
  if (st.prefs.scroll !== 'cont') g.style.height = (6 + rows * (rh + 4)) + 'px';
}
function buildMonth(centerOnMonth) {
  cwCache = 0;
  const g = $('g'), cont = st.prefs.scroll === 'cont';
  g.className = 'grid ' + (cont ? 'cont' : 'page');
  $('app').className = cont ? 'cont' : 'page';
  $('hdl').style.display = cont ? 'none' : '';
  let weeks;
  if (cont) {
    const a = centerOnMonth ? firstOfMonthWeek(st.y, st.m) : mv.anchor || firstOfMonthWeek(st.y, st.m);
    weeks = Array.from({ length: W_BEFORE + W_AFTER + 1 }, (_, i) => addDays(a.y, a.m, a.d, (i - W_BEFORE) * 7));
    mv.anchor = a; g.style.height = '';
  } else weeks = monthRows(st.y, st.m);
  mv.weeks = weeks;
  zRows = countZRows(weeks);
  g.style.setProperty('--base', BASEPX() + 'px');
  if (cont) {
    const gh = g.clientHeight || 500;
    setRh(Math.max(60, Math.floor((gh - 6) / 5) - 4), weeks.length);
  } else {
    mv.nmax = nmaxFor(weeks.length); // עד הסוף: הלוח ממלא את כל המסך, גם בחודש של 5 שורות
    setRh(levels()[curLevel()], weeks.length);
  }
  g.innerHTML = weeks.map((w) => `<div class="wk">${Array.from({ length: 7 }, (_, i) => cellHtml(addDays(w.y, w.m, w.d, i))).join('')}</div>`).join('');
  fillAll(g, capFor(mv.rh));
  g.scrollTop = cont ? W_BEFORE * mv.stride : 0;
}
async function loadRange() {
  const tok = ++mv.req; let s, e;
  if (st.view === 'month') {
    const a = mv.weeks[0], b = mv.weeks[mv.weeks.length - 1]; s = utc(a.y, a.m, a.d) - 864e5; e = utc(b.y, b.m, b.d) + 8 * 864e5;
    if (st.prefs.scroll !== 'cont') { s = Math.min(s, Date.UTC(st.y, st.m - 4, 1) - 7 * 864e5); e = Math.max(e, Date.UTC(st.y, st.m + 3, 0) + 8 * 864e5); }
  }
  else if (st.view === 'year') { s = utc(st.y, 1, 1) - 864e5; e = utc(st.y + 1, 1, 1) + 864e5; }
  else { const w = weekStart(st.sel.y, st.sel.m, st.sel.d); s = utc(w.y, w.m, w.d) - 864e5; e = s + 9 * 864e5; }
  let evs = st.events; // קריאה שנכשלה לא מוחקת מהמסך את מה שכבר מוצג
  try { evs = st.granted ? await readEvents(s, e) : []; } catch (err) { toast('שגיאה בקריאת היומן'); }
  if (tok === mv.req) st.events = evs;
  return tok === mv.req;
}

// ---------- כותרת ----------
// כותרת ארוכה מוקטנת במקום לרדת שורה, כדי ששום דבר במסך לא יזוז
function fitTitle() { const h = $('title'); h.style.fontSize = ''; let px = parseFloat(getComputedStyle(h).fontSize); while (h.scrollWidth > h.clientWidth && px > 14) h.style.fontSize = --px + 'px'; }
function renderHeader() {
  const v = st.view;
  let t, sub = '';
  if (v === 'year') t = String(st.y);
  else if (v === 'month') {
    t = MONTHS[st.m - 1];
    const a = hebDate(st.y, st.m, 1), b = hebDate(st.y, st.m, new Date(st.y, st.m, 0).getDate());
    sub = st.prefs.heb ? st.y + ' · ' + (a.month === b.month ? HE_MONTH[a.month] : HE_MONTH[a.month] + '–' + HE_MONTH[b.month]) + ' ' + hebYear(b.year) : String(st.y);
  } else if (v === 'week') {
    const s = weekStart(st.sel.y, st.sel.m, st.sel.d), e = addDays(s.y, s.m, s.d, 6);
    t = s.m === e.m ? `${s.d}–${e.d} ${MONTHS[s.m - 1]}` : `${s.d}.${s.m} – ${e.d}.${e.m}`;
    sub = String(e.y);
  } else { t = `${st.sel.d} ${MONTHS[st.sel.m - 1]}`; sub = 'יום ' + DAYS[dow(st.sel.y, st.sel.m, st.sel.d)] + ' · ' + st.sel.y; }
  $('title').textContent = t; fitTitle(); $('sub').textContent = sub + (/^[0-9.]+$/.test(VERSION) ? ' · v' + VERSION : ''); $('todayNum').textContent = today.d;
  $('dow').style.display = v === 'month' ? '' : 'none';
  $('d').style.display = v === 'month' ? '' : 'none';
}
function renderDow() {
  $('dow').innerHTML = Array.from({ length: 7 }, (_, i) => { const dw = (i + st.prefs.wk0) % 7; return `<div class="${dw === 5 ? 'f' : dw === 6 ? 's' : ''}">${DOW_SHORT[dw]}</div>`; }).join('');
}

// ---------- ניווט, "בוצע", שליחה לחבר וזמן נסיעה ----------
// הסמלים המקוריים של האפליקציות (מחנות Google Play), מוגדרים בקובץ העיצוב
const ic = (n) => `<i class="ic ic-${n}" aria-hidden="true"></i>`;
const on = (k) => st.prefs[k] !== false; // חיבור פעיל כל עוד לא כובה
const MEET_RE = /https?:\/\/[^\s]*(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com)[^\s]*/i;
const PHONE_RE = /(?:\+972[\s-]?|\b0)\d(?:[\s-]?\d){7,8}\b/;
const openLink = (u) => (window.__WEBAPP && u.startsWith('tel:') ? (window.__open ? window.__open(u) : (location.href = u)) : window.open(u, '_blank'));
const isUrl = (t) => /^https?:\/\/\S+$/i.test(t);
const linkIn = (t) => (String(t).match(/https?:\/\/\S+/i) || [''])[0];
function navUrl(app, loc) {
  const link = linkIn(loc);
  if (link) return link; // קישור שהודבק (למשל "שתף מיקום" מ-Waze): פותחים אותו כמו שהוא
  return app === 'maps' ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(loc) : 'https://waze.com/ul?q=' + encodeURIComponent(loc) + '&navigate=yes';
}
function goNav(app, loc) { loc = String(loc || '').trim(); if (!loc) { toast('קודם כותבים כתובת או מדביקים קישור'); return; } window.open(navUrl(app, loc), '_blank'); }
const navTiles = () => `<div class="navt">${on('cWaze') ? '<button type="button" class="big big-waze" data-nav="waze"><b>Waze</b></button>' : ''}${on('cMaps') ? '<button type="button" class="big big-maps" data-nav="maps"><b>Google Maps</b></button>' : ''}</div>`;
// קישור לפגישה ומספר טלפון שנמצאים באירוע: כפתור הצטרפות וחיוג
function joinTiles(text) {
  const m = on('cMeet') && (text.match(MEET_RE) || [])[0], p = on('cCall') && (text.replace(/https?:\/\/\S+/g, ' ').match(PHONE_RE) || [])[0];
  return (m ? `<button type="button" data-join="${esc(m)}">${ic(/zoom/i.test(m) ? 'zoom' : /meet\.google/i.test(m) ? 'meet' : 'outlook')}<b>להצטרף לפגישה</b></button>` : '') + (p ? `<button type="button" data-join="tel:${p.replace(/[^\d+]/g, '')}"><i class="ic ic-tel" aria-hidden="true">📞</i><b>לחייג <bdi>${esc(p)}</bdi></b></button>` : '');
}

// ---------- מזג אוויר (Open-Meteo: בחינם ובלי הרשמה; נשלחות רק קואורדינטות העיר) ----------
const wxIcon = (c) => (c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 67 || (c >= 80 && c <= 82) ? '🌧️' : c <= 86 ? '❄️' : '⛈️');
let wxBusy = false;
function wxText(y, m, d) {
  const w = ls('wx', null), city = st.prefs.city;
  if (!city) return '';
  if (!wxBusy && (!w || w.city !== city.name || Date.now() - w.at > 3 * 3600e3)) wxLoad();
  const x = w && w.city === city.name && w.days[`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`];
  return x ? `<span class="wx">${wxIcon(x[0])} <bdi>${x[1]}°/${x[2]}°</bdi></span>` : '';
}
async function wxLoad() {
  const city = st.prefs.city; if (!city) return;
  wxBusy = true;
  try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=16`)).json();
    const days = {}; j.daily.time.forEach((t, i) => (days[t] = [j.daily.weather_code[i], Math.round(j.daily.temperature_2m_max[i]), Math.round(j.daily.temperature_2m_min[i])]));
    lsSet('wx', { city: city.name, at: Date.now(), days }); renderDayPanel();
  } catch (e) { lsSet('wx', { city: city.name, at: Date.now() - 2.9 * 3600e3, days: (ls('wx', null) || {}).days || {} }); }
  wxBusy = false;
}

// ---------- מסך חיבורים ----------
function openConn() {
  const acc = (re) => st.cals.filter((c) => re.test(c.account || '')).length;
  const g = acc(/@gmail\.|@googlemail\./i), o = acc(/outlook|hotmail|@live\.|microsoft|exchange/i);
  const row = (icon, name, sub, key, url) => `<div class="row conn">${ic(icon)}<span><b>${name}</b><small>${sub}</small></span>${url ? `<button type="button" class="try" data-try="${url}">בדיקה</button>` : ''}${key ? `<button type="button" class="tgl ${on(key) ? 'on' : ''}" data-conn="${key}" aria-label="${name}"></button>` : ''}</div>`;
  const phoneCals = window.__WEBAPP ? '' : row('gcal', 'Google Calendar', g ? `מחובר ✓ (${g === 1 ? 'יומן אחד' : g + ' יומנים'})` : 'לא נמצא חשבון בטלפון', '', 'https://calendar.google.com') + row('outlook', 'Outlook', o ? `מחובר ✓ (${o} יומנים)` : 'להוסיף בהגדרות הטלפון ← חשבונות', '', 'https://outlook.live.com/calendar');
  const body = subSheet('חיבורים', `
    ${phoneCals}
    ${row('waze', 'Waze', 'ניווט מתוך אירוע', 'cWaze', 'https://waze.com/ul')}
    ${row('maps', 'Google Maps', 'מסלול ליעד', 'cMaps', 'https://www.google.com/maps')}
    ${row('wa', 'WhatsApp', 'שליחת אירוע לחבר', 'cWa', 'https://wa.me/')}
    ${row('zoom', 'Zoom', 'כפתור הצטרפות כשיש קישור', 'cMeet', 'https://zoom.us/join')}
    ${row('meet', 'Google Meet', 'אותו מתג כמו Zoom', '', 'https://meet.google.com')}
    <div class="row conn"><i class="ic ic-tel">📞</i><span><b>חיוג</b><small>כשיש באירוע מספר טלפון</small></span><button type="button" class="tgl ${on('cCall') ? 'on' : ''}" data-conn="cCall" aria-label="חיוג"></button></div>
    <div class="row conn"><i class="ic ic-tel">⛅</i><span><b>מזג אוויר</b><small>${st.prefs.city ? esc(st.prefs.city.name) + ' ✓' : 'כותבים עיר'}</small></span></div>
    <div class="row"><input id="wxCity" placeholder="עיר, למשל ראש העין" value="${esc(st.prefs.city ? st.prefs.city.name : '')}" style="flex:1"><button type="button" class="try" id="wxOk">שמירה</button></div>
    <div id="wxList"></div>`);
  body.onclick = async (e) => {
    const t = e.target.closest('[data-try]'); if (t) { window.open(t.dataset.try, '_blank'); return; }
    const c = e.target.closest('[data-conn]'); if (c) { st.prefs[c.dataset.conn] = !on(c.dataset.conn); c.classList.toggle('on', on(c.dataset.conn)); savePrefs(); return; }
    const p = e.target.closest('[data-city]'); if (p) { st.prefs.city = JSON.parse(p.dataset.city); savePrefs(); lsSet('wx', null); wxLoad(); openConn(); return; }
    if (e.target.id !== 'wxOk') return;
    const v = body.querySelector('#wxCity').value.trim(), list = body.querySelector('#wxList');
    if (!v) { st.prefs.city = null; savePrefs(); openConn(); return; }
    try {
      const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&language=he&name=' + encodeURIComponent(v))).json();
      let found = (j.results || []).map((r) => ({ name: r.name, lat: r.latitude, lon: r.longitude, where: [r.admin1, r.country].filter(Boolean).join(', ') }));
      if (!found.some((r) => r.name === v)) {
        const o = await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&featuretype=settlement&addressdetails=1&accept-language=he&q=' + encodeURIComponent(v))).json();
        const seen = new Set();
        found = o.map((r) => ({ name: r.name, lat: +r.lat, lon: +r.lon, where: [r.address.state, r.address.country].filter(Boolean).join(', ') })).concat(found).filter((r) => { const k = r.name + Math.round(r.lat * 10) + Math.round(r.lon * 10); return !seen.has(k) && seen.add(k); });
      }
      list.innerHTML = found.map((r) => `<button type="button" class="row" style="width:100%" data-city="${esc(JSON.stringify({ name: r.name, lat: r.lat, lon: r.lon }))}">${esc(r.name)} · ${esc(r.where)}</button>`).join('') || '<div class="hint">לא נמצאה עיר כזאת. לנסות איות אחר.</div>';
    } catch (err) { toast('אין חיבור לאינטרנט'); }
  };
}

// ---------- יומנים חדשים ----------
async function newCalendar() {
  const body = subSheet('יומן אישי חדש', `<div class="row"><input id="ncName" placeholder="שם, למשל עבודה" style="flex:1" autocomplete="off"></div>
    <div class="row stack"><label>צבע</label><div class="colors" id="ncCol">${PALETTE.map((c, i) => `<i data-c="${c}" class="${i ? '' : 'on'}" style="background:${c}"></i>`).join('')}</div></div>
    <button type="button" class="wa" id="ncOk">יצירת היומן</button><div class="hint">יומן אישי נשמר בטלפון הזה בלבד (בלי גיבוי לגוגל). לגיבוי ולשיתוף: "יומן משותף".</div>`, openCalendars);
  let color = PALETTE[0];
  body.onclick = async (e) => {
    const c = e.target.closest('[data-c]'); if (c) { color = c.dataset.c; body.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === c)); return; }
    if (e.target.id !== 'ncOk') return;
    const name = body.querySelector('#ncName').value.trim(); if (!name) { toast('צריך לכתוב שם'); return; }
    try { const r = await cal.createCalendar(name, color); st.calVis[r.id] = true; lsSet('calVis', st.calVis); st.cals = await cal.calendars(); toast('היומן נוצר'); openCalendars(); } catch (err) { toast('לא הצלחתי ליצור את היומן. ייתכן שצריך להתקין את הגרסה החדשה'); }
  };
}
function sharedCalendar() {
  const step = (n, t, d) => `<div class="step"><i>${n}</i><span><b>${t}</b><small>${d}</small></span></div>`;
  const body = subSheet('יומן משותף', `<div class="calbox">
      ${step(1, 'יוצרים יומן', 'לוחצים על הכפתור למטה, נכנסים ל-Google, כותבים שם (למשל "משפחה") ולוחצים "יצירת יומן".')}
      ${step(2, 'מוסיפים אנשים', 'בהגדרות היומן החדש: "שיתוף עם אנשים", ומוסיפים את המייל של כל אחד.')}
      ${step(3, 'בוחרים מה מותר להם', 'רק לראות, או גם לשנות ולהוסיף אירועים.')}
    </div>
    <button type="button" class="wa" id="scGo">יצירת יומן משותף ב-Google</button><div class="hint">עושים פעם אחת. השיתוף נעשה באתר של Google ולא מתוך אפליקציה, ואם לא נוח בטלפון, מהמחשב. אחרי כמה דקות היומן מופיע כאן אצל כולם.</div>`, openCalendars);
  body.querySelector('#scGo').onclick = () => window.open('https://calendar.google.com/calendar/u/0/r/settings/createcalendar', '_blank');
}

const doneKey = (e) => e.id + '|' + e.begin;
const isDone = (e) => ls('done', []).includes(doneKey(e));
function toggleDone(k) { const l = ls('done', []); lsSet('done', (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]).slice(-2000)); }
function shareText(title, start, all, loc) {
  const d = new Date(start), u = all;
  const day = `יום ${DAYS[u ? d.getUTCDay() : d.getDay()]}, ${u ? d.getUTCDate() : d.getDate()} ${MONTHS_SHORT[u ? d.getUTCMonth() : d.getMonth()]}`;
  return [title, day + (all ? '' : ' בשעה ' + timeStr(start)), loc ? loc : '', loc && !linkIn(loc) ? 'ניווט: ' + navUrl('waze', loc) : ''].filter(Boolean).join('\n');
}

// ---------- רשימת היום ----------
function dayItemsHtml(y, m, d) {
  const hs = holsOf(y, m, d), list = byDay.get(key(y, m, d)) || [];
  const card = zRowsHtml(y, m, d);
  let html = '';
  const fastShown = card.includes('zcard fast');
  html += card;
  for (const x of [...hs].sort((x, z) => (x.type === 'rc') - (z.type === 'rc')).filter((h) => !(fastShown && (h.type === 'fast' || h.key === 'YK' || h.key === 'EYK')))) html += `<div class="ev" style="cursor:default"><i style="background:${x.grp ? TYPE_COLOR.hol : TYPE_COLOR[x.type]}"></i><div><div class="tt">${esc(x.name)}</div><div class="tm">מחושב אוטומטית</div></div></div>`;
  for (const e of list) html += `<button class="ev${isDone(e) ? ' done' : ''}" data-id="${e.id}"><i style="background:${e.color}"></i><div class="evx"><div class="tt">${esc(e.title || '(ללא כותרת)')}</div><div class="tm">${evTime(e)}${e.rrule ? ' · חוזר' : ''}${e.location ? ' · ' + esc(e.location) : ''}${ls('attIds', []).includes(e.id) ? ' · 📎' : ''}</div></div>${e.location && on('cWaze') ? `<span class="evnav" data-go="${esc(e.location)}" role="button" aria-label="ניווט ב-Waze">${ic('waze')}</span>` : ''}<span class="evok" data-done="${doneKey(e)}" role="button" aria-label="סימון בוצע">✓</span></button>`;
  return html || '<div class="none">אין אירועים ביום הזה</div>';
}
function renderDayPanel() {
  const { y, m, d } = st.sel, h = hebDate(y, m, d);
  $('d').innerHTML = `<div class="dt"><b>${d}</b><span>יום ${DAYS[dow(y, m, d)]}${st.prefs.heb ? ' · ' + gematria(h.day) + ' ' + HE_MONTH[h.month] : ''}</span>${wxText(y, m, d)}</div><div class="list">${dayItemsHtml(y, m, d)}</div>`;
  $('addLbl').textContent = `הוסף ב-${d} ${MONTHS_SHORT[m - 1]}`;
}

// ---------- תצוגות: שנה / שבוע / יום ----------
function renderYear() {
  const g = $('g'); g.className = 'grid year';
  let html = '';
  for (let m = 1; m <= 12; m++) {
    const lead = (dow(st.y, m, 1) - st.prefs.wk0 + 7) % 7, days = new Date(st.y, m, 0).getDate();
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span></span>';
    for (let d = 1; d <= days; d++) {
      const k = key(st.y, m, d), hol = holsOf(st.y, m, d).some((h) => h.type !== 'rc'), ev = (byDay.get(k) || []).length;
      cells += `<span class="${same({ y: st.y, m, d }, today) ? 'tod' : ''} ${hol ? 'hol' : ''} ${ev ? 'has-ev' : ''}" data-k="${k}">${d}</span>`;
    }
    html += `<div class="ym" data-m="${m}"><b>${MONTHS[m - 1]}</b><div class="mg">${cells}</div></div>`;
  }
  g.innerHTML = html; g.scrollTop = 0;
}
function renderWeek() {
  const g = $('g'); g.className = 'grid weekv';
  const s = weekStart(st.sel.y, st.sel.m, st.sel.d);
  let html = '';
  for (let i = 0; i < 7; i++) {
    const c = addDays(s.y, s.m, s.d, i), dw = dow(c.y, c.m, c.d);
    html += `<div class="wd ${same(c, today) ? 'tod' : ''} ${same(c, st.sel) ? 'sel' : ''}" data-y="${c.y}" data-mo="${c.m}" data-d="${c.d}"><div class="wh"><b>${c.d}</b><span>${DOW_SHORT[dw]}</span>${st.prefs.heb ? `<small>${hebLabel(c.y, c.m, c.d, c.d === 1)}</small>` : ''}</div><div class="wl">`;
    for (const x of marksOf(c.y, c.m, c.d)) html += `<i class="pill z-${x.kind}">${x.kind === 'par' ? 'פרשת ' + esc(x.text) : esc(x.text) + '<small>' + x.t + '</small>'}</i>`;
    for (const h of holsOf(c.y, c.m, c.d)) html += `<i class="pill" style="background:${h.grp ? TYPE_COLOR.hol : TYPE_COLOR[h.type]}">${esc(h.name)}</i>`;
    for (const e of byDay.get(key(c.y, c.m, c.d)) || []) html += `<button class="pill ev" data-id="${e.id}" style="background:${e.color}">${esc(e.title || '(ללא כותרת)')}<small>${e.allDay ? '' : timeStr(e.begin)}</small></button>`;
    html += '</div></div>';
  }
  g.innerHTML = html; g.scrollTop = 0;
}
function renderDayView() {
  const g = $('g'); g.className = 'grid dayv';
  const { y, m, d } = st.sel, h = hebDate(y, m, d);
  g.innerHTML = `<div class="dt"><b>${d}</b><span>יום ${DAYS[dow(y, m, d)]}${st.prefs.heb ? ' · ' + gematria(h.day) + ' ' + HE_MONTH[h.month] : ''}</span></div><div class="list">${dayItemsHtml(y, m, d)}</div>`;
}

// ---------- ציור ראשי ----------
let marksSig = '', widgetTimer = 0; // נתוני היישומונים נשלחים אחרי שהדפדוף נרגע, כדי לא לעכב אותו
const widgetSoon = () => { clearTimeout(widgetTimer); widgetTimer = setTimeout(() => { if (st.granted) cal.goneData(goneList()); if (st.granted) cal.widgetData(visibleCals().map((c) => c.id), widgetHols()); }, 1200); };
async function render(reload = true, dir = 0) {
  const sig = JSON.stringify(st.prefs); if (sig !== marksSig) { marksSig = sig; marksCache.clear(); }
  if (reload) { planSoon(); widgetSoon(); }
  indexEvents(); renderHeader(); renderDow();
  $('hdl').style.display = st.view === 'month' && st.prefs.scroll !== 'cont' ? '' : 'none';
  if (st.view === 'month') {
    const g = $('g'), was = g.classList.contains('page') ? g.offsetHeight : 0;
    buildMonth(true);
    if (was && g.classList.contains('page') && Math.abs(g.offsetHeight - was) > 1) {
      g.classList.add('moving');
      g.animate([{ height: was + 'px' }, { height: g.offsetHeight + 'px' }], { duration: 300, easing: EASE }).onfinish = () => { g.classList.remove('moving'); setRh(mv.rh, mv.weeks.length); };
    }
    if (dir) $('g').animate([{ transform: `translateX(${dir > 0 ? -36 : 36}px)`, opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    renderDayPanel();
    if (reload) { if (await loadRange()) { indexEvents(); fillAll($('g'), capFor(mv.rh)); renderDayPanel(); } }
  } else {
    if (reload) { if (!(await loadRange())) return; indexEvents(); }
    ({ year: renderYear, week: renderWeek, day: renderDayView })[st.view]();
    if (dir) $('g').animate([{ transform: `translateX(${dir > 0 ? -36 : 36}px)`, opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }
  $('addLbl').textContent = `הוסף ב-${st.sel.d} ${MONTHS_SHORT[st.sel.m - 1]}`;
}
async function setView(v, back) {
  if (!back && v !== st.view) { viewStack.push(st.view); if (viewStack.length > 20) viewStack.shift(); guard(); }
  if (v !== st.view) $('g').animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.7,.25,1)' });
  st.view = v;
  if (v === 'year') st.y = st.sel.y;
  if (v === 'month') { st.y = st.sel.y; st.m = st.sel.m; }
  await render();
}
const VIEWS = ['year', 'month', 'week', 'day'];
const zoom = (dir) => { const i = VIEWS.indexOf(st.view) + dir; if (i >= 0 && i < VIEWS.length) setView(VIEWS[i]); };

let sliding = false, pending = null; // מעבר חודש שעדיין באנימציה
function flush() { if (pending) { const p = pending; pending = null; clearTimeout(p.id); p.run(); } $('g').getAnimations().forEach((x) => x.finish()); }
const later = (run, ms) => { pending = { run, id: setTimeout(() => { pending = null; run(); }, ms) }; };
// מעבר חודש עם החצים: אותה גלישה כמו בהחלקה עם האצבע
function slideMonth(n) {
  const g = $('g'), W = g.clientWidth || 360;
  sliding = true;
  const p = monthPane(n); g.appendChild(p);
  g.classList.add('moving');
  g.style.willChange = 'transform'; g.style.transition = `transform .2s ${EASE}, height .2s ${EASE}`;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!sliding) return; g.style.transform = `translateX(${n > 0 ? W : -W}px)`; g.style.height = p.dataset.h + 'px'; }));
  later(() => { g.style.transition = ''; g.style.transform = ''; g.style.willChange = ''; g.classList.remove('moving'); g.querySelectorAll(':scope > .pane').forEach((x) => x.remove()); sliding = false; step(n, true); }, 230);
}
function step(n, still) {
  if (!still && st.view === 'month' && st.prefs.scroll === 'swipe') { flush(); slideMonth(n); return; }
  if (st.view === 'month') {
    let m = st.m + n, y = st.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
    if (st.prefs.scroll === 'cont') { scrollToMonth(y, m); return; }
    st.y = y; st.m = m; st.sel = { y, m, d: Math.min(st.sel.d, new Date(y, m, 0).getDate()) };
  } else if (st.view === 'year') { st.y += n; st.sel = { y: st.y, m: st.sel.m, d: 1 }; }
  else { const nd = addDays(st.sel.y, st.sel.m, st.sel.d, n * (st.view === 'week' ? 7 : 1)); st.sel = nd; st.y = nd.y; st.m = nd.m; }
  render(true, still ? 0 : n);
}
function scrollToMonth(y, m) {
  const t = firstOfMonthWeek(y, m), idx = mv.weeks.findIndex((w) => same(w, t));
  if (idx < 0) { st.y = y; st.m = m; mv.anchor = null; render(); return; }
  $('g').scrollTo({ top: idx * mv.stride, behavior: 'smooth' });
}
function goToday() {
  if (sliding) { setTimeout(goToday, 380); return; }
  st.sel = { ...today };
  if (st.view === 'month' && st.prefs.scroll === 'cont' && mv.weeks.length) {
    const g = $('g'); g.querySelectorAll('.c.sel').forEach((e) => e.classList.remove('sel'));
    g.querySelector(`.c[data-k="${key(today.y, today.m, today.d)}"]`)?.classList.add('sel');
    renderDayPanel(); scrollToMonth(today.y, today.m);
  } else { st.y = today.y; st.m = today.m; render(); }
}

// ---------- גלילה רציפה: כותרת לפי החודש שבתצוגה, וטעינה מחדש כשמתקרבים לקצה ----------
$('g').addEventListener('scroll', () => {
  if (st.view !== 'month' || st.prefs.scroll !== 'cont') return;
  const g = $('g'), idx = Math.round(g.scrollTop / mv.stride);
  const mid = mv.weeks[Math.min(mv.weeks.length - 1, idx + 1)];
  if (!mid) return;
  const c = addDays(mid.y, mid.m, mid.d, 3);
  if (c.m !== st.m || c.y !== st.y) { st.y = c.y; st.m = c.m; renderHeader(); }
  clearTimeout(mv.tick);
  mv.tick = setTimeout(async () => {
    const i = Math.round(g.scrollTop / mv.stride);
    if (i < 12 || i > mv.weeks.length - 18) {
      mv.anchor = mv.weeks[i]; buildMonth(false); g.scrollTop = W_BEFORE * mv.stride;
      if (await loadRange()) { indexEvents(); fillAll(g, capFor(mv.rh)); }
    }
  }, 160);
}, { passive: true });

// ---------- החלקה בין חודשים: הדף זז עם האצבע ורואים את החודש השכן ----------
const nmaxFor = (rows) => Math.max(1, ((availGridHeight() - 6) / rows - 4 - PADPX - FOOTPX() - HEADPX()) / SLOTPX());
function monthPane(n) {
  let m = st.m + n, y = st.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  const sy = st.y, sm = st.m, sel = st.sel; st.y = y; st.m = m; st.sel = { y, m, d: Math.min(sel.d, new Date(y, m, 0).getDate()) };
  const p = document.createElement('div'); p.className = 'pane';
  const rows = monthRows(y, m);
  // לכל חודש הגובה שלו (5 או 6 שורות): החלונית נבנית כבר בגודל הסופי, אז אין קפיצה בסוף המעבר
  const sv = { rh: mv.rh, stride: mv.stride, nmax: mv.nmax, weeks: mv.weeks };
  mv.weeks = rows; mv.nmax = nmaxFor(rows.length); mv.rh = levels()[curLevel()]; mv.stride = mv.rh + 4;
  p.dataset.h = gridH(rows.length); p.style.setProperty('--rh', mv.rh + 'px');
  p.innerHTML = rows.map((w) => `<div class="wk">${Array.from({ length: 7 }, (_, i) => cellHtml(addDays(w.y, w.m, w.d, i))).join('')}</div>`).join('');
  fillAll(p, capFor(mv.rh));
  Object.assign(mv, sv);
  st.y = sy; st.m = sm; st.sel = sel;
  p.style.left = n > 0 ? '-100%' : '100%';
  return p;
}

// ---------- מגע: צביטה, לחיצה ארוכה וגרירה לבחירת כמה ימים, החלקה, ולחיצה ----------
(function touch() {
  const g = $('g');
  let t0 = null, timer = null, drag = false, a = null, b = null, pinch = null, swallow = false, sw = null, raf = 0;
  const canSwipe = () => st.view === 'month' && st.prefs.scroll === 'swipe';
  const swipeEnd = (commitDir) => {
    const W = g.clientWidth || 360, h0 = sw ? sw.h0 : g.offsetHeight, next = sw && commitDir ? sw.panes[commitDir] : null; sw = null; cancelAnimationFrame(raf);
    const clean = () => { g.style.transition = ''; g.style.transform = ''; g.style.willChange = ''; g.classList.remove('moving'); g.querySelectorAll(':scope > .pane').forEach((x) => x.remove()); };
    g.style.transition = `transform .18s ${EASE}, height .18s ${EASE}`;
    if (commitDir) { g.style.transform = `translateX(${commitDir > 0 ? W : -W}px)`; if (next) g.style.height = next.dataset.h + 'px'; later(() => { clean(); step(commitDir, true); }, 190); }
    else { g.style.transform = 'translateX(0)'; g.style.height = h0 + 'px'; later(clean, 190); }
  };
  const hold = (ms) => { swallow = true; setTimeout(() => (swallow = false), ms); };
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y)?.closest('.c'); return el && g.contains(el) ? el : null; };
  const mark = () => {
    if (!a || !b) return;
    const lo = Math.min(+a.dataset.k, +b.dataset.k), hi = Math.max(+a.dataset.k, +b.dataset.k);
    g.querySelectorAll('.c').forEach((el) => el.classList.toggle('rng', +el.dataset.k >= lo && +el.dataset.k <= hi));
  };
  const dist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  let heldAt = null;
  const release = () => { if (!heldAt) return; heldAt.removeEventListener('touchmove', onMove); heldAt.removeEventListener('touchend', onEnd); heldAt.removeEventListener('touchcancel', onCancel); heldAt = null; };
  g.addEventListener('touchstart', (e) => {
    release(); heldAt = e.target;
    heldAt.addEventListener('touchmove', onMove, { passive: false }); heldAt.addEventListener('touchend', onEnd, { passive: true }); heldAt.addEventListener('touchcancel', onCancel, { passive: true });
    if (e.touches.length === 2) { clearTimeout(timer); drag = false; t0 = null; if (st.prefs.pinch) pinch = { d0: dist(e), done: false }; return; }
    if (e.touches.length !== 1) return;
    if (g.classList.contains('sizing') && !g.classList.contains('snap')) { clearTimeout(timer); t0 = null; return; }
    flush(); // החלקה חדשה בזמן שהקודמת עוד זזה: מסיימים אותה מיד
    pinch = null; // אחרי צביטה שמחקה את התא, שלא תיבלע הלחיצה הבאה
    const p = e.touches[0]; t0 = { x: p.clientX, y: p.clientY }; drag = false;
    a = b = st.view === 'month' ? cellAt(p.clientX, p.clientY) : null; t0.t = Date.now();
    clearTimeout(timer);
    if (a) timer = setTimeout(() => { drag = true; navigator.vibrate?.(15); mark(); }, 320);
  }, { passive: true });
  const onMove = (e) => {
    if (pinch && e.touches.length === 2) { const r = dist(e) / pinch.d0; if (!pinch.done && (r > 1.35 || r < 0.72)) { pinch.done = true; hold(400); zoom(r > 1 ? 1 : -1); } return; }
    if (!t0) return;
    const p = e.touches[0];
    if (drag) { e.preventDefault(); const c = cellAt(p.clientX, p.clientY); if (c && c !== b) { b = c; mark(); } return; }
    const dx = p.clientX - t0.x, dy = p.clientY - t0.y;
    if (Math.hypot(dx, dy) > 12) clearTimeout(timer);
    if (canSwipe() && !swallow) {
      if (!sw && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { sw = { dir: 0, panes: {}, h0: g.offsetHeight }; g.classList.add('moving'); g.style.willChange = 'transform'; g.style.transition = 'none'; }
      if (sw) {
        e.preventDefault(); sw.dx = dx; sw.last = { x: p.clientX, t: Date.now() };
        const dir = dx > 0 ? 1 : -1;
        if (!sw.panes[dir]) { sw.panes[dir] = monthPane(dir); g.appendChild(sw.panes[dir]); }
        sw.dir = dir;
        cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
          if (!sw) return;
          const k = Math.min(1, Math.abs(sw.dx) / (g.clientWidth || 360));
          g.style.transform = `translateX(${sw.dx}px)`; g.style.height = sw.h0 + (sw.panes[sw.dir].dataset.h - sw.h0) * k + 'px';
        });
      }
    }
  };
  const onEnd = (e) => {
    if (!e.touches.length) release();
    clearTimeout(timer);
    if (pinch) { if (e.touches.length === 0) { pinch = null; t0 = null; hold(300); } return; }
    if (!t0) return;
    const p = e.changedTouches[0], dx = p.clientX - t0.x, dy = p.clientY - t0.y;
    if (sw) {
      const W = g.clientWidth || 360, v = Math.abs(dx) / Math.max(1, Date.now() - t0.t);
      hold(300); t0 = null; drag = false;
      swipeEnd(Math.abs(dx) > W * 0.2 || (Math.abs(dx) > 25 && v > 0.35) ? (dx > 0 ? 1 : -1) : 0);
      return;
    }
    if (drag && a && b) {
      const lo = Math.min(+a.dataset.k, +b.dataset.k), hi = Math.max(+a.dataset.k, +b.dataset.k);
      const s = g.querySelector(`.c[data-k="${lo}"]`), f = g.querySelector(`.c[data-k="${hi}"]`);
      g.querySelectorAll('.rng').forEach((el) => el.classList.remove('rng'));
      hold(300);
      if (s && f) openEditor({ range: { s: { y: +s.dataset.y, m: +s.dataset.mo, d: +s.dataset.d }, f: { y: +f.dataset.y, m: +f.dataset.mo, d: +f.dataset.d } } });
    } else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && (st.view !== 'month' || st.prefs.scroll === 'swipe')) {
      hold(300); step(dx > 0 ? 1 : -1);
    }
    t0 = null; drag = false;
  };
  const onCancel = () => { release(); if (sw) swipeEnd(0); clearTimeout(timer); t0 = null; drag = false; pinch = null; g.querySelectorAll('.rng').forEach((el) => el.classList.remove('rng')); };
  g.addEventListener('click', (e) => {
    if (swallow) return;
    const ev = e.target.closest('button.ev'); if (ev) { openEditor({ id: Number(ev.dataset.id) }); return; }
    if (st.view === 'year') {
      const ym = e.target.closest('.ym'); if (!ym) return;
      const m = +ym.dataset.m, day = e.target.closest('span[data-k]');
      st.m = m; st.sel = { y: st.y, m, d: day ? +String(day.dataset.k).slice(-2) : 1 };
      setView('month'); return;
    }
    const c = e.target.closest('.c, .wd'); if (!c) return;
    const y = +c.dataset.y, m = +c.dataset.mo, d = +c.dataset.d;
    st.sel = { y, m, d };
    if (st.view === 'week') { setView('day'); return; }
    g.querySelectorAll('.c.sel').forEach((el) => el.classList.remove('sel')); c.classList.add('sel');
    renderDayPanel();
    if (st.prefs.scroll === 'swipe' && m !== st.m) { st.y = y; st.m = m; render(); }
  });
})();

// ---------- ידית למתיחת גובה הימים: גוררים למטה כדי להגדיל, למעלה כדי להקטין. נעצר רק על מספר שלם של פסי משימה ----------
(function handle() {
  const h = $('hdl'); let y0 = null, y = 0, rh0 = 0, lv0 = 2, lv = 2, moved = false;
  const can = () => st.view === 'month' && st.prefs.scroll !== 'cont';
  // כל המלבן שמתחת ללוח הוא ידית: הפס, הרווח, והתאריך של היום הנבחר
  const inZone = (e) => { // לפי מקום האצבע ולא לפי האלמנט: בשוליים הטלפון מייחס לפעמים את הנגיעה ללוח שמעל
    if (!e.target.closest('#g, #hdl, #d') || e.target.closest('.list')) return false;
    const r = h.getBoundingClientRect(), t = $('d').querySelector(':scope > .dt');
    return e.clientY >= r.top - 10 && e.clientY <= Math.max(r.bottom + 14, t ? t.getBoundingClientRect().bottom + 8 : 0);
  };
  // הלוח זז רציף עם האצבע. התוכן מצויר לפי המדרגה שכבר "נכנסה" (תמיד מתאים, אף פעם לא גולש),
  // ולכן מצויר מחדש רק במעבר בין מדרגות. בעזיבה הלוח ננעל על מדרגה.
  let frame = 0, speed = 0, lastY = 0, lastT = 0, pid = null, done = 0, LV = levels(); // המדרגות מחושבות פעם אחת בתחילת הגרירה: בלי קריאות פריסה בכל פריים
  let built = -1; // המדרגה שהתוכן שלה כבר צויר בגרירה הזאת: בעזיבה לא מציירים אותה פעם שנייה
  const content = (n) => { if (n === lv) return; lv = n; built = n; const real = mv.rh; mv.rh = LV[n]; fillAll($('g')); mv.rh = real; };
  const fits = (rh) => LV.reduce((best, v, i) => (rh >= v - 1 ? i : best), 0);
  const move = () => {
    frame = 0; if (y0 == null) return;
    const L = LV, raw = Math.round(Math.max(L[0], Math.min(L[4], rh0 + ((y - y0) / mv.weeks.length) * 1.6))); // כל 5 המדרגות, בגרירה רציפה
    if (raw === mv.rh) return;
    const n = fits(raw);
    if (n < lv) content(n); // מתכווצים: קודם מקטינים את התוכן
    setRh(raw, mv.weeks.length, true);
    if (n > lv) content(n);
  };
  const settle = (n) => { setRh(LV[n], mv.weeks.length); if (built === n && lv === n) return; lv = -1; content(n); };
  document.addEventListener('pointerdown', (e) => {
    if (!can() || !e.isPrimary || !inZone(e)) return;
    clearTimeout(done); $('g').getAnimations().forEach((x) => x.finish()); // תנועה חדשה מיד אחרי קודמת: מסיימים את הקודמת
    LV = levels(); pid = e.pointerId; y0 = y = lastY = e.clientY; lastT = e.timeStamp; speed = 0; moved = false; rh0 = mv.rh; built = -1; lv = lv0 = curLevel(); document.querySelector('.tip.float')?.remove();
    h.classList.add('on'); $('g').classList.remove('snap'); $('g').classList.add('sizing');
  });
  document.addEventListener('pointermove', (e) => {
    if (y0 == null || e.pointerId !== pid) return;
    y = e.clientY; if (!moved && Math.abs(y - y0) > 4) { moved = true; try { h.setPointerCapture(pid); } catch (err) { /* האצבע כבר עלתה */ } }
    if (e.timeStamp > lastT) { speed = (y - lastY) / (e.timeStamp - lastT); lastY = y; lastT = e.timeStamp; }
    if (moved && !frame) frame = requestAnimationFrame(move);
  });
  const end = (e) => {
    if (y0 == null || e.pointerId !== pid) return;
    if (frame) { cancelAnimationFrame(frame); move(); }
    const dy = y - y0; y0 = null; h.classList.remove('on');
    if (!moved) { $('g').classList.remove('sizing'); return; }
    const L = LV, flick = e.timeStamp - lastT < 90 && Math.abs(speed) > 0.35 ? Math.sign(speed) : 0; // תנועה מהירה ממשיכה למדרגה הבאה
    let n = L.reduce((best, v, i) => (Math.abs(v - mv.rh) < Math.abs(L[best] - mv.rh) ? i : best), 0);
    if (flick > 0 && L[n] < mv.rh + 1) n = Math.min(4, n + 1);
    if (flick < 0 && L[n] > mv.rh - 1) n = Math.max(0, n - 1);
    if (n === lv0 && Math.abs(dy) > 25) n = Math.max(0, Math.min(4, lv0 + Math.sign(dy))); // גם משיכה קצרה מזיזה מדרגה
    $('g').classList.add('snap'); settle(n);
    st.prefs.lvl = n; delete st.prefs.slots2; setTimeout(savePrefs, 300); // לא באותו פריים של העזיבה
    done = setTimeout(() => $('g').classList.remove('sizing', 'snap'), 200);
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

// ---------- חלון עריכה ----------
const ALERTS = [['', 'ללא התראה'], ['0', 'בזמן האירוע'], ['10', '10 דקות לפני'], ['30', '30 דקות לפני'], ['60', 'שעה לפני'], ['1440', 'יום לפני'], ['10080', 'שבוע לפני']];
const REPEATS = [['', 'לא חוזר'], ['FREQ=DAILY', 'כל יום'], ['FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH', 'ימים א׳–ה׳'], ['FREQ=WEEKLY', 'כל שבוע'], ['FREQ=MONTHLY', 'כל חודש'], ['FREQ=YEARLY', 'כל שנה']];
const dstr = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const sheet = () => $('sheet');
let sheetPushed = false;
const guard = () => { if (!sheetPushed) { sheetPushed = true; history.pushState({ sheet: 1 }, ''); } };
const showSheet = () => { sheet().hidden = false; guard(); };
let subBack = null; // בתוך תת-מסך, כפתור החזרה של הטלפון חוזר צעד אחד
const closeSheet = () => { subBack = null; sheet().hidden = true; sheet().innerHTML = ''; sheet().onchange = null; sheet().onclick = null; };
// ---------- "חזור": תמיד מסך אחד אחורה; במסך הבית לחיצה פעמיים יוצאת ----------
const viewStack = []; // התצוגות שעברנו בהן (חודש, שבוע, יום, שנה)
let exitAt = 0;
function handleBack() {
  const pm = document.querySelector('.pickm'); if (pm) { pm.dispatchEvent(new Event('cancel')); pm.remove(); return true; }
  const menu = document.querySelector('.evmenu'); if (menu) { menu.remove(); return true; }
  if (!sheet().hidden) { const x = $('shX'); if (x) x.click(); else { closeSheet(); render(); } return true; }
  if (viewStack.length) { setView(viewStack.pop(), true); return true; }
  return false;
}
cal.onBack(() => {
  if (handleBack()) { exitAt = 0; return; }
  if (Date.now() - exitAt < 2500) { exitAt = 0; cal.exitApp(); return; }
  exitAt = Date.now(); toast('לחיצה נוספת על "חזור" תסגור את האפליקציה');
});
// דפדפן ואייפון (והתקנות ישנות): "חזור" של הדפדפן
window.addEventListener('popstate', () => {
  sheetPushed = false;
  if (handleBack()) { guard(); return; }
  if (!cal.NATIVE) { toast('לחיצה נוספת על "חזור" תסגור את האפליקציה'); setTimeout(guard, 2500); }
});
if (!cal.NATIVE) document.addEventListener('pointerdown', guard); // הדפדפן מקבל "שומר" רק אחרי נגיעה
const tpls = () => tplCache || (tplCache = ls('tpl', {}));
// רק מה שאישרת (או הוספת ידנית) נחשב "שמור". שאר הרשומות מחזיקות רק את הקיצור למשבצת
const savedNames = () => Object.keys(tpls()).filter((n) => tpls()[n] && tpls()[n].ok);
// אותו אירוע בפעם השנייה: שואלים אם לשמור אותו להשלמה אוטומטית
async function offerSave(title, t, evId) {
  const seen = ls('seen', {}); seen[title] = (seen[title] || 0) + 1; lsSet('seen', seen);
  if ((tpls()[title] || {}).ok || ls('tplNo', []).includes(title)) return;
  let twice = seen[title] >= 2;
  if (!twice) { try { const l = await cal.events(Date.now() - 365 * 864e5, Date.now() + 365 * 864e5); twice = l.some((e) => e.title === title && String(e.id) !== String(evId)); } catch (e) { /* לא קריטי */ } }
  if (!twice) return;
  const when = t.allDay ? 'יום שלם' : '\u2066' + t.start + ' – ' + timeStr(new Date(2000, 0, 1, +t.start.slice(0, 2), +t.start.slice(3) + t.durMin).getTime()) + '\u2069';
  const lines = [when, t.location && '📍 ' + t.location, repText(t.rrule), t.alert && alertText(t.alert)].filter(Boolean);
  const m = popup(`<div class="mq">לשמור את זה לפעם הבאה?</div><div class="keep" style="border-color:${t.color}"><i style="background:${t.color}"></i><b>${esc(title)}</b>${lines.map((x) => `<small>${esc(x)}</small>`).join('')}</div><div class="hint">בפעם הבאה שתתחיל לכתוב את השם, הכול ימולא בלחיצה.</div><button data-y class="acc">כן, לשמור</button><button data-n>לא, תודה</button>`);
  const no = () => { const l = ls('tplNo', []); l.push(title); lsSet('tplNo', l.slice(-200)); };
  m.addEventListener('cancel', no);
  m.querySelector('[data-n]').onclick = () => m.dispatchEvent(new Event('cancel'));
  m.querySelector('[data-y]').onclick = () => { m.remove(); const all = tpls(); all[title] = { ...all[title], ...t, short: (all[title] || {}).short, ok: true }; lsSet('tpl', all); toast('נשמר ברשימת השמורים'); };
}
const alertText = (v) => (ALERTS.find((a) => a[0] === String(v)) || ['', ''])[1];
const repText = (v) => { const r = REPEATS.find((x) => x[0] === v); return r && r[0] ? r[1] : ''; };

async function openEditor(opt) {
  let ev;
  if (opt.id) {
    try { ev = await cal.getEvent(opt.id); } catch (e) { toast('לא הצלחתי לפתוח את האירוע'); return; }
  } else {
    const s = opt.range ? opt.range.s : st.sel, f = opt.range ? opt.range.f : st.sel;
    const multi = !!opt.range && !same(s, f);
    const h = Math.min(23, Math.max(8, new Date().getHours() + 1));
    ev = opt.pre ? { color: PALETTE[5], alerts: [60], calendarId: ls('lastCal', null), ...opt.pre } : { title: '', allDay: multi, begin: new Date(s.y, s.m - 1, s.d, h, 0).getTime(), end: new Date(f.y, f.m - 1, f.d, h + 1, 0).getTime(), color: PALETTE[5], alerts: [60], rrule: '', location: '', notes: '', calendarId: ls('lastCal', null), _s: s, _f: f };
  }
  const writable = st.cals.filter((c) => c.writable && (calVisible(c) || c.id === ev.calendarId));
  // אירוע חדש נשמר תמיד בחשבון הגוגל הראשי, כדי שיעבור לכל טלפון בלי לבחור כלום
  const home = mainCal(writable);
  if (!opt.id && home) ev.calendarId = home.id;
  else if (!ev.calendarId || !writable.some((c) => c.id === ev.calendarId)) ev.calendarId = home ? home.id : null;
  let sd, ed, stm, etm;
  if (ev.allDay) { const a = new Date(ev.begin), b = new Date(Math.max(ev.begin, ev.end - 86400000)); sd = dstr(a.getUTCFullYear(), a.getUTCMonth() + 1, a.getUTCDate()); ed = dstr(b.getUTCFullYear(), b.getUTCMonth() + 1, b.getUTCDate()); stm = '09:00'; etm = '10:00'; if (ev._s) { sd = dstr(ev._s.y, ev._s.m, ev._s.d); ed = dstr(ev._f.y, ev._f.m, ev._f.d); } }
  else { const a = new Date(ev.begin), b = new Date(ev.end); sd = dstr(a.getFullYear(), a.getMonth() + 1, a.getDate()); ed = dstr(b.getFullYear(), b.getMonth() + 1, b.getDate()); stm = timeStr(ev.begin); etm = timeStr(ev.end); }
  const own0 = opt.id && ls('nOwn', {})[opt.id], real = !LN || opt.tpl !== undefined ? ev.alerts : own0 || (opt.pre && opt.pre.alerts) || befores();
  if (!opt.id && LN && opt.tpl === undefined) ev.alerts = real;
  const alert0 = real && real.length ? String(real[0]) : '';
  const alertOpts = ALERTS.some((x) => x[0] === alert0) ? ALERTS : [...ALERTS, [alert0, alert0 + ' דקות לפני']];
  const repOpts = REPEATS.some((x) => x[0] === ev.rrule) ? REPEATS : [...REPEATS, [ev.rrule, 'חזרה מותאמת (נשמרת כמו שהיא)']];

  sheet().innerHTML = `
  <div class="sh-top"><button class="btn-x" id="shX">ביטול</button><h2>${opt.tpl !== undefined ? (opt.tpl ? 'עריכת שם קבוע' : 'שם קבוע חדש') : opt.id ? 'עריכת אירוע' : 'אירוע חדש'}</h2><button class="btn-ok" id="shOk">שמירה</button></div>
  <div class="sh-body">
    ${!opt.id && opt.tpl === undefined ? `<div class="scan" id="scanBox"><div class="scanb"><button type="button" id="scanPick"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4 3.5 3 3-2.5 4.5 4"/></svg>מילוי מצילום מסך</button><button type="button" id="scanCam"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7.5h3l1.5-2.5h6l1.5 2.5h3a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-9.500a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/></svg>צילום עכשיו</button></div><div class="scanm" id="scanMsg" role="status" hidden></div><input type="file" id="scanFile" accept="image/*" hidden><input type="file" id="scanShot" accept="image/*" capture="environment" hidden></div>` : ''}
    <div class="row big"><input id="fTitle" placeholder="כותרת" value="${esc(ev.title)}" autocomplete="off" autocapitalize="off"></div>
    <div class="sug" id="sug" hidden></div>
    <div class="row shortrow"><label>קיצור למשבצת</label><input id="fShort" value="${esc(ev.title ? (tpls()[ev.title] || {}).short || '' : '')}" placeholder="מה יופיע בלוח" autocomplete="off"><span class="cloud"><i class="mini"><b class="mn">${(opt.range ? opt.range.s : st.sel).d}</b><i class="chip" id="fPrev"></i></i><small id="fCnt"></small></span></div>
    <div class="row"><div class="sw"><span>יום שלם</span><input type="checkbox" id="fAll" ${ev.allDay ? 'checked' : ''}></div></div>
    <div class="two"><div class="row stack"><label>התחלה</label><input type="date" id="fSd" value="${sd}"><input type="time" id="fSt" value="${stm}"></div>
    <div class="row stack"><label>סיום</label><input type="date" id="fEd" value="${ed}"><input type="time" id="fEt" value="${etm}"></div></div>
    <div class="row" id="eachRow" hidden><div class="sw"><span>אירוע נפרד בכל יום<small id="eachTxt" style="display:block;opacity:.7"></small></span><input type="checkbox" id="fEach"></div></div>
    <div class="row stack"><label>צבע</label><div class="colors" id="fCol">${PALETTE.map((c) => `<i data-c="${c}" class="${c.toLowerCase() === (ev.color || '').toLowerCase() ? 'on' : ''}" style="background:${c}"></i>`).join('')}</div></div>
    <div class="two pair">
    <div class="row stack" ${window.__WEBAPP ? 'hidden' : ''}><label>התראה</label><select id="fAl">${alertOpts.map(([v, t]) => `<option value="${v}" ${v === alert0 ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="row stack"><label>חזרה</label><select id="fRep">${repOpts.map(([v, t]) => `<option value="${esc(v)}" ${v === ev.rrule ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    </div>
    <div class="row stack"><label>מיקום</label><textarea id="fLoc" rows="2" enterkeyhint="enter" placeholder="כתובת או קישור מ-Waze">${esc(ev.location)}</textarea></div>
    ${navTiles()}
    <div class="navt wrap" id="fJoin"></div>
    ${writable.length > 1 && !opt.id ? `<div class="row"><label>יומן</label><select id="fCal">${[...writable].sort((x, z) => (z === home) - (x === home)).map((c) => `<option value="${c.id}" ${c.id === ev.calendarId ? 'selected' : ''}>${esc(calName(c, home))}</option>`).join('')}</select></div><div class="hint where" id="fWhere"></div>` : `<input type="hidden" id="fCal" value="${ev.calendarId ?? ''}">`}
    <div class="row stack notes"><label>הערות</label><textarea id="fNote" enterkeyhint="enter" placeholder="כתוב כאן…">${esc(ev.notes)}</textarea>
      <div class="thumbs" id="attBox"></div>
      <button type="button" class="attAdd" id="attAdd">📎 צירוף תמונה</button>
      <input type="file" id="attFile" accept="image/*" multiple hidden>
      <div class="hint" id="attHint" hidden>התמונות נשמרות בטלפון הזה בלבד.</div></div>
    ${opt.id && ev.rrule ? '<div class="hint">אירוע חוזר: שינוי או מחיקה חלים על כל הסדרה.</div>' : ''}
    ${on('cWa') ? '<button type="button" class="wa" id="shShare">שליחה לחבר ב-WhatsApp</button>' : ''}
    ${opt.id ? '<button class="del" id="shDel">מחיקת האירוע</button>' : ''}
  </div>`;
  showSheet();
  // תמונות מצורפות: מהגלריה או מהקבצים, מוקטנות ונשמרות בטלפון
  let pics = [], picsTouched = false;
  const drawPics = () => {
    const box = $('attBox'); if (!box) return;
    box.innerHTML = pics.map((p, i) => `<figure><img src="${p}" data-view="${i}" alt="תמונה ${i + 1}"><button type="button" data-rm="${i}" aria-label="הסרה">✕</button></figure>`).join('');
    $('attHint').hidden = !pics.length;
  };
  if (opt.id) attGet(opt.id).then((l) => { if (!picsTouched) { pics = l; drawPics(); } });
  $('attAdd').onclick = () => $('attFile').click();
  $('attFile').onchange = async (e) => {
    for (const f of [...e.target.files].slice(0, 8)) { try { pics.push(await shrink(f)); picsTouched = true; } catch (err) { toast('לא הצלחתי לפתוח את התמונה'); } }
    e.target.value = ''; drawPics();
  };
  // מילוי מתמונה: קוראים את הטקסט בטלפון, ממלאים את השדות, והשמירה תמיד בידיים שלך
  if ($('scanBox')) {
    const say = (t, kind = '') => { const m = $('scanMsg'); if (m) { m.hidden = !t; m.className = 'scanm ' + kind; m.innerHTML = t; } };
    $('scanPick').onclick = () => $('scanFile').click(); $('scanCam').onclick = () => $('scanShot').click();
    const go = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      const box = $('scanBox'), alive = () => $('scanBox') === box, lock = (v) => box.querySelectorAll('button').forEach((b) => (b.disabled = v));
      lock(true); say('<span>קורא את הצילום…</span><i style="--p:3%"></i>', 'busy');
      let r = null;
      try {
        const lines = await readImage(f, ocrBase(), (p) => { const i = alive() && $('scanMsg').querySelector('i'); if (i) i.style.setProperty('--p', Math.max(3, p) + '%'); });
        r = eventFromImage(lines, Date.now(), PLACES);
      } catch (err) { console.warn('קריאת תמונה', err); if (alive()) { lock(false); say(navigator.onLine === false ? 'אין אינטרנט. בפעם הראשונה צריך חיבור כדי להוריד את קורא הטקסט.' : 'לא הצלחתי לקרוא את התמונה. נסה שוב או מלא ידנית.', 'bad'); } return; }
      if (!alive()) return;
      lock(false);
      try { pics.push(await shrink(f)); picsTouched = true; drawPics(); } catch (err) { /* בלי צירוף */ }
      if (!alive()) return;
      if (!r || !r.found.length) { say('לא מצאתי פרטים בתמונה. היא צורפה לאירוע, ואפשר למלא ידנית.', 'bad'); return; }
      fillScan(r);
      const miss = ['שם', 'תאריך', 'שעה'].filter((x) => !r.found.includes(x));
      say(`<b>מילאתי: ${r.found.join(', ')}</b><span>${miss.length ? 'לא מצאתי: ' + miss.join(', ') + '. ' : ''}${r.clash ? '<b>היום בשבוע לא מתאים לתאריך, כדאי לבדוק אותו.</b> ' : ''}לבדוק את הפרטים ואז לשמור.</span>`, 'ok');
    };
    $('scanFile').onchange = go; $('scanShot').onchange = go;
  }
  $('attBox').onclick = (e) => {
    const rm = e.target.closest('[data-rm]'); if (rm) { pics.splice(+rm.dataset.rm, 1); picsTouched = true; drawPics(); return; }
    const v = e.target.closest('[data-view]'); if (v) viewPic(pics[+v.dataset.view]);
  };
  const where = () => { const el = $('fWhere'); if (!el) return; const ok = home && +$('fCal').value === home.id && String(home.account).includes('@'); el.textContent = ok ? `✓ נשמר ביומן Google של ${home.account}` : '⚠ לא יישמר ביומן Google הראשי שלך'; el.classList.toggle('warn', !ok); };
  where(); if ($('fWhere')) $('fCal').addEventListener('change', where);
  let color = ev.color;
  const q = (id) => $(id);
  const syncAll = () => { const a = q('fAll').checked; q('fSt').style.display = q('fEt').style.display = a ? 'none' : ''; };
  syncAll();
  // כמה ימים ברצף עם שעות (כמו משמרת): אירוע נפרד בכל יום. שם שמור לא משנה את הימים שבחרת
  const dayNo = (id) => { const [y, m, d] = q(id).value.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const setDay = (id, n) => { const d = new Date(n * 864e5); q(id).value = dstr(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
  const night = () => q('fEt').value <= q('fSt').value;
  // ימים נוספים אחרי הראשון. אירוע אחד שעובר חצות (22:00 עד 06:00) הוא יום אחד
  const extraDays = () => { const n = dayNo('fEd') - dayNo('fSd'); return n > 0 && !(n === 1 && !q('fAll').checked && night() && !q('fEach').checked) ? n : 0; };
  let eachUser = false, fromTpl = false;
  const eachOk = () => !opt.id && opt.tpl === undefined && !q('fAll').checked && !/DAILY|BYDAY/.test(q('fRep').value) && extraDays() > 0;
  const isEach = () => eachOk() && q('fEach').checked;
  const syncEach = () => {
    if (!extraDays()) q('fEach').checked = false;
    else if (fromTpl && !eachUser) q('fEach').checked = true;
    const ok = eachOk(), n = extraDays() + 1; q('eachRow').hidden = !ok; if (!ok) return;
    q('eachTxt').textContent = q('fEach').checked ? `יישמרו ${n} אירועים, בכל יום \u2066${q('fSt').value} – ${q('fEt').value}\u2069` : 'כבוי: אירוע אחד ארוך על כל הימים';
  };
  q('fEach').addEventListener('change', () => { eachUser = true; syncEach(); });
  q('fAll').onchange = () => { syncAll(); syncEach(); };
  const at = (d, t) => new Date(`${q(d).value}T${q(t).value || '00:00'}`).getTime();
  let lastStart = at('fSd', 'fSt');
  const moveEnd = () => { const s = at('fSd', 'fSt');
    if (s && lastStart && isEach()) { // בכל יום בנפרד: שינוי תאריך מזיז את הימים, ושינוי שעה מזיז רק את השעה
      const o = new Date(lastStart), n = new Date(s), [h, m] = q('fEt').value.split(':').map(Number);
      setDay('fEd', dayNo('fEd') + Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(o.getFullYear(), o.getMonth(), o.getDate())) / 864e5));
      const t = ((h * 60 + m + (n.getHours() * 60 + n.getMinutes()) - (o.getHours() * 60 + o.getMinutes())) % 1440 + 1440) % 1440;
      q('fEt').value = pad(Math.floor(t / 60)) + ':' + pad(t % 60); lastStart = s; return;
    }
    if (!s || !lastStart) { lastStart = s; return; } const e2 = new Date(at('fEd', 'fEt') + (s - lastStart)); lastStart = s; if (isNaN(e2)) return; q('fEd').value = dstr(e2.getFullYear(), e2.getMonth() + 1, e2.getDate()); q('fEt').value = pad(e2.getHours()) + ':' + pad(e2.getMinutes()); };
  q('fSd').addEventListener('change', moveEnd); q('fSt').addEventListener('change', moveEnd);
  ['fSd', 'fSt', 'fEd', 'fEt', 'fRep'].forEach((x) => q(x).addEventListener('change', syncEach)); syncEach();
  let setColor = (c) => { color = c; [...q('fCol').children].forEach((i) => i.classList.toggle('on', i.dataset.c === c)); };
  q('fCol').onclick = (e) => { if (e.target.dataset.c) setColor(e.target.dataset.c); };
  q('shX').onclick = closeSheet;
  if (opt.tpl !== undefined) { // עורך שם קבוע: אותו טופס כמו אירוע חדש, בלי תאריכים ובלי שליחה
    q('fSd').style.display = q('fEd').style.display = 'none'; if (q('shShare')) q('shShare').hidden = true;
    $('attAdd').hidden = true; q('shX').textContent = 'חזרה'; q('shX').onclick = () => { subBack = null; openNames(); }; subBack = openNames;
  }
  // קיצור למשבצת: הענן מראה בדיוק איך זה ייראה בלוח, והאותיות נעצרות כשהמשבצת מלאה
  const prev = () => {
    const sv = q('fShort').value, room = chipRoom(), t = sv.trim() || q('fTitle').value.trim() || 'כותרת';
    q('fPrev').textContent = fitText(t, room); q('fPrev').style.background = color || PALETTE[5];
    q('fPrev').closest('.mini').style.width = cellW() + 'px';
    q('fCnt').textContent = sv.trim() ? Math.min(100, Math.round(textW(sv.trim()) / room * 100)) + '% מהמשבצת' : 'אוטומטי: תחילת הכותרת';
  };
  q('fTitle').addEventListener('input', () => { const m = tpls()[q('fTitle').value.trim()]; if (!q('fShort').dataset.touched && m && m.short) { q('fShort').value = m.short; prev(); } });
  q('fShort').addEventListener('input', () => { q('fShort').dataset.touched = '1'; const v = q('fShort').value, f = fitText(v, chipRoom()); if (f !== v.trimEnd()) q('fShort').value = f; prev(); });
  q('fTitle').addEventListener('input', prev);
  const setColor0 = setColor; setColor = (c) => { setColor0(c); prev(); };
  prev();

  // השלמה אוטומטית מתחת לכותרת: אותיות פותחות, צבע ופרטים משם קודם
  const applyTpl = (name, t) => {
    const more = extraDays(); // הימים שבחרת, לפני שהשם השמור ממלא שעות
    q('fTitle').value = name; q('fShort').value = t.short || ''; setColor(t.color || color);
    q('fAl').value = t.alert ?? q('fAl').value;
    if ([...q('fRep').options].some((o) => o.value === t.rrule)) q('fRep').value = t.rrule || '';
    q('fLoc').value = t.location || q('fLoc').value; if (t.notes) q('fNote').value = t.notes; q('fAll').checked = !!t.allDay; syncAll();
        if (!t.allDay && t.start) { q('fSt').value = t.start; const s = new Date(`${q('fSd').value}T${t.start}`); const e2 = new Date(s.getTime() + (t.durMin || 60) * 60000); q('fEd').value = dstr(e2.getFullYear(), e2.getMonth() + 1, e2.getDate()); q('fEt').value = pad(e2.getHours()) + ':' + pad(e2.getMinutes()); }
    if (more && /DAILY|BYDAY/.test(q('fRep').value)) q('fRep').value = ''; // בחרת ימים מסוימים: לא חזרה בלי סוף
    if (more) setDay('fEd', dayNo('fSd') + more); else if (t.allDay) q('fEd').value = q('fSd').value;
    q('fEach').checked = more > 0; fromTpl = true; eachUser = false;
    lastStart = at('fSd', 'fSt'); q('sug').hidden = true; syncEach(); prev();
  };
  const fillScan = (r) => {
    const put = (id, v) => { q(id).value = v; const row = q(id).closest('.row'); row.classList.remove('filled'); void row.offsetWidth; row.classList.add('filled'); };
    // מה שכתבת בעצמך נשאר; צילום נוסף מחליף רק את מה שהצילום הקודם מילא
    for (const [id, v] of [['fTitle', r.title], ['fLoc', r.location], ['fNote', r.notes]]) if (v && (!q(id).value.trim() || q(id).value === fillScan[id])) { put(id, v); fillScan[id] = v; }
    const a = new Date(r.begin), b = new Date(r.end), day = (x, u) => (u ? dstr(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()) : dstr(x.getFullYear(), x.getMonth() + 1, x.getDate()));
    if (r.dated) { put('fSd', day(a, r.allDay)); put('fEd', r.allDay ? day(a, true) : day(b)); }
    if (r.timed) {
      put('fSt', timeStr(r.begin)); put('fEt', timeStr(r.end)); q('fAll').checked = false;
      if (!r.dated) { const x = new Date(q('fSd').value + 'T00:00'); if (b.getDate() !== a.getDate()) x.setDate(x.getDate() + 1); put('fEd', day(x)); } // יש שעה בלי תאריך: היום שבחרת בלוח
    } else if (r.dated) q('fAll').checked = true;
    syncAll(); lastStart = at('fSd', 'fSt'); q('sug').hidden = true; syncEach(); prev(); drawJoin();
    const mn = $('sheet').querySelector('.mini .mn'); if (mn) mn.textContent = +q('fSd').value.slice(8);
  };
  if (!opt.id && opt.tpl === undefined) {
    q('fTitle').addEventListener('input', () => {
      const v = q('fTitle').value.trim().toLowerCase(), box = q('sug');
      if (!v) { box.hidden = true; return; }
      const T = tpls();
      const hits = savedNames().filter((n) => n.toLowerCase().startsWith(v)).slice(0, 3);
      if (!hits.length) { box.hidden = true; return; }
      box.innerHTML = hits.map((n) => {
        const t = T[n];
        const rng = t.allDay ? 'יום שלם' : t.start ? '\u2066' + t.start + ' – ' + timeStr(new Date(2000, 0, 1, +t.start.slice(0, 2), +t.start.slice(3) + (t.durMin || 60)).getTime()) + '\u2069' : '';
        const sub = [rng, repText(t.rrule), t.alert ? alertText(t.alert) : ''].filter(Boolean).join(' · ');
        return `<div data-n="${esc(n)}"><i style="background:${t.color || '#2f86b5'}"></i><span><b>${esc(n.slice(0, v.length))}</b>${esc(n.slice(v.length))}<small>${esc(sub)}</small></span></div>`;
      }).join('');
      box.hidden = false;
      box.onclick = (e) => { const r = e.target.closest('[data-n]'); if (r) applyTpl(r.dataset.n, T[r.dataset.n]); };
    });
  }
  $('sheet').querySelectorAll('.navt [data-nav]').forEach((b) => (b.onclick = () => goNav(b.dataset.nav, q('fLoc').value)));
  const drawJoin = () => { const b = q('fJoin'); b.innerHTML = joinTiles([q('fTitle').value, q('fLoc').value, q('fNote').value].join(' ')); b.hidden = !b.innerHTML; b.querySelectorAll('[data-join]').forEach((x) => (x.onclick = () => openLink(x.dataset.join))); };
  ['fTitle', 'fLoc', 'fNote'].forEach((f) => q(f).addEventListener('input', drawJoin)); drawJoin();
  if (q('shShare')) q('shShare').onclick = () => {
    const [y, m, d] = q('fSd').value.split('-').map(Number), all = q('fAll').checked, [h, mi] = (q('fSt').value || '0:0').split(':').map(Number);
    window.open('https://wa.me/?text=' + encodeURIComponent(shareText(q('fTitle').value.trim() || 'אירוע', all ? utc(y, m, d) : new Date(y, m - 1, d, h, mi).getTime(), all, q('fLoc').value.trim())), '_blank');
  };
  const made = []; // מה שכבר נוצר בניסיון קודם
  q('shOk').onclick = async () => {
    if (opt.tpl !== undefined) { // שמירת שם קבוע, לא אירוע ביומן
      const name = q('fTitle').value.trim(), all = q('fAll').checked; if (!name) { toast('כתוב שם'); return; }
      const [sh, smi] = (q('fSt').value || '09:00').split(':').map(Number), [eh, emi] = (q('fEt').value || '10:00').split(':').map(Number);
      const dur = ((eh * 60 + emi - sh * 60 - smi) % 1440 + 1440) % 1440 || 60;
      const T = tpls(), old = T[opt.tpl] || {}; if (opt.tpl && opt.tpl !== name) delete T[opt.tpl];
      T[name] = { ...(T[name] || old), ok: true, color, alert: q('fAl').value, rrule: q('fRep').value, location: q('fLoc').value.trim(), notes: q('fNote').value, allDay: all, start: all ? '' : q('fSt').value, durMin: all ? 0 : dur, short: q('fShort').value.trim() || undefined, cal: old.cal ?? ls('lastCal', null) };
      lsSet('tpl', T); subBack = null; toast('נשמר'); openNames(); return;
    }
    const title = q('fTitle').value.trim(), all = q('fAll').checked;
    const [sy, sm, sdy] = q('fSd').value.split('-').map(Number), [ey, em, edy] = q('fEd').value.split('-').map(Number);
    let start, end;
    if (all) { start = utc(sy, sm, sdy); end = utc(ey, em, edy) + 86400000; }
    else { const [sh, smi] = q('fSt').value.split(':').map(Number), [eh, emi] = q('fEt').value.split(':').map(Number); start = new Date(sy, sm - 1, sdy, sh, smi).getTime(); end = new Date(ey, em - 1, edy, eh, emi).getTime(); }
    // "ימים א׳–ה׳" שנקבע בשישי או בשבת: אנדרואיד מציג גם את יום ההתחלה עצמו, לכן מתחילים ביום ראשון שאחריו
    if (!opt.id && /BYDAY=SU,MO,TU,WE,TH/.test(q('fRep').value)) {
      const wd = new Date(sy, sm - 1, sdy).getDay(), add = wd === 5 ? 2 : wd === 6 ? 1 : 0;
      if (add && all) { start += add * 864e5; end += add * 864e5; }
      else if (add) { const [sh, smi] = q('fSt').value.split(':').map(Number), [eh, emi] = q('fEt').value.split(':').map(Number); start = new Date(sy, sm - 1, sdy + add, sh, smi).getTime(); end = new Date(ey, em - 1, edy + add, eh, emi).getTime(); }
    }
    // רשימת האירועים לשמירה: אחד, או אחד לכל יום
    const each = isEach(), slots = [];
    if (each) {
      const n = extraDays() + 1, [sh, smi] = q('fSt').value.split(':').map(Number), [eh, emi] = q('fEt').value.split(':').map(Number), over = night() ? 1 : 0;
      if (n > 62) { toast('אפשר עד 62 ימים בבת אחת'); return; }
      for (let i = 0; i < n; i++) slots.push([new Date(sy, sm - 1, sdy + i, sh, smi).getTime(), new Date(sy, sm - 1, sdy + i + over, eh, emi).getTime()]);
      [start, end] = slots[0];
    }
    if (!(end > start)) { if (all) end = start + 86400000; else { toast('שעת הסיום חייבת להיות אחרי ההתחלה'); return; } }
    if (!q('fCal').value) { toast('אין יומן לכתיבה. בדוק שחשבון גוגל מסונכרן בטלפון'); return; }
    const alerts = q('fAl').value === alert0 ? (ev.alerts || []) : q('fAl').value === '' ? [] : [Number(q('fAl').value)];
    const payload = { id: opt.id, calendarId: Number(q('fCal').value), title: title || '(ללא כותרת)', start, end, allDay: all, location: q('fLoc').value.trim(), notes: q('fNote').value, rrule: q('fRep').value, color: opt.id && !ev.ownColor && color === ev.color ? undefined : color, alerts };
    const al = q('fAl').value, shortV = q('fShort').value.trim(), touched = q('fShort').dataset.touched, stV = q('fSt').value;
    if (!each) slots.push([start, end]);
    if (opt.id && readOnly(ev)) { toast('היומן הזה לקריאה בלבד, השינוי לא יישמר'); return; }
    q('shOk').disabled = true; // לחיצה כפולה לא יוצרת שני אירועים
    const ids = [], again = (m) => { toast(m); if (q('shOk')) q('shOk').disabled = false; };
    for (let i = 0; i < slots.length; i++) {
      const [bs, be] = slots[i], one = { ...payload, id: opt.id || made[i], start: bs, end: be }; let saved; // נוצר בניסיון קודם: מעדכנים אותו, לא יוצרים כפול
      const part = slots.length > 1 ? ` (נשמרו ${i} מתוך ${slots.length})` : '';
      try { saved = await cal.save(one); } catch (e) { again('השמירה נכשלה' + part); return; }
      const id = opt.id || (saved && saved.id) || made[i];
      if (!opt.id) made[i] = id;
      try { // בדיקה מול היומן עצמו: השעה והשם שנשמרו הם אלה שביקשת
        const chk = await cal.getEvent(id);
        if (chk.begin !== bs || (chk.title || '') !== payload.title) throw new Error('לא תואם');
      } catch (e) { again('היומן לא קיבל את השינוי. נסה שוב' + part); return; }
      ungone(one, id); ids.push(id);
      if (id && al !== alert0) { const own = ls('nOwn', {}); own[id] = al === '' ? [] : [Number(al)]; lsSet('nOwn', own); } // התראה שונה לאירוע הזה בלבד
      if (id && picsTouched) await attSet(id, pics);
    }
    const evId = ids[0];
    const sh = shortV || (touched ? '' : (tpls()[title] || {}).short || '');
    if (title && (tpls()[title] || sh)) { const t = tpls(); t[title] = { ...t[title], short: sh || undefined }; lsSet('tpl', t); }
    const keep = { color, alert: al, rrule: payload.rrule, location: payload.location, notes: payload.notes, allDay: all, start: all ? '' : stV, durMin: all ? 0 : Math.round((end - start) / 60000), cal: payload.calendarId };
    lsSet('lastCal', payload.calendarId);
    closeSheet(); toast(ids.length > 1 ? `נשמרו ${ids.length} אירועים` : 'נשמר'); planNow(); await render();
    if (title && !opt.id) await offerSave(title, keep, evId);
  };
  if (opt.id) q('shDel').onclick = async () => {
    if (!(await ask(ev.rrule ? 'למחוק את כל הסדרה של האירוע?' : 'למחוק את האירוע?', 'מחיקה', true))) return;
    if (await deleteEvent(opt.id)) closeSheet();
  };
}

// ---------- התראות: מתוזמנות בטלפון ל-45 הימים הקרובים, ומתחדשות בכל פתיחה ושינוי ----------
const CAPN = window.Capacitor;
// בטלפון אין registerPlugin (הוא קיים רק בחבילה לדפדפן), לכן לוקחים את התוסף מ-Plugins. תקלה כאן לעולם לא תפיל את האפליקציה.
const LN = (() => { try { if (window.__LNmock) return window.__LNmock; if (!(CAPN && CAPN.isNativePlatform && CAPN.isNativePlatform())) return null; return (CAPN.Plugins && CAPN.Plugins.LocalNotifications) || (CAPN.registerPlugin ? CAPN.registerPlugin('LocalNotifications') : null); } catch (e) { return null; } })();
const SOUNDS = [['default', 'צליל הטלפון'], ['chime', 'פעמונים'], ['bell', 'צלצול'], ['soft', 'עדין'], ['silent', 'בלי צליל']];
const BEFORE = [[0, 'בזמן האירוע'], [10, '10 דקות לפני'], [30, 'חצי שעה לפני'], [60, 'שעה לפני'], [1440, 'יום לפני'], [2880, 'יומיים לפני'], [10080, 'שבוע לפני']];
const SITE = 'https://amitbusi10-pixel.github.io/run/calendar/';
const befores = () => String(st.prefs.nBefore).split(',').filter((x) => x !== '').map(Number);
const chanId = () => 'luach_' + st.prefs.nSound;
const nid = (s) => { let h = 7; for (const ch of s) h = (Math.imul(h, 31) + ch.codePointAt(0)) | 0; return Math.abs(h) || 1; };
async function ensureChannel() {
  const s = st.prefs.nSound, c = { id: chanId(), name: 'תזכורות: ' + (SOUNDS.find((x) => x[0] === s) || SOUNDS[0])[1], importance: s === 'silent' ? 2 : 5, visibility: 1, vibration: s !== 'silent' };
  if (s !== 'default' && s !== 'silent') c.sound = s + '.wav';
  await LN.createChannel(c);
}
const toLN = (n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true }, channelId: chanId(), smallIcon: 'ic_stat_luach', iconColor: '#E0852E', actionTypeId: n.loc ? 'leave' : 'luach', extra: { snooze: !!n.snooze, loc: n.loc || '', ref: n.ref || '' } });
function whenText(e, begin, at) {
  const d = new Date(begin), n = new Date(at);
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  const day = days === 0 ? 'היום' : days === 1 ? 'מחר' : `ביום ${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return day + (e.allDay ? '' : ' בשעה ' + timeStr(e.begin)) + (e.location ? ' · ' + e.location : '');
}
let sumNow = {}; // הסיכום הנכון של כל יום, כדי להשוות להודעה שכבר מוצגת בטלפון
async function buildNotes() {
  const now = Date.now(), end = now + 45 * 864e5, [hh, mm] = String(st.prefs.nTime).split(':').map(Number), own = ls('nOwn', {}), out = [];
  const vis = new Set(visibleCals().map((c) => c.id)), days = new Map();
  for (const e of await readEvents(now - 864e5, end + 8 * 864e5)) {
    if (e.title === BK_TITLE || (st.cals.length && !vis.has(e.calendarId))) continue;
    let begin = e.begin;
    if (e.allDay) { const d = new Date(e.begin); begin = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm).getTime(); }
    let offs = own[e.id] || befores();
    // אירוע שנוצר ממש לפני תחילתו: כל זמני ה"לפני" כבר עברו, אז מתריעים בזמן האירוע
    if (offs.length && !e.allDay && begin > now && offs.every((o) => begin - o * 60000 <= now)) offs = [0];
    const b = new Date(begin), k = key(b.getFullYear(), b.getMonth() + 1, b.getDate());
    if (!days.has(k)) days.set(k, []);
    if (!days.get(k).some((x) => x.begin === begin && x.name === e.title)) days.get(k).push({ begin, name: e.title, text: (e.allDay ? '' : timeStr(begin) + ' ') + (e.title || 'אירוע') });
    for (const o of offs) {
      const off = e.allDay && o < 1440 ? 0 : o, at = begin - off * 60000;
      if (at > now && at <= end) out.push({ id: nid(`${e.id}|${e.begin}|${off}`), at, title: e.title || 'אירוע', body: whenText(e, begin, at), ref: e.id + '|' + e.begin });
    }
  }
  if (st.prefs.nHol) for (let i = 0; i < 45; i++) {
    const d = addDays(today.y, today.m, today.d, i), hs = holsOf(d.y, d.m, d.d), at = new Date(d.y, d.m - 1, d.d, hh, mm).getTime();
    if (hs.length && at > now) out.push({ id: nid('h' + key(d.y, d.m, d.d)), at, title: 'היום: ' + hs[0].name, body: hs.slice(1).map((h) => h.name).join(' · ') || 'לוח שנה' });
  }
  sumNow = {};
  const sumOf = (k, l) => ({ title: `בוקר טוב, היום יש לך ${l.length}`, body: [...l].sort((x, y) => x.begin - y.begin).map((x) => x.text).join(' · '), ref: 'm' + k });
  for (const [k, l] of days) sumNow['m' + k] = sumOf(k, l);
  if (st.prefs.nSum) {
    const [sh, sm] = String(st.prefs.nSumTime || '07:00').split(':').map(Number);
    for (let i = 0; i < 30; i++) {
      const d = addDays(today.y, today.m, today.d, i), at = new Date(d.y, d.m - 1, d.d, sh, sm).getTime(), l = days.get(key(d.y, d.m, d.d));
      if (l && at > now) out.push({ id: nid('m' + key(d.y, d.m, d.d)), at, ...sumOf(key(d.y, d.m, d.d), l) });
    }
  }
  const seen = new Set();
  const once = (n) => { const k = n.at + '|' + n.title.trim(); return !seen.has(k) && seen.add(k); }; // אותו אירוע בשני יומנים: התראה אחת
  return out.filter(once).sort((a, b) => a.at - b.at).slice(0, 150);
}
let planTimer = 0, planSig = '', planRun = null, planMore = false;
function planSoon() { if (!LN) return; clearTimeout(planTimer); planTimer = setTimeout(planNow, 2500); }
// אחרי שמירה, מחיקה או יציאה מהאפליקציה: מיד. הטלפון עוצר טיימרים ברקע, והסיכום היומי היה נשאר עם השעה הישנה.
// ריצה אחת בכל פעם: שתי ריצות במקביל יכלו להשאיר את הנתונים הישנים אחרונים.
function planNow() {
  if (!LN) return Promise.resolve();
  clearTimeout(planTimer); planTimer = 0;
  if (planRun) { planMore = true; return planRun; }
  planRun = (async () => { do { planMore = false; await plan(); } while (planMore); })().finally(() => { planRun = null; });
  return planRun;
}
async function plan() {
  try {
    if (!st.granted) return;
    const notes = st.prefs.nOn ? await buildNotes() : [];
    const sig = JSON.stringify([st.prefs.nSound, notes]);
    if (sig === planSig) { await dropShown(); return; } // אין תזכורת חדשה, אבל הודעת סיכום שכבר מוצגת אולי השתנתה
    const pend = (await LN.getPending()).notifications || [];
    // קודם קובעים את החדשות (אותו מספר מחליף את הישנה) ורק אז מבטלים את המיותרות, כדי שלא יהיה רגע בלי תזכורות
    if (notes.length) { await ensureChannel(); await LN.schedule({ notifications: notes.map(toLN) }); }
    const keep = new Set(notes.map((n) => n.id)), live = new Set(notes.map((n) => n.ref)), stale = [];
    const evs = st.prefs.nOn && pend.some((n) => n.extra && n.extra.snooze) ? new Set((await readEvents(Date.now() - 864e5, Date.now() + 45 * 864e5)).map((e) => e.id + '|' + e.begin)) : live;
    for (const n of pend) {
      if (keep.has(n.id)) continue;
      const x = n.extra || {};
      if (st.prefs.nOn && x.snooze && (!x.ref || (x.ref[0] === 'm' ? sumNow[x.ref] && sumNow[x.ref].body === n.body : evs.has(x.ref)))) continue; // "תזכיר בעוד שעה" שעדיין נכון
      stale.push(n);
    }
    if (stale.length) await LN.cancel({ notifications: stale.map((n) => ({ id: n.id })) });
    planSig = sig;
    await dropShown();
  } catch (e) { console.error('התראות', e); }
}
// הודעת הסיכום של היום שכבר מוצגת בטלפון, אבל השעות בה השתנו מאז: מורידים אותה
async function dropShown() {
  if (!LN.getDeliveredNotifications) return;
  try {
    const n = new Date(), k = 'm' + key(n.getFullYear(), n.getMonth() + 1, n.getDate()), id = nid(k), right = sumNow[k];
    const old = ((await LN.getDeliveredNotifications()).notifications || []).filter((x) => x.id === id && x.body && !(right && right.body === x.body)).map((x) => ({ id: x.id, title: x.title, body: x.body }));
    if (old.length) await LN.removeDeliveredNotifications({ notifications: old });
  } catch (e) { /* גרסה ישנה בלי התמיכה */ }
}
async function notesInit() {
  if (!LN) return;
  try {
    if (st.prefs.nOn && (await LN.checkPermissions()).display !== 'granted') await LN.requestPermissions();
    await LN.registerActionTypes({ types: [{ id: 'luach', actions: [{ id: 'snooze', title: 'תזכיר בעוד שעה' }, { id: 'ok', title: 'הבנתי' }] }, { id: 'leave', actions: [{ id: 'nav', title: 'ניווט ב-Waze' }, { id: 'ok', title: 'הבנתי' }] }] });
    LN.addListener('localNotificationActionPerformed', async (a) => {
      if (a.actionId === 'nav') { goNav('waze', a.notification.extra && a.notification.extra.loc); return; }
      if (a.actionId !== 'snooze') return;
      await ensureChannel();
      await LN.schedule({ notifications: [toLN({ id: nid('s' + Date.now()), title: a.notification.title, body: a.notification.body, at: Date.now() + 3600e3, snooze: true, ref: (a.notification.extra || {}).ref })] });
      toast('אזכיר בעוד שעה');
    });
  } catch (e) { console.error('התראות', e); }
  planSoon();
}
function openAlerts() {
  if (!LN && window.__WEBAPP) { subSheet('התראות', '<div class="hint">בגרסה לאייפון אין עדיין התראות.</div>'); return; }
  if (!LN) { const b = subSheet('התראות', '<div class="hint">כדי לקבל התראות צריך להתקין פעם אחת את הגרסה החדשה.</div><button class="btn-ok wide" id="aGet">להורדת הגרסה החדשה</button>'); b.querySelector('#aGet').onclick = () => window.open(SITE, '_blank'); return; }
  const p = st.prefs, sel = befores();
  const line = (title, hint, ctl) => `<div class="aline"><span><b>${title}</b>${hint ? `<small>${hint}</small>` : ''}</span>${ctl}</div>`;
  const body = subSheet('התראות', `
    <div class="calbox">${line('התראות בטלפון', 'כבוי: לא תקבל שום תזכורת מהלוח', tg('nOn', p.nOn))}</div>
    <div id="aRest" class="${p.nOn ? '' : 'off'}">
      <div class="set-h">לפני כל אירוע עם שעה</div>
      <div class="hint">מסומן = תגיע תזכורת. אפשר לסמן כמה. לאירוע מסוים אפשר לבחור אחרת בתוך האירוע.</div>
      <div class="nchips">${BEFORE.map(([v, t]) => `<span data-b="${v}" class="${sel.includes(v) ? 'on' : ''}">${t}</span>`).join('')}</div>
      <div class="set-h">אירוע של יום שלם</div>
      <div class="calbox">${line('באיזו שעה להזכיר', 'לאירוע בלי שעה, למשל יום הולדת', `<input type="time" id="aTime" value="${p.nTime}">`)}</div>
      <div class="set-h">תזכורות נוספות</div>
      <div class="calbox">${line('חגים וראשי חודשים', 'הודעה ביום עצמו', tg('nHol', p.nHol))}${line('סיכום בוקר', 'הודעה אחת עם כל מה שיש היום', tg('nSum', p.nSum))}<div id="aSumRow" ${p.nSum ? '' : 'hidden'}>${line('שעת הסיכום', '', `<input type="time" id="aSum" value="${p.nSumTime || '07:00'}">`)}</div></div>
      <div class="set-h">איך זה נשמע</div>
      <div class="nchips">${SOUNDS.map(([v, t]) => `<span data-s="${v}" class="${p.nSound === v ? 'on' : ''}">${t}</span>`).join('')}</div>
      <button class="btn-ok wide" id="aTest">לנסות התראה עכשיו</button>
      <div class="hint">תגיע בעוד 5 שניות. אם קיבלת שתי תזכורות על אותו אירוע, כבה את ההתראות בלוח של סמסונג.</div>
    </div>`);
  const changed = () => { savePrefs(); planSoon(); };
  body.querySelectorAll('[data-tg]').forEach((t) => (t.onclick = () => { const id = t.dataset.tg; st.prefs[id] = !st.prefs[id]; t.classList.toggle('on', st.prefs[id]); body.querySelector('#aRest').classList.toggle('off', !st.prefs.nOn); body.querySelector('#aSumRow').hidden = !st.prefs.nSum; changed(); }));
  body.querySelectorAll('[data-b]').forEach((c) => (c.onclick = () => { const v = +c.dataset.b, s = befores(); st.prefs.nBefore = (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]).join(','); c.classList.toggle('on'); changed(); }));
  body.querySelectorAll('[data-s]').forEach((c) => (c.onclick = () => { st.prefs.nSound = c.dataset.s; body.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === c)); changed(); }));
  body.querySelector('#aTime').onchange = (e) => { if (e.target.value) { st.prefs.nTime = e.target.value; changed(); } };
  body.querySelector('#aSum').onchange = (e) => { if (e.target.value) { st.prefs.nSumTime = e.target.value; changed(); } };
  body.querySelector('#aTest').onclick = async () => {
    try {
      if ((await LN.requestPermissions()).display !== 'granted') { toast('צריך לאשר התראות בהגדרות הטלפון'); return; }
      await ensureChannel();
      await LN.schedule({ notifications: [toLN({ id: nid('t' + Date.now()), title: 'כך תיראה התזכורת', body: 'מחר בשעה 16:00', at: Date.now() + 5000, snooze: true })] });
      toast('ההתראה תגיע בעוד 5 שניות');
    } catch (e) { toast('לא הצלחתי לשלוח התראה'); }
  };
}

// ---------- הצעה לעדכן כשיש קובץ התקנה חדש (שינוי שלא מגיע לבד) ----------
async function checkNative() {
  if (!cal.NATIVE) return;
  try {
    const base = localStorage.getItem('otaBeta') && !window.__WEBAPP ? SITE + 'beta/' : SITE; // בערוץ הבדיקה: גרסת ההתקנה נלקחת מערוץ הבדיקה
    const m = await (await fetch(base + 'ota.json?' + Date.now(), { cache: 'no-store' })).json();
    const info = await cal.appInfo();
    if (info.installer === 'com.android.vending') return; // מ-Google Play העדכונים מגיעים מהחנות
    const have = +(String(info.versionName).split('.')[1] || 0);
    if (!m.native || !have || have >= m.native) return;
    const el = document.createElement('div'); el.className = 'upd';
    el.innerHTML = '<span>יש גרסה חדשה של לוח שנה</span><button data-go>לעדכן</button><button data-no>אחר כך</button>';
    el.onclick = async (e) => {
      if (e.target.hasAttribute('data-no')) { el.remove(); return; }
      if (!e.target.hasAttribute('data-go')) return;
      el.querySelector('span').textContent = 'מוריד… בסיום לוחצים "התקנה"';
      try { await cal.installUpdate(base + 'luach-shana.apk?v=' + m.native); el.remove(); }
      catch (err) {
        if (String(err && err.message).includes('permission')) { el.querySelector('span').textContent = 'אשר "התקנה ממקור זה", חזור לכאן ולחץ שוב "לעדכן"'; return; }
        window.open(base, '_blank'); el.remove(); // גרסה ישנה בלי עדכון בלחיצה אחת: דרך דף ההורדה
      }
    };
    document.body.appendChild(el);
  } catch (e) { /* בלי אינטרנט */ }
}

// ---------- חלונות בחירה בעיצוב האפליקציה (במקום החלונות האפורים של הטלפון) ----------
function popup(inner) {
  const m = document.createElement('div'); m.className = 'evmenu pickm';
  m.innerHTML = `<div class="bk"></div><div class="card">${inner}</div>`;
  document.body.appendChild(m);
  m.querySelector('.bk').onclick = () => m.dispatchEvent(new Event('cancel'));
  m.addEventListener('cancel', () => m.remove());
  return m;
}
function ask(text, yes = 'כן', danger = false, no = 'ביטול') {
  return new Promise((res) => {
    const m = popup(`<div class="mq">${esc(text)}</div><button data-y class="${danger ? 'dng' : 'acc'}">${yes}</button><button data-n>${no}</button>`);
    m.addEventListener('cancel', () => res(false));
    m.querySelector('[data-y]').onclick = () => { m.remove(); res(true); };
    m.querySelector('[data-n]').onclick = () => m.dispatchEvent(new Event('cancel'));
  });
}
const setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
const titleOf = (el) => { const row = el.closest('.row'), l = row && row.querySelector('label'); return l ? l.textContent : ''; };
function pickList(el) {
  const m = popup(`<div class="mt">${esc(titleOf(el))}</div><div class="opts">${[...el.options].map((o) => `<button data-v="${esc(o.value)}" class="opt ${o.value === el.value ? 'on' : ''}"><span>${esc(o.textContent)}</span><i></i></button>`).join('')}</div>`);
  m.querySelector('.opts').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; m.remove(); setVal(el, b.dataset.v); };
  m.querySelector('.opt.on')?.scrollIntoView({ block: 'center' });
}
function pickDate(el) {
  const [vy, vm, vd] = (el.value || dstr(today.y, today.m, today.d)).split('-').map(Number);
  let y = vy, mo = vm;
  const m = popup('<div class="cal"></div><button data-n>ביטול</button>'), box = m.querySelector('.cal');
  m.querySelector('[data-n]').onclick = () => m.remove();
  const draw = () => {
    const lead = (dow(y, mo, 1) - st.prefs.wk0 + 7) % 7, days = new Date(y, mo, 0).getDate();
    let cells = '<span></span>'.repeat(lead);
    for (let d = 1; d <= days; d++) cells += `<button data-d="${d}" class="${y === vy && mo === vm && d === vd ? 'on' : ''} ${same({ y, m: mo, d }, today) ? 'now' : ''}">${d}<small>${gematria(hebDate(y, mo, d).day)}</small></button>`;
    box.innerHTML = `<div class="cal-h"><button data-s="-1">›</button><b>${MONTHS[mo - 1]} ${y}</b><button data-s="1">‹</button></div><div class="cal-g">${Array.from({ length: 7 }, (_, i) => `<em>${'אבגדהוש'[(i + st.prefs.wk0) % 7]}׳</em>`).join('')}${cells}</div>`;
  };
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { mo += +b.dataset.s; if (mo < 1) { mo = 12; y--; } if (mo > 12) { mo = 1; y++; } draw(); return; }
    m.remove(); setVal(el, dstr(y, mo, +b.dataset.d));
  };
  draw();
}
function pickTime(el) {
  let [h, mi] = (el.value || '09:00').split(':').map(Number);
  const mins = Array.from({ length: 60 }, (_, i) => i); // כל דקה אפשרית
  const col = (name, list, cur) => `<div class="tcol" data-c="${name}">${list.map((v) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${pad(v)}</button>`).join('')}</div>`;
  const m = popup(`<div class="mt">${esc(titleOf(el))}: <b class="tshow"></b></div><div class="twrap" dir="ltr">${col('h', Array.from({ length: 24 }, (_, i) => i), h)}<span>:</span>${col('m', mins, mi)}</div><button class="acc" data-y>אישור</button><button data-n>ביטול</button>`);
  const show = () => (m.querySelector('.tshow').textContent = pad(h) + ':' + pad(mi));
  m.querySelectorAll('.tcol').forEach((c) => {
    const on = c.querySelector('.on'); if (on) c.scrollTop = on.offsetTop - c.offsetTop - c.clientHeight / 2 + on.offsetHeight / 2;
    c.onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; c.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); if (c.dataset.c === 'h') h = +b.dataset.v; else mi = +b.dataset.v; show(); };
  });
  m.querySelector('[data-y]').onclick = () => { m.remove(); setVal(el, pad(h) + ':' + pad(mi)); };
  m.querySelector('[data-n]').onclick = () => m.remove();
  show();
}
// כל שדה בחירה במסכים עטוף, כך שהלחיצה פותחת את החלון שלנו
new MutationObserver(() => {
  document.querySelectorAll('#sheet select, #sheet input[type=date], #sheet input[type=time]').forEach((el) => {
    if (el.parentElement.classList.contains('pk')) return;
    const w = document.createElement('span'); w.className = 'pk'; el.before(w); w.appendChild(el); el.tabIndex = -1;
    w.onclick = () => { if (el.style.display === 'none') return; document.activeElement?.blur(); (el.tagName === 'SELECT' ? pickList : el.type === 'date' ? pickDate : pickTime)(el); };
  });
}).observe(document.getElementById('sheet'), { childList: true, subtree: true });

// ---------- הסברים קצרים: שורה אחת בכל מסך, וה-✕ מכבה את כולם ----------
const TIPS = {
  month: 'לחיצה על יום מציגה אותו, והכפתור למטה מוסיף אירוע. החלקה לצדדים עוברת חודש.',
  editor: 'כותבים כותרת, בוחרים יום ושעה ולוחצים "שמירה". "קיצור" הוא מה שיופיע בתוך המשבצת.',
  settings: window.__WEBAPP ? 'כאן משנים צבעים וחגים. הכול נשמר לבד.' : 'כאן משנים צבעים, חגים והתראות. הכול נשמר לבד.',
  alerts: 'בוחרים מתי לקבל תזכורת, ולוחצים "לנסות התראה עכשיו".',
};
const tipEl = (k, cls = '') => { const d = document.createElement('div'); d.className = 'tip ' + cls; d.innerHTML = `<span>${TIPS[k]}</span><button data-tipx aria-label="לסגור את כל ההסברים">✕</button>`; return d; };
function monthTip() { document.querySelector('.tip.float')?.remove(); if (!st.prefs.tips) return; const t = tipEl('month', 'float'); document.body.appendChild(t); setTimeout(() => t.remove(), 7000); }
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-tipx]')) return;
  e.stopPropagation(); st.prefs.tips = false; savePrefs(); document.querySelectorAll('.tip').forEach((x) => x.remove());
  document.querySelector('[data-tg="tips"]')?.classList.remove('on');
  toast('ההסברים כובו. אפשר להחזיר אותם בהגדרות');
}, true);
new MutationObserver(() => {
  const sh = document.getElementById('sheet'), body = sh.querySelector('.sh-body'), h = sh.querySelector('h2');
  if (!st.prefs.tips || !body || !h || body.querySelector('.tip')) return;
  const k = /אירוע/.test(h.textContent) ? 'editor' : h.textContent === 'הגדרות' ? 'settings' : h.textContent === 'התראות' ? 'alerts' : null;
  if (k) body.prepend(tipEl(k));
}).observe(document.getElementById('sheet'), { childList: true, subtree: true });

// ---------- מה חדש: מוצג פעם אחת אחרי עדכון ----------
// כל שורה: [מהגרסה, הטקסט]. החלון מציג רק מה שנוסף אחרי הגרסה שהיתה מותקנת קודם
const NEWS = [
  [66, 'תוקן: הודעת סיכום יומי ישנה יורדת מהמסך גם כשמשנים אירוע של היום מאוחר בערב'],
  [65, 'מילוי מצילום מסך נכתב מחדש ומדויק יותר: שם האירוע בלבד, מקום מלא (שם המקום, רחוב, מספר ועיר), תאריך ושעה'],
  [65, 'מילוי מצילום מסך: אם שעת האירוע לא נקראת ברור, היא נשארת ריקה ולא מתמלאת בשעה אחרת מהצילום'],
  [63, 'תוקן: חזרה בימים א׳–ה׳ שנקבעה ביום שישי או שבת מתחילה ביום ראשון, ולא מופיעה בסוף השבוע'],
  [62, 'תוקן: בחירת שם שמור (כמו משמרת) לכמה ימים ברצף שומרת את כל הימים, אירוע נפרד בכל יום עם השעות של המשמרת'],
  [62, 'מילוי מצילום מסך: שעה או טווח שעות שנשברו בין שתי שורות נקראים נכון'],
  [59, 'חדש: מילוי אירוע מצילום מסך. באירוע חדש לוחצים "מילוי מצילום מסך", והשם, התאריך, השעה והמקום מתמלאים לבד'],
  [59, 'תוקן: אחרי שינוי שעה, התזכורת והסיכום היומי מתעדכנים מיד', 'a'],
  [59, 'תוקן: אירוע שנמחק לא חוזר ללוח'],
  [59, 'שמירה ומחיקה נבדקות מול היומן, ואם משהו לא נקלט מופיעה הודעה'],
  [61, 'אירוע שמחקת נשאר מחוק לתמיד, גם אם גוגל מחזירה אותו או יוצרת אותו שוב ממייל, וגם כשהאפליקציה סגורה'],
  [60, 'מילוי מצילום מסך: תאריכים ושעות נקראים מדויק יותר, גם כשהם בתחילת שורה'],
  [29, 'סדר קבוע בכל יום: חגים למעלה בפס רצוף, ראש חודש מתחתם, ואז האירועים שלך'], [29, 'ראש חודש וחגים מסומנים פעם אחת בלבד'], [29, 'ראש חודש של יומיים מוצג כפס אחד'],
  [29, 'מסך "היומנים שלי" מסודר: העיקריים למעלה והשאר מקופלים'], [29, 'זמני שבת, חג וצום בלוח (מדליקים בהגדרות), וכרטיס שבת עם הפרשה'], [29, 'גוון לבן ושלושה גדלי כתב'],
  [29, '"היומנים שלי" מסודר בקבוצות, והסבר ליומן משותף'], [29, 'הלוח מופיע ב"הוספה ליומן" של אתרים ואפליקציות'], [29, 'התראה אחת לאירוע (שעה לפני) ולא שתיים'],
  [36, 'זמני כניסת ויציאת שבת תמיד ראשונים במשבצת, והחגים מתחתם'], [36, 'ר״ח מסומן בתג קטן ליד המספר'], [36, 'בהגדרות: "איך חגים נראים בלוח" (פס, טקסט או קו)'],
  [36, 'שעות הצום בתחתית המשבצת'], [36, 'חמש מדרגות גובה בגרירת הפס שמתחת ללוח'], [36, 'ביום בלי חג, האירועים צמודים למספר'], [36, 'כרטיס שבת וצום קטן יותר ברשימת היום'], [36, 'תוקן חיתוך טקסט במסכים צרים ובכתב גדול'],
  [37, 'מעבר בין חודשים חלק, בלי קפיצה בגובה הלוח'], [37, 'צום יום כיפור מסומן כמו שאר הצומות'], [37, 'בצומות כתוב "תחילת צום" ו"סוף צום" עם השעה'], [37, 'ברשימת היום, כרטיס הצום מחליף את שם החג הכפול'],
  [37, 'בכרטיס צום כיפור: נרות, תחילת צום וסוף צום, לפי העיר שבחרת לכל אחד'], [37, 'ערב כיפור: בלי פס "ערב חג" כשהצום מוצג'], [37, 'כרטיס שבת אחד שכולל גם הדלקת נרות אחרי צאת הכוכבים'],
  [37, 'במיקום של אירוע, מקש ירידת השורה במקלדת יורד שורה'], [37, 'החלקה ימינה על אירוע ברשימת היום מוחקת אותו, אחרי שאלה'],
  [42, 'תוקן: גרירת גובה הלוח חזרה לחמש מדרגות כמו בגרסה 1.36'],
  [42, 'צומות: בכל יום כרטיס עם שם הצום והזמן של אותו יום (תחילה ביום הראשון, סוף ביום השני)'], [42, 'נרות מופיעים רק בערב יום כיפור, ובלי שורה כפולה של "ערב יום כיפור"'],
  [48, 'חגים וצומות: במקום פס ארוך, קו קטן בתחתית כל משבצת ושם החג בקטן מעליו'],
  [48, 'חנוכה: במשבצת כתוב "חנוכה", וברשימת היום כתוב איזה נר מדליקים הערב (נר ראשון, שני…)'],
  [48, 'תוקן סוף צום יום כיפור: בצאת החג (19:14 בירושלים ב-2026), לא 10 דקות מוקדם מדי'],
  [48, 'צומות קלים: כניסה ויציאה מותאמות לאתרי הלוח (ישיבה, 2net, Hebcal)'],
  [53, 'ימי שואה, זיכרון, עצמאות וירושלים נכתבים בשמם במשבצת'],
  [53, 'שמות שנשמרו: עיפרון לעריכה, וטופס מלא כמו אירוע חדש (מיקום והערות)'],
  [53, 'גרירת הלוח חלקה בכל 5 המדרגות'],
  [56, 'עדכון בלחיצה אחת: כשיש גרסה חדשה לוחצים "לעדכן" ואז "התקנה"', 'a'],
  [53, 'לוח שנה מופיע ב"פתיחה באמצעות" מתוך Gmail ואפליקציות אחרות', 'a'],
  [51, 'תוקן: יישומון החודש לא נטען ("לא ניתן להוסיף widget")', 'a'],
  [51, 'תיקוני תצוגה בכל גדלי הכתב והמסך: ר״ח ליד מספר, קו החגים, חפיפות בשורות צום'],
  [50, 'יישומון החודש: שם החג או הצום בקטן וקו צבע בתחתית כל משבצת, כמו באפליקציה', 'a'],
];
const verNum = (v) => Number(String(v || '').split('.')[1]) || 0;
function whatsNew(prev = 0) {
  const list = NEWS.filter(([v, , only]) => v > prev && !(only === 'a' && window.__WEBAPP)); // חדשות של אנדרואיד לא מוצגות באייפון
  if (!list.length) return;
  const m = popup(`<div class="mq">האפליקציה עודכנה ✓ גרסה ${VERSION}</div><ul class="news">${list.map(([, t]) => `<li>${t}</li>`).join('')}</ul><button class="acc" data-n>הבנתי</button>`);
  m.querySelector('[data-n]').onclick = () => m.remove();
}

// ---------- עדכונים: כשיש גרסה חדשה מוצגת הודעה, וכל אחד לוחץ "לעדכן" מתי שנוח לו ----------
// חייב להיות זהה לרשימה ב-loader.js: קובץ חסר שובר את הגרסה החדשה בפתיחה
const OTA_FILES = ['main.js', 'bridge.js', 'holidays.js', 'zmanim.js', 'parasha.js', 'places.js', 'ics.js', 'version.js', 'style.css'];
// תמיד בודקים את הערוץ של כולם. מי שבמצב בדיקה בודק גם את ערוץ הבדיקה, ולוקחים את החדש מביניהם
const otaRoots = () => { const site = localStorage.getItem('otaTest') || SITE; return localStorage.getItem('otaBeta') && !window.__WEBAPP ? [site, site + 'beta/'] : [site]; };
const otaState = () => { try { return JSON.parse(localStorage.getItem('ota') || '{}') || {}; } catch (e) { return {}; } };
async function checkUpdate(manual) {
  const found = (await Promise.all(otaRoots().map(async (root) => {
    try { const r = await fetch(root + 'ota.json?' + Date.now(), { cache: 'no-store' }); const m = r.ok && (await r.json()); return m && m.n ? { n: m.n, root } : null; } catch (e) { return null; }
  }))).filter(Boolean).sort((x, y) => y.n - x.n);
  if (!found.length) { if (manual) toast('לא הצלחתי לבדוק. יש אינטרנט?'); return; }
  const u = found[0], mine = +(String(VERSION).split('.')[1] || 0);
  // גרסה שנכשלה פעם לא מוצעת לבד, אבל לחיצה על "לבדוק אם יש עדכון" מנסה אותה שוב
  if (!(u.n > mine) || (!manual && u.n === otaState().bad)) { if (manual) toast('האפליקציה מעודכנת ✓'); return; }
  showUpdate(u.n, u.root);
}
function showUpdate(n, root) {
  document.querySelector('.upd')?.remove();
  const el = document.createElement('div'); el.className = 'upd';
  el.innerHTML = `<span>יש עדכון חדש 🎉<small>גרסה 1.${n}</small></span><button data-go>לעדכן</button><button data-no>אחר כך</button>`;
  el.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-no')) { el.remove(); return; }
    b.textContent = 'מעדכן…'; b.disabled = true;
    try {
      if (window.__WEBAPP) { // אייפון ודפדפן: מרעננים את הקבצים השמורים וטוענים מחדש
        await Promise.all([location.href, ...OTA_FILES.map((f) => new URL(f, location.href).href)].map(async (url) => { const r = await fetch(url, { cache: 'reload' }); if (!r.ok) throw new Error(url); }));
        location.reload(); return;
      }
      const texts = await Promise.all(OTA_FILES.map(async (f) => { const r = await fetch(root + f + '?' + n, { cache: 'no-store' }); if (!r.ok) throw new Error(f); return r.text(); }));
      const files = {}; OTA_FILES.forEach((f, i) => (files[f] = texts[i]));
      localStorage.setItem('ota', JSON.stringify({ n, files, pending: false, ok: false, bad: otaState().bad === n ? undefined : otaState().bad }));
      location.reload();
    } catch (err) { b.textContent = 'לעדכן'; b.disabled = false; toast('העדכון לא הצליח. נסה שוב'); }
  };
  document.body.appendChild(el);
}

// קובצי קריאת הטקסט מתמונה: יורדים פעם אחת, רק כשמשתמשים בזה
const ocrBase = () => (localStorage.getItem('otaTest') || SITE) + 'ocr/';

// ---------- איפה נשמר אירוע ----------
function mainCal(list) { return list.find((c) => c.name === c.account && c.account === st.mainAcct) || list.find((c) => c.account === st.mainAcct && c.primary) || list.find((c) => c.account === st.mainAcct) || list.find((c) => c.primary) || list[0]; }
function calName(c, home) {
  const n = mask(c.name), google = String(c.account || '').includes('@');
  const short = n.split('@')[0].slice(0, 12);
  return home && c.id === home.id && google ? 'Google שלי: ' + short : google ? `גוגל אחר: ${short}` : `${short} (רק בטלפון)`;
}

// ---------- תמונות מצורפות (נשמרות במאגר המקומי של הטלפון) ----------
const attDB = () => new Promise((res, rej) => { const r = indexedDB.open('luach-att', 1); r.onupgradeneeded = () => r.result.createObjectStore('att'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function attGet(id) { try { const db = await attDB(); return await new Promise((res) => { const q = db.transaction('att').objectStore('att').get(String(id)); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); }); } catch (e) { return []; } }
async function attSet(id, list) {
  try {
    const db = await attDB();
    await new Promise((res, rej) => { const t = db.transaction('att', 'readwrite'), s = t.objectStore('att'); if (list.length) s.put(list, String(id)); else s.delete(String(id)); t.oncomplete = res; t.onerror = () => rej(t.error); });
    const ids = ls('attIds', []).filter((x) => x !== id); if (list.length) ids.push(id); lsSet('attIds', ids);
  } catch (e) { toast('התמונה לא נשמרה: אין מספיק מקום'); }
}
function shrink(file) { // עד 1400 פיקסלים בצד הארוך, כדי לא למלא את הטלפון
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
    img.src = url;
  });
}
function viewPic(src) {
  const m = document.createElement('div'); m.className = 'viewer pickm';
  m.innerHTML = `<img src="${src}" alt=""><button>סגירה</button>`;
  m.onclick = () => m.remove(); m.addEventListener('cancel', () => m.remove());
  document.body.appendChild(m);
}

// ---------- הגדרות ----------
const tg = (id, on) => `<span class="tg ${on ? 'on' : ''}" data-tg="${id}"></span>`;
const seg = (id, opts, cur) => `<span class="seg" data-seg="${id}">${opts.map(([v, t]) => `<span data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${t}</span>`).join('')}</span>`;
const srow = (label, ctrl, extra = '') => `<div class="row" ${extra}><label>${label}</label>${ctrl}</div>`;
function subSheet(title, bodyHtml, onBack = openSettings) {
  sheet().innerHTML = `<div class="sh-top"><button class="btn-x" id="shX">חזרה</button><h2>${title}</h2><span style="width:70px"></span></div><div class="sh-body" id="subBody">${bodyHtml}</div>`;
  showSheet(); subBack = onBack; $('shX').onclick = () => { subBack = null; onBack(); }; sheet().onclick = null; sheet().onchange = null;
  return $('subBody');
}
function openBackupAdv() {
  const b = subSheet('גיבוי ושחזור', `
    <div class="hint">${window.__WEBAPP ? 'באייפון הכול נשמר בטלפון. כדאי לשמור מדי פעם עותק.' : 'אין צורך לגעת: ההגדרות והשמות נשמרים לבד ביומן גוגל.'}</div>
    ${window.__WEBAPP ? '' : srow('לשמור עכשיו ביומן', '<span class="chev">‹</span>', 'id="rowBk"') + srow('שחזור מהיומן', '<span class="chev">‹</span>', 'id="rowBkPull"')}
    ${srow('שמירה לקובץ', '<span class="chev">‹</span>', 'id="rowBackup"')}
    ${srow('שחזור מקובץ', '<span class="chev">‹</span>', 'id="rowRestore"')}`);
  if (b.querySelector('#rowBk')) b.querySelector('#rowBk').onclick = () => bkPush(true);
  if (b.querySelector('#rowBkPull')) b.querySelector('#rowBkPull').onclick = async () => { if (!(await ask('לשחזר את ההגדרות והשמות מהגיבוי ביומן? מה שיש עכשיו יוחלף.', 'שחזור'))) return; if (await bkPull()) { toast('שוחזר מהיומן'); closeSheet(); render(); } else toast('לא נמצא גיבוי ביומן'); };
  b.querySelector('#rowBackup').onclick = doBackup;
  b.querySelector('#rowRestore').onclick = () => openRestore();
}
const NATIVE_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
function zBlock(key, title, cityKey) {
  const p = st.prefs, cur = cityOf(p[cityKey]);
  return srow(title, tg(key, p[key])) + (p[key] ? `<button type="button" class="row zcity" data-pick="${cityKey}"><span>העיר</span><b>${cur.gps ? '📍 ' : ''}${esc(cur.n)}</b><em>‹</em></button>` : '');
}
const plain = (t) => t.replace(/["'״׳]/g, '').replace(/[-־]/g, ' ').replace(/\s+/g, ' ').trim();
function findPlaces(q) {
  const v = plain(q); if (!v) return [];
  const all = [...Object.keys(CITIES).map((n) => [n, CITIES[n][0], CITIES[n][1]]), ...PLACES.filter((x) => !CITIES[x[0]])];
  const rank = (x) => { const n = plain(x[0]); return n.startsWith(v) ? 0 : (' ' + n).includes(' ' + v) ? 1 : n.includes(v) ? 2 : 9; };
  return all.map((x) => [rank(x), x]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 8).map((x) => x[1]);
}
const nearest = (lat, lon) => PLACES.reduce((best, x) => { const d = (x[1] - lat) ** 2 + ((x[2] - lon) * 0.85) ** 2; return d < best[0] ? [d, x] : best; }, [1e9, null]);
function openCityPicker(cityKey) {
  let all = true;
  const body = subSheet('בחירת עיר', `
    <button type="button" class="btn-ok wide" id="geo">📍 לפי המיקום שלי</button>
    <div class="row"><input id="cityQ" placeholder="או לכתוב את שם העיר" autocomplete="off" style="flex:1"></div>
    <div class="cityList" id="cityList"></div>
    <div class="row"><div class="sw"><span>אותה עיר לשבת, לחג ולצום</span><input type="checkbox" id="cityAll" checked></div></div>
    <div class="hint">רשימת היישובים: © תורמי OpenStreetMap</div>`);
  const set = (v) => { all = $('cityAll').checked; for (const k of all ? ['zCitySh', 'zCityHo', 'zCityFa'] : [cityKey]) st.prefs[k] = v; savePrefs(); subBack = null; openSettings(); toast('העיר: ' + (v.n || v)); };
  const valueOf = (n, lat, lon) => (CITIES[n] ? n : { n, c: [lat, lon, 0, 30] });
  let hits = [];
  $('cityQ').oninput = () => {
    hits = findPlaces($('cityQ').value);
    $('cityList').innerHTML = hits.map((x, i) => `<button type="button" data-i="${i}">${esc(x[0])}</button>`).join('') || ($('cityQ').value.trim() ? '<div class="hint">לא נמצאה עיר כזאת. לנסות איות אחר.</div>' : '');
  };
  body.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { const x = hits[+b.dataset.i]; set(valueOf(x[0], x[1], x[2])); } };
  $('geo').onclick = () => {
    const fail = () => toast('לא הצלחתי לקבל מיקום. אפשר לכתוב את שם העיר');
    if (!navigator.geolocation) return fail();
    toast('מאתר מיקום…');
    navigator.geolocation.getCurrentPosition((pos) => {
      if (!$('cityList')) return;
      const la = pos.coords.latitude, lo = pos.coords.longitude, [d, x] = nearest(la, lo);
      if (!x || d > 0.04) return toast('המיקום לא בארץ. אפשר לכתוב את שם העיר');
      const v = valueOf(x[0], la, lo);
      set(typeof v === 'string' ? v : { ...v, gps: 1 });
    }, fail, { timeout: 15000, maximumAge: 600000 });
  };
}
function openSettings() {
  subBack = null;
  const p = st.prefs, n = savedNames().length;
  sheet().innerHTML = `<div class="sh-top"><button class="btn-x" id="shX">סגירה</button><h2>הגדרות</h2><span style="width:70px"></span></div><div class="sh-body" id="setBody">
    <div class="set-h">מראה</div>
    ${srow('גוון לפי הטלפון (בהיר / כהה)', tg('auto', p.auto))}
    ${srow('גוון', `<span class="sw3" data-seg="theme">${[[4, '#ffffff'], [1, '#a9bbb1'], [2, '#7f948a'], [3, '#2b3833']].map(([v, c]) => `<i data-v="${v}" class="${p.theme === v ? 'on' : ''}" style="background:${c}"></i>`).join('')}</span>`)}
    ${srow('גודל כתב', seg('fs', [[0.9, 'קטן'], [1, 'בינוני'], [1.18, 'גדול']], p.fs))}
    ${srow('תאריך עברי בכל יום', tg('heb', p.heb))}
    ${srow('הסברים קצרים בכל מסך', tg('tips', p.tips))}
    <div class="set-h">מה להציג בלוח</div>
    <div class="row pills">${[['hol', 'חגים'], ['erev', 'ערבי חג'], ['mod', 'זיכרון ועצמאות'], ['fast', 'צומות'], ['rc', 'ראשי חודשים'], ['yy', 'יום ירושלים'], ['pk', 'פורים קטן']].map(([k, t]) => `<button type="button" class="pl ${p[k] ? 'on' : ''}" data-tg="${k}">${t}</button>`).join('')}</div>
    <div class="set-h">זמנים בלוח (מחמיר: כניסה מוקדמת, יציאה מאוחרת)</div>
    ${zBlock('zSh', 'כניסת ויציאת שבת', 'zCitySh')}
    ${zBlock('zHo', 'כניסת ויציאת חג', 'zCityHo')}
    ${zBlock('zFast', 'תחילת וסוף צום', 'zCityFa')}
    ${srow('פרשת השבוע', tg('zPar', p.zPar))}
    ${srow('איפה הפרשה במשבצת', seg('parPos', [['under', 'מתחת לשעה'], ['bottom', 'בתחתית']], p.parPos), 'data-stack="1"')}
    ${srow('להציג גם רבנו תם ביום', tg('zRt', p.zRt))}
    ${srow('איך השעות נראות בלוח', seg('zStyle', [['line', 'קו צבע'], ['pill', 'רקע צבע'], ['words', 'עם מילה']], p.zStyle), 'data-stack="1"')}
    <div class="hint zkey"><i class="z-in"></i>כניסה<i class="z-out"></i>יציאה<i class="z-fs"></i>צום</div>
    <div class="hint">השעות מחושבות אסטרונומית ויכולות להיות שונות בדקות בין אתרים. לפני שבת וחג: לבדוק גם בלוח המקומי.</div>
    ${window.__WEBAPP ? '' : `<div class="set-h">התראות</div>${srow('התראות וצליל', '<span class="chev">‹</span>', 'id="rowAlerts"')}`}
    <div class="set-h">גלילה ותצוגה</div>
    ${srow('גלילה בין חודשים', seg('scroll', [['swipe', 'החלקה בין חודשים'], ['cont', 'גלילה רציפה']], p.scroll))}
    ${srow('תצוגת פתיחה', seg('startView', [['month', 'חודש'], ['week', 'שבוע']], p.startView))}
    ${srow('צביטה להגדלה והקטנה', tg('pinch', p.pinch))}
    ${srow('היום הראשון בשבוע', seg('wk0', [[0, 'ראשון'], [1, 'שני']], p.wk0))}
    ${window.__WEBAPP && !window.__demoCals ? '' : `<div class="set-h">יומנים</div>${srow('החשבון הראשי', `<span class="chev">${st.mainAcct ? esc(mask(st.mainAcct)) : 'בחירה'} ‹</span>`, 'id="rowAcct"')}${srow('היומנים שלי', '<span class="chev">‹</span>', 'id="rowCals"')}`}
    <div class="set-h">השלמה אוטומטית וגיבוי</div>
    <div class="hint saved">✓ הכול נשמר ${window.__WEBAPP ? 'בטלפון הזה' : 'לבד'}${ls('bkAt', 0) ? ' · ' + new Date(ls('bkAt', 0)).toLocaleDateString('he-IL') : ''}</div>
    ${srow('🔗 חיבורים', '<span class="chev">‹</span>', 'id="rowConn"')}
    ${srow(`שמות שנשמרו (${n})`, '<span class="chev">‹</span>', 'id="rowNames"')}
    ${srow('גיבוי ושחזור (מתקדם)', '<span class="chev">‹</span>', 'id="rowAdv"')}
    
    <div class="hint" id="verLine" style="text-align:center;margin-top:14px;padding:6px">גרסה ${VERSION}<span id="nv"></span>${localStorage.getItem('otaBeta') ? ' · מצב בדיקה' : ''}</div>
  </div>`;
  cal.appInfo().then((i) => { const el = $('nv'); if (!el) return; const n = (v) => +(/(\d+)\s*$/.exec(String(v)) || [0, 0])[1]; el.textContent = ' · מותקן ' + i.versionName + (n(i.versionName) > n(VERSION) ? ' (הקבצים ישנים: לסגור ולפתוח מחדש)' : ''); });
  showSheet();
  $('shX').onclick = () => { closeSheet(); render(); };
  if ($('rowAcct')) $('rowAcct').onclick = () => pickAccount(true);
  if ($('rowCals')) $('rowCals').onclick = openCalendars;
  $('rowNames').onclick = openNames;
  $('rowAdv').onclick = openBackupAdv;
  $('rowConn').onclick = openConn;
  if ($('rowAlerts')) $('rowAlerts').onclick = openAlerts;
  let taps = 0; // 5 לחיצות על מספר הגרסה: מצב בדיקה (גרסאות חדשות לפני כולם)
  $('verLine').onclick = () => {
    if (++taps < 5) return; taps = 0;
    if (localStorage.getItem('otaBeta')) { localStorage.removeItem('otaBeta'); toast('מצב בדיקה כבוי'); } else { localStorage.setItem('otaBeta', '1'); toast('מצב בדיקה פעיל: עדכונים לבדיקה יגיעו אליך ראשון'); }
    openSettings(); checkUpdate(false);
  };
  sheet().onchange = null;
  sheet().onclick = (e) => {
    const f = e.target.closest('[data-pick]'); if (f) { openCityPicker(f.dataset.pick); return; }
    const t = e.target.closest('[data-tg]');
    if (t) {
      const id = t.dataset.tg; st.prefs[id] = !st.prefs[id]; t.classList.toggle('on', st.prefs[id]); savePrefs(); applyLook();
      if (['zSh', 'zHo', 'zFast'].includes(id)) { const top = $('setBody').scrollTop; openSettings(); $('setBody').scrollTop = top; } // שורת העיר מופיעה ונעלמת
      return;
    }
    const s = e.target.closest('[data-seg] [data-v]');
    if (s) {
      const id = s.closest('[data-seg]').dataset.seg; let v = s.dataset.v; if (v !== '' && !isNaN(+v)) v = +v;
      st.prefs[id] = v; savePrefs(); applyLook();
      s.closest('[data-seg]').querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === s));
    }
  };
}
// יומנים בקבוצות, כמו ב-Google: שלי, משותפים איתי, חגים, ובטלפון בלבד
const isNoise = (c) => /holiday|חגים|birthday|ימי הולדת|contacts|אנשי קשר|תאריכים חשובים|מופעי|ירח|moon|weather|מזג אוויר|sport|ספורט/i.test(c.name || '') || /samsungbirthday/i.test(c.account || '');
function calGroup(c) {
  if (isNoise(c)) return 'other';
  if (!String(c.account || '').includes('@')) return 'local';
  return (c.owner ?? (c.primary || c.name === c.account)) ? 'mine' : 'shared';
}
const CAL_GROUPS = [['mine', 'שלי ב-Google'], ['shared', 'משותפים איתי'], ['local', 'בטלפון הזה בלבד'], ['other', 'חגים וימי הולדת']];
function openCalendars() {
  const home = mainCal(st.cals.filter((c) => c.writable));
  const title = (c) => (c.name === c.account ? 'היומן הראשי' : mask(c.name));
  const sub = (c, g) => [home && c.id === home.id ? 'אירועים חדשים נשמרים כאן' : '', g === 'shared' ? (c.writable ? 'אפשר לערוך' : 'צפייה בלבד') : '', g !== 'local' && googleAccounts().length > 1 ? mask(c.account || '') : ''].filter(Boolean).join(' · '); // החשבון מוצג רק כשיש יותר מאחד
  // אותו שם באותה קבוצה: שורה אחת שמדליקה ומכבה את כולם
  const merged = (list) => { const by = new Map(); for (const c of list) { const k = title(c); if (!by.has(k)) by.set(k, []); by.get(k).push(c); } return [...by.values()]; };
  const row = (all, g) => { const c = all.find((x) => home && x.id === home.id) || all[0]; return `<label class="calrow"><i style="background:${c.color}"></i><span><b>${esc(title(c))}</b>${sub(c, g) ? `<small>${esc(sub(c, g))}</small>` : ''}</span><input type="checkbox" class="calsw" data-c="${all.map((x) => x.id).join(',')}" style="--c:${c.color}" ${all.some(calVisible) ? 'checked' : ''}></label>`; };
  const box = ([g, name]) => { const list = merged(st.cals.filter((c) => calGroup(c) === g)); return list.length ? { n: list.length, html: `<div class="set-h">${name}</div><div class="calbox">${list.map((l) => row(l, g)).join('')}</div>` } : { n: 0, html: '' }; };
  const [mine, shared, local, other] = CAL_GROUPS.map(box), extra = local.n + other.n;
  const groups = mine.html + shared.html + (extra ? `<details class="calmore"${mine.n + shared.n ? '' : ' open'}><summary>עוד יומנים (${extra})</summary>${local.html}${other.html}</details>` : '');
  const body = subSheet('היומנים שלי', `${groups || '<div class="none">לא נמצאו יומנים בטלפון</div>'}
    <div class="set-h">הוספה</div><div class="calbox">
      <button type="button" class="calrow" id="calShare"><i class="plus">👥</i><span><b>יומן משותף</b><small>למשפחה או לזוג: כולם רואים ומוסיפים</small></span><span class="chev">‹</span></button>
      ${NATIVE_APP || window.__demoCals ? '<button type="button" class="calrow" id="calNew"><i class="plus">＋</i><span><b>יומן אישי חדש</b><small>נשאר בטלפון הזה בלבד</small></span><span class="chev">‹</span></button>' : ''}
    </div>`);
  if ($('calNew')) $('calNew').onclick = newCalendar;
  $('calShare').onclick = sharedCalendar;
  body.onchange = (e) => { const ids = e.target.dataset.c; if (!ids) return; for (const id of ids.split(',')) st.calVis[id] = e.target.checked; lsSet('calVis', st.calVis); };
}
function openNames() {
  const T = tpls(), names = savedNames();
  const list = names.map((n) => `<div class="row"><i style="width:6px;height:28px;border-radius:3px;background:${T[n].color || '#2f86b5'}"></i><label style="flex:1;color:var(--ink);font-size:15px">${esc(n)}<small style="display:block;color:var(--mut)">${esc([T[n].allDay ? 'יום שלם' : T[n].start || '', repText(T[n].rrule)].filter(Boolean).join(' · '))}</small></label><button data-edit="${esc(n)}" aria-label="עריכה" style="font-size:19px;padding:6px 10px">✎</button><button data-del="${esc(n)}" aria-label="מחיקה" style="font-size:20px;padding:6px 10px">✕</button></div>`).join('');
  const body = subSheet('שמות שנשמרו', `<div class="hint">כשרושמים אותו אירוע בפעם השנייה נשאלת שאלה אם לשמור. כאן מה שאישרת. אפשר למחוק או להוסיף.</div><button class="btn-ok" id="addName" style="width:100%;padding:12px;border-radius:12px;margin-top:10px;font-weight:700">+ הוספת שם קבוע</button>${list || '<div class="none">עוד אין שמות שמורים</div>'}`);
  body.onclick = (e) => {
    const d = e.target.closest('[data-del]'); if (d) { const t = tpls(); delete t[d.dataset.del]; lsSet('tpl', t); openNames(); return; }
    const ed = e.target.closest('[data-edit]'); if (ed) { openTplForm(ed.dataset.edit); return; }
    if (e.target.closest('#addName')) openTplForm('');
  };
}
function openTplForm(name) { // אותו טופס מלא כמו אירוע חדש: שעות, חזרה, התראה, מיקום והערות
  const t = name ? tpls()[name] || {} : {}, now = new Date(), all = !!t.allDay, [h, mi] = (t.start || '09:00').split(':').map(Number);
  const begin = all ? utc(now.getFullYear(), now.getMonth() + 1, now.getDate()) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi).getTime();
  const end = all ? begin + 864e5 : begin + (t.durMin || 60) * 60000;
  openEditor({ tpl: name, pre: { title: name, color: t.color || PALETTE[5], alerts: t.alert === '' ? [] : [Number(t.alert ?? 60)], rrule: t.rrule || '', location: t.location || '', notes: t.notes || '', allDay: all, begin, end, calendarId: ls('lastCal', null) } });
}
async function doBackup() {
  const data = JSON.stringify({ v: 1, prefs: st.prefs, tpl: tpls(), calVis: st.calVis, mainAcct: st.mainAcct, done: ls('done', []), travel: ls('travel', {}) });
  const shown = data.replace(/[\w.+-]+@[\w.-]+/g, (a) => mask(a));
  try { await navigator.clipboard.writeText(data); toast('הגיבוי הועתק. הדבק אותו בהערה או בהודעה לעצמך'); }
  catch (e) { subSheet('גיבוי', `<div class="hint">העתק את כל הטקסט ושמור אותו:</div><div class="row"><textarea style="height:240px;font-size:12px" readonly>${esc(shown)}</textarea></div>`); }
}
function openRestore() {
  const body = subSheet('שחזור מגיבוי', `<div class="hint">הדבק כאן את טקסט הגיבוי:</div><div class="row"><textarea id="rTxt" style="height:200px;font-size:12px" placeholder="הדבק כאן"></textarea></div><button class="btn-ok" id="rGo" style="width:100%;padding:13px;border-radius:12px;margin-top:12px;font-weight:700">שחזור</button>`, openBackupAdv);
  body.querySelector('#rGo').onclick = () => {
    try {
      const j = JSON.parse($('rTxt').value);
      if (!j || j.v !== 1) throw new Error('bad');
      st.prefs = loadPrefs(j.prefs || {}); lsSet('tpl', j.tpl || {}); if (j.done) lsSet('done', j.done); if (j.travel) lsSet('travel', j.travel); st.calVis = j.calVis || {}; lsSet('calVis', st.calVis);
      if (j.mainAcct && !String(j.mainAcct).includes('•')) { st.mainAcct = j.mainAcct; lsSet('mainAcct', st.mainAcct); } // כתובת מוסתרת לא דורסת את החשבון
      applyLook(); toast('שוחזר'); closeSheet(); render();
    } catch (e) { toast('הטקסט לא נראה כמו גיבוי'); }
  };
}
// בחירת החשבון הראשי (פעם אחת). הכתובת מוצגת בקיצור כדי לא להציף את המסך
function pickAccount(fromSettings) {
  const accts = googleAccounts();
  if (!accts.length) { toast('לא נמצאו חשבונות גוגל בטלפון'); return; }
  const body = subSheet('איזה חשבון הוא שלך?', `<div class="hint">רק היומן הראשי שלו יוצג. את היתר אפשר להדליק בהגדרות.</div>` + accts.map((a) => `<button class="row" data-a="${esc(a)}" style="width:100%;font-size:17px;font-weight:600">${esc(mask(a))}</button>`).join(''), fromSettings ? openSettings : closeSheet);
  body.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; st.mainAcct = b.dataset.a; lsSet('mainAcct', st.mainAcct); st.calVis = {}; lsSet('calVis', {}); closeSheet(); render(); };
}

// ---------- התחלה ----------
$('menuBtn').onclick = openSettings;
$('todayBtn').onclick = goToday;
$('next').onclick = () => step(1);
$('prev').onclick = () => step(-1);
$('addBtn').onclick = () => openEditor({});
if (window.__WEBAPP) document.body.classList.add('web');
$('prev').textContent = '‹'; $('next').textContent = '›'; // בעברית התווים מתהפכים, כך החצים פונים החוצה
$('d').onclick = async (e) => {
  const ok = e.target.closest('[data-done]'); if (ok) { toggleDone(ok.dataset.done); bkSoon(); await render(false); return; }
  const go = e.target.closest('[data-go]'); if (go) { goNav('waze', go.dataset.go); return; }
  const b = e.target.closest('button.ev'); if (b) openEditor({ id: Number(b.dataset.id) });
};

// ---------- החלקה ימינה על אירוע ברשימה: מחיקה, אחרי שאלה ----------
(function swipeDelete() {
  const box = $('d'); let el = null, x0 = 0, y0 = 0, pid = null, lock = false, dx = 0, swiped = 0;
  const reset = (smooth) => { if (!el) return; el.style.transition = smooth ? 'background-size .18s, transform .18s' : ''; el.style.setProperty('--sw', '0px'); el.style.transform = ''; el.classList.remove('swiping'); };
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button.ev[data-id]'); if (!b || !e.isPrimary) return; // גם כשמתחילים מעל ה-✓: לחיצה עליו עדיין מסמנת, והחלקה מוחקת
    el = b; x0 = e.clientX; y0 = e.clientY; pid = e.pointerId; lock = false; dx = 0;
  });
  box.addEventListener('pointermove', (e) => {
    if (!el || e.pointerId !== pid) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!lock) {
      if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { el = null; return; } // גלילה אנכית: לא נוגעים
      if (mx > 12 && mx > Math.abs(my) * 1.5) { lock = true; el.classList.add('swiping'); try { el.setPointerCapture(pid); } catch (err) { /* האצבע כבר עלתה */ } } else return;
    }
    dx = Math.max(0, mx); el.style.transition = ''; el.style.setProperty('--sw', dx + 'px'); el.style.transform = `translateX(${Math.min(dx, 24) * 0.3}px)`;
  });
  const end = async (e) => {
    if (!el || e.pointerId !== pid) return;
    const b = el, w = b.getBoundingClientRect().width, go = lock && dx > Math.max(90, w * 0.35), id = Number(b.dataset.id);
    if (lock) swiped = Date.now();
    if (go) { b.style.setProperty('--sw', '100%'); }
    else { reset(true); el = null; return; }
    el = null; // מכאן השורה הזאת מטופלת לבד, גם אם נוגעים בינתיים בשורה אחרת
    const undo = () => { b.style.transition = 'background-size .18s, transform .18s'; b.style.setProperty('--sw', '0px'); b.style.transform = ''; b.classList.remove('swiping'); };
    let ev = null; try { ev = await cal.getEvent(id); } catch (err) { /* נמשיך בלי פרטים */ }
    const yes = await ask(ev && ev.rrule ? 'למחוק את כל הסדרה של האירוע?' : 'למחוק את האירוע?', 'מחיקה', true);
    if (!yes || !(await deleteEvent(id))) undo();
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', (e) => { if (el && e.pointerId === pid) { reset(true); el = null; } });
  box.addEventListener('click', (e) => { if (Date.now() - swiped < 400) { e.stopPropagation(); e.preventDefault(); } }, true); // אחרי החלקה לא נפתח האירוע
})();

// ---------- לחיצה ארוכה על אירוע ברשימה: תפריט עריכה / מחיקה / ביטול ----------
async function evMenu(id) {
  let ev; try { ev = await cal.getEvent(id); } catch (e) { return; }
  const m = document.createElement('div'); m.className = 'evmenu';
  m.innerHTML = `<div class="bk"></div><div class="card"><div class="mt">${esc(ev.title || '(ללא כותרת)')}</div><button data-a="edit">עריכה</button><button data-a="del" class="dng">מחיקה</button><button data-a="x">ביטול</button></div>`;
  document.body.appendChild(m);
  let armed = false; m.addEventListener('pointerdown', () => (armed = true));
  m.onclick = async (e) => {
    if (!armed) return;
    const b = e.target.closest('button'), a = b ? b.dataset.a : 'x';
    if (!b && !e.target.classList.contains('bk')) return;
    if (a === 'x') { m.remove(); return; }
    if (a === 'edit') { m.remove(); openEditor({ id }); return; }
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = ev.rrule ? 'בטוח? תימחק כל הסדרה' : 'בטוח? לחץ שוב למחיקה'; return; }
    m.remove();
    await deleteEvent(id);
  };
}
(function longPress() {
  let tm = null, sx = 0, sy = 0, until = 0;
  document.addEventListener('touchstart', (e) => {
    const b = e.target.closest && e.target.closest('button.ev'); if (!b || e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; clearTimeout(tm);
    tm = setTimeout(() => { tm = null; until = Date.now() + 800; navigator.vibrate && navigator.vibrate(15); evMenu(Number(b.dataset.id)); }, 500);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => { if (tm && Math.hypot(e.touches[0].clientX - sx, e.touches[0].clientY - sy) > 10) { clearTimeout(tm); tm = null; } }, { passive: true });
  ['touchend', 'touchcancel'].forEach((t) => document.addEventListener(t, () => { clearTimeout(tm); tm = null; }, { passive: true }));
  document.addEventListener('click', (e) => { if (Date.now() < until && e.target.closest('button.ev')) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('button.ev')) e.preventDefault(); });
})();
$('title').onclick = () => { // בחירת תצוגה מהירה
  sheet().innerHTML = `<div class="sh-top"><button class="btn-x" id="shX">סגירה</button><h2>תצוגה</h2><span style="width:70px"></span></div><div class="sh-body">${[['year', 'שנה'], ['month', 'חודש'], ['week', 'שבוע'], ['day', 'יום']].map(([v, t]) => `<button class="row" data-v="${v}" style="width:100%;font-size:18px;font-weight:${st.view === v ? 800 : 500}">${t}${st.view === v ? ' ✓' : ''}</button>`).join('')}</div>`;
  showSheet(); $('shX').onclick = closeSheet;
  sheet().onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { closeSheet(); setView(b.dataset.v); } };
};
applyLook();

// ---------- חיפוש בכל הלוח (שנתיים אחורה ושנתיים קדימה) ----------
async function openSearch() {
  const body = subSheet('חיפוש', '<div class="row"><input id="sQ" placeholder="מה לחפש?" autocomplete="off"></div><div id="sR"><div class="hint">כותבים מילה: שם, מקום או הערה.</div></div>', closeSheet);
  let all = null;
  const inp = body.querySelector('#sQ'), box = body.querySelector('#sR');
  inp.focus(); inp.oninput = () => show();
  try { const vis = new Set(visibleCals().map((c) => c.id)); all = (await readEvents(Date.now() - 730 * 864e5, Date.now() + 730 * 864e5)).filter((e) => e.title !== BK_TITLE && (!st.cals.length || vis.has(e.calendarId))); } catch (e) { toast('החיפוש נכשל'); all = []; }
  function show() {
    if (!all) return;
    const v = inp.value.trim().toLowerCase(), now = Date.now();
    if (!v) { box.innerHTML = '<div class="hint">כותבים מילה: שם, מקום או הערה.</div>'; return; }
    // הקרובים ביותר להיום קודם
    const hit = all.filter((e) => [e.title, e.location, e.notes].join(' ').toLowerCase().includes(v)).sort((a, b) => Math.abs(a.begin - now) - Math.abs(b.begin - now)).slice(0, 60);
    box.innerHTML = hit.map((e) => { const d = new Date(e.begin), u = e.allDay; return `<button class="row hit" data-at="${e.begin}" data-u="${u ? 1 : ''}"><i style="background:${e.color}"></i><span><b>${esc(e.title || '(ללא כותרת)')}</b><small>${u ? d.getUTCDate() : d.getDate()}.${(u ? d.getUTCMonth() : d.getMonth()) + 1}.${u ? d.getUTCFullYear() : d.getFullYear()} · ${evTime(e)}</small></span></button>`; }).join('') || '<div class="hint">לא נמצא.</div>';
  }
  show();
  box.onclick = async (ev) => {
    const b = ev.target.closest('[data-at]'); if (!b) return;
    const d = new Date(+b.dataset.at), u = !!b.dataset.u, s = { y: u ? d.getUTCFullYear() : d.getFullYear(), m: (u ? d.getUTCMonth() : d.getMonth()) + 1, d: u ? d.getUTCDate() : d.getDate() };
    subBack = null; closeSheet(); st.sel = s; st.y = s.y; st.m = s.m; st.view = 'month'; await render();
  };
}
(() => {
  if ($('findBtn')) return;
  const b = document.createElement('button'); b.id = 'findBtn'; b.className = 'find'; b.setAttribute('aria-label', 'חיפוש');
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
  b.onclick = openSearch; document.querySelector('footer').appendChild(b);
})();

// שמות החגים לשנה וקצת קדימה, כדי שהיישומונים יציגו אותם כמו האפליקציה
function widgetHols() {
  const out = {};
  for (let i = -45; i < 400; i++) {
    const d = addDays(today.y, today.m, today.d, i), h = holsOf(d.y, d.m, d.d);
    const f = h.find((x) => x.type !== 'rc') || h[0];
    if (f) out[key(d.y, d.m, d.d)] = TYPE_COLOR[f.type] + '|' + holLabel(f.short); // צבע ושם קצר, כמו בלוח
  }
  return JSON.stringify(out);
}
// לחיצה על יישומון במסך הבית: קפיצה ליום שנלחץ, או אירוע חדש
async function fromWidget(action) {
  closeSheet();
  const m = /^day-(\d{4})(\d\d)(\d\d)$/.exec(action || '');
  const n = new Date(), d = m ? { y: +m[1], m: +m[2], d: +m[3] } : { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  st.sel = d; st.y = d.y; st.m = d.m; st.view = 'month';
  await render();
  if (action === 'new') openEditor({});
}
// "הוספה ליומן" מאתר או מאפליקציה אחרת: עורך אירוע חדש, ממולא מראש
async function fromIncoming(data) {
  if (data && (data.eventId || data.goto)) { // אפליקציה אחרת ביקשה לפתוח אירוע או יום
    let ev = null; if (data.eventId) { try { ev = await cal.getEvent(data.eventId); } catch (e) { toast('לא מצאתי את האירוע ביומן'); } }
    const ms = +data.goto || +data.begin || (ev && ev.begin) || 0; if (!ms) return;
    closeSheet(); const x = new Date(ms), day = { y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate() };
    st.sel = day; st.y = day.y; st.m = day.m; st.view = 'month'; await render();
    if (ev) openEditor({ id: data.eventId });
    return;
  }
  const pre = incomingEvent(data);
  if (!pre) { toast('לא הצלחתי לקרוא את האירוע שנשלח'); return; }
  closeSheet();
  const a = new Date(pre.begin);
  const d = pre.allDay ? { y: a.getUTCFullYear(), m: a.getUTCMonth() + 1, d: a.getUTCDate() } : { y: a.getFullYear(), m: a.getMonth() + 1, d: a.getDate() };
  st.sel = d; st.y = d.y; st.m = d.m; st.view = 'month';
  await render();
  openEditor({ pre });
}
(async function start() {
  try { st.granted = await cal.init(); } catch (e) { st.granted = false; }
  if (!st.granted) toast('אין הרשאה ליומן. אפשר לאשר בהגדרות הטלפון, באפליקציות');
  try { st.cals = st.granted ? await cal.calendars() : []; } catch (e) { st.cals = []; }
  const ga = googleAccounts();
  if (ga.length === 1 && !st.mainAcct) { st.mainAcct = ga[0]; lsSet('mainAcct', st.mainAcct); }
  if (st.granted && (st.mainAcct || !ga.length) && !ls('bkInit', false)) { await bkPull(); lsSet('bkInit', true); } // מכשיר חדש: שחזור מהיומן
  bkReady = true; if (st.granted) bkSoon();
  if (!hm0 && st.prefs.startView === 'week') st.view = 'week';
  await render();
  window.__otaOk && window.__otaOk(); // הגרסה עלתה תקין
  notesInit(); checkNative();
  cal.onWidget(fromWidget); cal.onIncoming(fromIncoming);
  // מנגנון הטעינה הישן היה מעדכן לבד. מפנים אותו לערוץ ריק (שמור לתיקון חירום), ומכאן העדכון רק בלחיצה
  if (cal.NATIVE) localStorage.setItem('otaBase', SITE + 'manual/');
  checkUpdate(false);
  const lastVer = ls('lastVer', null);
  if (/^[0-9.]+$/.test(VERSION)) { if (lastVer && lastVer !== VERSION) whatsNew(verNum(lastVer)); lsSet('lastVer', VERSION); }
  monthTip();
  if (ga.length > 1 && !st.mainAcct) pickAccount(false);
})();
window.addEventListener('resize', () => { if (st.view === 'month') render(false); });
let lastCheck = Date.now();
setInterval(() => { if (!document.hidden) checkUpdate(false); }, 30 * 60000); // גם כשהאפליקציה נשארת פתוחה
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 60000) { lastCheck = Date.now(); checkUpdate(false); } });
const setToday = () => { const n = new Date(), k = key(today.y, today.m, today.d); Object.assign(today, { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }); return k !== key(today.y, today.m, today.d); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (planTimer) planNow(); return; } setToday(); render(); });
// פעם בדקה, רק כשלא נוגעים במסך: אם היומן השתנה (סנכרון, מחשב, חצות) מציירים מחדש. אם לא: לא נוגעים בכלום
const calm = () => !document.hidden && st.granted && sheet().hidden && !document.querySelector('.evmenu') && !sliding && !pending && !document.querySelector('#g.moving,#g.sizing,.ev.swiping');
async function refreshQuiet() {
  if (!calm()) return;
  const was = JSON.stringify(st.events), day = setToday();
  if (!(await loadRange())) return;
  if (day || JSON.stringify(st.events) !== was) refreshQuiet.due = true;
  if (!refreshQuiet.due || !calm()) return; // נגעו במסך בינתיים: מציירים בפעם הבאה
  refreshQuiet.due = false;
  if (st.view !== 'month' || day) { render(); return; }
  planSoon(); widgetSoon(); indexEvents(); fillAll($('g'), capFor(mv.rh)); // בלי לבנות את הלוח מחדש ובלי להזיז את הגלילה
  const l = $('d').querySelector('.list'), top = l ? l.scrollTop : 0; renderDayPanel(); const n = $('d').querySelector('.list'); if (n) n.scrollTop = top;
}
setInterval(refreshQuiet, 60000);
window.__app = { levels, st, setView, zoom, fromIncoming, step, render, fillAll, mv, refreshQuiet, planNow, deleteEvent };
// אחרי שהגופן נטען מציירים שוב, כדי שהמדידה של הטקסט תהיה זהה בכל ציור
if (document.fonts) document.fonts.ready.then(() => twCache.clear()).then(() => { if (st.view === 'month') render(false); });
