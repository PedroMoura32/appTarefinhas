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
  var apps = [];
  window.firebase = {
    apps: apps,
    initializeApp: function (config) { window.__fakeFirebaseConfig = config; apps.push({ options: config }); return apps[0]; },
    auth: function () { return auth; },
  };
})();
