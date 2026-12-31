/* Firebase de mentira para os testes (B7-01). O servidor de teste entrega este arquivo no
   lugar de vendor/firebase/firebase-app-compat.js, então os testes não dependem de internet
   nem da conta real da família. Por padrão o aparelho já está logado (como um celular que
   entrou uma vez); localStorage 'fake-firebase:signedOut' = '1' simula aparelho sem login.
   Senha aceita no login: 'senha-certa'. 'fake-firebase:offline' = '1' simula sem internet. */
(function () {
  var KEY_OUT = 'fake-firebase:signedOut';
  var EMAIL = 'familia@teste.local';
  var listeners = [];
  function current() {
    return localStorage.getItem(KEY_OUT) === '1' ? null : { uid: 'uid-familia-teste', email: EMAIL };
  }
  function emit() { var u = current(); listeners.forEach(function (cb) { cb(u); }); }
  var auth = {
    get currentUser() { return current(); },
    onAuthStateChanged: function (cb) { listeners.push(cb); setTimeout(function () { cb(current()); }, 30); },
    signInWithEmailAndPassword: function (email, password) {
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (localStorage.getItem('fake-firebase:offline') === '1') return reject({ code: 'auth/network-request-failed' });
          if (email !== EMAIL || password !== 'senha-certa') return reject({ code: 'auth/invalid-credential' });
          localStorage.removeItem(KEY_OUT);
          window.__fakeFirebaseSignIns = (window.__fakeFirebaseSignIns || 0) + 1;
          emit();
          resolve({ user: current() });
        }, 50);
      });
    },
    signOut: function () {
      localStorage.setItem(KEY_OUT, '1');
      setTimeout(emit, 10);
      return Promise.resolve();
    },
  };
  // ---------- Firestore de mentira (B7-02) ----------
  // Só existe quando o teste pede (withBrowser(..., { firestore: true }) define
  // window.__FAKE_FIRESTORE__); sem ele o app segue lendo o data/tarefas.json, como antes.
  // Os dados ficam no localStorage 'fake-firestore' (sobrevivem ao recarregar).
  // Ajudantes para o teste: window.__fakeFirestore.setDoc / deleteDoc / dump / reset.
  // 'fake-firestore:denied' = '1' simula regras negando acesso.
  var FS_KEY = 'fake-firestore';
  var watchers = {};
  function fsData() { try { return JSON.parse(localStorage.getItem(FS_KEY)) || {}; } catch (e) { return {}; } }
  function fsSave(d) { localStorage.setItem(FS_KEY, JSON.stringify(d)); }
  function denied() { return localStorage.getItem('fake-firestore:denied') === '1'; }
  function snapshotOf(col) {
    var docs = fsData()[col] || {};
    return {
      empty: !Object.keys(docs).length,
      metadata: { fromCache: false },
      docs: Object.keys(docs).sort().map(function (id) { return { id: id, data: function () { return JSON.parse(JSON.stringify(docs[id])); } }; }),
    };
  }
  function notify(col) { (watchers[col] || []).forEach(function (w) { setTimeout(function () { w(snapshotOf(col)); }, 20); }); }
  function writeDoc(col, id, data) { var d = fsData(); d[col] = d[col] || {}; d[col][id] = data; fsSave(d); }
  function docRef(col, id) {
    return {
      _col: col, _id: id,
      get: function () {
        return new Promise(function (resolve, reject) {
          setTimeout(function () {
            if (denied()) return reject({ code: 'permission-denied' });
            var doc = (fsData()[col] || {})[id];
            resolve({ exists: doc !== undefined, id: id, data: function () { return doc; } });
          }, 20);
        });
      },
      set: function (data) { writeDoc(col, id, data); notify(col); return Promise.resolve(); },
    };
  }
  var db = {
    collection: function (col) {
      return {
        doc: function (id) { return docRef(col, id); },
        onSnapshot: function (next, error) {
          if (denied()) { setTimeout(function () { error && error({ code: 'permission-denied' }); }, 20); return function () {}; }
          (watchers[col] = watchers[col] || []).push(next);
          setTimeout(function () { next(snapshotOf(col)); }, 20);
          return function () { watchers[col] = (watchers[col] || []).filter(function (w) { return w !== next; }); };
        },
      };
    },
    batch: function () {
      var ops = [];
      return {
        set: function (ref, data) { ops.push([ref, data]); },
        commit: function () {
          return new Promise(function (resolve) {
            setTimeout(function () {
              var cols = {};
              ops.forEach(function (op) { writeDoc(op[0]._col, op[0]._id, op[1]); cols[op[0]._col] = true; });
              window.__fakeFirestoreCommits = (window.__fakeFirestoreCommits || 0) + 1;
              Object.keys(cols).forEach(notify);
              resolve();
            }, 30);
          });
        },
      };
    },
  };
  window.__fakeFirestore = {
    setDoc: function (col, id, data) { writeDoc(col, id, data); notify(col); },
    deleteDoc: function (col, id) { var d = fsData(); if (d[col]) delete d[col][id]; fsSave(d); notify(col); },
    dump: function () { return fsData(); },
    reset: function (d) { fsSave(d || {}); Object.keys(watchers).forEach(notify); },
  };
  function firestore() { return db; }
  firestore.FieldValue = { serverTimestamp: function () { return '(hora do servidor)'; } };

  var apps = [];
  window.firebase = {
    apps: apps,
    initializeApp: function (config) { window.__fakeFirebaseConfig = config; apps.push({ options: config }); return apps[0]; },
    auth: function () { return auth; },
  };
  if (window.__FAKE_FIRESTORE__) window.firebase.firestore = firestore;
})();
