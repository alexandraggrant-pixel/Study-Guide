/* ============================================================
   Security+ guide engine — renders the hub and every lesson page
   from JSON in secplus/data/. A new lesson = a new data file plus
   a copy of lesson01.html with data-lesson changed.
   Progress lives in localStorage under one key; every access is
   wrapped in try/catch so private browsing never breaks the page.
   ============================================================ */
(function () {
  'use strict';

  var KEY = 'secplus.v1';
  var SLIP_DROP = 0.15;   // drop from best that counts as "slipped"
  var SLIP_MIN = 3;       // need at least this many checked concepts in a domain

  // ---------- storage ----------
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    s.c = s.c || {}; s.s = s.s || {}; s.best = s.best || {};
    return s;
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage off: keep going */ }
    // sync.js (if loaded and signed in) copies the change to the cloud
    try { document.dispatchEvent(new CustomEvent('secplus:saved')); } catch (e) { /* old browser */ }
  }

  // ---------- helpers ----------
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function col(g) { return 'var(--' + (g || 'g7') + ')'; }

  // ---------- domain scoring + knowledge displacement ----------
  function domainScores(s) {
    var out = {};
    Object.keys(s.c).forEach(function (k) {
      var r = s.c[k]; if (!r || !r.d) return;
      var d = out[r.d] || (out[r.d] = { n: 0, ok: 0 });
      d.n++; if (r.ok) d.ok++;
    });
    Object.keys(out).forEach(function (d) { out[d].score = out[d].ok / out[d].n; });
    return out;
  }
  // Raise each domain's best-ever score; return domains that dropped from it.
  function refreshBest(s) {
    var sc = domainScores(s), slipped = [];
    Object.keys(sc).forEach(function (d) {
      var x = sc[d];
      if (x.n < SLIP_MIN) return;
      var best = s.best[d] || 0;
      if (x.score > best) s.best[d] = x.score;
      else if (best - x.score >= SLIP_DROP) slipped.push(Number(d));
    });
    return { scores: sc, slipped: slipped };
  }

  // ============================================================
  // HUB
  // ============================================================
  function renderHub(root) {
    getJSON('data/course.json').then(function (course) {
      var active = course.lessons.filter(function (l) { return l.data; });
      return Promise.all(active.map(function (l) {
        return getJSON(l.data).then(function (d) { l._sessions = d.sessions.length; l._id = d.id; }).catch(function () {});
      })).then(function () { return course; });
    }).then(function (course) {
      var s = load();
      var res = refreshBest(s); save(s);
      var domById = {};
      course.domains.forEach(function (d) { domById[d.n] = d; });
      var maxW = Math.max.apply(null, course.domains.map(function (d) { return d.weight; }));

      // domain panel
      var rows = course.domains.map(function (d) {
        var sc = res.scores[d.n];
        var pct = sc ? Math.round(sc.score * 100) : 0;
        var status = sc ? (sc.n + ' concept' + (sc.n === 1 ? '' : 's') + ' checked') : 'Not started yet';
        var lessons = course.lessons.filter(function (l) { return l.domain === d.n; }).map(function (l) { return 'L' + l.n; }).join(', ');
        return '<div class="domain-row" style="--c:var(--d' + d.n + ')">' +
          '<div class="label"><span class="name">' + esc(d.name) + '</span><span class="meta">Lessons ' + esc(lessons) + ' · ' + esc(status) + '</span></div>' +
          '<div class="bar-pair">' +
            '<span class="bar-label">Exam size</span>' +
            '<div class="bar weight" role="img" aria-label="Share of exam: ' + esc(d.size) + ' (' + d.weight + ' percent)" title="' + d.weight + '% of the exam"><span style="width:' + Math.round(d.weight / maxW * 100) + '%"></span></div>' +
            '<span class="bar-label">Your score</span>' +
            '<div class="bar" role="img" aria-label="Your score: ' + (sc ? pct + ' percent of checked concepts right' : 'not started') + '"><span style="width:' + pct + '%"></span></div>' +
          '</div>' +
          '<span class="bar-label">' + esc(d.size) + '</span>' +
        '</div>';
      }).join('');
      $('#domains', root).innerHTML = rows;

      // knowledge-displacement flags
      var slipBox = $('#slip', root);
      if (res.slipped.length) {
        slipBox.hidden = false;
        slipBox.innerHTML = res.slipped.map(function (d) {
          var dom = domById[d];
          var ls = course.lessons.filter(function (l) { return l.domain === d && l.data; });
          var links = ls.map(function (l) { return '<a href="' + esc(l.file) + '#review">Lesson ' + l.n + ' flip review</a>'; }).join(' · ');
          return '<p><strong>' + esc(dom.name) + ' slipped</strong> compared with your best. Mix in a quick review. No need to stop what you are working on.</p>' +
            (links ? '<p>' + links + '</p>' : '');
        }).join('');
      } else { slipBox.hidden = true; }

      // lesson cards
      $('#lessons', root).innerHTML = course.lessons.map(function (l) {
        var dTag = l.domain === 'all'
          ? '<span class="tag" style="--c:var(--ink-soft)">All domains</span>'
          : '<span class="tag" style="--c:var(--d' + l.domain + ')">' + esc(domById[l.domain].short) + '</span>';
        var head = '<span class="num">Lesson ' + l.n + ' · Week ' + l.n + '</span><h2>' + esc(l.title) + '</h2>' + dTag;
        if (!l.data) {
          return '<div class="card lesson-card soon" style="--accent:var(--border)" aria-disabled="true">' + head +
            '<span class="soon-pill">Coming soon</span></div>';
        }
        var dots = '';
        if (l._sessions) {
          for (var i = 0; i < l._sessions; i++) {
            var st = s.s[l._id + ':' + i];
            var cls = st && st.checked ? 'done' : (st && st.seen && st.seen.length ? 'half' : '');
            dots += '<i class="' + cls + '"></i>';
          }
          var nDone = 0;
          for (var k = 0; k < l._sessions; k++) { var x = s.s[l._id + ':' + k]; if (x && x.checked) nDone++; }
          dots = '<div class="dots" role="img" aria-label="' + nDone + ' of ' + l._sessions + ' sessions checked">' + dots + '</div>';
        }
        return '<div class="card lesson-card" style="--accent:var(--c-sec)">' + head + dots +
          '<a class="open-btn" href="' + esc(l.file) + '">Open lesson <span aria-hidden="true">→</span></a></div>';
      }).join('');
    }).catch(function (e) {
      $('#lessons', root).innerHTML = '<p>Could not load the lesson list (' + esc(e.message) + '). If you opened this file straight from your computer, use the live site instead.</p>';
    });
  }

  // ============================================================
  // DIAGRAMS (all data-driven)
  // ============================================================
  function isHl(item, hl) {
    if (hl == null || item.k == null) return false;
    return Array.isArray(hl) ? hl.indexOf(item.k) !== -1 : hl === item.k;
  }
  function chip(item, hl, base) {
    var c = item.g ? col(item.g) : base;
    var on = isHl(item, hl);
    var dim = hl != null && !on && item.k != null;
    return '<div class="chip' + (on ? ' hl' : '') + (dim ? ' dim' : '') + '" style="--c:' + c + '">' +
      (item.icon ? '<span class="ci" aria-hidden="true">' + esc(item.icon) + '</span>' : '') +
      '<span>' + (on ? '<span class="sr-only">This card: </span>' : '') + esc(item.label) + '</span>' +
      (item.sub ? '<span class="cs">' + esc(item.sub) + '</span>' : '') + '</div>';
  }
  function renderDiagram(v, lesson, base) {
    if (v.ref) {
      var ref = lesson.diagrams && lesson.diagrams[v.ref];
      if (!ref) return '';
      v = Object.assign({}, ref, v); delete v.ref;
    }
    var hl = v.hl, html = '';
    if (v.type === 'row' || v.type === 'flow') {
      var parts = v.items.map(function (it) { return chip(it, hl, base); });
      html = '<div class="dg' + (v.vertical ? ' vertical' : '') + '">' +
        parts.join(v.type === 'flow' ? '<span class="arrow" aria-hidden="true">' + (v.vertical ? '↓' : '→') + '</span>' : '') + '</div>';
    } else if (v.type === 'timeline') {
      html = '<div class="timeline">' + v.cols.map(function (c) {
        return '<div class="col" style="--c:' + base + '"><span class="col-h">' + esc(c.h) + '</span>' +
          c.items.map(function (it) { return chip(it, hl, base); }).join('') + '</div>';
      }).join('') + (v.span ? '<div class="span dg">' + chip(v.span, hl, base) + '</div>' : '') + '</div>';
    } else if (v.type === 'nest') {
      var inner = '';
      for (var i = v.items.length - 1; i >= 0; i--) {
        var it = v.items[i];
        inner = '<div class="nest' + (isHl(it, hl) ? ' hl' : '') + '" style="--c:' + (it.g ? col(it.g) : base) + '">' +
          '<span class="nl">' + (it.icon ? '<span aria-hidden="true">' + esc(it.icon) + '</span> ' : '') + esc(it.label) +
          (it.sub ? ' <span class="cs" style="font-weight:400;color:var(--ink-soft)">· ' + esc(it.sub) + '</span>' : '') + '</span>' + inner + '</div>';
      }
      html = inner;
    } else if (v.type === 'holders') {
      html = '<div class="holders">' + v.items.map(function (h) {
        return '<div class="holder" style="--c:' + (h.g ? col(h.g) : base) + '"><span class="who">' + esc(h.who) + '</span><ul>' +
          h.has.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      }).join('') + '</div>';
    }
    if (v.cap) html += '<p class="dg-cap">' + esc(v.cap) + '</p>';
    return html;
  }

  // ============================================================
  // LESSON
  // ============================================================
  function renderLesson(root, file) {
    getJSON(file).then(function (L) { lessonApp(root, L); }).catch(function (e) {
      root.innerHTML = '<p>Could not load this lesson (' + esc(e.message) + '). If you opened this file straight from your computer, use the live site instead.</p>';
    });
  }

  function linkList(items) {
    return '<ul class="link-list">' + (items || []).map(function (d) {
      return '<li><a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.label) + '</a>' + (d.note ? ' · ' + esc(d.note) : '') + '</li>';
    }).join('') + '</ul>';
  }

  function lessonApp(root, L) {
    var state = load();
    var byId = {};       // concept id -> {si, ci, card}
    L.sessions.forEach(function (sess, si) {
      sess.cards.forEach(function (c, ci) { byId[c.id] = { si: si, ci: ci, card: c }; });
    });
    var cur = { si: 0, mode: 'learn', ci: 0, quiz: null };
    var last = state.last && state.last[L.id];
    if (last && L.sessions[last.si]) cur.si = last.si;

    function sKey(si) { return L.id + ':' + si; }
    function sState(si) { return state.s[sKey(si)] || (state.s[sKey(si)] = { i: 0, seen: [], checked: false }); }
    function groupColor(c) { var g = L.groups[c.group]; return col(g ? g.color : 'g7'); }
    function groupLabel(c) { var g = L.groups[c.group]; return g ? g.label : ''; }
    function concepts(si) { return L.sessions[si].cards.filter(function (c) { return c.type !== 'mn'; }); }

    // ---- static shell ----
    var bp = L.bigPicture;
    root.innerHTML =
      '<a class="back-link" href="index.html"><span aria-hidden="true">←</span> Security+ hub</a>' +
      '<div class="stub-header"><span class="dot-lg"></span><div>' +
        '<span class="code-badge">Lesson ' + L.lesson + ' · ' + esc(L.domainName) + '</span>' +
        '<h1 class="class-title">' + esc(L.title) + '</h1></div></div>' +

      '<section id="big-picture" aria-labelledby="bp-h"><h2 id="bp-h">The Big Picture</h2>' +
        '<div class="panel big-picture"><h3>' + esc(bp.title) + '</h3><p class="story">' + esc(bp.story) + '</p>' +
        '<div class="ideas">' + bp.ideas.map(function (i) {
          return '<div class="idea" style="--c:' + col((L.groups[i.group] || {}).color) + '"><span class="icon" aria-hidden="true">' + esc(i.icon) + '</span>' +
            '<p class="q">' + esc(i.q) + '</p><p class="ans">' + esc(i.a) + '</p></div>';
        }).join('') + '</div></div></section>' +

      '<section id="sessions" aria-labelledby="ss-h"><h2 id="ss-h">Sessions</h2>' +
        '<p class="lead">One session per sitting. Your place is saved. Cards first, then flip review, then the check. Nothing is timed.</p>' +
        '<div class="session-tabs" id="tabs"></div></section>' +

      '<section id="work" aria-labelledby="work-h" style="margin-top:28px">' +
        '<div class="work-head"><h3 id="work-h" tabindex="-1"></h3>' +
        '<div class="modes" role="group" aria-label="Study mode">' +
          '<button class="btn" type="button" data-mode="learn">1 · Cards</button>' +
          '<button class="btn" type="button" data-mode="review">2 · Flip review</button>' +
          '<button class="btn" type="button" data-mode="check">3 · Check</button>' +
        '</div></div>' +
        '<div id="stage"></div><p class="sr-only" aria-live="polite" id="live"></p></section>' +

      '<section id="coverage-sec" aria-labelledby="cov-h"><h2 id="cov-h">Coverage checklist</h2>' +
        '<p class="lead">' + esc(L.coverageNote || 'Every term in this lesson and its exam objectives. Each one links to its card.') + '</p>' +
        '<details class="coverage panel" id="coverage"><summary>Show every term (' + Object.keys(byId).filter(function (k) { return byId[k].card.type !== 'mn'; }).length + ' cards)</summary><div id="cov-body"></div></details></section>' +

      '<section id="deeper" aria-labelledby="dp-h"><h2 id="dp-h">Go deeper</h2>' +
        '<p class="lead"><strong>Read after the cards.</strong> These go into more detail than you need on a first pass.</p>' +
        '<div class="panel deeper">' +
          '<h3 class="deeper-h">Start here: simulators and practice</h3>' + linkList(L.deeper.start) +
          '<h3 class="deeper-h"><span class="tag" style="--c:var(--g6)">Graded</span> Graded work</h3>' + linkList(L.deeper.graded) +
          '<details class="more"><summary>More: full source lesson, deep dives, outside modules (' + L.deeper.more.length + ' links)</summary>' + linkList(L.deeper.more) + '</details>' +
        '</div></section>';

    var stage = $('#stage', root), live = $('#live', root);

    root.querySelectorAll('.modes .btn').forEach(function (b) {
      b.addEventListener('click', function () { cur.mode = b.getAttribute('data-mode'); cur.quiz = null; draw(); showWork(); });
    });

    function persist() {
      state.last = state.last || {};
      state.last[L.id] = { si: cur.si };
      save(state);
    }

    // ---- session tabs ----
    function drawTabs() {
      $('#tabs', root).innerHTML = L.sessions.map(function (s, si) {
        var st = state.s[sKey(si)];
        var label = st && st.checked ? '✓ Checked' : (st && st.seen && st.seen.length ? 'In progress' : 'Not started');
        return '<button class="session-tab" type="button" data-si="' + si + '" aria-current="' + (si === cur.si) + '">' +
          '<span class="s-num">Session ' + (si + 1) + ' of ' + L.sessions.length + '</span>' +
          '<span class="s-title">' + esc(s.title) + '</span><span class="s-state">' + label + '</span></button>';
      }).join('');
      root.querySelectorAll('.session-tab').forEach(function (b) {
        b.addEventListener('click', function () {
          cur.si = Number(b.getAttribute('data-si')); cur.mode = 'learn'; cur.quiz = null;
          cur.ci = Math.min(sState(cur.si).i || 0, L.sessions[cur.si].cards.length - 1);
          persist(); draw(); showWork();
        });
      });
    }

    // ---- learn mode: one card at a time ----
    function cardHTML(c) {
      var base = groupColor(c);
      if (c.type === 'mn') {
        return '<article class="panel mnemonic" style="--c:' + base + '" id="c-' + esc(c.id) + '">' +
          '<span class="tag" style="--c:' + base + '">Memory hook · ' + esc(c.term) + '</span>' +
          '<p class="phrase card-focus" tabindex="-1">' + esc(c.phrase) + '</p>' +
          '<ol class="mn-rows">' + c.rows.map(function (r) {
            if (!Array.isArray(r)) {   // {"divider": "label", "color": "g3"} splits a mnemonic into groups
              return '<li class="mn-divider" style="--c:' + (r.color ? col(r.color) : base) + '"><span>' + esc(r.divider) + '</span></li>';
            }
            var rc = r[3] ? ' style="--c:' + col(r[3]) + '"' : '';
            return '<li' + rc + '><span class="letter" aria-hidden="true">' + esc(r[0]) + '</span><span><span class="word">' + esc(r[1]) + '</span>' +
              (r[2] ? '<span class="hint">' + esc(r[2]) + '</span>' : '') + '</span></li>';
          }).join('') + '</ol>' + (c.note ? '<p class="dg-cap">' + esc(c.note) + '</p>' : '') + '</article>';
      }
      var visual = c.visual ? renderDiagram(c.visual, L, base)
        : '<div class="tile" style="--c:' + base + '"><span class="big" aria-hidden="true">' + esc(c.icon) + '</span><span class="tile-text">' + esc(groupLabel(c)) + '</span></div>';
      return '<article class="panel concept" style="--c:' + base + '" id="c-' + esc(c.id) + '">' +
        '<div class="c-head"><div style="display:flex;flex-wrap:wrap;gap:8px"><span class="tag" style="--c:' + base + '">' + esc(groupLabel(c)) + '</span>' +
        '<span class="tag" style="--c:var(--ink-soft)">Objective ' + esc(c.obj) + '</span></div>' +
        '<h4 class="c-term display card-focus" tabindex="-1">' + (c.visual && c.icon ? '<span aria-hidden="true">' + esc(c.icon) + '</span> ' : '') + esc(c.term) + '</h4></div>' +
        '<div class="visual">' + visual + '</div>' +
        '<div class="c-body">' +
          '<div class="field"><span class="field-label">What it means</span><p>' + esc(c.meaning) + '</p></div>' +
          '<div class="field analogy"><span class="field-label"><span aria-hidden="true">' + esc(L.anchorIcon || '💡') + '</span> ' + esc(L.anchorLabel || 'Think of it like') + '</span><p>' + esc(c.analogy) + '</p></div>' +
          (c.lookalike ? '<div class="field warn"><span class="field-label"><span aria-hidden="true">⚠️</span> Look-alike warning</span><p>' + esc(c.lookalike) + '</p></div>' : '') +
        '</div></article>';
    }

    function drawLearn() {
      var sess = L.sessions[cur.si], n = sess.cards.length;
      cur.ci = Math.max(0, Math.min(cur.ci, n - 1));
      var st = sState(cur.si);
      if (st.seen.indexOf(cur.ci) === -1) st.seen.push(cur.ci);
      st.i = cur.ci; persist();
      var c = sess.cards[cur.ci];
      var dots = '<ol class="progress-dots" aria-label="Cards in this session">' + sess.cards.map(function (x, i) {
        return '<li><button type="button" data-ci="' + i + '" class="' + (x.type === 'mn' ? 'mn ' : '') + (st.seen.indexOf(i) !== -1 ? 'seen' : '') + '"' +
          ' aria-label="Card ' + (i + 1) + ': ' + esc(x.term) + (x.type === 'mn' ? ' (memory hook)' : '') + '" aria-current="' + (i === cur.ci) + '"></button></li>';
      }).join('') + '</ol>';
      var atEnd = cur.ci === n - 1;
      stage.innerHTML = dots + '<p class="card-count">Card ' + (cur.ci + 1) + ' of ' + n + '</p>' + cardHTML(c) +
        '<div class="btn-row"><button class="btn" type="button" id="prev"' + (cur.ci === 0 ? ' disabled' : '') + '><span aria-hidden="true">←</span> Back</button>' +
        '<span class="spacer"></span>' +
        (atEnd ? '<button class="btn primary" type="button" id="toReview">Cards done: flip review <span aria-hidden="true">→</span></button>'
               : '<button class="btn primary" type="button" id="next">Next <span aria-hidden="true">→</span></button>') + '</div>';
      stage.querySelectorAll('.progress-dots button').forEach(function (b) {
        b.addEventListener('click', function () { cur.ci = Number(b.getAttribute('data-ci')); drawLearn(); announce(); showCard(); });
      });
      var prev = $('#prev', stage), next = $('#next', stage), tr = $('#toReview', stage);
      if (prev) prev.addEventListener('click', function () { cur.ci--; drawLearn(); announce(); showCard(); });
      if (next) next.addEventListener('click', function () { cur.ci++; drawLearn(); announce(); showCard(); });
      if (tr) tr.addEventListener('click', function () { cur.mode = 'review'; draw(); showWork(); });
      drawTabs();
    }
    // After moving to a new item, show its top and put keyboard focus on its heading.
    function bringIntoView(scrollEl, focusEl) {
      var reduce = false;
      try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      if (scrollEl) scrollEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      if (focusEl) focusEl.focus({ preventScroll: true });
    }
    function showCard() { bringIntoView($('.card-count', stage), $('.card-focus', stage)); }
    function showWork() { bringIntoView($('#work', root), $('#work-h', root)); }
    function announce() {
      var c = L.sessions[cur.si].cards[cur.ci];
      live.textContent = 'Card ' + (cur.ci + 1) + ': ' + c.term;
    }

    // ---- flip review ----
    function drawReview() {
      var cs = concepts(cur.si);
      stage.innerHTML = '<p class="lead">Try to say what each term means, then flip to check. Come back any time.</p>' +
        '<div class="deck">' + cs.map(function (c, i) {
          return '<button type="button" class="flip" aria-pressed="false" data-i="' + i + '" style="--c:' + groupColor(c) + '">' +
            '<span class="side">Term · tap to flip</span><span class="front">' + esc(c.term) + '</span></button>';
        }).join('') + '</div>' +
        '<div class="btn-row"><button class="btn" type="button" id="flipAll">Flip all back to terms</button><span class="spacer"></span>' +
        '<button class="btn primary" type="button" id="toCheck">Ready: take the check <span aria-hidden="true">→</span></button></div>';
      stage.querySelectorAll('.flip').forEach(function (b) {
        b.addEventListener('click', function () {
          var c = cs[Number(b.getAttribute('data-i'))];
          var on = b.getAttribute('aria-pressed') !== 'true';
          b.setAttribute('aria-pressed', String(on));
          b.innerHTML = on
            ? '<span class="side">' + esc(c.term) + '</span><p class="back">' + esc(c.meaning) + '</p><p class="back-a">' + esc(c.analogy) + '</p>'
            : '<span class="side">Term · tap to flip</span><span class="front">' + esc(c.term) + '</span>';
        });
      });
      $('#flipAll', stage).addEventListener('click', drawReview);
      $('#toCheck', stage).addEventListener('click', function () { cur.mode = 'check'; draw(); showWork(); });
    }

    // ---- untimed check ----
    function startQuiz(onlyMissed) {
      var cs = concepts(cur.si).filter(function (c) { return c.q; });
      if (onlyMissed) cs = cs.filter(function (c) { var r = state.c[L.id + ':' + c.id]; return r && !r.ok; });
      cur.quiz = { list: cs, i: 0, results: [], order: null, answered: false };
    }
    function drawCheck() {
      if (!cur.quiz) startQuiz(false);
      var Q = cur.quiz;
      if (Q.i >= Q.list.length) return drawResults();
      var c = Q.list[Q.i];
      if (!Q.order) Q.order = shuffle(c.q.c.map(function (_, i) { return i; }));
      stage.innerHTML = '<div class="panel quiz" style="--c:' + groupColor(c) + '">' +
        '<p class="card-count">Question ' + (Q.i + 1) + ' of ' + Q.list.length + ' · no timer, take your time</p>' +
        '<p class="stem" id="stem" tabindex="-1">' + esc(c.q.s) + '</p>' +
        '<ul class="choices" aria-labelledby="stem">' + Q.order.map(function (oi, pos) {
          return '<li><button type="button" class="choice" data-oi="' + oi + '"><span class="ltr" aria-hidden="true">' + 'ABCD'[pos] + '</span>' +
            '<span>' + esc(c.q.c[oi]) + '</span><span class="mark"></span></button></li>';
        }).join('') + '</ul><div id="why"></div></div>';
      stage.querySelectorAll('.choice').forEach(function (b) {
        b.addEventListener('click', function () { answer(c, Number(b.getAttribute('data-oi'))); });
      });
    }
    function answer(c, oi) {
      var Q = cur.quiz; if (Q.answered) return; Q.answered = true;
      var ok = oi === 0; // authoring rule: the first choice in the data is the right one
      var k = L.id + ':' + c.id;
      var prev = state.c[k];
      state.c[k] = { ok: ok, d: L.domain, n: (prev ? prev.n : 0) + 1, t: Date.now() }; // t: newest answer wins when devices sync
      Q.results.push({ c: c, ok: ok });
      refreshBest(state); persist();
      stage.querySelectorAll('.choice').forEach(function (b) {
        var x = Number(b.getAttribute('data-oi'));
        b.disabled = true;
        if (x === 0) { b.classList.add('right'); $('.mark', b).textContent = '✓ Right answer'; }
        else if (x === oi) { b.classList.add('wrong'); $('.mark', b).textContent = '✗ Your pick'; }
      });
      var last = Q.i === Q.list.length - 1;
      $('#why', stage).innerHTML = '<div class="why" role="status"><p><strong>' + (ok ? '✓ Yes.' : '✗ Not quite. That is okay, this is how it sticks.') + '</strong></p>' +
        '<p>' + esc(c.q.why) + '</p><p><a href="#c-' + esc(c.id) + '">Look at the ' + esc(c.term) + ' card again</a></p></div>' +
        '<div class="btn-row"><span class="spacer"></span><button class="btn primary" type="button" id="qnext">' + (last ? 'See results' : 'Next question') + ' <span aria-hidden="true">→</span></button></div>';
      var nb = $('#qnext', stage);
      nb.addEventListener('click', function () {
        Q.i++; Q.order = null; Q.answered = false; drawCheck();
        bringIntoView($('#work', root), $('#stem', stage) || $('#res-h', stage));
      });
      nb.focus();
    }
    function drawResults() {
      var Q = cur.quiz;
      var st = sState(cur.si); st.checked = true; persist(); drawTabs();
      var missed = Q.results.filter(function (r) { return !r.ok; }).length;
      stage.innerHTML = '<div class="panel"><h4 class="display" id="res-h" tabindex="-1" style="font-size:20px;margin:0">Check finished</h4>' +
        '<p class="lead" style="margin-top:6px">' + (missed ? 'Green ones are solid. Red ones are next to look at, one at a time.' : 'Every one right. Nice work.') + '</p>' +
        '<ul class="results">' + Q.results.map(function (r) {
          return '<li><span class="' + (r.ok ? 'r-ok' : 'r-miss') + '">' + (r.ok ? '✓' : '✗') + '</span><a href="#c-' + esc(r.c.id) + '">' + esc(r.c.term) + '</a></li>';
        }).join('') + '</ul>' +
        '<div class="btn-row">' + (missed ? '<button class="btn primary" type="button" id="retry">Try the missed ones again</button>' : '') +
        '<button class="btn" type="button" id="again">Take the whole check again</button>' +
        (cur.si < L.sessions.length - 1 ? '<span class="spacer"></span><button class="btn" type="button" id="nextS">Next session <span aria-hidden="true">→</span></button>' : '') +
        '</div><p class="dg-cap">Scores feed the domain bars on the hub page. <a href="index.html">Go to hub</a></p></div>';
      var r = $('#retry', stage), a = $('#again', stage), ns = $('#nextS', stage);
      if (r) r.addEventListener('click', function () { startQuiz(true); drawCheck(); bringIntoView($('#work', root), $('#stem', stage)); });
      a.addEventListener('click', function () { startQuiz(false); drawCheck(); bringIntoView($('#work', root), $('#stem', stage)); });
      if (ns) ns.addEventListener('click', function () { cur.si++; cur.mode = 'learn'; cur.ci = sState(cur.si).i || 0; cur.quiz = null; persist(); draw(); showWork(); });
    }

    // ---- coverage checklist ----
    function drawCoverage() {
      var byObj = {};
      Object.keys(byId).forEach(function (id) {
        var c = byId[id].card; if (c.type === 'mn') return;
        (byObj[c.obj] = byObj[c.obj] || []).push(c);
      });
      $('#cov-body', root).innerHTML = Object.keys(L.objectives).map(function (o) {
        var list = byObj[o] || [];
        var items = [];
        list.forEach(function (c) {
          var seen = (state.s[sKey(byId[c.id].si)] || { seen: [] }).seen.indexOf(byId[c.id].ci) !== -1;
          items.push('<li><a href="#c-' + esc(c.id) + '">' + esc(c.term) + '</a>' + (seen ? ' <span class="seen-mark" aria-label="seen">✓</span>' : '') + '</li>');
          (c.covers || []).forEach(function (cv) {
            items.push('<li><a href="#c-' + esc(c.id) + '">' + esc(cv) + '</a> <span class="dg-cap" style="display:inline">(on the ' + esc(c.term) + ' card)</span></li>');
          });
        });
        return '<div class="cov-obj"><h4>Objective ' + esc(o) + ' · ' + esc(L.objectives[o]) + '</h4><ul class="cov-list">' + items.join('') + '</ul></div>';
      }).join('') + '<p class="dg-cap" style="margin-top:18px">✓ = you have opened that card.</p>' +
        (L.later && L.later.length ? '<div class="cov-obj"><h4>Taught in a later lesson of the course (no cards here on purpose)</h4><ul class="cov-list">' +
          L.later.map(function (x) { return '<li>' + esc(x.term) + ' · <strong>' + esc(x.where) + '</strong></li>'; }).join('') + '</ul></div>' : '');
    }

    // ---- router: #c-<id> opens that card; #review opens flip review ----
    function route() {
      var h = decodeURIComponent(location.hash.slice(1));
      if (h.indexOf('c-') === 0 && byId[h.slice(2)]) {
        var t = byId[h.slice(2)];
        cur.si = t.si; cur.ci = t.ci; cur.mode = 'learn'; cur.quiz = null;
        persist(); draw();
        var w = $('#work', root); w.scrollIntoView();
        $('#work-h', root).focus({ preventScroll: true });
        return true;
      }
      if (h === 'review') { cur.mode = 'review'; draw(); $('#work', root).scrollIntoView(); return true; }
      return false;
    }

    function draw() {
      var sess = L.sessions[cur.si];
      $('#work-h', root).textContent = 'Session ' + (cur.si + 1) + ' of ' + L.sessions.length + ': ' + sess.title;
      root.querySelectorAll('.modes .btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === cur.mode)); });
      if (cur.mode === 'learn') drawLearn();
      else { if (cur.mode === 'review') drawReview(); else drawCheck(); drawTabs(); }
      drawCoverage();
    }

    window.addEventListener('hashchange', route);
    // a link to the card already in the address bar fires no hashchange: route by hand
    root.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
    });
    if (!route()) { cur.ci = sState(cur.si).i || 0; draw(); }
  }

  // ---------- boot ----------
  // Wait briefly for sync.js to pull cloud progress (it gives up after
  // 2.5 s, and the page works fine without it).
  document.addEventListener('DOMContentLoaded', function () {
    var hub = document.getElementById('hub');
    var lesson = document.getElementById('lesson');
    var drawn = false;
    var wait = window.SecplusSync && window.SecplusSync.ready ? window.SecplusSync.ready : Promise.resolve();
    wait.then(function () {
      drawn = true;
      if (hub) renderHub(hub);
      if (lesson) renderLesson(lesson, lesson.getAttribute('data-src'));
    });
    document.addEventListener('secplus:remote-changed', function (e) {
      if (!drawn) return;
      if (hub) renderHub(hub);
      // A lesson keeps its in-memory place; reload only right after signing in.
      else if (lesson && e.detail && e.detail.reason === 'signin') location.reload();
    });
  });
})();
