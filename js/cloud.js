/* Ligação com o Firebase (B7-01): login da conta única da família.
   O SDK (versão "compat", em vendor/firebase/) fica guardado pelo service worker, então
   abre mesmo sem internet; a sessão fica salva no aparelho (IndexedDB) e o Firebase
   avisa o usuário logado assim que o app abre, também offline.
   Se o SDK não carregar (ex.: primeira abertura sem internet), o app segue como antes,
   só com os dados do aparelho: available = false. */
const Cloud = (() => {
  'use strict';

  let auth = null;
  const status = { ready: false, available: false, user: null };
  const listeners = [];

  function emit() { listeners.forEach((cb) => cb(state())); }

  function state() {
    return { ready: status.ready, available: status.available, user: status.user };
  }

  function init() {
    try {
      if (typeof firebase === 'undefined' || typeof FIREBASE_CONFIG === 'undefined') throw new Error('SDK ausente');
      if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      auth = firebase.auth();
      status.available = true;
      auth.onAuthStateChanged((u) => {
        status.user = u ? { uid: u.uid, email: u.email || '' } : null;
        status.ready = true;
        emit();
      });
    } catch (err) {
      console.warn('[Tarefinhas] Firebase indisponível; seguindo só com os dados do aparelho', err);
      status.available = false;
      status.ready = true;
      setTimeout(emit, 0);
    }
  }

  /** O aparelho precisa entrar com a conta da família? */
  function needsLogin() {
    return status.ready && status.available && !status.user;
  }

  const MESSAGES = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'Esse e-mail não parece certo.',
    'auth/missing-password': 'Digite a senha.',
    'auth/user-disabled': 'Essa conta está desativada.',
    'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
    'auth/network-request-failed': 'Sem internet. Conecte o aparelho e tente de novo.',
  };

  function messageFor(err) {
    const code = err && err.code;
    return MESSAGES[code] || `Não deu para entrar${code ? ` (${code})` : ''}. Tente de novo.`;
  }

  function signIn(email, password) {
    if (!auth) return Promise.reject({ code: 'app/sem-firebase' });
    return auth.signInWithEmailAndPassword(String(email).trim(), String(password));
  }

  function signOut() {
    return auth ? auth.signOut() : Promise.resolve();
  }

  function onChange(cb) { listeners.push(cb); }

  return { init, state, needsLogin, signIn, signOut, onChange, messageFor };
})();
