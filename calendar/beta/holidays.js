// חגים ישראליים, ראשי חודשים ותאריך עברי. מחושב מתוך לוח השנה העברי של המכשיר (Intl), בלי ספריות ובלי אינטרנט.
// כללי ישראל: יום טוב אחד, שמיני עצרת הוא גם שמחת תורה. נבדק מול Hebcal (scripts/check-holidays.mjs).

const fmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const cache = new Map();

// d = תאריך לועזי כ-UTC חצות (y, m, d)
export function hebDate(y, m, d) {
  const k = y * 10000 + m * 100 + d;
  let r = cache.get(k);
  if (r) return r;
  const p = {};
  fmt.formatToParts(new Date(Date.UTC(y, m - 1, d))).forEach((x) => (p[x.type] = x.value));
  r = { day: +p.day, month: p.month, year: +p.relatedYear || +p.year };
  cache.set(k, r);
  return r;
}

const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = ראשון ... 6 = שבת
const addDays = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; };

export const HE_MONTH = {
  Tishri: 'תשרי', Heshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shevat: 'שבט', 'Adar I': 'אדר א׳', Adar: 'אדר',
  'Adar II': 'אדר ב׳', Nisan: 'ניסן', Iyar: 'אייר', Sivan: 'סיוון', Tamuz: 'תמוז', Av: 'אב', Elul: 'אלול',
};

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
export function gematria(n) {
  if (n === 15) return 'ט״ו';
  if (n === 16) return 'ט״ז';
  const s = ['', 'י', 'כ', 'ל'][Math.floor(n / 10)] + ONES[n % 10];
  return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
}

