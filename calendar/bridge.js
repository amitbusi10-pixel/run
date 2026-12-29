// גשר ללוח השנה של הטלפון. באפליקציה: התוסף הנייטיב CalBridge. בדפדפן (לבדיקות בלבד): נתוני דוגמה ב-localStorage.
const CAP = window.Capacitor;
export const NATIVE = !!(CAP && typeof CAP.isNativePlatform === 'function' && CAP.isNativePlatform());
const plugin = NATIVE ? (CAP.registerPlugin ? CAP.registerPlugin('CalBridge') : (CAP.Plugins || {}).CalBridge) : null;

export const toHex = (n) => '#' + ((n >>> 0) & 0xffffff).toString(16).padStart(6, '0');
export const fromHex = (h) => (0xff000000 | parseInt(h.slice(1), 16)) >> 0;

// ---------- נתוני דוגמה לדפדפן ----------
const DEMO_KEY = 'luach-demo';
function demoLoad() {
  try { const j = JSON.parse(localStorage.getItem(DEMO_KEY)); if (j) return j; } catch (e) { /* ignore */ }
  if (window.__WEBAPP) return { next: 1, events: [] }; // גרסת הדפדפן (אייפון): מתחילים ריק, בלי אירועי דוגמה
  const d = new Date(); const y = d.getFullYear(), m = d.getMonth();
  const t = (dd, h, mi) => new Date(y, m, dd, h, mi).getTime();
  const ev = [
    { id: 1, title: 'אימון ריצה', begin: t(1, 18, 30), end: t(1, 19, 30), allDay: false, color: -3697632, calendarId: 1, rrule: 'FREQ=WEEKLY', alerts: [60] },
    { id: 2, title: 'רופא שיניים', begin: t(10, 9, 0), end: t(10, 9, 45), allDay: false, color: -13793611, calendarId: 1, rrule: '', alerts: [60] },
    { id: 3, title: 'פגישה עם דנה', begin: t(9, 11, 0), end: t(9, 12, 0), allDay: false, color: -13793611, calendarId: 1, rrule: '', alerts: [30] },
    { id: 4, title: 'לקנות מתנה', begin: Date.UTC(y, m, 9), end: Date.UTC(y, m, 10), allDay: true, color: -7511089, calendarId: 1, rrule: '', alerts: [] },
    { id: 5, title: 'יום הולדת לאבא', begin: Date.UTC(y, m, 17), end: Date.UTC(y, m, 18), allDay: true, color: -7511089, calendarId: 1, rrule: 'FREQ=YEARLY', alerts: [] },
    { id: 6, title: 'חופשה', begin: Date.UTC(y, m, 24), end: Date.UTC(y, m, 28), allDay: true, color: -12413284, calendarId: 1, rrule: '', alerts: [] },
  ];
  return { next: 100, events: ev };
}
const demo = { db: null };
function demoSave() { localStorage.setItem(DEMO_KEY, JSON.stringify(demo.db)); }
function demoInstances(start, end) {
  const out = [];
  for (const e of demo.db.events) {
    const len = e.end - e.begin;
    if (!e.rrule) { if (e.end > start && e.begin < end) out.push({ ...e }); continue; }
    const freq = /FREQ=(\w+)/.exec(e.rrule)[1];
    const b = new Date(e.begin);
    const U = e.allDay ? 'UTC' : ''; // יום שלם נשמר ב-UTC, אירוע עם שעה לפי השעון המקומי
    const days = (/BYDAY=([A-Z,]+)/.exec(e.rrule) || [])[1];
    const names = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    for (let i = 0; i < 1500; i++) {
      const n = new Date(b.getTime());
      if (freq === 'DAILY' || days) n[`set${U}Date`](n[`get${U}Date`]() + i);
      else if (freq === 'WEEKLY') n[`set${U}Date`](n[`get${U}Date`]() + 7 * i);
      else if (freq === 'MONTHLY') n[`set${U}Month`](n[`get${U}Month`]() + i);
      else n[`set${U}FullYear`](n[`get${U}FullYear`]() + i);
      const s = n.getTime();
      if (s >= end) break;
      if (days && !days.split(',').includes(names[n[`get${U}Day`]()])) continue;
      if (s + len > start) out.push({ ...e, begin: s, end: s + len });
    }
  }
  return out;
}

// ---------- יישומונים (אנדרואיד בלבד). בהתקנה ישנה בלי התמיכה זה פשוט לא קורה ----------
let widgetCals = null;
export function widgetData(ids, hols) {
  const s = ids.join(','), colors = localStorage.getItem('evColor') || '{}', sig = s + '|' + hols + '|' + colors;
  if (!NATIVE || sig === widgetCals) return;
  widgetCals = sig;
  try { Promise.resolve(plugin.setWidgetCalendars({ ids: s, hols, colors })).catch(() => {}); } catch (e) { /* התקנה ישנה */ }
}
// אירועים שנמחקו: נשמרים גם בטלפון, כדי שהמחיקה תחזיק גם כשהאפליקציה סגורה
let goneSent = null;
export function goneData(list) {
  const s = JSON.stringify(list); if (!NATIVE || s === goneSent) return;
  goneSent = s;
  try { Promise.resolve(plugin.setGone({ list: s })).catch(() => {}); } catch (e) { /* התקנה ישנה */ }
}
// המספר הקבוע של אירוע בשרת: { id: 'מספר' }. ‏null: ההתקנה ישנה ולא יודעת
export async function syncIds(ids) {
  if (NATIVE) { try { return await plugin.syncIds({ ids }); } catch (e) { return null; } }
  return window.__noSid ? null : Object.fromEntries(ids.map((i) => [i, (demo.db.events.find((x) => x.id === i) || {}).sid || '']));
}
export function onWidget(cb) {
  if (!NATIVE) return;
  try { Promise.resolve(plugin.addListener('widget', (r) => cb(r.action))).catch(() => {}); } catch (e) { /* התקנה ישנה */ }
}

