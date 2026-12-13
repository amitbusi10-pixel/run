import { holidaysOf, hebDate, gematria, HE_MONTH, TYPE_COLOR } from './holidays.js';
import * as cal from './bridge.js';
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
const DEFAULTS = { theme: 3, fs: 1, heb: true, hol: true, erev: true, mod: true, fast: true, rc: true, more: true, scroll: 'swipe', startView: 'month', pinch: true, wk0: 0, slots: 3, yy: true, pk: true, tips: true, nOn: true, nBefore: '1440,60', nHol: true, nSound: 'default', nTime: '08:00', v: 3 };
if (ls('calVisV', 0) < 2) { localStorage.removeItem('calVis'); localStorage.setItem('calVisV', '2'); } // איפוס חד-פעמי של בחירות יומנים ישנות
const hm0 = /^#(\d{4})-(\d{1,2})$/.exec(location.hash);
const st = {
  view: 'month', y: hm0 ? +hm0[1] : today.y, m: hm0 ? +hm0[2] : today.m, sel: hm0 ? { y: +hm0[1], m: +hm0[2], d: 1 } : { ...today },
  events: [], cals: [], granted: false, prefs: loadPrefs(ls('prefs', {})),
  calVis: ls('calVis', {}), mainAcct: ls('mainAcct', null),
};
const savePrefs = () => lsSet('prefs', st.prefs);
function loadPrefs(raw) { if (raw && Object.keys(raw).length && (raw.v || 0) < 3) { raw = { ...raw, scroll: 'swipe' }; } const p = { ...DEFAULTS, ...raw, v: 3 }; localStorage.setItem('prefs', JSON.stringify(p)); return p; }
const key = (y, m, d) => y * 10000 + m * 100 + d;
const utc = (y, m, d) => Date.UTC(y, m - 1, d);
const addDays = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const wkdow = (y, m, d) => (dow(y, m, d) - st.prefs.wk0 + 7) % 7; // 0 = היום הראשון בשבוע
const weekStart = (y, m, d) => addDays(y, m, d, -wkdow(y, m, d));
const diffDays = (a, b) => Math.round((utc(b.y, b.m, b.d) - utc(a.y, a.m, a.d)) / 864e5);
const same = (a, b) => key(a.y, a.m, a.d) === key(b.y, b.m, b.d);

function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2800); }
function hebYear(n) {
  const r = n % 1000, H = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'], T = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], O = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const t = r % 100; const s = H[Math.floor(r / 100)] + (t === 15 ? 'טו' : t === 16 ? 'טז' : T[Math.floor(t / 10)] + O[t % 10]);
  return 'ה' + s.slice(0, -1) + '״' + s.slice(-1);
}

