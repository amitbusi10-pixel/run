// Bot that uses the workbook like a learner, by clicking buttons and typing, and checks every rule.
// Run on the open page (local preview): const r = await (await import('./test/flow.js?' + Date.now())).check();
// Progress saved on the device is put back at the end. Sync is switched off while it runs.

const tick = () => new Promise((r) => setTimeout(r, 0));
const $ = (s) => app.querySelector(s);
const $$ = (s) => [...app.querySelectorAll(s)];

export async function check() {
  const out = { steps: 0, fail: [] };
  const ok = (cond, msg) => { out.steps++; if (!cond) out.fail.push(msg); };
  const click = async (el, what) => { if (!el) { out.fail.push('לא נמצא כפתור: ' + what); return false; } el.click(); await tick(); return true; };
  const savedProg = JSON.stringify(prog), savedLS = localStorage.getItem(KEY), savedCfg = scfg;
  const said = [], realSpeak = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = (u) => said.push([u.text, u.lang]);
  scfg = null;

  // answer the open quiz: `wrong` = how many questions to answer wrong
  async function playQuiz(wrong) {
    const n = run.qs.length;
    for (let k = 0; k < n; k++) {
      const q = run.qs[k], pick = k < wrong ? q.opts.indexOf(q.w[0]) : q.opts.indexOf(q.c);
      if (!(await click($(`[data-pick="${pick}"]`), 'תשובה'))) return;
      if (run.mode === 'practice') {
        await click($('[data-next]'), 'בדוק');
        const fb = $('.fb');
        ok(fb && fb.textContent.startsWith(k < wrong ? 'לא נכון' : 'נכון'), `תרגול: משוב שגוי בשאלה ${k + 1}`);
        ok($$('[data-pick]').every((b) => b.disabled), 'תרגול: אפשר לשנות תשובה אחרי בדיקה');
      }
      await click($('[data-next]'), 'הבא');
    }
  }
  // fill a homework page by typing; `bad` = items to answer wrong
  async function fillHw(i, h, bad) {
    const u = UNITS[i], items = u.hw[h].i;
    for (let k = 0; k < items.length; k++) {
      const it = items[k], wrongHere = bad.includes(k);
      if (it.k === 'm') {
        const st = hwState(u, h), j = st.o[k].indexOf(wrongHere ? it.w[0] : it.c);
        await click($(`[data-hm="${k}:${j}"]`), 'בחירה בשיעורי בית');
      } else {
        const el = $(`[data-i="${k}"]`);
        if (!el) { out.fail.push(`יחידה ${i + 1} שיעורי בית ${h + 1}.${k + 1}: אין שדה כתיבה`); continue; }
        el.value = wrongHere ? 'zzz' : (it.k === 'w' ? it.m : it.a[0]);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }

  try {
    // fresh start
    prog = {}; saveLocal(); home(); await tick();
    ok($('[data-unit="0"]') && !$('[data-unit="1"]'), 'בהתחלה רק יחידה 1 פתוחה');
    ok($$('.toc button')[1].disabled, 'יחידה 2 צריכה להיות נעולה');

    for (let i = 0; i < UNITS.length; i++) {
      const u = UNITS[i], U = 'יחידה ' + (i + 1) + ': ';
      home(); await tick();
      if (!(await click($(`[data-unit="${i}"]`), U + 'פתיחה מתוכן העניינים'))) break;
      ok(view.tab === 'lesson' && view.n === 0, U + 'לא נפתחה בעמוד ההסבר הראשון');
      // keyboard paging
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await tick();
      ok(view.n === 1, U + 'חץ שמאלה לא עבר לעמוד הבא');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await tick();
      ok(view.n === 0, U + 'חץ ימינה לא חזר לעמוד הקודם');
      for (let p = 0; p < u.lessons.length; p++) await click($('[data-pg="1"]'), U + 'הבא בהסבר');
      ok(view.tab === 'vocab' && P(u.id).read === 1, U + 'סוף ההסבר לא עבר לאוצר המילים');
      ok($$('.vitem').length === 20, U + 'לא מוצגות 20 מילים');
      said.length = 0; await click($('.vitem .spk'), U + 'רמקול');
      ok(said.length === 1 && said[0][0] === u.vocab[0][0] && said[0][1] === 'en-US', U + 'ההקראה לא משמיעה את המילה באנגלית');

      // final test is locked before 90 in the word test
      await click($('.tabs [data-tab="test"]'), U + 'לשונית מבחן');
      ok(!$('[data-start]') && /נעול/.test($('.note') ? $('.note').textContent : ''), U + 'המבחן לא נעול לפני בחינת המילים');

      // word test: 3 wrong = 85 fails, 2 wrong = 90 passes
      await click($('.tabs [data-tab="vq"]'), U + 'לשונית בחינת מילים');
      await click($('[data-start="vq"]'), U + 'התחל בחינת מילים');
      ok(run.qs.every((q) => new Set(q.opts).size === 4), U + 'בבחינת המילים יש אפשרויות כפולות');
      await playQuiz(3);
      ok(P(u.id).vq === 85 && $('.score.no'), U + '85 בבחינת המילים לא נכשל כמו שצריך');
      await click($('.tabs [data-tab="test"]'), U + 'לשונית מבחן');
      ok(!$('[data-start]'), U + 'המבחן נפתח עם 85');
      await click($('.tabs [data-tab="vq"]'), U + 'לשונית בחינת מילים');
      await click($('[data-start="vq"]'), U + 'התחל שוב');
      await playQuiz(2);
      ok(P(u.id).vq === 90 && $('.score.ok') && $('[data-tab="practice"].btn'), U + '90 בבחינת המילים לא עבר');

      // practice with instant feedback
      await click($('[data-tab="practice"].btn'), U + 'לתרגול');
      await click($('[data-start="practice"]'), U + 'התחל תרגול');
      await playQuiz(1);
      ok(P(u.id).pr === 1 && $$('.rev').length === 1, U + 'סיום התרגול לא נשמר או לא מציג את הטעות');

      // homework: every page right; one page also wrong -> fix only mistakes -> right; reset page
      for (let h = 0; h < u.hw.length; h++) {
        openTab(i, 'hw', { hp: h }); await tick();
        await fillHw(i, h, h === 0 ? [0, 1] : []);
        await click($('[data-hcheck]'), U + 'בדוק את העמוד');
        const st = P(u.id).hw[h], graded = u.hw[h].i.filter((x) => x.k !== 'w').length;
        if (h === 0) {
          ok(st.c === 1 && st.t === graded && st.s === graded - 2 && $$('.no-in, .mopt.wrong').length >= 1, U + 'שיעורי בית: שתי טעויות לא זוהו');
          await click($('[data-hfix]'), U + 'תקן רק את הטעויות');
          ok(st.c === 0 && !st.v[0] && !st.v[1] && (st.v[2] || u.hw[h].i[2].k === 'm'), U + '"תקן רק את הטעויות" לא מחק רק את הטעויות');
          await fillHw(i, h, []);
          await click($('[data-hcheck]'), U + 'בדוק שוב');
        }
        ok(P(u.id).hw[h].s === graded, U + `שיעורי בית עמוד ${h + 1}: תשובות נכונות לא קיבלו ציון מלא (${P(u.id).hw[h].s}/${graded})`);
      }
      ok(hwDone(u), U + 'שיעורי הבית לא מסומנים כגמורים');
      // reset one page, then put it back
      openTab(i, 'hw', { hp: 0 }); await tick();
      await click($('[data-hreset]'), U + 'התחל את העמוד מחדש');
      ok(!P(u.id).hw[0] || !P(u.id).hw[0].c, U + '"התחל את העמוד מחדש" לא איפס');
      await fillHw(i, 0, []); await click($('[data-hcheck]'), U + 'בדוק');
      // Enter moves to the next box
      openTab(i, 'hw', { hp: 1 }); await tick();
      const boxes = $$('input[data-i],textarea[data-i]');
      if (boxes.length > 1 && boxes[0].tagName === 'INPUT') {
        const p0 = P(u.id).hw[1]; delete P(u.id).hw[1]; openTab(i, 'hw', { hp: 1 }); await tick();
        const b = $$('input[data-i],textarea[data-i]'); b[0].focus();
        b[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick();
        ok(document.activeElement === b[1], U + 'Enter לא עובר לשדה הבא');
        P(u.id).hw[1] = p0;
      }

      // final test: 1 wrong fails and keeps the next unit locked; all right = 100 opens it
      openTab(i, 'test'); await tick();
      await click($('[data-start="test"]'), U + 'התחל מבחן');
      ok(run.qs.length === 15, U + 'במבחן אין 15 שאלות');
      await playQuiz(1);
      ok(P(u.id).t === 93 && $('.score.no'), U + '93 במבחן לא נכשל');
      if (i + 1 < UNITS.length) ok(!unlocked(i + 1), U + '93 במבחן פתח את היחידה הבאה');
      await click($('[data-again]'), U + 'נסה שוב');
      await playQuiz(0);
      ok(P(u.id).t === 100 && $('.score.ok'), U + '100 במבחן לא עבר');
      ok($$('.tabs .tick').length === 6, U + 'לא כל 6 הלשוניות מסומנות ב-✓');
      if (i + 1 < UNITS.length) {
        ok(unlocked(i + 1) && $(`[data-unit="${i + 1}"]`), U + 'אחרי 100 אין כפתור ליחידה הבאה');
      } else ok(!$('[data-unit]'), 'ביחידה האחרונה מופיע כפתור ליחידה שלא קיימת');
    }

    // progress survives a reload
    const stored = JSON.parse(localStorage.getItem(KEY));
    ok(JSON.stringify(stored) === JSON.stringify(prog), 'ההתקדמות לא נשמרה במכשיר');
    home(); await tick();
    ok(new RegExp(`הושלמו ${UNITS.length} מתוך ${UNITS.length}`).test(app.textContent), 'בתוכן העניינים לא כתוב שכל היחידות הושלמו');
    // reset needs two clicks
    await click($('[data-reset]'), 'איפוס ראשון');
    ok(UNITS.every((u) => P(u.id).t === 100), 'לחיצה אחת על איפוס כבר מחקה');
    await click($('[data-reset]'), 'איפוס שני');
    ok(!unlocked(1) && Object.keys(prog).every((k) => k === '_r' || !prog[k].t), 'האיפוס לא מחק את ההתקדמות');
    // home button and tab navigation
    await click($(`[data-unit="0"]`), 'פתיחת יחידה 1');
    await click($('[data-home]'), 'כפתור תוכן עניינים');
    ok(view.name === 'home', 'כפתור תוכן עניינים לא חוזר למסך הראשי');
  } catch (e) {
    out.fail.push('שגיאה: ' + e.message);
  } finally {
    prog = JSON.parse(savedProg);
    if (savedLS === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, savedLS);
    scfg = savedCfg; speechSynthesis.speak = realSpeak;
    home();
  }
  out.ok = !out.fail.length;
  return out;
}
