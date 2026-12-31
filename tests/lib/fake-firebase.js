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
  // ---------- Firestore de mentira (B7-02; ligado sempre desde o B7-06) ----------
  // Os dados ficam no localStorage 'fake-firestore' (sobrevivem ao recarregar, como o banco
  // offline do SDK de verdade). Num aparelho "novo" (sem essa chave), a coleção "tarefas"
  // começa com window.__FAKE_SEED__ (as tarefas de teste, que o harness injeta).
  // Ajudantes para o teste: window.__fakeFirestore.setDoc / deleteDoc / setCollection / dump / reset.
  // 'fake-firestore:denied' = '1' simula regras negando acesso.
  var FS_KEY = 'fake-firestore';
  if (localStorage.getItem(FS_KEY) === null && window.__FAKE_SEED__) {
    localStorage.setItem(FS_KEY, JSON.stringify({ tarefas: window.__FAKE_SEED__ }));
  }
  var watchers = {};
  function fsData() { try { return JSON.parse(localStorage.getItem(FS_KEY)) || {}; } catch (e) { return {}; } }
  function fsSave(d) { localStorage.setItem(FS_KEY, JSON.stringify(d)); }
  function denied() { return localStorage.getItem('fake-firestore:denied') === '1'; }
  var DELETE = { __fakeDelete: true };
  function snapshotOf(col, filter) {
    var docs = fsData()[col] || {};
    var ids = Object.keys(docs).sort().filter(function (id) { return !filter || filter(docs[id]); });
    return {
      empty: !ids.length,
      metadata: { fromCache: false },
      docs: ids.map(function (id) { return { id: id, data: function () { return JSON.parse(JSON.stringify(docs[id])); } }; }),
    };
  }
  function notify(col) { (watchers[col] || []).forEach(function (w) { setTimeout(function () { w.next(snapshotOf(col, w.filter)); }, 20); }); }
  function isPlain(v) { return v && typeof v === 'object' && !Array.isArray(v) && !v.__fakeDelete; }
  function mergeInto(target, src) {
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (v && v.__fakeDelete) delete target[k];
      else if (isPlain(v)) target[k] = mergeInto(isPlain(target[k]) ? target[k] : {}, v);
      else target[k] = v;
    });
    return target;
  }
  function stripDeletes(v) { return isPlain(v) ? mergeInto({}, v) : v; }
  function writeDoc(col, id, data, opts) {
    var d = fsData(); d[col] = d[col] || {};
    d[col][id] = opts && opts.merge ? mergeInto(isPlain(d[col][id]) ? d[col][id] : {}, data) : stripDeletes(data);
    fsSave(d);
  }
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
      set: function (data, opts) {
        if (denied()) return Promise.reject({ code: 'permission-denied' });
        writeDoc(col, id, data, opts); notify(col); return Promise.resolve();
      },
      delete: function () {
        if (denied()) return Promise.reject({ code: 'permission-denied' });
        var d = fsData(); if (d[col]) delete d[col][id]; fsSave(d); notify(col); return Promise.resolve();
      },
    };
  }
  var db = {
    enablePersistence: function (opts) {
      window.__fakePersistence = { opts: opts, before: !window.__fakeFirestoreUsed };
      return Promise.resolve();
    },
    collection: function (col) {
      window.__fakeFirestoreUsed = true;
      function listen(filter) {
        return function (next, error) {
          if (denied()) { setTimeout(function () { error && error({ code: 'permission-denied' }); }, 20); return function () {}; }
          var w = { next: next, filter: filter };
          (watchers[col] = watchers[col] || []).push(w);
          setTimeout(function () { next(snapshotOf(col, filter)); }, 20);
          return function () { watchers[col] = (watchers[col] || []).filter(function (x) { return x !== w; }); };
        };
      }
      return {
        doc: function (id) { return docRef(col, id); },
        onSnapshot: listen(null),
        where: function (field, op, value) {
          if (op !== '>=') throw new Error('fake: só where >=');
          return { onSnapshot: listen(function (doc) { return doc[field] >= value; }) };
        },
      };
    },
    batch: function () {
      var ops = [];
      return {
        set: function (ref, data, opts) { ops.push([ref, data, opts]); },
        commit: function () {
          return new Promise(function (resolve) {
            setTimeout(function () {
              var cols = {};
              ops.forEach(function (op) { writeDoc(op[0]._col, op[0]._id, op[1], op[2]); cols[op[0]._col] = true; });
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
    setCollection: function (col, docs) { var d = fsData(); d[col] = docs; fsSave(d); notify(col); },
    deleteDoc: function (col, id) { var d = fsData(); if (d[col]) delete d[col][id]; fsSave(d); notify(col); },
    dump: function () { return fsData(); },
    reset: function (d) { fsSave(d || {}); Object.keys(watchers).forEach(notify); },
  };
  function firestore() { return db; }
  firestore.FieldValue = { serverTimestamp: function () { return '(hora do servidor)'; }, delete: function () { return DELETE; } };

  var apps = [];
  window.firebase = {
    apps: apps,
    initializeApp: function (config) { window.__fakeFirebaseConfig = config; apps.push({ options: config }); return apps[0]; },
    auth: function () { return auth; },
  };
  // 'fake-firestore:off' = '1': navegador sem Firestore (a área do responsável fica só leitura).
  if (localStorage.getItem('fake-firestore:off') !== '1') window.firebase.firestore = firestore;
})();