// אירוע מאפליקציה או מאתר אחר ("הוספה ליומן", קובץ ‎.ics)
export function onIncoming(cb) {
  if (!NATIVE) return;
  try { Promise.resolve(plugin.addListener('incoming', (r) => cb(r))).catch(() => {}); } catch (e) { /* התקנה ישנה */ }
}

export function onBack(cb) {
  if (!NATIVE) return;
  try { Promise.resolve(plugin.addListener('back', () => cb())).catch(() => {}); } catch (e) { /* התקנה ישנה */ }
}
export function exitApp() { try { Promise.resolve(plugin.exitApp()).catch(() => {}); } catch (e) { /* התקנה ישנה */ } }

export async function init() {
  if (NATIVE) { const r = await plugin.ensurePermission(); return r.granted; }
  demo.db = demoLoad();
  return true;
}
export async function calendars() {
  if (NATIVE) return (await plugin.listCalendars()).calendars.map((c) => ({ ...c, color: toHex(c.color) }));
  if (window.__demoCals) return window.__demoCals;
  return [{ id: 1, name: 'היומן שלי', account: window.__WEBAPP ? '' : 'דוגמה', color: '#2f86b5', writable: true, primary: true, visible: true }];
}
export async function events(start, end) {
  if (NATIVE) { const m = colorMap(); return (await plugin.listEvents({ start, end })).events.map((e) => keepColor(m, { ...e, color: toHex(e.color) })); }
  const m = colorMap(); return demoInstances(start, end).map((e) => keepColor(m, { ...e, color: toHex(e.color) }));
}
export async function getEvent(id) {
  if (NATIVE) {
    const e = await plugin.getEvent({ id });
    const allDay = e.allDay;
    let end = e.dtend;
    if (!end && e.duration) { // P1D / PT3600S
      const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(e.duration) || [];
      end = e.dtstart + ((+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0)) * 1000;
    }
    return keepColor(colorMap(), { id: e.id, title: e.title || '', begin: e.dtstart, end: end || e.dtstart + (allDay ? 86400000 : 3600000), allDay, color: toHex(e.color), ownColor: e.ownColor, calendarId: e.calendarId, location: e.location || '', notes: e.notes || '', rrule: e.rrule || '', alerts: e.alerts || [] });
  }
  const e = demo.db.events.find((x) => x.id === id);
  return keepColor(colorMap(), { ...e, color: toHex(e.color), location: e.location || '', notes: e.notes || '' });
}
// הצבע שנבחר נשמר גם אצלנו: סנכרון היומן עלול להחזיר צבע אחר, ואז הבחירה שלך קובעת
const colorMap = () => { try { return JSON.parse(localStorage.getItem('evColor')) || {}; } catch (e) { return {}; } };
const putColor = (id, color, title) => { const m = colorMap(); if (color) m[id] = [color, title]; else delete m[id]; localStorage.setItem('evColor', JSON.stringify(m)); };
const keepColor = (m, e) => (m[e.id] && m[e.id][1] === (e.title || '') ? { ...e, color: m[e.id][0], ownColor: true } : e);
export async function save(ev) { // ev: { id?, calendarId, title, start, end, allDay, location, notes, rrule, color(hex), alerts[] }
  const p = { ...ev, color: ev.color ? fromHex(ev.color) : undefined };
  if (NATIVE) {
    const r = ev.id ? await plugin.updateEvent(p) : await plugin.createEvent(p), id = ev.id || (r && r.id);
    const old = colorMap()[id], color = ev.color || (old && old[0]);
    if (id && color) putColor(id, color, ev.title);
    return { id };
  }
  const row = { id: ev.id || demo.db.next++, title: ev.title, begin: ev.start, end: ev.end, allDay: ev.allDay, color: p.color, calendarId: ev.calendarId, rrule: ev.rrule || '', alerts: ev.alerts || [], location: ev.location, notes: ev.notes, sid: ev.sid };
  const i = demo.db.events.findIndex((x) => x.id === row.id);
  if (i >= 0) demo.db.events[i] = row; else demo.db.events.push(row);
  demoSave();
  if (ev.color) putColor(row.id, ev.color, ev.title);
  return { id: row.id };
}
export async function remove(id) {
  putColor(id, '');
  if (NATIVE) return plugin.deleteEvent({ id });
  demo.db.events = demo.db.events.filter((x) => x.id !== id);
  demoSave();
}
export async function createCalendar(name, color) {
  return plugin.createCalendar({ name, color: parseInt(color.slice(1), 16) | 0xff000000 });
}
export async function installUpdate(url) { return plugin.installUpdate({ url }); }
export async function appInfo() {
  if (NATIVE) { try { return await plugin.appInfo(); } catch (e) { return { versionName: '?' }; } }
  return { versionName: 'דפדפן' };
}
