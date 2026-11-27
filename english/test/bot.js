// Bot that checks the whole English workbook in a real browser.
// Run on the open page (local preview): const r = await (await import('./test/bot.js?' + Date.now())).check();
// It visits every screen of every unit and checks:
//  1. direction: no English text is left bare inside right-to-left text (it must sit in its own left-to-right part)
//  2. the direction fix never changes the text itself
//  3. content: 4+ lesson pages, 20 words, 20 questions with 4 different options, 3+ homework pages,
//     every written homework answer is accepted by the checker
//  4. no errors while drawing any screen
// Progress saved on the device is put back at the end.

const HEB = /[֐-׿]/, LAT = /[A-Za-z]/;
const tick = () => new Promise((r) => setTimeout(r, 0));

function ctxOf(node) {
  // nearest element that sets the direction for this text: a block, or anything with its own dir / isolation
  for (let el = node.parentElement; el; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (el.hasAttribute('dir') || cs.display !== 'inline' || /isolate|plaintext/.test(cs.unicodeBidi)) return el;
  }
  return document.documentElement;
}

function layout(view, out) {
  // nothing may stick out of the screen sideways (a table inside its own scroll box is allowed, but listed)
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) out.wide.push(view + ': הדף רחב מהמסך');
  for (const el of app.querySelectorAll('*')) {
    let sc = null;
    for (let p = el.parentElement; p && p !== app; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) { sc = p; break; }
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    if (sc) { if (sc.scrollWidth > sc.clientWidth + 1) { const k = view.replace(/ (שאלה|הסבר) .*/, '') + ': טבלה רחבה'; if (!out.scroll.includes(k)) out.scroll.push(k); } continue; }
    if (r.right > W + 1 || r.left < -1) { out.wide.push(view + ': ' + el.tagName.toLowerCase() + '.' + el.className + ' "' + el.textContent.trim().slice(0, 40) + '"'); break; }
  }
}

function scan(view, out) {
  layout(view, out);
  const w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode()); ) {
    if (!n.data.trim()) continue;
    const c = ctxOf(n), dir = getComputedStyle(c).direction;
    if (dir === 'rtl' && LAT.test(n.data)) out.fail.push({ view, text: n.data.trim().slice(0, 80), in: c.textContent.trim().slice(0, 120) });
    if (dir === 'ltr' && HEB.test(n.data)) {
      const key = c.textContent.trim().slice(0, 120);
      // Hebrew in left-to-right text is fine only as a hint in brackets, e.g. "She was at home. (שלילה)"
      if (HEB.test(c.textContent.replace(/\([^)]*\)/g, '')) && !out.fail.some((f) => f.in === key)) out.fail.push({ view, text: 'עברית בשורה משמאל לימין', in: key });
      if (!out.ltrHeb.includes(key)) out.ltrHeb.push(key);
    }
  }
}

export async function check() {
  const out = { views: 0, fail: [], textChanged: [], content: [], errors: [], ltrHeb: [], wide: [], scroll: [] };
  const savedProg = JSON.stringify(prog), savedLS = localStorage.getItem(KEY), savedCfg = scfg;
  scfg = null; // never sync while the bot runs
  const visit = async (name, draw) => {
    try {
      draw();
      const before = app.textContent;
      await tick();
      if (app.textContent !== before) out.textChanged.push(name);
      scan(name, out);
      out.views++;
    } catch (e) { out.errors.push(name + ': ' + e.message); }
  };
  try {
    // content checks
    UNITS.forEach((u, i) => {
      const n = 'יחידה ' + (i + 1);
      if (u.lessons.length < 4) out.content.push(n + ': פחות מ-4 עמודי הסבר');
      if (u.vocab.length !== 20) out.content.push(n + ': ' + u.vocab.length + ' מילים');
      ['אנגלית', 'עברית'].forEach((L, x) => { const v = u.vocab.map((w) => w[x].trim()); if (new Set(v).size !== v.length) out.content.push(n + ': מילה כפולה באוצר המילים (' + L + ')'); });
      if (u.bank.length !== 20) out.content.push(n + ': ' + u.bank.length + ' שאלות');
      u.bank.forEach((q, k) => { const all = [q.c, ...q.w]; if (new Set(all).size !== 4 || all.some((x) => !x) || !q.e) out.content.push(n + ': שאלה ' + (k + 1) + ' לא תקינה'); });
      if (!u.hw || u.hw.length < 3) out.content.push(n + ': פחות מ-3 עמודי שיעורי בית');
      (u.hw || []).forEach((pg, k) => pg.i.forEach((it, j) => {
        if (it.k === 'f' && !it.a.every((a) => isOk(it, a))) out.content.push(n + ': שיעורי בית ' + (k + 1) + '.' + (j + 1) + ' התשובה הנכונה לא מתקבלת');
        if (it.k === 'm' && (new Set([it.c, ...it.w]).size !== it.w.length + 1)) out.content.push(n + ': שיעורי בית ' + (k + 1) + '.' + (j + 1) + ' אפשרויות כפולות');
      }));
    });

    // open everything
    prog = {};
    UNITS.forEach((u) => { prog[u.id] = { vq: 100, t: 100, pr: 1, read: 1, voc: 1, hw: {} }; });
    await visit('תוכן עניינים', home);
    await visit('חיבור סנכרון', () => syncSetup('בדיקה'));
    for (let i = 0; i < UNITS.length; i++) {
      const u = UNITS[i], n = 'יחידה ' + (i + 1);
      for (let p = 0; p < u.lessons.length; p++) await visit(n + ' הסבר ' + (p + 1), () => { openTab(i, 'lesson'); view.n = p; lesson(i); });
      await visit(n + ' אוצר מילים', () => openTab(i, 'vocab'));
      for (const t of ['vq', 'practice', 'test']) await visit(n + ' פתיחה ' + t, () => openTab(i, t));
      for (const mode of ['vq', 'practice']) {
        startRun(i, mode);
        for (let k = 0; k < run.qs.length; k++) {
          const q = run.qs[k];
          await visit(n + ' ' + mode + ' שאלה ' + (k + 1), () => { run.n = k; run.ans[k] = q.w[0]; run.fb = true; quiz(); });
          await visit(n + ' ' + mode + ' שאלה ' + (k + 1) + ' נכון', () => { run.n = k; run.ans[k] = q.c; run.fb = true; quiz(); });
          run.ans[k] = q.w[0];
        }
        await visit(n + ' ' + mode + ' סיום', () => finish());
      }
      for (let h = 0; h < u.hw.length; h++) {
        await visit(n + ' שיעורי בית ' + (h + 1), () => { delete P(u.id).hw[h]; openTab(i, 'hw', { hp: h }); });
        await visit(n + ' שיעורי בית ' + (h + 1) + ' בדוק', () => {
          const st = hwState(u, h);
          u.hw[h].i.forEach((it, k) => { st.v[k] = it.k === 'm' ? it.w[0] : 'x'; });
          st.c = 1; st.s = 0; st.t = u.hw[h].i.length; openTab(i, 'hw', { hp: h });
        });
      }
    }
    prog = { u1: { vq: 50, t: 0, pr: 0, hw: {} } };
    await visit('מבחן נעול', () => openTab(0, 'test'));
  } finally {
    prog = JSON.parse(savedProg);
    if (savedLS === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, savedLS);
    scfg = savedCfg;
    home();
  }
  out.ok = !out.fail.length && !out.textChanged.length && !out.content.length && !out.errors.length && !out.wide.length;
  return out;
}
