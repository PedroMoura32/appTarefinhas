/* Ligação com o Firebase (B7-01): login da conta única da família.
   O SDK (versão "compat", em vendor/firebase/) fica guardado pelo service worker, então
   abre mesmo sem internet; a sessão fica salva no aparelho (IndexedDB) e o Firebase
   avisa o usuário logado assim que o app abre, também offline.
   Se o SDK não carregar (ex.: primeira abertura sem internet), o app segue como antes,
   só com os dados do aparelho: available = false. */
const Cloud = (() => {
  'use strict';

  let auth = null;
  let db = null;
  const TASKS = 'tarefas';          // B7-02: um documento por tarefa (id = id da tarefa)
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
      if (typeof firebase.firestore === 'function') {
        db = firebase.firestore();
        // B7-06: banco guardado no aparelho (IndexedDB). Sem internet, o app lê o que já
        // tinha e as gravações ficam na fila, inclusive se o app for fechado; quando a
        // conexão volta, sobem sozinhas. synchronizeTabs: duas abas abertas não brigam.
        // Tem de ser chamado antes de qualquer leitura ou gravação.
        db.enablePersistence({ synchronizeTabs: true })
          .catch((err) => console.warn('[Tarefinhas] Sem persistência offline neste navegador; segue só com a conexão.', err));
      }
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

  // ---------- Tarefas no Firestore (B7-02) ----------

  /** Dá para ler/gravar tarefas na nuvem agora? (SDK do Firestore + conta da família) */
  function hasTasks() { return Boolean(db && status.user); }

  /**
   * Escuta a coleção de tarefas em tempo real. onDocs(docs, { fromCache }) a cada mudança,
   * com docs = [{ id, ...campos }]. Devolve a função que para de escutar.
   */
  function watchTasks(onDocs, onError) {
    return db.collection(TASKS).onSnapshot(
      (snap) => onDocs(snap.docs.map((d) => ({ ...d.data(), id: d.id })), { fromCache: snap.metadata.fromCache }),
      onError,
    );
  }

  // ---------- Marcações e estrelas (B7-03) ----------

  const DAYS = 'dias';
  const ONCE = 'avulsas';

  /**
   * Escuta as marcações em tempo real: os dias a partir de fromISO e as avulsas.
   * onData(dayDocs, onceDocs) a cada mudança; a parte que ainda não chegou vem null.
   */
  function watchMarks(fromISO, onData, onError) {
    let dayDocs = null;
    let onceDocs = null;
    const docsOf = (snap) => snap.docs.map((d) => ({ ...d.data(), _id: d.id }));
    const stopDays = db.collection(DAYS).where('dia', '>=', fromISO)
      .onSnapshot((snap) => { dayDocs = docsOf(snap); onData(dayDocs, onceDocs); }, onError);
    const stopOnce = db.collection(ONCE)
      .onSnapshot((snap) => { onceDocs = docsOf(snap); onData(dayDocs, onceDocs); }, onError);
    return () => { stopDays(); stopOnce(); };
  }

  /**
   * Grava uma marcação (done = true) ou desmarcação, campo a campo (merge), para dois
   * aparelhos marcando tarefas diferentes ao mesmo tempo não apagarem um ao outro.
   * star = a estrela do dia iso desse perfil depois da mudança.
   */
  function saveMark(task, iso, done, star) {
    const FV = firebase.firestore.FieldValue;
    const value = done ? Date.now() : FV.delete();
    const dayDoc = { perfil: task.profileId, dia: iso, estrela: Boolean(star) };
    if (task.type === 'fixed') dayDoc.marcadas = { [task.id]: value };
    const batch = db.batch();
    batch.set(db.collection(DAYS).doc(`${task.profileId}_${iso}`), dayDoc, { merge: true });
    if (task.type !== 'fixed') {
      batch.set(db.collection(ONCE).doc(task.profileId), { perfil: task.profileId, feitas: { [task.id]: value } }, { merge: true });
    }
    return batch.commit();
  }

  /** Primeiro envio do que o aparelho já tinha (só soma; nunca apaga nada da nuvem). */
  function uploadMarks({ days, once }) {
    const batch = db.batch();
    let n = 0;
    for (const [id, doc] of Object.entries(days)) { batch.set(db.collection(DAYS).doc(id), doc, { merge: true }); n++; }
    for (const [perfil, doc] of Object.entries(once)) { batch.set(db.collection(ONCE).doc(perfil), doc, { merge: true }); n++; }
    return n ? batch.commit() : Promise.resolve();
  }

  // ---------- Criar, editar e excluir tarefas (B7-04) ----------

  /** Grava a tarefa (merge, para manter campos como "ordem"), apagando os campos de remove. */
  function saveTask({ id, data, remove }) {
    const FV = firebase.firestore.FieldValue;
    const payload = { ...data };
    (remove || []).forEach((f) => { payload[f] = FV.delete(); });
    return db.collection(TASKS).doc(id).set(payload, { merge: true });
  }

  function deleteTask(id) {
    return db.collection(TASKS).doc(id).delete();
  }

  // ---------- Perfis e senhas (B7-05) ----------

  const PROFILES = 'perfis';

  /** Escuta os perfis em tempo real: onDocs([{ _id, ...campos }]); lista vazia = ainda não sincronizados. */
  function watchProfiles(onDocs, onError) {
    return db.collection(PROFILES).onSnapshot(
      (snap) => onDocs(snap.docs.map((d) => ({ ...d.data(), _id: d.id }))),
      onError,
    );
  }

  /** Um perfil (substitui o documento inteiro: nome, avatar, cor e senha andam juntos). */
  function saveProfile(id, doc) {
    return db.collection(PROFILES).doc(id).set(doc);
  }

  /** "Usar os perfis e senhas deste aparelho em todos": grava todos de uma vez. */
  function uploadProfiles(docs) {
    const batch = db.batch();
    Object.entries(docs).forEach(([id, doc]) => batch.set(db.collection(PROFILES).doc(id), doc));
    return batch.commit();
  }

  return {
    init, state, needsLogin, signIn, signOut, onChange, messageFor,
    hasTasks, watchTasks,
    watchMarks, saveMark, uploadMarks,
    saveTask, deleteTask,
    watchProfiles, saveProfile, uploadProfiles,
  };
})();
