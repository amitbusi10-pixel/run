import { holidaysOf } from './holidays.js';
import { parasha } from './parasha.js';
// זמני היום לשבת, חג וצום: חישוב אסטרונומי (נוסחת NOAA), בלי אינטרנט.
// שיטה "מחמיר": כניסה מוקדמת ויציאה מאוחרת. נבדק מול "כיפה" ו-Hebcal (test/zmanim-check.mjs).

// ערים: [קו רוחב, קו אורך, גובה במטרים, דקות הדלקת נרות לפני השקיעה (המנהג כפי שמפורסם ב"כיפה")]
export const CITIES = {
  'ראש העין': [32.0956, 34.9517, 65, 30],
  'ירושלים': [31.7683, 35.2137, 754, 40],
  'תל אביב': [32.0853, 34.7818, 5, 21],
  'חיפה': [32.794, 34.9896, 466, 30],
  'פתח תקווה': [32.0868, 34.887, 36, 40],
  'באר שבע': [31.2589, 34.7978, 270, 22],
  'אריאל': [32.1065, 35.1845, 570, 30],
  'נתניה': [32.3329, 34.8599, 33, 22],
  'אשדוד': [31.7922, 34.6506, 36, 22],
  'אשקלון': [31.6688, 34.5715, 27, 30],
  'בני ברק': [32.0889, 34.833, 41, 21],
  'ראשון לציון': [31.964, 34.8043, 42, 21],
  'מודיעין': [31.8969, 35.0097, 254, 22],
  'אילת': [29.5581, 34.9482, 12, 30],
  'צפת': [32.9646, 35.496, 850, 30],
  'טבריה': [32.7922, 35.5312, 0, 30],
};

