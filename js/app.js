/* Telas e fluxo do app: perfis, senha de figuras, lista de tarefas e bloqueio. */
(function () {
  'use strict';

  const { el } = Util;

  const INACTIVITY_MS = 2 * 60 * 1000; // RNF04: volta à tela inicial após 2 min parado
  const MAX_ATTEMPTS = 5;               // erros seguidos antes de travar
  const LOCKOUT_MS = 30 * 1000;
  const FIGURE_LEN = 3;
  const PIN_LEN = 4;

  let state = Store.load();
  const session = { current: null, unlock: null };
  let idleTimer = null;
  let lockoutTicker = null;

  // ---------- Infra ----------

  const VIEWS = ['home', 'unlock', 'tasks', 'parent'];

  function show(name) {
    const target = document.getElementById(`view-${name}`);
    const switching = target.hidden;
    VIEWS.forEach((v) => { document.getElementById(`view-${v}`).hidden = v !== name; });
    if (switching) window.scrollTo(0, 0);
    if (name !== 'unlock') stopLockoutTicker();
    currentView = name;
    syncHistory(name);
    resetIdle();
  }

  // ---------- Botão voltar do Android (B2-01) ----------
  // Fora da tela inicial existe sempre UMA entrada extra no histórico (a "guarda").
  // O voltar consome essa entrada e dispara popstate, que repete a ação do botão
  // visível da tela atual. Se o app volta à tela inicial por outro caminho (Sair,
  // inatividade, app em segundo plano), a guarda é retirada com history.back(),
  // para que o voltar na tela inicial feche o app normalmente, com um toque só.

  let currentView = 'home';
  let guarded = Boolean(history.state && history.state.tarefinhas); // recarregou com a guarda
  let ignoreNextPop = false;

  function syncHistory(name) {
    if (name !== 'home' && !guarded) {
      history.pushState({ tarefinhas: true }, '');
      guarded = true;
    } else if (name === 'home' && guarded) {
      guarded = false;
      ignoreNextPop = true;
      history.back();
    }
  }

  const BACK_ACTION = {
    unlock: () => cancelUnlock(),
    tasks: () => exitProfile(profileById(session.current)),
    parent: () => goHome(),
  };

  window.addEventListener('popstate', () => {
    guarded = false;
    if (ignoreNextPop) {
      ignoreNextPop = false;
      return;
    }
    const action = BACK_ACTION[currentView];
    if (action) action();
  });

  function persist() {
    if (!Store.save(state)) toast('Não consegui salvar. Verifique o espaço do aparelho.');
  }

  function profileById(id) {
    return state.profiles.find((p) => p.id === id);
  }

  function toast(message) {
    const node = document.getElementById('toast');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { node.hidden = true; }, 3500);
  }

  function avatar(profile, cls) {
    return el('span', { class: cls, style: `--accent:${profile.color}`, 'aria-hidden': 'true' }, profile.avatar);
  }

  // ---------- Bloqueio automático (RNF03, RNF04) ----------

  function resetIdle() {
    clearTimeout(idleTimer);
    if (!session.current && !session.unlock) return; // já está na tela inicial
    idleTimer = setTimeout(goHome, INACTIVITY_MS);
  }

  ['pointerdown', 'keydown', 'wheel'].forEach((evt) =>
    document.addEventListener(evt, resetIdle, { passive: true }));

  // Fechou o app, trocou de app ou bloqueou a tela: volta para a tela inicial.
  document.addEventListener('visibilitychange', () => { if (document.hidden) goHome(); });
  window.addEventListener('pagehide', goHome);

  // ---------- Tela inicial (RF01) ----------

  function goHome() {
    session.current = null;
    session.unlock = null;
    clearTimeout(idleTimer);

    const grid = document.getElementById('profile-grid');
    grid.replaceChildren(...state.profiles.map((p) => el('button', {
      type: 'button',
      class: `profile-card${p.role === 'parent' ? ' is-parent' : ''}`,
      onclick: () => requestUnlock({
        target: p,
        minLevel: p.level,
        title: p.name,
        hints: {
          figures: 'Toque nos 3 bichinhos da sua senha',
          pin: 'Digite a senha do responsável',
        },
        onSuccess: () => openProfile(p),
        onCancel: goHome,
      }),
    }, avatar(p, 'profile-avatar'), el('span', { class: 'profile-name' }, p.name))));

    show('home');
  }

  function openProfile(profile) {
    session.current = profile.id;
    if (profile.role === 'parent') renderParent();
    else renderTasks();
  }

  // ---------- Senha: figuras ou PIN (RF02) ----------

  /** Maior nível que usa senha de figuras; acima dele só o PIN abre. */
  function maxFigureLevel() {
    return Math.max(0, ...state.profiles.filter((p) => p.secret.type === 'figures').map((p) => p.level));
  }

  function lockoutRemaining() {
    return Math.max(0, state.security.lockoutUntil - Date.now());
  }

  /**
   * Pede uma senha de nível >= minLevel.
   * req: { target, minLevel, title, hints: {figures, pin}, onSuccess(profile), onCancel }
   */
  function requestUnlock(req) {
    session.unlock = {
      ...req,
      mode: req.minLevel <= maxFigureLevel() ? 'figures' : 'pin',
      input: [],
      busy: false,
    };
    renderUnlock();
  }

  function renderUnlock({ shake = false } = {}) {
    const u = session.unlock;
    if (!u) return;
    const root = document.getElementById('view-unlock');
    const waitMs = lockoutRemaining();
    const locked = waitMs > 0;
    const isFigures = u.mode === 'figures';
    const len = isFigures ? FIGURE_LEN : PIN_LEN;

    const slots = el('div', {
      class: `slots${isFigures ? '' : ' pin'}${shake ? ' shake' : ''}`,
      'aria-label': `${u.input.length} de ${len}`,
    }, Array.from({ length: len }, (_, i) => {
      const filled = u.input[i] !== undefined;
      return el('span', { class: `slot${filled ? ' filled' : ''}` },
        filled ? (isFigures ? u.input[i] : '●') : '');
    }));

    const hint = locked
      ? `Muitas tentativas. Espere ${Math.ceil(waitMs / 1000)} segundos.`
      : u.hints[u.mode];

    root.replaceChildren(
      el('header', { class: 'topbar' },
        el('button', { type: 'button', class: 'btn-icon', 'aria-label': 'Voltar', onclick: cancelUnlock }, '←')),
      el('div', { class: 'unlock-head' },
        avatar(u.target, 'unlock-avatar'),
        el('h1', {}, u.title),
        el('p', { class: `hint${locked ? ' is-locked' : ''}` }, hint)),
      slots,
      isFigures ? figurePad(locked) : pinPad(locked),
      u.minLevel <= maxFigureLevel()
        ? el('button', { type: 'button', class: 'link-btn', onclick: switchMode },
          isFigures ? 'Sou o responsável' : 'Usar os bichinhos')
        : null,
    );

    if (document.getElementById('view-unlock').hidden) show('unlock');
    if (locked) startLockoutTicker();
  }

  function figurePad(locked) {
    return el('div', { class: 'pad-wrap' },
      el('div', { class: 'figure-pad' }, Store.ANIMALS.map((animal) =>
        el('button', {
          type: 'button', class: 'figure-btn', disabled: locked,
          'aria-label': `Bichinho ${animal}`, onclick: () => pushInput(animal),
        }, animal))),
      el('div', { class: 'pad-actions' },
        el('button', {
          type: 'button', class: 'btn', disabled: locked || !session.unlock.input.length,
          onclick: popInput,
        }, '⌫ Apagar')));
  }

  function pinPad(locked) {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', null, '0', '⌫'];
    return el('div', { class: 'pad-wrap' },
      el('div', { class: 'figure-pad pin-pad' }, keys.map((k) => {
        if (k === null) return el('span');
        const isBack = k === '⌫';
        return el('button', {
          type: 'button', class: 'figure-btn pin-btn', disabled: locked,
          'aria-label': isBack ? 'Apagar' : k,
          onclick: isBack ? popInput : () => pushInput(k),
        }, k);
      })));
  }

  /** Desiste da senha. Zera o pedido antes, para uma conferência pendente não abrir nada. */
  function cancelUnlock() {
    const u = session.unlock;
    session.unlock = null;
    if (u && u.onCancel) u.onCancel();
    else goHome();
  }

  function switchMode() {
    const u = session.unlock;
    u.mode = u.mode === 'figures' ? 'pin' : 'figures';
    u.input = [];
    renderUnlock();
  }

  function pushInput(value) {
    const u = session.unlock;
    if (!u || u.busy || lockoutRemaining()) return;
    const len = u.mode === 'figures' ? FIGURE_LEN : PIN_LEN;
    u.input.push(value);
    renderUnlock();
    if (u.input.length === len) {
      u.busy = true;
      setTimeout(verify, 180); // deixa ver o último item antes de conferir
    }
  }

  function popInput() {
    const u = session.unlock;
    if (!u || u.busy) return;
    u.input.pop();
    renderUnlock();
  }

  function verify() {
    const u = session.unlock;
    if (!u) return;
    const typed = u.input;
    const match = state.profiles.find((p) => {
      if (p.level < u.minLevel || p.secret.type !== u.mode) return false;
      if (p.secret.type === 'pin') return typed.join('') === p.secret.value;
      return p.secret.value.length === typed.length && p.secret.value.every((v, i) => v === typed[i]);
    });

    if (match) {
      state.security.attempts = 0;
      state.security.lockoutUntil = 0;
      persist();
      session.unlock = null;
      u.onSuccess(match);
      return;
    }

    // Erro: mesma resposta para senha errada e para senha de nível insuficiente.
    state.security.attempts += 1;
    if (state.security.attempts >= MAX_ATTEMPTS) {
      state.security.attempts = 0;
      state.security.lockoutUntil = Date.now() + LOCKOUT_MS;
    }
    persist();
    u.input = [];
    u.busy = false;
    if (navigator.vibrate) navigator.vibrate(200);
    renderUnlock({ shake: true });
  }

  function startLockoutTicker() {
    if (lockoutTicker) return;
    lockoutTicker = setInterval(() => {
      if (!lockoutRemaining()) stopLockoutTicker();
      renderUnlock();
    }, 1000);
  }

  function stopLockoutTicker() {
    clearInterval(lockoutTicker);
    lockoutTicker = null;
  }

  // ---------- Lista de tarefas (RF03, RF04, RF05, RF11, RF12) ----------

  function renderTasks() {
    const profile = profileById(session.current);
    const today = Util.todayISO();
    const items = Tasks.forProfile(state, profile.id, today);
    const active = items.filter((i) => i.status !== Tasks.OVERDUE);
    const doneCount = active.filter((i) => i.status === Tasks.DONE).length;
    const root = document.getElementById('view-tasks');

    // Perfis abaixo deste que ele pode abrir com a própria senha (RF11).
    const lowerProfiles = profile.lockedIn ? [] : state.profiles.filter(
      (p) => p.role === 'child' && p.level < profile.level);

    root.replaceChildren(
      el('header', { class: 'topbar' },
        el('div', { class: 'who' },
          avatar(profile, 'who-avatar'),
          el('div', { class: 'who-text' },
            el('h1', {}, `Olá, ${profile.name}!`),
            el('p', { class: 'date' }, Util.formatLong(today)))),
        el('button', { type: 'button', class: 'btn-exit', onclick: () => exitProfile(profile) },
          el('span', { 'aria-hidden': 'true' }, '🚪'), 'Sair')),

      lowerProfiles.length
        ? el('div', { class: 'shortcuts' }, lowerProfiles.map((p) =>
          el('button', { type: 'button', class: 'btn-soft', onclick: () => openLowerProfile(profile, p) },
            avatar(p, 'mini-avatar'), `Abrir o perfil de ${p.name}`)))
        : null,

      active.length
        ? el('div', { class: 'progress' },
          el('div', { class: 'progress-label' },
            doneCount === active.length ? 'Tudo feito hoje! 🎉' : `${doneCount} de ${active.length} feitas`),
          el('div', {
            class: 'progress-bar', role: 'progressbar',
            'aria-valuemin': '0', 'aria-valuemax': String(active.length), 'aria-valuenow': String(doneCount),
          }, el('div', { class: 'progress-fill', style: `width:${(doneCount / active.length) * 100}%` })))
        : null,

      items.length
        ? el('ul', { class: `task-list ${profile.layout === 'icons' ? 'icons' : 'text'}` },
          items.map((item) => taskItem(item)))
        : el('div', { class: 'empty' }, el('span', { 'aria-hidden': 'true' }, '🎈'), 'Nenhuma tarefa para hoje!'),
    );

    show('tasks');
  }

  function taskItem({ task, status }) {
    const overdue = status === Tasks.OVERDUE;
    const done = status === Tasks.DONE;
    return el('li', {},
      el('button', {
        type: 'button',
        class: `task ${status}`,
        role: 'checkbox',
        'aria-checked': String(done),
        'aria-disabled': overdue ? 'true' : null,
        onclick: () => onToggle(task, overdue),
      },
      el('span', { class: 'task-icon', 'aria-hidden': 'true' }, task.icon),
      el('span', { class: 'task-body' },
        el('span', { class: 'task-title' }, task.title),
        overdue ? el('span', { class: 'task-note' }, `⚠️ Atrasada: o prazo era ${Util.formatShort(task.end)}`) : null),
      el('span', { class: 'task-check', 'aria-hidden': 'true' }, done ? '✓' : overdue ? '!' : '')));
  }

  function onToggle(task, overdue) {
    if (overdue) {
      toast('Essa tarefa está atrasada. Fale com o responsável.');
      return;
    }
    if (Tasks.toggle(state, task, Util.todayISO())) {
      persist();
      renderTasks();
    }
  }

  function exitProfile(profile) {
    if (!profile.lockedIn) {
      goHome();
      return;
    }
    // Perfil "no cercadinho" (RF12): só sai com a chave de alguém de nível acima.
    const above = state.profiles.filter((p) => p.level > profile.level);
    const minLevel = Math.min(...above.map((p) => p.level));
    const helpers = above.filter((p) => p.role === 'child').map((p) => p.name);
    requestUnlock({
      target: profile,
      minLevel,
      title: 'Hora de sair?',
      hints: {
        figures: helpers.length
          ? `Chame ${helpers.join(' ou ')} ou o responsável para colocar a senha`
          : 'Chame o responsável',
        pin: 'Digite a senha do responsável',
      },
      onSuccess: goHome,
      onCancel: renderTasks,
    });
  }

  function openLowerProfile(current, target) {
    requestUnlock({
      target,
      minLevel: current.level, // com a senha da própria irmã mais velha (RF11)
      title: `Abrir o perfil de ${target.name}`,
      hints: { figures: 'Use a sua senha de bichinhos', pin: 'Digite a senha do responsável' },
      onSuccess: () => openProfile(target),
      onCancel: renderTasks,
    });
  }

  // ---------- Área do responsável (RF06, RF10) ----------

  function renderParent() {
    const today = Util.todayISO();
    const kids = state.profiles.filter((p) => p.role === 'child');
    const overdue = kids.flatMap((kid) => Tasks.forProfile(state, kid.id, today)
      .filter((i) => i.status === Tasks.OVERDUE)
      .map((i) => ({ ...i, kid })));
    const root = document.getElementById('view-parent');

    root.replaceChildren(
      el('header', { class: 'topbar' },
        el('div', { class: 'who' },
          avatar(profileById(session.current), 'who-avatar'),
          el('div', { class: 'who-text' }, el('h1', {}, 'Área do responsável'))),
        el('button', { type: 'button', class: 'btn-exit', onclick: goHome },
          el('span', { 'aria-hidden': 'true' }, '🚪'), 'Sair')),

      el('section', { class: 'card' },
        el('h2', {}, 'Abrir um perfil'),
        kids.map((kid) => el('div', { class: 'row' },
          avatar(kid, 'mini-avatar'),
          el('div', { class: 'row-main' }, kid.name),
          el('button', { type: 'button', class: 'btn', onclick: () => openProfile(kid) }, 'Abrir')))),

      el('section', { class: 'card' },
        el('h2', {}, 'Tarefas atrasadas'),
        overdue.length
          ? overdue.map(({ task, kid }) => el('div', { class: 'row' },
            el('span', { class: 'row-icon', 'aria-hidden': 'true' }, task.icon),
            el('div', { class: 'row-main' },
              el('div', { class: 'row-title' }, task.title),
              el('div', { class: 'muted' }, `${kid.name} · prazo era ${Util.formatShort(task.end)}`)),
            el('div', { class: 'row-actions' },
              el('button', { type: 'button', class: 'btn primary', onclick: () => forceComplete(task) }, 'Concluir'),
              el('button', { type: 'button', class: 'btn danger', onclick: () => removeTask(task) }, 'Remover'))))
          : el('p', { class: 'muted' }, 'Nenhuma tarefa atrasada 👍')),

      el('section', { class: 'card' },
        el('h2', {}, 'Senhas atuais'),
        kids.map((kid) => el('div', { class: 'row' },
          avatar(kid, 'mini-avatar'),
          el('div', { class: 'row-main' }, kid.name),
          el('span', { class: 'figures-inline' }, kid.secret.value.join(' ')))),
        el('p', { class: 'muted small' }, 'A troca de senhas chega na próxima versão.')),

      el('section', { class: 'card soon' },
        el('h2', {}, 'Em construção'),
        el('p', { class: 'muted' },
          'Criar, editar e excluir tarefas, escolher os dias da semana e prazos, e trocar nomes, cores e senhas.')),
    );

    show('parent');
  }

  function forceComplete(task) {
    Tasks.forceComplete(state, task);
    persist();
    toast(`“${task.title}” marcada como feita.`);
    renderParent();
  }

  function removeTask(task) {
    if (!window.confirm(`Remover a tarefa “${task.title}”?`)) return;
    Tasks.remove(state, task.id);
    persist();
    toast('Tarefa removida.');
    renderParent();
  }

  // ---------- Início ----------

  // Outra aba/janela alterou os dados: recarrega o estado.
  window.addEventListener('storage', () => { state = Store.load(); goHome(); });

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  goHome();
})();