// ---------- מראה ----------
function applyLook() {
  document.body.className = 't' + st.prefs.theme;
  document.documentElement.style.setProperty('--fs', st.prefs.fs);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = { 1: '#a9bbb1', 2: '#7f948a', 3: '#2b3833' }[st.prefs.theme];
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
function indexEvents() {
  byDay = new Map();
  const vis = new Set(visibleCals().map((c) => c.id));
  for (const e of st.events) {
    if (e.title === BK_TITLE || (st.cals.length && !vis.has(e.calendarId))) continue;
    for (const k of evDays(e)) { if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(e); }
  }
  for (const l of byDay.values()) l.sort((a, b) => (b.allDay - a.allDay) || a.begin - b.begin);
}
// ---------- גיבוי: אירוע נסתר בשנת 2000 ביומן הראשי; גוגל מסנכרן אותו, ובמכשיר חדש האפליקציה קוראת אותו ----------
const BK_TITLE = '⚙ גיבוי לוח שנה (לא למחוק)', BK_DAY = Date.UTC(2000, 0, 1);
let bkTimer = 0;
const bkPayload = () => JSON.stringify({ v: 1, prefs: st.prefs, tpl: tpls() });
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
    st.prefs = loadPrefs(j.prefs || {}); lsSet('tpl', j.tpl || {}); lsSet('tplClean1', true); lsSet('tplSeeded2', true); lsSet('bkHash', ev.notes);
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
const hebLabel = (y, m, d, first) => { const h = hebDate(y, m, d); return gematria(h.day) + (h.day === 1 || first ? ' ' + (HE_MONTH[h.month] || '') : ''); };
const HEADPX = () => (st.prefs.heb ? 36 : 24) * st.prefs.fs, SLOTPX = () => 15 * st.prefs.fs + 2;
// ---------- טקסט שנכנס בדיוק במשבצת ----------
let mctx = null;
const textW = (t) => { mctx = mctx || document.createElement('canvas').getContext('2d'); mctx.font = `500 ${9.5 * st.prefs.fs}px Rubik, sans-serif`; return mctx.measureText(t).width; };
let cwCache = 0; // רוחב משבצת לא משתנה בזמן גרירה: מודדים פעם אחת, וזה חוסך עשרות מדידות בכל פריים
const cellW = () => { if (cwCache) return cwCache; const c = document.querySelector('#g .c'); if (c && c.clientWidth) return (cwCache = c.clientWidth); return (window.innerWidth - 16 - 24) / 7; };
const chipRoom = () => cellW() - 4 - 4 - 4; // שוליים, ריפוד ועוד קצת מקום ביטחון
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
const PADPX = 4; // מרווח בתחתית המשבצת, שהפס התחתון לא ייגע בקצה
const rhFor = (n) => HEADPX() + n * SLOTPX() + PADPX;
const capFor = (rh) => Math.max(1, Math.floor((rh - PADPX - HEADPX()) / SLOTPX() + 0.02));

// ---------- ציור משותף: תא יום ושורת שבוע ----------
function cellHtml(c) {
  const dw = dow(c.y, c.m, c.d);
  const cls = ['c', st.prefs.scroll !== 'cont' && c.m !== st.m ? 'out' : '', dw === 5 ? 'f' : '', dw === 6 ? 's' : '', same(c, today) ? 'tod' : '', same(c, st.sel) ? 'sel' : ''].join(' ');
  return `<div class="${cls}" data-k="${key(c.y, c.m, c.d)}" data-y="${c.y}" data-mo="${c.m}" data-d="${c.d}"><span class="n">${c.d}</span>${st.prefs.heb ? ((l) => `<span class="h${l.length > 7 ? ' long' : ''}">${l}</span>`)(hebLabel(c.y, c.m, c.d, c.d === 1)) : ''}<div class="chips"></div></div>`;
}
function fillRow(row, cap) {
  const cells = [...row.querySelectorAll(':scope > .c')];
  const hs = cells.map((el) => holsOf(+el.dataset.y, +el.dataset.mo, +el.dataset.d));
  // רצועות של חג שנמשך כמה ימים: ריצוף רציף על פני התאים, השם במרכז הרצועה
  const segs = [], open = {};
  cells.forEach((el, i) => {
    const gs = new Set(hs[i].filter((h) => h.grp).map((h) => h.grp));
    for (const g of Object.keys(open)) if (!gs.has(g)) { segs.push(open[g]); delete open[g]; }
    for (const h of hs[i].filter((x) => x.grp)) { if (open[h.grp]) open[h.grp].b = i; else open[h.grp] = { a: i, b: i, name: h.grpName }; }
  });
  segs.push(...Object.values(open));
  const used = [];
  for (const s of segs) { let k = 0; while (used.some((u) => u.slot === k && !(u.b < s.a || u.a > s.b))) k++; s.slot = k; used.push(s); }
  let ov = row.querySelector(':scope > .bands');
  if (!ov) { ov = document.createElement('div'); ov.className = 'bands'; row.appendChild(ov); }
  ov.innerHTML = segs.map((s) => `<i class="band" style="grid-column:${s.a + 1}/${s.b + 2};--k:${s.slot}">${esc(bandLabel(s.name, s.b - s.a + 1))}</i>`).join('');
  cells.forEach((el, i) => {
    const y = +el.dataset.y, mo = +el.dataset.mo, d = +el.dataset.d;
    const ph = segs.filter((s) => i >= s.a && i <= s.b).reduce((mx, s) => Math.max(mx, s.slot + 1), 0);
    // סדר: חגים של יום אחד, אחר כך ראש חודש, אחר כך האירועים שלי
    const items = [];
    for (const h of hs[i].filter((x) => !x.grp && x.type !== 'rc')) items.push({ t: holLabel(h.short), c: TYPE_COLOR[h.type] });
    for (const h of hs[i].filter((x) => x.type === 'rc')) items.push({ t: holLabel(h.short), c: TYPE_COLOR.rc });
    for (const e of byDay.get(key(y, mo, d)) || []) items.push({ t: chipLabel(e.title || '(ללא כותרת)'), c: e.color });
    // מה שלא נכנס מסומן בנקודה בצבע של האירוע, בעמודה בצד המשבצת, בלי לכסות את מספר היום
    const shown = items.slice(0, Math.max(0, cap - ph)), rest = items.slice(shown.length);
    el.querySelector('.chips').innerHTML = '<i class="chip ph"></i>'.repeat(ph) + shown.map((x) => `<i class="chip" style="background:${x.c}">${esc(x.t)}</i>`).join('');
    el.querySelector(':scope > .dots')?.remove();
    if (rest.length) el.insertAdjacentHTML('afterbegin', `<b class="dots" aria-label="עוד ${rest.length} אירועים">${rest.slice(0, 4).map((x) => `<i style="background:${x.c}"></i>`).join('')}</b>`);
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
function setRh(rh, rows) {
  const g = $('g'); mv.rh = rh; mv.stride = rh + 4;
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
  if (cont) {
    const gh = g.clientHeight || 500;
    setRh(Math.max(60, Math.floor((gh - 6) / 5) - 4), weeks.length);
  } else {
    const avail = availGridHeight(), H = HEADPX(), S = SLOTPX();
    const fit = (space) => Math.max(1, Math.floor(((space - 6) / 6 - 4 - PADPX - H) / S)); // מחשבים תמיד לפי 6 שורות, כדי שגודל המשבצת יהיה זהה בכל החודשים
    mv.nmax = fit(avail); // עד הסוף: הלוח ממלא את המסך
    const n = Math.max(1, Math.min(mv.nmax, st.prefs.slots2 ?? fit(avail - 150))); // ברירת מחדל: משאירים מקום לרשימת היום
    setRh(rhFor(n), weeks.length);
  }
  g.innerHTML = weeks.map((w) => `<div class="wk">${Array.from({ length: 7 }, (_, i) => cellHtml(addDays(w.y, w.m, w.d, i))).join('')}</div>`).join('');
  fillAll(g, capFor(mv.rh));
  g.scrollTop = cont ? W_BEFORE * mv.stride : 0;
}
async function loadRange() {
  const tok = ++mv.req; let s, e;
  if (st.view === 'month') {
    const a = mv.weeks[0], b = mv.weeks[mv.weeks.length - 1]; s = utc(a.y, a.m, a.d) - 864e5; e = utc(b.y, b.m, b.d) + 8 * 864e5;
    if (st.prefs.scroll !== 'cont') { s = Math.min(s, utc(st.m === 1 ? st.y - 1 : st.y, st.m === 1 ? 12 : st.m - 1, 1) - 7 * 864e5); e = Math.max(e, Date.UTC(st.y, st.m + 1, 0) + 8 * 864e5); }
  }
  else if (st.view === 'year') { s = utc(st.y, 1, 1) - 864e5; e = utc(st.y + 1, 1, 1) + 864e5; }
  else { const w = weekStart(st.sel.y, st.sel.m, st.sel.d); s = utc(w.y, w.m, w.d) - 864e5; e = s + 9 * 864e5; }
  let evs = [];
  try { evs = st.granted ? await cal.events(s, e) : []; } catch (err) { toast('שגיאה בקריאת היומן'); }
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

// ---------- רשימת היום ----------
function dayItemsHtml(y, m, d) {
  const hs = holsOf(y, m, d), list = byDay.get(key(y, m, d)) || [];
  let html = '';
  for (const e of list) html += `<button class="ev" data-id="${e.id}"><i style="background:${e.color}"></i><div><div class="tt">${esc(e.title || '(ללא כותרת)')}</div><div class="tm">${evTime(e)}${e.rrule ? ' · חוזר' : ''}${e.location ? ' · ' + esc(e.location) : ''}${ls('attIds', []).includes(e.id) ? ' · 📎' : ''}</div></div></button>`;
  for (const x of hs) html += `<div class="ev" style="cursor:default"><i style="background:${x.grp ? TYPE_COLOR.hol : TYPE_COLOR[x.type]}"></i><div><div class="tt">${esc(x.name)}</div><div class="tm">מחושב אוטומטית</div></div></div>`;
  return html || '<div class="none">אין אירועים ביום הזה</div>';
}
function renderDayPanel() {
  const { y, m, d } = st.sel, h = hebDate(y, m, d);
  $('d').innerHTML = `<div class="dt"><b>${d}</b><span>יום ${DAYS[dow(y, m, d)]}${st.prefs.heb ? ' · ' + gematria(h.day) + ' ' + HE_MONTH[h.month] : ''}</span></div><div class="list">${dayItemsHtml(y, m, d)}</div>`;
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
async function render(reload = true, dir = 0) {
  if (reload) { planSoon(); if (st.granted) cal.widgetCalendars(visibleCals().map((c) => c.id)); }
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
    if (reload) { if (await loadRange()) { indexEvents(); fillAll($('g'), capFor(mv.rh)); } }
    renderDayPanel();
  } else {
    if (reload) { if (!(await loadRange())) return; indexEvents(); }
    ({ year: renderYear, week: renderWeek, day: renderDayView })[st.view]();
    if (dir) $('g').animate([{ transform: `translateX(${dir > 0 ? -36 : 36}px)`, opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }
  $('addLbl').textContent = `הוסף ב-${st.sel.d} ${MONTHS_SHORT[st.sel.m - 1]}`;
}
async function setView(v) {
  if (v !== st.view) $('g').animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.7,.25,1)' });
  st.view = v;
  if (v === 'year') st.y = st.sel.y;
  if (v === 'month') { st.y = st.sel.y; st.m = st.sel.m; }
  await render();
}
const VIEWS = ['year', 'month', 'week', 'day'];
const zoom = (dir) => { const i = VIEWS.indexOf(st.view) + dir; if (i >= 0 && i < VIEWS.length) setView(VIEWS[i]); };

let sliding = false;
// מעבר חודש עם החצים: אותה גלישה כמו בהחלקה עם האצבע
function slideMonth(n) {
  const g = $('g'), W = g.clientWidth || 360;
  sliding = true;
  const p = monthPane(n); g.appendChild(p);
  g.classList.add('moving');
  g.style.willChange = 'transform'; g.style.transition = `transform .32s ${EASE}, height .32s ${EASE}`;
  requestAnimationFrame(() => requestAnimationFrame(() => { g.style.transform = `translateX(${n > 0 ? W : -W}px)`; g.style.height = p.dataset.h + 'px'; }));
  setTimeout(() => { g.style.transition = ''; g.style.transform = ''; g.style.willChange = ''; g.classList.remove('moving'); g.querySelectorAll(':scope > .pane').forEach((x) => x.remove()); sliding = false; step(n, true); }, 360);
}
function step(n, still) {
  if (!still && st.view === 'month' && st.prefs.scroll === 'swipe') { if (!sliding) slideMonth(n); return; }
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
function monthPane(n) {
  let m = st.m + n, y = st.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  const sy = st.y, sm = st.m, sel = st.sel; st.y = y; st.m = m; st.sel = { y, m, d: Math.min(sel.d, new Date(y, m, 0).getDate()) };
  const p = document.createElement('div'); p.className = 'pane';
  const rows = monthRows(y, m); p.dataset.h = gridH(rows.length);
  p.innerHTML = rows.map((w) => `<div class="wk">${Array.from({ length: 7 }, (_, i) => cellHtml(addDays(w.y, w.m, w.d, i))).join('')}</div>`).join('');
  fillAll(p, capFor(mv.rh));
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
    g.style.transition = `transform .28s ${EASE}, height .28s ${EASE}`;
    if (commitDir) { g.style.transform = `translateX(${commitDir > 0 ? W : -W}px)`; if (next) g.style.height = next.dataset.h + 'px'; setTimeout(() => { clean(); step(commitDir, true); }, 290); }
    else { g.style.transform = 'translateX(0)'; g.style.height = h0 + 'px'; setTimeout(clean, 290); }
  };
  const hold = (ms) => { swallow = true; setTimeout(() => (swallow = false), ms); };
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y)?.closest('.c'); return el && g.contains(el) ? el : null; };
  const mark = () => {
    if (!a || !b) return;
    const lo = Math.min(+a.dataset.k, +b.dataset.k), hi = Math.max(+a.dataset.k, +b.dataset.k);
    g.querySelectorAll('.c').forEach((el) => el.classList.toggle('rng', +el.dataset.k >= lo && +el.dataset.k <= hi));
  };
  const dist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  g.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) { clearTimeout(timer); drag = false; t0 = null; if (st.prefs.pinch) pinch = { d0: dist(e), done: false }; return; }
    if (e.touches.length !== 1) return;
    pinch = null; // אחרי צביטה שמחקה את התא, שלא תיבלע הלחיצה הבאה
    const p = e.touches[0]; t0 = { x: p.clientX, y: p.clientY }; drag = false;
    a = b = st.view === 'month' ? cellAt(p.clientX, p.clientY) : null; t0.t = Date.now();
    clearTimeout(timer);
    if (a) timer = setTimeout(() => { drag = true; navigator.vibrate?.(15); mark(); }, 320);
  }, { passive: true });
  g.addEventListener('touchmove', (e) => {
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
  }, { passive: false });
  g.addEventListener('touchend', (e) => {
    clearTimeout(timer);
    if (pinch) { if (e.touches.length === 0) { pinch = null; t0 = null; hold(300); } return; }
    if (!t0) return;
    const p = e.changedTouches[0], dx = p.clientX - t0.x, dy = p.clientY - t0.y;
    if (sw) {
      const W = g.clientWidth || 360, v = Math.abs(dx) / Math.max(1, Date.now() - t0.t);
      hold(300); t0 = null; drag = false;
      swipeEnd(Math.abs(dx) > W * 0.25 || (Math.abs(dx) > 40 && v > 0.45) ? (dx > 0 ? 1 : -1) : 0);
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
  }, { passive: true });
  g.addEventListener('touchcancel', () => { if (sw) swipeEnd(0); clearTimeout(timer); t0 = null; drag = false; pinch = null; g.querySelectorAll('.rng').forEach((el) => el.classList.remove('rng')); }, { passive: true });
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
  const h = $('hdl'); let y0 = null, y = 0, g0 = 0, n0 = 1, cap = 0, moved = false, frame = 0, anim = 0;
  const can = () => st.view === 'month' && st.prefs.scroll !== 'cont';
  // כל המלבן שמתחת ללוח הוא ידית: הפס, הרווח, והתאריך של היום הנבחר
  const inZone = (e) => { // לפי מקום האצבע ולא לפי האלמנט: בשוליים הטלפון מייחס לפעמים את הנגיעה ללוח שמעל
    if (!e.target.closest('#g, #hdl, #d') || e.target.closest('.list')) return false;
    const r = h.getBoundingClientRect(), t = $('d').querySelector(':scope > .dt');
    return e.clientY >= r.top - 10 && e.clientY <= Math.max(r.bottom + 14, t ? t.getBoundingClientRect().bottom + 8 : 0);
  };
  const apply = (nf) => { // גובה רציף לפי האצבע; פס נוסף או יורד רק כשיש לו מקום שלם, כך ששום דבר לא נחתך
    mv.nf = nf; setRh(rhFor(nf), mv.weeks.length);
    const c = capFor(mv.rh); if (c !== cap) { cap = c; fillAll($('g'), c); }
  };
  const move = () => {
    frame = 0; if (y0 == null) return;
    const nf = ((g0 + (y - y0) - 6) / mv.weeks.length - 4 - PADPX - HEADPX()) / SLOTPX();
    apply(Math.max(1, Math.min(mv.nmax, nf)));
  };
  document.addEventListener('pointerdown', (e) => {
    if (!can() || !e.isPrimary || !inZone(e)) return;
    cancelAnimationFrame(anim); y0 = y = e.clientY; moved = false; g0 = $('g').offsetHeight;
    n0 = (mv.rh - PADPX - HEADPX()) / SLOTPX(); mv.nf = n0; cap = capFor(mv.rh);
    h.classList.add('on'); $('g').classList.add('sizing');
  });
  document.addEventListener('pointermove', (e) => {
    if (y0 == null || !e.isPrimary) return;
    y = e.clientY; if (Math.abs(y - y0) > 4) moved = true;
    if (moved && !frame) frame = requestAnimationFrame(move); // ציור אחד בכל פריים של המסך
  });
  const end = () => {
    if (y0 == null) return;
    cancelAnimationFrame(frame); if (moved) move(); frame = 0; y0 = null; h.classList.remove('on');
    if (!moved) { $('g').classList.remove('sizing'); return; }
    // גם משיכה קצרה מזיזה צעד שלם בכיוון הגרירה, ואז הלוח גולש למקום
    const d = mv.nf - n0, base = Math.round(n0);
    let target = Math.abs(d) < 0.15 ? base : d > 0 ? Math.max(base + 1, Math.round(mv.nf)) : Math.min(base - 1, Math.round(mv.nf));
    target = Math.max(1, Math.min(mv.nmax, target));
    st.prefs.slots2 = target; savePrefs();
    const from = mv.nf, t0 = performance.now(), dur = 280;
    const tick = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / dur)); apply(from + (target - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) anim = requestAnimationFrame(tick); else $('g').classList.remove('sizing'); };
    anim = requestAnimationFrame(tick);
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

// ---------- חלון עריכה ----------
const ALERTS = [['', 'ללא התראה'], ['0', 'בזמן האירוע'], ['10', '10 דקות לפני'], ['30', '30 דקות לפני'], ['60', 'שעה לפני'], ['1440', 'יום לפני'], ['10080', 'שבוע לפני']];
const REPEATS = [['', 'לא חוזר'], ['FREQ=DAILY', 'כל יום'], ['FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH', 'ימים א׳–ה׳'], ['FREQ=WEEKLY', 'כל שבוע'], ['FREQ=MONTHLY', 'כל חודש'], ['FREQ=YEARLY', 'כל שנה']];
const dstr = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const sheet = () => $('sheet');
let sheetPushed = false;
const showSheet = () => { sheet().hidden = false; if (!sheetPushed) { sheetPushed = true; history.pushState({ sheet: 1 }, ''); } };
let subBack = null; // בתוך תת-מסך, כפתור החזרה של הטלפון חוזר צעד אחד
const closeSheet = () => { subBack = null; sheet().hidden = true; sheet().innerHTML = ''; sheet().onchange = null; sheet().onclick = null; if (sheetPushed) { sheetPushed = false; history.back(); } };
window.addEventListener('popstate', () => { const pm = document.querySelector('.pickm'); if (pm) { pm.dispatchEvent(new Event('cancel')); history.pushState({ sheet: 1 }, ''); return; } if (!sheet().hidden && subBack) { const f = subBack; subBack = null; history.pushState({ sheet: 1 }, ''); f(); return; } if (!sheet().hidden) { sheetPushed = false; sheet().hidden = true; sheet().innerHTML = ''; sheet().onchange = null; sheet().onclick = null; render(); } });
const tpls = () => tplCache || (tplCache = ls('tpl', {}));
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
    ev = { title: '', allDay: multi, begin: new Date(s.y, s.m - 1, s.d, h, 0).getTime(), end: new Date(f.y, f.m - 1, f.d, h + 1, 0).getTime(), color: PALETTE[5], alerts: [60], rrule: '', location: '', notes: '', calendarId: ls('lastCal', null), _s: s, _f: f };
  }
  const writable = st.cals.filter((c) => c.writable && (calVisible(c) || c.id === ev.calendarId));
  // אירוע חדש נשמר תמיד בחשבון הגוגל הראשי, כדי שיעבור לכל טלפון בלי לבחור כלום
  const home = mainCal(writable);
  if (!opt.id && home) ev.calendarId = home.id;
  else if (!ev.calendarId || !writable.some((c) => c.id === ev.calendarId)) ev.calendarId = home ? home.id : null;
  let sd, ed, stm, etm;
  if (ev.allDay) { const a = new Date(ev.begin), b = new Date(Math.max(ev.begin, ev.end - 86400000)); sd = dstr(a.getUTCFullYear(), a.getUTCMonth() + 1, a.getUTCDate()); ed = dstr(b.getUTCFullYear(), b.getUTCMonth() + 1, b.getUTCDate()); stm = '09:00'; etm = '10:00'; if (ev._s) { sd = dstr(ev._s.y, ev._s.m, ev._s.d); ed = dstr(ev._f.y, ev._f.m, ev._f.d); } }
  else { const a = new Date(ev.begin), b = new Date(ev.end); sd = dstr(a.getFullYear(), a.getMonth() + 1, a.getDate()); ed = dstr(b.getFullYear(), b.getMonth() + 1, b.getDate()); stm = timeStr(ev.begin); etm = timeStr(ev.end); }
  const alert0 = ev.alerts && ev.alerts.length ? String(ev.alerts[0]) : '';
  const alertOpts = ALERTS.some((x) => x[0] === alert0) ? ALERTS : [...ALERTS, [alert0, alert0 + ' דקות לפני']];
  const repOpts = REPEATS.some((x) => x[0] === ev.rrule) ? REPEATS : [...REPEATS, [ev.rrule, 'חזרה מותאמת (נשמרת כמו שהיא)']];

  sheet().innerHTML = `
  <div class="sh-top"><button class="btn-x" id="shX">ביטול</button><h2>${opt.id ? 'עריכת אירוע' : 'אירוע חדש'}</h2><button class="btn-ok" id="shOk">שמירה</button></div>
  <div class="sh-body">
    <div class="row big"><input id="fTitle" placeholder="כותרת" value="${esc(ev.title)}" autocomplete="off" autocapitalize="off"></div>
    <div class="sug" id="sug" hidden></div>
    <div class="row shortrow"><label>קיצור למשבצת</label><input id="fShort" value="${esc(ev.title ? (tpls()[ev.title] || {}).short || '' : '')}" placeholder="מה יופיע בלוח" autocomplete="off"><span class="cloud"><i class="mini"><b class="mn">${(opt.range ? opt.range.s : st.sel).d}</b><i class="chip" id="fPrev"></i></i><small id="fCnt"></small></span></div>
    <div class="row"><div class="sw"><span>יום שלם</span><input type="checkbox" id="fAll" ${ev.allDay ? 'checked' : ''}></div></div>
    <div class="two"><div class="row stack"><label>התחלה</label><input type="date" id="fSd" value="${sd}"><input type="time" id="fSt" value="${stm}"></div>
    <div class="row stack"><label>סיום</label><input type="date" id="fEd" value="${ed}"><input type="time" id="fEt" value="${etm}"></div></div>
    <div class="row stack"><label>צבע</label><div class="colors" id="fCol">${PALETTE.map((c) => `<i data-c="${c}" class="${c.toLowerCase() === (ev.color || '').toLowerCase() ? 'on' : ''}" style="background:${c}"></i>`).join('')}</div></div>
    <div class="row"><label>התראה</label><select id="fAl">${alertOpts.map(([v, t]) => `<option value="${v}" ${v === alert0 ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="row"><label>חזרה</label><select id="fRep">${repOpts.map(([v, t]) => `<option value="${esc(v)}" ${v === ev.rrule ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="row"><label>מיקום</label><input id="fLoc" value="${esc(ev.location)}" placeholder="מיקום"></div>
    ${writable.length > 1 && !opt.id ? `<div class="row"><label>איפה לשמור</label><select id="fCal">${[...writable].sort((x, z) => (z === home) - (x === home)).map((c) => `<option value="${c.id}" ${c.id === ev.calendarId ? 'selected' : ''}>${esc(calName(c, home))}</option>`).join('')}</select></div><div class="hint where" id="fWhere"></div>` : `<input type="hidden" id="fCal" value="${ev.calendarId ?? ''}">`}
    <div class="row stack notes"><label>הערות</label><textarea id="fNote" placeholder="כתוב כאן…">${esc(ev.notes)}</textarea>
      <div class="thumbs" id="attBox"></div>
      <button type="button" class="attAdd" id="attAdd">📎 צירוף תמונה</button>
      <input type="file" id="attFile" accept="image/*" multiple hidden>
      <div class="hint" id="attHint" hidden>התמונות נשמרות בטלפון הזה בלבד.</div></div>
    ${opt.id && ev.rrule ? '<div class="hint">אירוע חוזר: שינוי או מחיקה חלים על כל הסדרה.</div>' : ''}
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
  $('attBox').onclick = (e) => {
    const rm = e.target.closest('[data-rm]'); if (rm) { pics.splice(+rm.dataset.rm, 1); picsTouched = true; drawPics(); return; }
    const v = e.target.closest('[data-view]'); if (v) viewPic(pics[+v.dataset.view]);
  };
  const where = () => { const el = $('fWhere'); if (!el) return; const ok = home && +$('fCal').value === home.id && String(home.account).includes('@'); el.textContent = ok ? '✓ נשמר בגוגל שלך: יופיע גם בטלפון חדש. לא צריך לשנות כלום.' : '⚠ האירוע לא יישמר בחשבון הגוגל הראשי שלך'; el.classList.toggle('warn', !ok); };
  where(); if ($('fWhere')) $('fCal').addEventListener('change', where);
  let color = ev.color;
  const q = (id) => $(id);
  const syncAll = () => { const a = q('fAll').checked; q('fSt').style.display = q('fEt').style.display = a ? 'none' : ''; };
  syncAll(); q('fAll').onchange = syncAll;
  const at = (d, t) => new Date(`${q(d).value}T${q(t).value || '00:00'}`).getTime();
  let lastStart = at('fSd', 'fSt');
  const moveEnd = () => { const s = at('fSd', 'fSt'); if (!s || !lastStart) { lastStart = s; return; } const e2 = new Date(at('fEd', 'fEt') + (s - lastStart)); lastStart = s; if (isNaN(e2)) return; q('fEd').value = dstr(e2.getFullYear(), e2.getMonth() + 1, e2.getDate()); q('fEt').value = pad(e2.getHours()) + ':' + pad(e2.getMinutes()); };
  q('fSd').addEventListener('change', moveEnd); q('fSt').addEventListener('change', moveEnd);
  let setColor = (c) => { color = c; [...q('fCol').children].forEach((i) => i.classList.toggle('on', i.dataset.c === c)); };
  q('fCol').onclick = (e) => { if (e.target.dataset.c) setColor(e.target.dataset.c); };
  q('shX').onclick = closeSheet;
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
    q('fTitle').value = name; q('fShort').value = t.short || ''; setColor(t.color || color);
    q('fAl').value = t.alert ?? q('fAl').value;
    if ([...q('fRep').options].some((o) => o.value === t.rrule)) q('fRep').value = t.rrule || '';
    q('fLoc').value = t.location || q('fLoc').value; q('fAll').checked = !!t.allDay; syncAll();
        if (!t.allDay && t.start) { q('fSt').value = t.start; const s = new Date(`${q('fSd').value}T${t.start}`); const e2 = new Date(s.getTime() + (t.durMin || 60) * 60000); q('fEd').value = dstr(e2.getFullYear(), e2.getMonth() + 1, e2.getDate()); q('fEt').value = pad(e2.getHours()) + ':' + pad(e2.getMinutes()); }
    lastStart = at('fSd', 'fSt'); q('sug').hidden = true;
  };
  if (!opt.id) {
    q('fTitle').addEventListener('input', () => {
      const v = q('fTitle').value.trim().toLowerCase(), box = q('sug');
      if (!v) { box.hidden = true; return; }
      const T = tpls();
      const hits = Object.keys(T).filter((n) => n.toLowerCase().startsWith(v) && n.toLowerCase() !== v).slice(0, 3);
      if (!hits.length) { box.hidden = true; return; }
      box.innerHTML = hits.map((n) => {
        const t = T[n];
        const rng = t.allDay ? 'יום שלם' : t.start ? t.start + ' – ' + timeStr(new Date(2000, 0, 1, +t.start.slice(0, 2), +t.start.slice(3) + (t.durMin || 60)).getTime()) : '';
        const sub = [rng, repText(t.rrule), t.alert ? alertText(t.alert) : ''].filter(Boolean).join(' · ');
        return `<div data-n="${esc(n)}"><i style="background:${t.color || '#2f86b5'}"></i><span><b>${esc(n.slice(0, v.length))}</b>${esc(n.slice(v.length))}<small>${esc(sub)}</small></span></div>`;
      }).join('');
      box.hidden = false;
      box.onclick = (e) => { const r = e.target.closest('[data-n]'); if (r) applyTpl(r.dataset.n, T[r.dataset.n]); };
    });
  }
  q('shOk').onclick = async () => {
    const title = q('fTitle').value.trim(), all = q('fAll').checked;
    const [sy, sm, sdy] = q('fSd').value.split('-').map(Number), [ey, em, edy] = q('fEd').value.split('-').map(Number);
    let start, end;
    if (all) { start = utc(sy, sm, sdy); end = utc(ey, em, edy) + 86400000; }
    else { const [sh, smi] = q('fSt').value.split(':').map(Number), [eh, emi] = q('fEt').value.split(':').map(Number); start = new Date(sy, sm - 1, sdy, sh, smi).getTime(); end = new Date(ey, em - 1, edy, eh, emi).getTime(); }
    if (!(end > start)) { if (all) end = start + 86400000; else { toast('שעת הסיום חייבת להיות אחרי ההתחלה'); return; } }
    if (!q('fCal').value) { toast('אין יומן לכתיבה. בדוק שחשבון גוגל מסונכרן בטלפון'); return; }
    const alerts = q('fAl').value === alert0 && opt.id ? (ev.alerts || []) : q('fAl').value === '' ? [] : [Number(q('fAl').value)];
    const payload = { id: opt.id, calendarId: Number(q('fCal').value), title: title || '(ללא כותרת)', start, end, allDay: all, location: q('fLoc').value.trim(), notes: q('fNote').value, rrule: q('fRep').value, color: opt.id && !ev.ownColor && color === ev.color ? undefined : color, alerts };
    let saved;
    try { saved = await cal.save(payload); } catch (e) { toast('השמירה נכשלה'); return; }
    const evId = opt.id || (saved && saved.id);
    if (evId && q('fAl').value !== alert0) { const own = ls('nOwn', {}); own[evId] = q('fAl').value === '' ? [] : [Number(q('fAl').value)]; lsSet('nOwn', own); } // התראה שונה לאירוע הזה בלבד
    if (title) { const t = tpls(), sh = q('fShort').value.trim() || (q('fShort').dataset.touched ? '' : (t[title] || {}).short || ''); t[title] = { short: sh || undefined, color, alert: q('fAl').value, rrule: q('fRep').value, location: payload.location, allDay: all, start: all ? '' : q('fSt').value, durMin: all ? 0 : Math.round((end - start) / 60000), cal: payload.calendarId }; lsSet('tpl', t); }
    if (evId && picsTouched) await attSet(evId, pics);
    lsSet('lastCal', payload.calendarId);
    closeSheet(); toast('נשמר'); await render();
  };
  if (opt.id) q('shDel').onclick = async () => {
    if (!(await ask(ev.rrule ? 'למחוק את כל הסדרה של האירוע?' : 'למחוק את האירוע?', 'מחיקה', true))) return;
    try { await cal.remove(opt.id); } catch (e) { toast('המחיקה נכשלה'); return; }
    attSet(opt.id, []);
    closeSheet(); toast('נמחק'); await render();
  };
}

// ---------- התראות: מתוזמנות בטלפון ל-45 הימים הקרובים, ומתחדשות בכל פתיחה ושינוי ----------
const CAPN = window.Capacitor;
// בטלפון אין registerPlugin (הוא קיים רק בחבילה לדפדפן), לכן לוקחים את התוסף מ-Plugins. תקלה כאן לעולם לא תפיל את האפליקציה.
const LN = (() => { try { if (window.__LNmock) return window.__LNmock; if (!(CAPN && CAPN.isNativePlatform && CAPN.isNativePlatform())) return null; return (CAPN.Plugins && CAPN.Plugins.LocalNotifications) || (CAPN.registerPlugin ? CAPN.registerPlugin('LocalNotifications') : null); } catch (e) { return null; } })();
const SOUNDS = [['default', 'צליל הטלפון'], ['chime', 'פעמונים'], ['bell', 'צלצול'], ['soft', 'עדין'], ['silent', 'בלי צליל']];
const BEFORE = [[0, 'בזמן האירוע'], [10, '10 דקות לפני'], [60, 'שעה לפני'], [1440, 'יום לפני'], [2880, 'יומיים לפני'], [10080, 'שבוע לפני']];
const SITE = 'https://amitbusi10-pixel.github.io/run/calendar/';
const befores = () => String(st.prefs.nBefore).split(',').filter((x) => x !== '').map(Number);
const chanId = () => 'luach_' + st.prefs.nSound;
const nid = (s) => { let h = 7; for (const ch of s) h = (Math.imul(h, 31) + ch.codePointAt(0)) | 0; return Math.abs(h) || 1; };
async function ensureChannel() {
  const s = st.prefs.nSound, c = { id: chanId(), name: 'תזכורות: ' + (SOUNDS.find((x) => x[0] === s) || SOUNDS[0])[1], importance: s === 'silent' ? 2 : 5, visibility: 1, vibration: s !== 'silent' };
  if (s !== 'default' && s !== 'silent') c.sound = s + '.wav';
  await LN.createChannel(c);
}
const toLN = (n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true }, channelId: chanId(), smallIcon: 'ic_stat_luach', iconColor: '#E0852E', actionTypeId: 'luach', extra: { snooze: !!n.snooze } });
function whenText(e, begin, at) {
  const d = new Date(begin), n = new Date(at);
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  const day = days === 0 ? 'היום' : days === 1 ? 'מחר' : `ביום ${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return day + (e.allDay ? '' : ' בשעה ' + timeStr(e.begin)) + (e.location ? ' · ' + e.location : '');
}
async function buildNotes() {
  const now = Date.now(), end = now + 45 * 864e5, [hh, mm] = String(st.prefs.nTime).split(':').map(Number), own = ls('nOwn', {}), out = [];
  const vis = new Set(visibleCals().map((c) => c.id));
  for (const e of await cal.events(now - 864e5, end + 8 * 864e5)) {
    if (e.title === BK_TITLE || (st.cals.length && !vis.has(e.calendarId))) continue;
    let begin = e.begin;
    if (e.allDay) { const d = new Date(e.begin); begin = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm).getTime(); }
    for (const o of own[e.id] || befores()) {
      const off = e.allDay && o < 1440 ? 0 : o, at = begin - off * 60000;
      if (at > now && at <= end) out.push({ id: nid(`${e.id}|${e.begin}|${off}`), at, title: e.title || 'אירוע', body: whenText(e, begin, at) });
    }
  }
  if (st.prefs.nHol) for (let i = 0; i < 45; i++) {
    const d = addDays(today.y, today.m, today.d, i), hs = holsOf(d.y, d.m, d.d), at = new Date(d.y, d.m - 1, d.d, hh, mm).getTime();
    if (hs.length && at > now) out.push({ id: nid('h' + key(d.y, d.m, d.d)), at, title: 'היום: ' + hs[0].name, body: hs.slice(1).map((h) => h.name).join(' · ') || 'לוח שנה' });
  }
  const seen = new Set();
  return out.filter((n) => !seen.has(n.id) && seen.add(n.id)).sort((a, b) => a.at - b.at).slice(0, 150);
}
let planTimer = 0, planSig = '';
function planSoon() { if (!LN) return; clearTimeout(planTimer); planTimer = setTimeout(plan, 2500); }
async function plan() {
  try {
    if (!st.granted) return;
    const notes = st.prefs.nOn ? await buildNotes() : [];
    const sig = JSON.stringify([st.prefs.nSound, notes]);
    if (sig === planSig) return;
    const old = ((await LN.getPending()).notifications || []).filter((n) => !st.prefs.nOn || !(n.extra && n.extra.snooze));
    if (old.length) await LN.cancel({ notifications: old.map((n) => ({ id: n.id })) });
    if (notes.length) { await ensureChannel(); await LN.schedule({ notifications: notes.map(toLN) }); }
    planSig = sig;
  } catch (e) { console.error('התראות', e); }
}
async function notesInit() {
  if (!LN) return;
  try {
    if (st.prefs.nOn && (await LN.checkPermissions()).display !== 'granted') await LN.requestPermissions();
    await LN.registerActionTypes({ types: [{ id: 'luach', actions: [{ id: 'snooze', title: 'תזכיר בעוד שעה' }, { id: 'ok', title: 'הבנתי' }] }] });
    LN.addListener('localNotificationActionPerformed', async (a) => {
      if (a.actionId !== 'snooze') return;
      await ensureChannel();
      await LN.schedule({ notifications: [toLN({ id: nid('s' + Date.now()), title: a.notification.title, body: a.notification.body, at: Date.now() + 3600e3, snooze: true })] });
      toast('אזכיר בעוד שעה');
    });
  } catch (e) { console.error('התראות', e); }
  planSoon();
}
function openAlerts() {
  if (!LN && window.__WEBAPP) { subSheet('התראות', '<div class="hint">בגרסה לאייפון אין עדיין התראות.</div>'); return; }
  if (!LN) { const b = subSheet('התראות', '<div class="hint">כדי לקבל התראות צריך להתקין פעם אחת את הגרסה החדשה.</div><button class="btn-ok wide" id="aGet">להורדת הגרסה החדשה</button>'); b.querySelector('#aGet').onclick = () => window.open(SITE, '_blank'); return; }
  const p = st.prefs, sel = befores();
  const body = subSheet('התראות', `
    ${srow('התראות פעילות', tg('nOn', p.nOn))}
    <div class="set-h">מתי להתריע? (אפשר כמה)</div>
    <div class="nchips">${BEFORE.map(([v, t]) => `<span data-b="${v}" class="${sel.includes(v) ? 'on' : ''}">${t}</span>`).join('')}</div>
    <div class="set-h">צליל</div>
    <div class="nchips">${SOUNDS.map(([v, t]) => `<span data-s="${v}" class="${p.nSound === v ? 'on' : ''}">${t}</span>`).join('')}</div>
    ${srow('חגים וראשי חודשים', tg('nHol', p.nHol))}
    <div class="row"><label style="flex:1">שעה לאירוע של יום שלם</label><input type="time" id="aTime" value="${p.nTime}" style="flex:none;width:110px"></div>
    <button class="btn-ok wide" id="aTest">לנסות התראה עכשיו</button>
    <div class="hint">ההתראה תופיע בעוד 5 שניות. אפשר לנעול את המסך ולראות.</div>`);
  const changed = () => { savePrefs(); planSoon(); };
  body.querySelectorAll('[data-tg]').forEach((t) => (t.onclick = () => { const id = t.dataset.tg; st.prefs[id] = !st.prefs[id]; t.classList.toggle('on', st.prefs[id]); changed(); }));
  body.querySelectorAll('[data-b]').forEach((c) => (c.onclick = () => { const v = +c.dataset.b, s = befores(); st.prefs.nBefore = (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]).join(','); c.classList.toggle('on'); changed(); }));
  body.querySelectorAll('[data-s]').forEach((c) => (c.onclick = () => { st.prefs.nSound = c.dataset.s; body.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === c)); changed(); }));
  body.querySelector('#aTime').onchange = (e) => { if (e.target.value) { st.prefs.nTime = e.target.value; changed(); } };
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
    const m = await (await fetch(SITE + 'ota.json?' + Date.now(), { cache: 'no-store' })).json();
    const info = await cal.appInfo();
    if (info.installer === 'com.android.vending') return; // מ-Google Play העדכונים מגיעים מהחנות
    const have = +(String(info.versionName).split('.')[1] || 0);
    if (!m.native || !have || have >= m.native) return;
    const el = document.createElement('div'); el.className = 'upd';
    el.innerHTML = '<span>יש גרסה חדשה של לוח שנה</span><button data-go>לעדכן</button><button data-no>אחר כך</button>';
    el.onclick = (e) => { if (e.target.hasAttribute('data-go')) window.open(SITE, '_blank'); if (e.target.tagName === 'BUTTON') el.remove(); };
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
function ask(text, yes = 'כן', danger = false) {
  return new Promise((res) => {
    const m = popup(`<div class="mq">${esc(text)}</div><button data-y class="${danger ? 'dng' : 'acc'}">${yes}</button><button data-n>ביטול</button>`);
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
  const mins = Array.from({ length: 12 }, (_, i) => i * 5); if (!mins.includes(mi)) { mins.push(mi); mins.sort((a, b) => a - b); }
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
  settings: 'כאן משנים צבעים, חגים והתראות. הכול נשמר לבד.',
  alerts: 'בוחרים מתי לקבל תזכורת, ולוחצים "לנסות התראה עכשיו".',
};
const tipEl = (k, cls = '') => { const d = document.createElement('div'); d.className = 'tip ' + cls; d.innerHTML = `<span>${TIPS[k]}</span><button data-tipx aria-label="לסגור את כל ההסברים">✕</button>`; return d; };
function monthTip() { document.querySelector('.tip.float')?.remove(); if (st.prefs.tips) document.body.appendChild(tipEl('month', 'float')); }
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
const NEWS = ['יישומונים למסך הבית בגלקסי: היום, פס, רשימה וחודש (אחרי התקנת הקובץ החדש)'];
function whatsNew() {
  const m = popup(`<div class="mq">האפליקציה עודכנה ✓ גרסה ${VERSION}</div><ul class="news">${NEWS.map((t) => `<li>${t}</li>`).join('')}</ul><button class="acc" data-n>הבנתי</button>`);
  m.querySelector('[data-n]').onclick = () => m.remove();
}

// ---------- עדכונים: כשיש גרסה חדשה מוצגת הודעה, וכל אחד לוחץ "לעדכן" מתי שנוח לו ----------
const OTA_FILES = ['main.js', 'bridge.js', 'holidays.js', 'version.js', 'style.css'];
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

// ---------- איפה נשמר אירוע ----------
function mainCal(list) { return list.find((c) => c.name === c.account && c.account === st.mainAcct) || list.find((c) => c.account === st.mainAcct && c.primary) || list.find((c) => c.account === st.mainAcct) || list.find((c) => c.primary) || list[0]; }
function calName(c, home) {
  const n = mask(c.name), google = String(c.account || '').includes('@');
  const short = n.split('@')[0].slice(0, 12);
  return home && c.id === home.id && google ? 'הגוגל שלי ✓' : google ? `גוגל אחר: ${short}` : `${short} (רק בטלפון)`;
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
function openSettings() {
  subBack = null;
  const p = st.prefs, n = Object.keys(tpls()).length;
  sheet().innerHTML = `<div class="sh-top"><button class="btn-x" id="shX">סגירה</button><h2>הגדרות</h2><span style="width:70px"></span></div><div class="sh-body" id="setBody">
    <div class="set-h">מראה</div>
    ${srow('גוון', `<span class="sw3" data-seg="theme">${[[1, '#a9bbb1'], [2, '#7f948a'], [3, '#2b3833']].map(([v, c]) => `<i data-v="${v}" class="${p.theme === v ? 'on' : ''}" style="background:${c}"></i>`).join('')}</span>`)}
    ${srow('גודל כתב', seg('fs', [[0.9, 'קטן'], [1, 'רגיל'], [1.12, 'גדול']], p.fs))}
    ${srow('תאריך עברי בכל יום', tg('heb', p.heb))}
    <div class="set-h">חגים וראשי חודשים</div>
    ${srow('חגים ומועדים', tg('hol', p.hol))}
    ${srow('ערבי חג', tg('erev', p.erev))}
    ${srow('זיכרון, עצמאות ושואה', tg('mod', p.mod))}
    ${srow('צומות', tg('fast', p.fast))}
    ${srow('ראשי חודשים', tg('rc', p.rc))}
    ${srow('יום ירושלים', tg('yy', p.yy))}
    ${srow('פורים קטן', tg('pk', p.pk))}
    ${srow('הסברים קצרים בכל מסך', tg('tips', p.tips))}
    <div class="set-h">התראות</div>
    ${srow('התראות וצליל', '<span class="chev">‹</span>', 'id="rowAlerts"')}
    <div class="set-h">גלילה ותצוגה</div>
    ${srow('גלילה בין חודשים', seg('scroll', [['swipe', 'החלקה בין חודשים'], ['cont', 'גלילה רציפה']], p.scroll))}
    ${srow('תצוגת פתיחה', seg('startView', [['month', 'חודש'], ['week', 'שבוע']], p.startView))}
    ${srow('צביטה להגדלה והקטנה', tg('pinch', p.pinch))}
    ${srow('היום הראשון בשבוע', seg('wk0', [[0, 'ראשון'], [1, 'שני']], p.wk0))}
    <div class="set-h">יומנים</div>
    ${srow('החשבון הראשי', `<span class="chev">${st.mainAcct ? esc(mask(st.mainAcct)) : 'בחירה'} ‹</span>`, 'id="rowAcct"')}
    ${srow('יומנים נוספים', '<span class="chev">‹</span>', 'id="rowCals"')}
    <div class="set-h">השלמה אוטומטית וגיבוי</div>
    ${srow(`שמות שנשמרו (${n})`, '<span class="chev">‹</span>', 'id="rowNames"')}
    ${srow('גיבוי אוטומטי ליומן גוגל', `<span class="chev">${ls('bkAt', 0) ? new Date(ls('bkAt', 0)).toLocaleDateString('he-IL') : 'עוד לא'} ‹</span>`, 'id="rowBk"')}
    ${srow('שחזור מהיומן', '<span class="chev">‹</span>', 'id="rowBkPull"')}
    ${srow('גיבוי הגדרות ושמות', '<span class="chev">‹</span>', 'id="rowBackup"')}
    ${srow('שחזור מגיבוי', '<span class="chev">‹</span>', 'id="rowRestore"')}
    <button class="btn-ok wide" id="updNow">לבדוק אם יש עדכון</button>
    <div class="hint" id="verLine" style="text-align:center;margin-top:14px;padding:6px">גרסה ${VERSION}<span id="nv"></span>${localStorage.getItem('otaBeta') ? ' · מצב בדיקה' : ''}</div>
  </div>`;
  cal.appInfo().then((i) => { const el = $('nv'); if (!el) return; const n = (v) => +(/(\d+)\s*$/.exec(String(v)) || [0, 0])[1]; el.textContent = ' · מותקן ' + i.versionName + (n(i.versionName) > n(VERSION) ? ' (הקבצים ישנים: לסגור ולפתוח מחדש)' : ''); });
  showSheet();
  $('shX').onclick = () => { closeSheet(); render(); };
  $('rowAcct').onclick = () => pickAccount(true);
  $('rowCals').onclick = openCalendars;
  $('rowNames').onclick = openNames;
  $('rowBk').onclick = async () => { await bkPush(true); openSettings(); };
  $('rowBkPull').onclick = async () => { if (!(await ask('לשחזר את ההגדרות והשמות מהגיבוי ביומן? מה שיש עכשיו יוחלף.', 'שחזור'))) return; if (await bkPull()) { toast('שוחזר מהיומן'); closeSheet(); render(); } else toast('לא נמצא גיבוי ביומן'); };
  $('rowAlerts').onclick = openAlerts;
  $('updNow').onclick = () => { toast('בודק אם יש עדכון…'); checkUpdate(true); };
  let taps = 0; // 5 לחיצות על מספר הגרסה: מצב בדיקה (גרסאות חדשות לפני כולם)
  $('verLine').onclick = () => {
    if (++taps < 5) return; taps = 0;
    if (localStorage.getItem('otaBeta')) { localStorage.removeItem('otaBeta'); toast('מצב בדיקה כבוי'); } else { localStorage.setItem('otaBeta', '1'); toast('מצב בדיקה פעיל: עדכונים לבדיקה יגיעו אליך ראשון'); }
    openSettings(); checkUpdate(false);
  };
  $('rowBackup').onclick = doBackup;
  $('rowRestore').onclick = openRestore;
  sheet().onclick = (e) => {
    const t = e.target.closest('[data-tg]');
    if (t) { const id = t.dataset.tg; st.prefs[id] = !st.prefs[id]; t.classList.toggle('on', st.prefs[id]); savePrefs(); applyLook(); return; }
    const s = e.target.closest('[data-seg] [data-v]');
    if (s) {
      const id = s.closest('[data-seg]').dataset.seg; let v = s.dataset.v; if (v !== '' && !isNaN(+v)) v = +v;
      st.prefs[id] = v; savePrefs(); applyLook();
      s.closest('[data-seg]').querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === s));
    }
  };
}
function openCalendars() {
  const rows = st.cals.map((c) => `<div class="row"><div class="sw"><span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${c.color};margin-inline-end:8px"></i>${esc(mask(c.name))}<small style="display:block;color:var(--mut)">${esc(mask(c.account || ''))}</small></span><input type="checkbox" data-c="${c.id}" ${calVisible(c) ? 'checked' : ''}></div></div>`).join('');
  const body = subSheet('יומנים נוספים', rows || '<div class="none">לא נמצאו יומנים בטלפון</div>');
  body.onchange = (e) => { const id = e.target.dataset.c; if (!id) return; st.calVis[id] = e.target.checked; lsSet('calVis', st.calVis); };
}
function openNames() {
  const T = tpls(), names = Object.keys(T);
  const list = names.map((n) => `<div class="row"><i style="width:6px;height:28px;border-radius:3px;background:${T[n].color || '#2f86b5'}"></i><label style="flex:1;color:var(--ink);font-size:15px">${esc(n)}<small style="display:block;color:var(--mut)">${esc([T[n].allDay ? 'יום שלם' : T[n].start || '', repText(T[n].rrule)].filter(Boolean).join(' · '))}</small></label><button data-del="${esc(n)}" style="font-size:20px;padding:6px 10px">✕</button></div>`).join('');
  const body = subSheet('שמות שנשמרו', `<div class="hint">השמות האלה מופיעים כהשלמה כשמקלידים אירוע חדש. אפשר למחוק או להוסיף שם קבוע.</div><button class="btn-ok" id="addName" style="width:100%;padding:12px;border-radius:12px;margin-top:10px;font-weight:700">+ הוספת שם קבוע</button>${list || '<div class="none">עוד אין שמות שמורים</div>'}`);
  body.onclick = (e) => {
    const d = e.target.closest('[data-del]'); if (d) { const t = tpls(); delete t[d.dataset.del]; lsSet('tpl', t); openNames(); return; }
    if (e.target.closest('#addName')) openTplEditor();
  };
}
function openTplEditor() {
  subSheet('שם קבוע חדש', `
    <div class="row big"><input id="tName" placeholder="שם האירוע"></div>
    <div class="row stack"><label>צבע</label><div class="colors" id="tCol">${PALETTE.map((c, i) => `<i data-c="${c}" class="${i === 5 ? 'on' : ''}" style="background:${c}"></i>`).join('')}</div></div>
    <div class="row"><div class="sw"><span>יום שלם</span><input type="checkbox" id="tAll"></div></div>
    <div class="row"><label>שעה</label><input type="time" id="tStart" value="09:00"></div>
    <div class="row"><label>משך</label><select id="tDur"><option value="30">חצי שעה</option><option value="60" selected>שעה</option><option value="90">שעה וחצי</option><option value="120">שעתיים</option></select></div>
    <div class="row"><label>חזרה</label><select id="tRep">${REPEATS.map(([v, t]) => `<option value="${esc(v)}">${t}</option>`).join('')}</select></div>
    <div class="row"><label>התראה</label><select id="tAl">${ALERTS.map(([v, t]) => `<option value="${v}" ${v === '60' ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <button class="btn-ok" id="tSave" style="width:100%;padding:13px;border-radius:12px;margin-top:12px;font-weight:700">שמירה</button>`, openNames);
  let color = PALETTE[5];
  $('tCol').onclick = (e) => { if (!e.target.dataset.c) return; color = e.target.dataset.c; [...$('tCol').children].forEach((i) => i.classList.toggle('on', i === e.target)); };
  $('tSave').onclick = () => {
    const name = $('tName').value.trim(); if (!name) { toast('כתוב שם'); return; }
    const t = tpls(), all = $('tAll').checked;
    t[name] = { color, alert: $('tAl').value, rrule: $('tRep').value, location: '', allDay: all, start: all ? '' : $('tStart').value, durMin: all ? 0 : +$('tDur').value, cal: ls('lastCal', null) };
    lsSet('tpl', t); toast('נשמר'); openNames();
  };
}
async function doBackup() {
  const data = JSON.stringify({ v: 1, prefs: st.prefs, tpl: tpls(), calVis: st.calVis, mainAcct: st.mainAcct });
  const shown = data.replace(/[\w.+-]+@[\w.-]+/g, (a) => mask(a));
  try { await navigator.clipboard.writeText(data); toast('הגיבוי הועתק. הדבק אותו בהערה או בהודעה לעצמך'); }
  catch (e) { subSheet('גיבוי', `<div class="hint">העתק את כל הטקסט ושמור אותו:</div><div class="row"><textarea style="height:240px;font-size:12px" readonly>${esc(shown)}</textarea></div>`); }
}
function openRestore() {
  const body = subSheet('שחזור מגיבוי', `<div class="hint">הדבק כאן את טקסט הגיבוי:</div><div class="row"><textarea id="rTxt" style="height:200px;font-size:12px" placeholder="הדבק כאן"></textarea></div><button class="btn-ok" id="rGo" style="width:100%;padding:13px;border-radius:12px;margin-top:12px;font-weight:700">שחזור</button>`);
  body.querySelector('#rGo').onclick = () => {
    try {
      const j = JSON.parse($('rTxt').value);
      if (!j || j.v !== 1) throw new Error('bad');
      st.prefs = loadPrefs(j.prefs || {}); lsSet('tpl', j.tpl || {}); st.calVis = j.calVis || {}; lsSet('calVis', st.calVis);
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
$('d').onclick = (e) => { const b = e.target.closest('button.ev'); if (b) openEditor({ id: Number(b.dataset.id) }); };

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
    try { await cal.remove(id); } catch (err) { toast('המחיקה נכשלה'); return; }
    toast('נמחק'); await render();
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

// לחיצה על יישומון במסך הבית: קפיצה ליום שנלחץ, או אירוע חדש
async function fromWidget(action) {
  closeSheet();
  const m = /^day-(\d{4})(\d\d)(\d\d)$/.exec(action || '');
  const n = new Date(), d = m ? { y: +m[1], m: +m[2], d: +m[3] } : { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  st.sel = d; st.y = d.y; st.m = d.m; st.view = 'month';
  await render();
  if (action === 'new') openEditor({});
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
  cal.onWidget(fromWidget);
  // מנגנון הטעינה הישן היה מעדכן לבד. מפנים אותו לערוץ ריק (שמור לתיקון חירום), ומכאן העדכון רק בלחיצה
  if (cal.NATIVE) localStorage.setItem('otaBase', SITE + 'manual/');
  checkUpdate(false);
  const lastVer = ls('lastVer', null);
  if (/^[0-9.]+$/.test(VERSION)) { if (lastVer && lastVer !== VERSION) whatsNew(); lsSet('lastVer', VERSION); }
  monthTip();
  if (ga.length > 1 && !st.mainAcct) pickAccount(false);
  if (st.granted && !ls('tplSeeded2', false) && (st.mainAcct || !ga.length)) { // תבניות להשלמה מהאירועים של חצי השנה האחרונה (פעם אחת)
    try {
      const evs = await cal.events(Date.now() - 180 * 864e5, Date.now() + 30 * 864e5);
      const vis = new Set(visibleCals().map((c) => c.id)), t = tpls();
      for (const e of evs.sort((a, b) => a.begin - b.begin)) if (e.title && e.title !== BK_TITLE && vis.has(e.calendarId)) t[e.title] = { color: e.color, alert: '', rrule: e.rrule || '', location: e.location || '', allDay: e.allDay, start: e.allDay ? '' : timeStr(e.begin), durMin: e.allDay ? 0 : Math.round((e.end - e.begin) / 60000), cal: e.calendarId };
      lsSet('tpl', t); lsSet('tplSeeded2', true);
    } catch (e) { /* לא קריטי */ }
  }
})();
window.addEventListener('resize', () => { if (st.view === 'month') render(false); });
let lastCheck = Date.now();
setInterval(() => { if (!document.hidden) checkUpdate(false); }, 30 * 60000); // גם כשהאפליקציה נשארת פתוחה
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 60000) { lastCheck = Date.now(); checkUpdate(false); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; const n = new Date(); Object.assign(today, { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }); render(); });
window.__app = { st, setView, zoom };
