// מנגנון עדכון אוטומטי: בכל פתיחה בודק באתר אם יש גרסה חדשה, מוריד אותה, שומר בטלפון ומפעיל.
// אם גרסה חדשה לא עלתה כמו שצריך, בפתיחה הבאה חוזרים לגרסה שמותקנת באפליקציה.
(function () {
  var SITE = 'https://amitbusi10-pixel.github.io/run/calendar/';
  var base = function () { return localStorage.getItem('otaBase') || SITE + (localStorage.getItem('otaBeta') ? 'beta/' : ''); };
  var JS = ['main.js', 'bridge.js', 'holidays.js', 'zmanim.js', 'parasha.js', 'places.js', 'ics.js', 'version.js'], ALL = JS.concat(['style.css']), KEY = 'ota';
  var here = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  var read = function () { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } };
  var write = function (o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } };
  var boot = function (fromOta) { import(here + 'main.js').catch(function (e) { console.error('main.js', e); if (fromOta) { var o = read(); o.bad = o.n; o.files = null; o.pending = false; write(o); location.reload(); } }); }; // import() מכבד את מפת הייבוא, שונה מתג script
  window.__otaOk = function () { var o = read(); if (o.pending) { o.pending = false; o.ok = true; write(o); } };

  fetch('version.js').then(function (r) { return r.text(); }).then(function (t) { return +(/'1\.(\d+)'/.exec(t) || [0, 0])[1]; }).catch(function () { return 0; }).then(function (bundledN) {
    var o = read(), use = null;
    if (o.files && o.pending && !o.ok) { o.bad = o.n; o.files = null; o.pending = false; write(o); }      // הגרסה החדשה לא עלתה: חוזרים לגרסה המותקנת
    else if (o.files && o.n > bundledN) use = o;
    else if (o.files) { o.files = null; write(o); }                                                      // הותקנה גרסה חדשה יותר מהקובץ
    if (use) {
      use.pending = !use.ok; write(use);
      var map = {};
      JS.forEach(function (f) {
        var src = use.files[f].replace(/(['"])\.\/(\w+\.js)\1/g, function (m, q, n) { return q + here + n + q; });
        map[here + f] = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      });
      var im = document.createElement('script'); im.type = 'importmap'; im.textContent = JSON.stringify({ imports: map }); document.head.appendChild(im);
      var st = document.createElement('style'); st.textContent = use.files['style.css']; document.head.appendChild(st);
      var lk = document.querySelector('link[href="style.css"]'); if (lk) lk.disabled = true;
    }
    boot(!!use);
    // בדיקת עדכון: בכל פתיחה, בחזרה לאפליקציה, ומהכפתור בהגדרות
    window.__checkUpdate = function () {
      var B = base();
      return fetch(B + 'ota.json?' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (m) {
        var cur = Math.max(bundledN, use ? use.n : 0), o2 = read();
        if (!m || !(m.n > cur) || m.n === o2.bad) return 'none';
        return Promise.all(ALL.map(function (f) { return fetch(B + f + '?' + m.n, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.text(); }); })).then(function (texts) {
          var files = {}; ALL.forEach(function (f, i) { files[f] = texts[i]; });
          if (!write({ n: m.n, files: files, pending: false, ok: false, bad: o2.bad })) return 'error';
          location.reload(); return 'updating';
        });
      }).catch(function () { return 'error'; });
    };
    window.__checkUpdate(); // בגרסאות חדשות main.js מפנה את זה לערוץ החירום, והעדכון הרגיל בלחיצה
  });
})();
