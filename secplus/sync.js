/* ============================================================
   Security+ progress sync — keeps the secplus.v1 progress in step
   across Fred's phone, laptop and tablet through Firebase.

   - Progress is always saved on the device first (secplus.js);
     this file only copies it to and from the cloud when signed in.
   - The Firebase SDK is loaded lazily with import(), so a slow or
     missing connection never blocks the page from rendering.
   - Cloud doc: Firestore progress/{uid} = { data: "<json>", updated }.
     The access rules let each Google account touch only its own doc.
   - The Firebase config below is not a secret: it identifies the
     project; the Firestore rules are what protect the data.
   ============================================================ */
(function (root) {
  'use strict';

  // ---------- merge (pure; also used by tests under node) ----------
  // merge(base, incoming): combine two progress objects without losing work.
  //   c    (latest answer per concept): newest t wins, ties go to incoming
  //   s    (session place): seen cards unioned, checked if either checked, furthest card
  //   best (best-ever domain score): higher wins
  //   last (last session opened per lesson): incoming wins
  function merge(base, inc) {
    base = base || {}; inc = inc || {};
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    Object.keys(inc).forEach(function (k) { out[k] = inc[k]; });

    var bc = base.c || {}, ic = inc.c || {};
    out.c = {};
    keys(bc, ic).forEach(function (k) {
      var a = bc[k], b = ic[k];
      if (!a || !b) { out.c[k] = a || b; return; }
      var pick = (b.t || 0) >= (a.t || 0) ? b : a;
      var rec = {}; Object.keys(pick).forEach(function (x) { rec[x] = pick[x]; });
      rec.n = Math.max(a.n || 0, b.n || 0);
      out.c[k] = rec;
    });

    var bs = base.s || {}, is = inc.s || {};
    out.s = {};
    keys(bs, is).forEach(function (k) {
      var a = bs[k], b = is[k];
      if (!a || !b) { out.s[k] = a || b; return; }
      var seen = (a.seen || []).concat(b.seen || []).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).sort(function (x, y) { return x - y; });
      out.s[k] = { i: Math.max(a.i || 0, b.i || 0), seen: seen, checked: !!(a.checked || b.checked) };
    });

    var bb = base.best || {}, ib = inc.best || {};
    out.best = {};
    keys(bb, ib).forEach(function (k) { out.best[k] = Math.max(bb[k] || 0, ib[k] || 0); });

    out.last = {};
    [base.last || {}, inc.last || {}].forEach(function (src) {
      Object.keys(src).forEach(function (k) { out.last[k] = src[k]; });
    });
    return out;
  }
  function keys(a, b) {
    var seen = {}, out = [];
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) { if (!seen[k]) { seen[k] = 1; out.push(k); } });
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { merge: merge }; }
  if (typeof document === 'undefined') return;

  // ---------- browser side ----------
  var KEY = 'secplus.v1';
  var FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
  var CONFIG = {
    apiKey: 'AIzaSyBcxdBnc8Q8AEHKyGzl2npZPZG08pJaZvw',
    authDomain: 'study-guide-1a284.firebaseapp.com',
    projectId: 'study-guide-1a284',
    storageBucket: 'study-guide-1a284.firebasestorage.app',
    messagingSenderId: '943190752987',
    appId: '1:943190752987:web:0047c071a1dee15d3056fe'
  };

  var readyFired = false, readyResolve, ready = new Promise(function (r) { readyResolve = r; });
  function readyDone() { readyFired = true; readyResolve(); }
  root.SecplusSync = { ready: ready };

  var fb = null, auth = null, db = null, user = null;
  var pushTimer = null, pending = false, busy = false;

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function writeLocal(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage off */ }
  }

  // ---------- the bar ----------
  var bar = null;
  function getBar() {
    if (bar) return bar;
    bar = document.getElementById('sync-bar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'sync-bar';
      var main = document.querySelector('main');
      if (main && main.parentNode) main.parentNode.insertBefore(bar, main);
      else document.body.insertBefore(bar, document.body.firstChild);
    }
    bar.className = 'sync-bar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    return bar;
  }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  var status = '';
  function draw() {
    var b = getBar();
    if (!fb) {
      b.innerHTML = '<span class="sync-dot off" aria-hidden="true"></span><span class="sync-text">' +
        esc(status || 'Progress is saved on this device.') + '</span>';
      return;
    }
    if (!user) {
      b.innerHTML = '<span class="sync-dot off" aria-hidden="true"></span>' +
        '<span class="sync-text">' + esc(status || 'Progress is saved on this device only.') + '</span>' +
        '<button type="button" class="btn sync-btn" id="sync-in">Sign in with Google to sync</button>';
      b.querySelector('#sync-in').addEventListener('click', signIn);
      return;
    }
    var name = (user.displayName || '').split(' ')[0] || 'you';
    b.innerHTML = '<span class="sync-dot on" aria-hidden="true"></span>' +
      '<span class="sync-text">Syncing across your devices as ' + esc(name) + '. <span class="sync-state">' + esc(status) + '</span></span>' +
      '<button type="button" class="btn sync-btn quiet" id="sync-out">Sign out</button>';
    b.querySelector('#sync-out').addEventListener('click', function () {
      fb.auth.signOut(auth).catch(function () {});
    });
  }
  function setStatus(t) { status = t; draw(); }

  // ---------- sign in / out ----------
  function signIn() {
    var provider = new fb.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    fb.auth.signInWithPopup(auth, provider).catch(function (e) {
      var code = e && e.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        fb.auth.signInWithRedirect(auth, provider);
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setStatus('Sign-in did not finish. Try again.');
      }
    });
  }

  // ---------- sync ----------
  // preferRemote: on page load / coming back to the tab, the other device's
  // "last opened" wins; on a local save, this device's wins.
  function syncNow(preferRemote) {
    if (!user || !db) return Promise.resolve(false);
    if (busy) { pending = true; return Promise.resolve(false); }
    busy = true;
    if (!preferRemote) setStatus('Saving…');
    var ref = fb.fs.doc(db, 'progress', user.uid);
    var before = JSON.stringify(readLocal());
    return fb.fs.runTransaction(db, function (tx) {
      return tx.get(ref).then(function (snap) {
        var remote = {};
        if (snap.exists()) { try { remote = JSON.parse(snap.data().data) || {}; } catch (e) { remote = {}; } }
        var local = readLocal();
        var merged = preferRemote ? merge(local, remote) : merge(remote, local);
        var json = JSON.stringify(merged);
        if (!snap.exists() || json !== snap.data().data) {
          tx.set(ref, { data: json, updated: fb.fs.serverTimestamp() });
        }
        return merged;
      });
    }).then(function (merged) {
      writeLocal(merged);
      setStatus('Synced ✓');
      return JSON.stringify(merged) !== before;
    }).catch(function () {
      setStatus(navigator.onLine === false
        ? 'Offline: saved on this device, will sync when you are back online.'
        : 'Could not reach the cloud. Saved on this device, will try again.');
      pending = true;
      return false;
    }).then(function (changed) {
      busy = false;
      if (pending && navigator.onLine !== false) { pending = false; schedulePush(3000); }
      return changed;
    });
  }
  function schedulePush(ms) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { syncNow(false); }, ms == null ? 1500 : ms);
  }
  // reason: 'late' (first sync finished after the page drew), 'signin', 'return' (back to the tab)
  function announceChange(changed, reason) {
    if (changed) document.dispatchEvent(new CustomEvent('secplus:remote-changed', { detail: { reason: reason } }));
  }

  document.addEventListener('secplus:saved', function () { if (user) schedulePush(); });
  window.addEventListener('online', function () { if (user) syncNow(false); });
  document.addEventListener('visibilitychange', function () {
    if (!user) return;
    if (document.visibilityState === 'hidden' && pushTimer) { clearTimeout(pushTimer); pushTimer = null; syncNow(false); }
    if (document.visibilityState === 'visible') syncNow(true).then(function (ch) { announceChange(ch, 'return'); });
  });

  // ---------- boot ----------
  function start() {
    draw();
    var giveUp = setTimeout(function () { readyDone(); }, 2500);
    Promise.all([
      import(FB + 'firebase-app.js'),
      import(FB + 'firebase-auth.js'),
      import(FB + 'firebase-firestore.js')
    ]).then(function (m) {
      fb = { app: m[0], auth: m[1], fs: m[2] };
      var app = fb.app.initializeApp(CONFIG);
      auth = fb.auth.getAuth(app);
      db = fb.fs.getFirestore(app);
      var first = true;
      fb.auth.onAuthStateChanged(auth, function (u) {
        user = u; status = '';
        draw();
        if (!u) { if (first) { first = false; clearTimeout(giveUp); readyDone(); } return; }
        var wasFirst = first; first = false;
        syncNow(true).then(function (changed) {
          if (wasFirst) {
            clearTimeout(giveUp);
            if (!readyFired) { readyDone(); return; }   // page draws with the merged progress
            announceChange(changed, 'late');
          } else {
            announceChange(changed, 'signin');
          }
        });
      });
    }).catch(function () {
      fb = null;
      setStatus('Sync is unavailable right now. Progress is saved on this device.');
      clearTimeout(giveUp); readyDone();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof window !== 'undefined' ? window : this);