// סוגים: hol חג, erev ערב חג, chm חול המועד, rc ראש חודש, fast צום, mod יום מיוחד (זיכרון, עצמאות)
// מחזיר רשימה של { key, name, short, type } לתאריך לועזי אחד.
export function holidaysOf(y, m, d) {
  const h = hebDate(y, m, d);
  const out = [];
  const add = (key, name, short, type) => out.push({ key, name, short: short || name, type });
  const w = dow(y, m, d);
  const M = h.month, D = h.day;

  // ראש חודש: יום 30 (הראשון מבין השניים) ויום 1 של חודש חדש (חוץ מתשרי = ראש השנה)
  if (D === 30) { const n = hebDate(...addDays(y, m, d, 1)); add('RC', 'ראש חודש ' + HE_MONTH[n.month] + ' · יום א׳ מתוך 2', 'ר״ח ' + HE_MONTH[n.month], 'rc'); }
  else if (D === 1 && M !== 'Tishri') { const two = hebDate(...addDays(y, m, d, -1)).day === 30; add('RC', 'ראש חודש ' + HE_MONTH[M] + (two ? ' · יום ב׳ מתוך 2' : ''), 'ר״ח ' + HE_MONTH[M], 'rc'); }

  // תשרי
  if (M === 'Tishri') {
    if (D === 1) add('RH1', 'ראש השנה', 'ראש השנה', 'hol');
    if (D === 2) add('RH2', 'ראש השנה ב׳', 'ר״ה ב׳', 'hol');
    if (D === 3 && w !== 6) add('TG', 'צום גדליה', 'צום גדליה', 'fast');
    if (D === 4 && w === 0) add('TG', 'צום גדליה', 'צום גדליה', 'fast');
    if (D === 9) add('EYK', 'ערב יום כיפור', 'ערב יוה״כ', 'erev');
    if (D === 10) add('YK', 'יום כיפור', 'יום כיפור', 'hol');
    if (D === 14) add('ESU', 'ערב סוכות', 'ערב סוכות', 'erev');
    if (D === 15) add('SU1', 'סוכות', 'סוכות', 'hol');
    if (D >= 16 && D <= 20) add('SUCM', 'חול המועד סוכות', 'חוה״מ סוכות', 'chm');
    if (D === 21) add('HR', 'הושענא רבה', 'הושענא רבה', 'chm');
    if (D === 22) add('SA', 'שמיני עצרת ושמחת תורה', 'שמחת תורה', 'hol');
  }
  if (M === 'Elul' && D === 29) add('ERH', 'ערב ראש השנה', 'ערב ר״ה', 'erev');
  // חנוכה: 25 כסלו, 8 ימים
  if (M === 'Kislev' && D === 24) add('ECH', 'ערב חנוכה: הערב מדליקים נר ראשון', 'ערב חנוכה', 'erev');
  let hn = 0;
  if (M === 'Kislev' && D >= 25) hn = D - 24;
  if (M === 'Tevet' && D <= 3) {
    const k = hebDate(...addDays(y, m, d, -D)); // היום האחרון של כסלו
    const kd = k.day; // 29 או 30
    const n = kd + D - 24; if (n <= 8) hn = n;
  }
  if (hn >= 1 && hn <= 8) add('CH' + hn, hn < 8 ? 'חנוכה: הערב מדליקים נר ' + ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני'][hn] : 'חנוכה: יום שמיני, בלי הדלקה', 'חנוכה', 'hol'); // לפי הלוחות היהודיים (Hebcal): התאריך שבו מדליקים בערב, נר ראשון בערב כ״ד כסלו
  if (M === 'Tevet' && D === 10) add('T10', 'עשרה בטבת', 'צום י׳ בטבת', 'fast');
  if (M === 'Shevat' && D === 15) add('TB', 'ט״ו בשבט', 'ט״ו בשבט', 'hol');

  // אדר (בשנה מעוברת: אדר ב׳)
  const purimMonth = M === 'Adar' || M === 'Adar II';
  if (purimMonth) {
    if (D === 13) { if (w !== 6) add('TE', 'תענית אסתר', 'תענית אסתר', 'fast'); }
    if (D === 11 && w === 4) add('TE', 'תענית אסתר', 'תענית אסתר', 'fast');
    if (D === 14) add('PU', 'פורים', 'פורים', 'hol');
    if (D === 15) add('SP', 'שושן פורים', 'שושן פורים', 'hol');
  }
  if (M === 'Adar I' && D === 14) add('PK', 'פורים קטן', 'פורים קטן', 'mod');

  // ניסן
  if (M === 'Nisan') {
    if (D === 14) add('EP', 'ערב פסח', 'ערב פסח', 'erev');
    if (D === 15) add('P1', 'פסח', 'פסח', 'hol');
    if (D >= 16 && D <= 20) add('PCM', 'חול המועד פסח', 'חוה״מ פסח', 'chm');
    if (D === 21) add('P7', 'שביעי של פסח', 'שביעי של פסח', 'hol');
    // יום השואה: 27 בניסן; אם יום ו׳ → יום ה׳ (26); אם יום א׳ → יום ב׳ (28)
    const wd = (dd) => dow(...addDays(y, m, d, dd - D));
    const target = wd(27) === 5 ? 26 : wd(27) === 0 ? 28 : 27;
    if (D === target) add('YS', 'יום השואה והגבורה', 'יום השואה', 'mem');
  }
  // אייר
  if (M === 'Iyar') {
    const wd = (dd) => dow(...addDays(y, m, d, dd - D));
    // יום העצמאות: 5 באייר. אם יום ו׳ → יום ה׳ (4); אם שבת → יום ה׳ (3); אם יום ב׳ → יום ג׳ (6)
    const w5 = wd(5);
    const atz = w5 === 5 ? 4 : w5 === 6 ? 3 : w5 === 1 ? 6 : 5;
    if (D === atz - 1) add('YZ', 'יום הזיכרון לחללי מערכות ישראל', 'יום הזיכרון', 'mem');
    if (D === atz) add('YA', 'יום העצמאות', 'יום העצמאות', 'ind');
    if (D === 18) add('LB', 'ל״ג בעומר', 'ל״ג בעומר', 'hol');
    if (D === 28) add('YY', 'יום ירושלים', 'יום ירושלים', 'mod');
  }
  // סיוון
  if (M === 'Sivan') {
    if (D === 5) add('ESH', 'ערב שבועות', 'ערב שבועות', 'erev');
    if (D === 6) add('SH', 'שבועות', 'שבועות', 'hol');
  }
  if (M === 'Tamuz') {
    if (D === 17 && w !== 6) add('T17', 'שבעה עשר בתמוז', 'צום י״ז בתמוז', 'fast');
    if (D === 18 && w === 0) add('T17', 'שבעה עשר בתמוז', 'צום י״ז בתמוז', 'fast');
  }
  if (M === 'Av') {
    if (D === 9 && w !== 6) add('TB9', 'תשעה באב', 'תשעה באב', 'fast');
    if (D === 10 && w === 0) add('TB9', 'תשעה באב', 'תשעה באב', 'fast');
    if (D === 15) add('TBA', 'ט״ו באב', 'ט״ו באב', 'hol');
  }
  // חגים שנמשכים כמה ימים מצוירים כפס רציף
  for (const x of out) {
    if (/^CH\d$/.test(x.key)) { x.grp = 'CH'; x.grpName = 'חנוכה'; }
    else if (['SU1', 'SUCM', 'HR'].includes(x.key)) { x.grp = 'SUK'; x.grpName = 'סוכות'; }
    else if (['P1', 'PCM', 'P7'].includes(x.key)) { x.grp = 'PES'; x.grpName = 'פסח'; }
    else if (['RH1', 'RH2'].includes(x.key)) { x.grp = 'RH'; x.grpName = 'ראש השנה'; }
  }
  return out;
}

export const TYPE_COLOR = { hol: '#e0852e', erev: '#c9954a', chm: '#e0852e', rc: '#7d8a85', fast: '#8a6d3b', mod: '#3b6ea5', mem: '#7a6fa8', ind: '#2f7dc4' };