const RAD = Math.PI / 180;
// רגע (מילישניות UTC) שבו השמש בזווית zenith, בתאריך לועזי y-m-d. rise: זריחה, אחרת שקיעה.
export function sunTime(y, m, d, lat, lon, zenith, rise) {
  let ms = Date.UTC(y, m - 1, d, 12) - lon * 240000 + (rise ? -6 : 6) * 3600000;
  for (let i = 0; i < 3; i++) {
    const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
    const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
    const om = 125.04 - 1934.136 * T;
    const lam = L + C - 0.00569 - 0.00478 * Math.sin(om * RAD);
    const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * RAD);
    const dec = Math.asin(Math.sin(eps * RAD) * Math.sin(lam * RAD));
    const yy = Math.tan((eps * RAD) / 2) ** 2;
    const eq = 4 / RAD * (yy * Math.sin(2 * L * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * yy * Math.sin(M * RAD) * Math.cos(2 * L * RAD) - 0.5 * yy * yy * Math.sin(4 * L * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
    const ha = Math.acos(Math.cos(zenith * RAD) / (Math.cos(lat * RAD) * Math.cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec)) / RAD;
    ms = Date.UTC(y, m - 1, d) + (720 - 4 * (lon + (rise ? ha : -ha)) - eq) * 60000;
  }
  return ms;
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtDown = (ms) => clock.format(new Date(Math.floor(ms / 60000) * 60000)); // כניסה: מעגלים למטה (מחמיר)
const fmtUp = (ms) => clock.format(new Date(Math.ceil(ms / 60000) * 60000)); // יציאה: מעגלים למעלה (מחמיר)

export const SEA = 90.833;
export const HAVDALAH = 98.5; // צאת שבת וחג: השמש 8.5 מעלות מתחת לאופק
export const FAST_END = 95.5; // סוף צום קל: כ-24 דקות אחרי שקיעה, כמו אתר ישיבה (נבדק מול Hebcal ו-2net: הם מוקדמים ב-5 עד 9 דקות)
export const FAST_END9 = 96.45; // תשעה באב: כמו אתר ישיבה ו-Hebcal (20:12 מול 20:11 בירושלים, 23.7.2026)
export const DAWN = 106.1; // עלות השחר (תחילת צום): 16.1 מעלות, כמו Hebcal ו-2net

// city = [lat, lon, elev, mins]
export function zmanim(y, m, d, city) {
  const [lat, lon, elev, mins] = city;
  const set = sunTime(y, m, d, lat, lon, SEA, false); // שקיעה במישור
  return {
    sunset: fmtDown(set),
    candles: fmtDown(set - mins * 60000 - 30000), // חצי דקה מרווח לחומרה
    night: fmtUp(sunTime(y, m, d, lat, lon, HAVDALAH, false)),
    rt: fmtUp(sunTime(y, m, d, lat, lon, SEA + 0.0347 * Math.sqrt(Math.max(0, elev)), false) + 72 * 60000),
    dawn: fmtDown(sunTime(y, m, d, lat, lon, DAWN, true)),
    fastEnd: fmtUp(sunTime(y, m, d, lat, lon, FAST_END, false)),
    fastEnd9: fmtUp(sunTime(y, m, d, lat, lon, FAST_END9, false)),
  };
}

// ---------- מה מסומן בכל יום ----------
const YOMTOV = new Set(['RH1', 'RH2', 'YK', 'SU1', 'SA', 'P1', 'P7', 'SH']);
const FASTS = new Set(['TG', 'T10', 'TE', 'T17', 'TB9']);
const next = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; };
const isSat = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 6;
const isYomTov = (y, m, d) => holidaysOf(y, m, d).some((h) => YOMTOV.has(h.key));
const fastOf = (y, m, d) => holidaysOf(y, m, d).find((h) => FASTS.has(h.key));

// opt: { sh, ho, fa, par, rt, city: { sh, ho, fa } }. city: [lat, lon, elev, mins] + name
// מחזיר לפי סדר היום: { kind: 'par'|'in'|'out'|'rt'|'fs'|'fe', text, t, city }
export function dayMarks(y, m, d, opt) {
  const out = [];
  const holy = isSat(y, m, d) || isYomTov(y, m, d);
  const [ny, nm, nd] = next(y, m, d, 1);
  const nSat = isSat(ny, nm, nd), nYt = isYomTov(ny, nm, nd);
  const add = (kind, label, type, key) => { const c = opt.city[type]; out.push({ kind, text: label, t: zmanim(y, m, d, c.c)[key], city: c.n }); };

  if (opt.par && isSat(y, m, d)) { const p = parasha(y * 10000 + m * 100 + d); if (p) out.push({ kind: 'par', text: p, t: '', city: '' }); }

  // תחילת צום: עלות השחר, ובתשעה באב השקיעה של הערב הקודם
  const tf = fastOf(y, m, d), nf = fastOf(ny, nm, nd);
  if (opt.fa && tf && tf.key !== 'TB9') add('fs', 'תחילת ' + tf.name, 'fa', 'dawn');
  if (opt.fa && nf && nf.key === 'TB9') add('fs', 'תחילת הצום', 'fa', 'sunset');
  // יום כיפור: הצום מתחיל בשקיעה של הערב ונגמר בצאת הכוכבים
  const isYK = (a, b, c) => holidaysOf(a, b, c).some((h) => h.key === 'YK'), yk = isYK(y, m, d);
  if (opt.fa && isYK(ny, nm, nd)) add('fs', 'תחילת צום כיפור', 'fa', 'sunset');

  // כניסה: ערב שבת או חג. לפני שקיעה כשהיום חול או יום שישי; אחרי צאת הכוכבים כשהיום כבר קדוש
  if (nSat || nYt) {
    const type = nYt && opt.ho ? 'ho' : 'sh';
    const show = (nSat && opt.sh) || (nYt && opt.ho);
    const what = nYt ? 'חג' : 'שבת';
    if (show && (!holy || nSat)) add('in', 'כניסת ' + what, type, 'candles');
    else if (show) add('nr', 'הדלקת נרות (אחרי צאת הכוכבים)', type, 'night');
  }
  // יציאה: סוף שבת או חג שאין אחריו יום קדוש
  if (holy && !nSat && !nYt && !(yk && opt.fa)) { // ביום כיפור סוף הצום מחליף את צאת החג
    const yt = isYomTov(y, m, d), sat = isSat(y, m, d);
    const type = yt && opt.ho ? 'ho' : 'sh';
    if ((sat && opt.sh) || (yt && opt.ho)) { add('out', 'צאת ' + (yt ? 'החג' : 'השבת'), type, 'night'); if (opt.rt) add('rt', 'צאת לפי רבנו תם', type, 'rt'); }
  }
  if (opt.fa && tf && !isSat(y, m, d)) add('fe', 'סוף ' + tf.name, 'fa', tf.key === 'TB9' ? 'fastEnd9' : 'fastEnd');
  if (opt.fa && yk) add('fe', 'סוף צום כיפור', 'fa', 'night'); // כמו צאת שבת: 19:14 בירושלים ב-21.9.2026 לפי Hebcal ואתר ישיבה
  return out;
}
