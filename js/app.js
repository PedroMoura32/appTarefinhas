/* Telas e fluxo do app: perfis, senha de figuras, lista de tarefas e bloqueio. */
(function () {
  'use strict';

  const { el, fill } = Util;

  const INACTIVITY_MS = 2 * 60 * 1000; // RNF04: volta à tela inicial após 2 min parado
  const MAX_ATTEMPTS = 5;               // erros seguidos antes de travar
  const LOCKOUT_MS = 30 * 1000;
  const FIGURE_LEN = 3;
  const PIN_LEN = 4;

  let state = Store.load();
  const session = { current: null, unlock: null, parentKid: null, secretEdit: null, profileDraft: null };
  let idleTimer = null;
  let lockoutTicker = null;

  // ---------- Infra ----------

  const VIEWS = ['home', 'login', 'unlock', 'tasks', 'game', 'parent', 'secret', 'profile', 'editor'];

  function show(name) {
    const target = document.getElementById(`view-${name}`);
    const switching = target.hidden;
    VIEWS.forEach((v) => { document.getElementById(`view-${v}`).hidden = v !== name; });
    if (switching) window.scrollTo(0, 0);
    if (name !== 'unlock' && name !== 'secret') stopLockoutTicker();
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
    game: () => exitProfile(profileById(session.current)),
    parent: () => goHome(),
    secret: () => closeSecretEditor(),
    profile: () => closeProfileEditor(),
    editor: () => closeEditor(),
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

  /**
   * B6-03: botão redondo de voltar com uma seta desenhada (SVG de traço arredondado,
   * na cor do texto), no lugar do caractere "←", que ficava fino e torto em cada aparelho.
   */
  function backButton(onclick) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '28');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M19 12H5M11 5.5 4.5 12l6.5 6.5');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return el('button', { type: 'button', class: 'btn-icon btn-back', 'aria-label': 'Voltar', onclick }, svg);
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
  // Foi para o segundo plano: volta à tela inicial. (As tarefas chegam sozinhas da nuvem.)
  document.addEventListener('visibilitychange', () => { if (document.hidden) goHome(); });
  window.addEventListener('pagehide', goHome);

  // ---------- Tela inicial (RF01) ----------

  function goHome() {
    session.current = null;
    stopGameTimers();
    if (drag) endDrag(); // inatividade ou app em segundo plano no meio do arrasto: só solta
    session.unlock = null;
    session.secretEdit = null;
    session.profileDraft = null;
    session.draft = null;
    clearTimeout(idleTimer);
    Confetti.stop();

    // B6-02: o acesso do responsável aparece como "Área do Responsável" (só o rótulo;
    // o nome guardado do perfil não muda, então não precisa migrar dados salvos).
    const label = (p) => (p.role === 'parent' ? 'Área do Responsável' : p.name);
    const unlockProfile = (p) => requestUnlock({
      target: p,
      minLevel: p.level,
      title: label(p),
      hints: {
        figures: p.secret.type === 'none'
          ? callHelpers(p, p.level) // Isabela: quem abre é a irmã mais velha ou o responsável
          : 'Toque nos 3 bichinhos da sua senha',
        pin: 'Digite a senha do responsável',
      },
      onSuccess: () => openProfile(p),
      onCancel: goHome,
    });

    // B6-11: a grade mostra só as crianças; o responsável vira um botão discreto no rodapé.
    const grid = document.getElementById('profile-grid');
    grid.replaceChildren(...state.profiles.filter((p) => p.role !== 'parent').map((p) => el('button', {
      type: 'button',
      class: 'profile-card',
      onclick: () => unlockProfile(p),
    }, avatar(p, 'profile-avatar'), el('span', { class: 'profile-name' }, label(p)))));

    const parent = state.profiles.find((p) => p.role === 'parent');
    document.getElementById('parent-slot').replaceChildren(...(parent ? [el('button', {
      type: 'button',
      id: 'parent-btn',
      class: 'parent-btn',
      onclick: () => unlockProfile(parent),
    }, el('span', { class: 'parent-btn-icon', 'aria-hidden': 'true' }, parent.avatar), label(parent))] : []));

    // B7-01: aparelho ainda sem a conta da família -> tela de login no lugar da inicial.
    if (Cloud.needsLogin()) {
      showLogin();
      return;
    }
    show('home');
  }

  // ---------- Login da conta da família (B7-01) ----------

  let loginBusy = false;

  function showLogin() {
    const error = document.getElementById('login-error');
    if (currentView !== 'login') { error.hidden = true; error.textContent = ''; }
    show('login');
  }

  document.getElementById('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (loginBusy) return;
    const email = document.getElementById('login-email');
    const password = document.getElementById('login-password');
    const error = document.getElementById('login-error');
    const button = document.getElementById('login-submit');
    if (!email.value.trim() || !password.value) {
      error.textContent = 'Preencha o e-mail e a senha.';
      error.hidden = false;
      return;
    }
    loginBusy = true;
    button.disabled = true;
    button.textContent = 'Entrando…';
    error.hidden = true;
    Cloud.signIn(email.value, password.value)
      .then(() => { password.value = ''; }) // a troca de tela vem pelo Cloud.onChange
      .catch((err) => {
        error.textContent = Cloud.messageFor(err);
        error.hidden = false;
      })
      .finally(() => {
        loginBusy = false;
        button.disabled = false;
        button.textContent = 'Entrar';
      });
  });

  Cloud.onChange(() => {
    if (Cloud.hasTasks()) { startCloudTasks(); startCloudMarks(); startCloudProfiles(); }
    else { stopCloudTasks(); stopCloudMarks(); stopCloudProfiles(); }
    if (Cloud.needsLogin()) {
      if (currentView !== 'login') goHome(); // saiu da conta: volta para o login
    } else if (currentView === 'login') {
      goHome();
    } else if (currentView === 'parent') {
      renderParent(); // mostra o e-mail da conta
    }
  });

  function signOutFamily() {
    Cloud.signOut().catch((err) => console.warn('[Tarefinhas] Falha ao sair da conta', err));
  }

  /** "Chame Laura ou o responsável para colocar a senha": quem, entre as filhas, tem chave de nível >= minLevel. */
  function callHelpers(target, minLevel) {
    const names = state.profiles
      .filter((p) => p.role === 'child' && p.id !== target.id && p.level >= minLevel && p.secret.type !== 'none')
      .map((p) => p.name);
    return names.length ? `Chame ${names.join(' ou ')} ou o responsável para colocar a senha` : 'Chame o responsável';
  }

  function openProfile(profile) {
    session.current = profile.id;
    scrollToNow = true; // B3-07: ao abrir, rola até o bloco de agora
    if (profile.role === 'parent') renderParent();
    else if (profile.mode === 'game') renderGame(); // B5-05: Isabela vai direto ao minijogo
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
    const hint = locked
      ? `Muitas tentativas. Espere ${Math.ceil(waitMs / 1000)} segundos.`
      : u.hints[u.mode];

    fill(root,
      el('header', { class: 'topbar' },
        backButton(cancelUnlock)),
      el('div', { class: 'unlock-head' },
        avatar(u.target, 'unlock-avatar'),
        el('h1', {}, u.title),
        el('p', { class: `hint${locked ? ' is-locked' : ''}` }, hint)),
      slotsRow(u.input, isFigures, shake),
      isFigures
        ? figurePad({ locked, canErase: u.input.length > 0, onPick: pushInput, onErase: popInput })
        : pinPad({ locked, onPick: pushInput, onErase: popInput }),
      u.minLevel <= maxFigureLevel()
        ? el('button', { type: 'button', class: 'link-btn', onclick: switchMode },
          isFigures ? 'Sou o responsável' : 'Usar os bichinhos')
        : null,
    );

    if (document.getElementById('view-unlock').hidden) show('unlock');
    if (locked) startLockoutTicker();
  }

  // Peças da senha, usadas ao entrar (unlock) e ao trocar senha (secret).

  /** Casinhas que vão sendo preenchidas: bichinhos aparecem, números viram ●. */
  function slotsRow(input, isFigures, shake) {
    const len = isFigures ? FIGURE_LEN : PIN_LEN;
    return el('div', {
      class: `slots${isFigures ? '' : ' pin'}${shake ? ' shake' : ''}`,
      'aria-label': `${input.length} de ${len}`,
    }, Array.from({ length: len }, (_, i) => {
      const filled = input[i] !== undefined;
      return el('span', { class: `slot${filled ? ' filled' : ''}` },
        filled ? (isFigures ? input[i] : '●') : '');
    }));
  }

  function figurePad({ locked, canErase, onPick, onErase }) {
    return el('div', { class: 'pad-wrap' },
      el('div', { class: 'figure-pad' }, Store.ANIMALS.map((animal) =>
        el('button', {
          type: 'button', class: 'figure-btn', disabled: locked,
          'aria-label': `Bichinho ${animal}`, onclick: () => onPick(animal),
        }, animal))),
      el('div', { class: 'pad-actions' },
        el('button', {
          type: 'button', class: 'btn', disabled: locked || !canErase, onclick: onErase,
        }, '⌫ Apagar')));
  }

  function pinPad({ locked, onPick, onErase }) {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', null, '0', '⌫'];
    return el('div', { class: 'pad-wrap' },
      el('div', { class: 'figure-pad pin-pad' }, keys.map((k) => {
        if (k === null) return el('span');
        const isBack = k === '⌫';
        return el('button', {
          type: 'button', class: 'figure-btn pin-btn', disabled: locked,
          'aria-label': isBack ? 'Apagar' : k,
          onclick: isBack ? onErase : () => onPick(k),
        }, k);
      })));
  }

  function sameSequence(a, b) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }

  function secretMatches(secret, typed) {
    return secret.type === 'pin' ? typed.join('') === secret.value : sameSequence(secret.value, typed);
  }

  /** Erro de senha: conta para a trava de 5 erros seguidos. */
  function registerFailure() {
    state.security.attempts += 1;
    if (state.security.attempts >= MAX_ATTEMPTS) {
      state.security.attempts = 0;
      state.security.lockoutUntil = Date.now() + LOCKOUT_MS;
    }
    persist();
    if (navigator.vibrate) navigator.vibrate(200);
  }

  function clearFailures() {
    state.security.attempts = 0;
    state.security.lockoutUntil = 0;
    persist();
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
    const match = state.profiles.find((p) =>
      p.level >= u.minLevel && p.secret.type === u.mode && secretMatches(p.secret, u.input));

    if (match) {
      clearFailures();
      session.unlock = null;
      u.onSuccess(match);
      return;
    }

    // Erro: mesma resposta para senha errada e para senha de nível insuficiente.
    registerFailure();
    u.input = [];
    u.busy = false;
    renderUnlock({ shake: true });
  }

  function startLockoutTicker() {
    if (lockoutTicker) return;
    lockoutTicker = setInterval(() => {
      if (!lockoutRemaining()) stopLockoutTicker();
      if (currentView === 'secret') renderSecretEditor();
      else renderUnlock();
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

    // Outros perfis que ela pode abrir com a própria senha (RF11): Laura abre Anna e Isabela.
    // Quem não tem senha própria (Isabela) não ganha atalhos: não tem chave para abrir ninguém.
    const lowerProfiles = profile.lockedIn || profile.secret.type === 'none' ? [] : state.profiles.filter(
      (p) => p.role === 'child' && p.id !== profile.id && p.level <= profile.level);

    fill(root,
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

      starsRow(profile, today),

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
        ? taskArea(profile, today)
        : state.catalog.status === 'none'
          ? el('div', { class: 'empty', id: 'no-catalog' }, el('span', { 'aria-hidden': 'true' }, '📡'),
            'Ainda não consegui buscar as tarefas. Conecte à internet: elas aparecem sozinhas.')
          : el('div', { class: 'empty' }, el('span', { 'aria-hidden': 'true' }, '🎈'), 'Nenhuma tarefa para hoje!'),
    );

    show('tasks');
    scrollToCurrentBlock();
  }

  /**
   * B3-06: tarefas em blocos Manhã → Tarde → Noite → A qualquer hora, com cabeçalho de ícone
   * e cor (a Anna ainda não lê). Atrasadas num bloco vermelho próprio, no topo. Cada bloco é
   * uma lista separada, então arrastar (B6-04) só troca tarefas dentro do mesmo bloco.
   * Enquanto nenhuma tarefa da filha tem "periodo", a lista continua corrida como antes.
   */
  function taskArea(profile, today) {
    const listClass = `task-list ${profile.layout === 'icons' ? 'icons' : 'text'}`;
    const g = Tasks.blocksFor(state, profile.id, today);
    shownPeriod = null;
    if (!g.blocks) return el('ul', { class: listClass }, g.items.map((item) => taskItem(item)));

    // B3-07: o bloco do horário de agora fica em evidência (selo "Agora"); os que já passaram
    // ficam apagados só quando estão completos — um pendente da manhã continua bem visível.
    const now = Tasks.periodAt();
    shownPeriod = now;
    const order = ['manha', 'tarde', 'noite'];
    const block = (id, icon, label, items, emptyText) => {
      const done = items.length > 0 && items.every((i) => i.status === Tasks.DONE);
      const isNow = id === now;
      const past = order.includes(id) && order.indexOf(id) < order.indexOf(now);
      const cls = `task-block block-${id}${done ? ' all-done' : ''}${isNow ? ' is-now' : ''}${past ? ' is-past' : ''}`;
      return el('section', { class: cls, 'data-block': id },
        el('h2', { class: 'block-head' },
          el('span', { class: 'block-icon', 'aria-hidden': 'true' }, icon),
          el('span', { class: 'block-label' }, label),
          isNow ? el('span', { class: 'block-now' }, 'Agora') : null,
          done ? el('span', { class: 'block-done', 'aria-label': 'tudo feito' }, '✅') : null),
        items.length
          ? el('ul', { class: listClass }, items.map((item) => taskItem(item)))
          : el('p', { class: 'block-empty' }, emptyText));
    };

    return el('div', { class: 'task-blocks' },
      g.overdue.length ? block('atrasadas', '⚠️', 'Ficou para trás', g.overdue, '') : null,
      g.blocks.map((b) => block(b.id, b.icon, b.label, b.items, 'Nada por aqui hoje 🎈')));
  }

  // B3-07: estado do destaque do horário
  let scrollToNow = false;  // rolar até o bloco de agora na próxima tela de tarefas
  let shownPeriod = null;   // período destacado na tela atual (null = lista sem blocos)

  /**
   * Ao abrir o perfil, rola até o bloco de agora (ex.: à noite, pula a Manhã lá em cima).
   * Não rola se houver atrasada — o bloco dela fica no topo e não pode passar despercebido.
   */
  function scrollToCurrentBlock() {
    if (!scrollToNow) return;
    scrollToNow = false;
    const root = document.getElementById('view-tasks');
    const target = root.querySelector('.task-block.is-now');
    if (!target || root.querySelector('.block-atrasadas') || target.dataset.block === 'manha') return;
    target.scrollIntoView({ block: 'start', behavior: 'auto' });
  }

  // Na virada (12:00 e 18:00) com o app aberto, o destaque muda sozinho.
  setInterval(() => {
    if (currentView !== 'tasks' || !session.current || drag || shownPeriod === null) return;
    if (Tasks.periodAt() !== shownPeriod) renderTasks();
  }, 10 * 1000);

  /** B5-01: fileira com as estrelas da semana (segunda a domingo). */
  function starsRow(profile, today) {
    const week = Tasks.weekStars(state, profile.id, today);
    const count = week.filter((d) => d.earned).length;
    return el('div', { class: 'stars', id: 'week-stars' },
      el('div', { class: 'stars-label' }, count === 1 ? '1 estrela nesta semana' : `${count} estrelas nesta semana`),
      el('div', { class: 'stars-row' }, week.map((d) => el('span', {
        class: `star-day${d.earned ? ' earned' : ''}${d.today ? ' today' : ''}${d.future ? ' future' : ''}`,
        'data-day': d.iso,
        'aria-label': `${Tasks.DAY_LABELS[d.weekday]}: ${d.earned ? 'ganhou estrela' : 'sem estrela'}`,
      },
      el('span', { class: 'star', 'aria-hidden': 'true' }, d.earned ? '⭐' : '☆'),
      el('span', { class: 'star-dow', 'aria-hidden': 'true' }, Tasks.DAY_LABELS[d.weekday])))));
  }

  function taskItem({ task, status }) {
    const overdue = status === Tasks.OVERDUE;
    const done = status === Tasks.DONE;
    return el('li', { class: overdue ? 'task-item' : 'task-item movable', 'data-task-id': task.id },
      // B6-04: puxador para segurar e arrastar (as atrasadas ficam fixas no topo).
      overdue ? null : el('span', {
        class: 'drag-handle',
        role: 'img',
        'aria-label': `Segure e arraste para mudar ${task.title} de lugar`,
        title: 'Segure e arraste para mudar de lugar',
        onpointerdown: (e) => startDrag(e),
      }, '⠿'),
      // B6-06: só a bolinha marca. Tocar no resto do cartão não marca (evita marcar sem
      // querer); só faz a bolinha "pulsar", mostrando onde tocar.
      el('div', { class: `task ${status}`, onclick: (e) => hintCheck(e.currentTarget) },
        el('span', { class: 'task-icon', 'aria-hidden': 'true' }, task.icon),
        el('span', { class: 'task-body' },
          el('span', { class: 'task-title' }, task.title),
          overdue ? el('span', { class: 'task-note' }, `⚠️ Atrasada: o prazo era ${Util.formatShort(task.end)}`) : null),
        el('button', {
          type: 'button',
          class: 'task-check',
          role: 'checkbox',
          'aria-checked': String(done),
          'aria-disabled': overdue ? 'true' : null,
          'aria-label': overdue ? `${task.title} (atrasada)` : `Marcar ${task.title} como feita`,
          onclick: (e) => { e.stopPropagation(); onToggle(task, overdue, e.currentTarget); },
        }, done ? '✓' : overdue ? '!' : '')));
  }

  /** Tocou no cartão fora da bolinha: a bolinha pulsa para mostrar onde marcar. */
  function hintCheck(card) {
    const check = card.querySelector('.task-check');
    if (!check) return;
    check.classList.remove('hint');
    void check.offsetWidth; // reinicia a animação se tocar de novo
    check.classList.add('hint');
  }

  // ---------- Arrastar para reorganizar (B6-04) ----------
  // Segurar o puxador ⠿ "levanta" a tarefa (depois de um instante ou ao começar a
  // mexer o dedo); arrastando, ela troca de lugar com a tarefa que estiver embaixo do
  // dedo — funciona tanto na lista quanto na grade de ícones. Ao soltar, a ordem nova
  // fica salva no aparelho (Tasks.reorder) e a lista é redesenhada.

  const DRAG_HOLD_MS = 180;
  const DRAG_START_PX = 6;
  const EDGE_SCROLL_PX = 70;
  let drag = null;

  function startDrag(e) {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const handle = e.currentTarget;
    const item = handle.closest('li');
    e.preventDefault();
    try { handle.setPointerCapture(e.pointerId); } catch (_) { /* navegador antigo */ }
    drag = {
      handle, item, list: item.parentElement, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      lifted: false, timer: setTimeout(() => liftDrag(), DRAG_HOLD_MS), raf: 0, before: '',
    };
    handle.addEventListener('pointermove', onDragMove);
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    handle.addEventListener('lostpointercapture', endDrag);
  }

  function liftDrag() {
    if (!drag || drag.lifted) return;
    const rect = drag.item.getBoundingClientRect();
    drag.lifted = true;
    drag.grabX = drag.x - rect.left;
    drag.grabY = drag.y - rect.top;
    drag.before = movableIds(drag.list).join();
    drag.item.classList.add('dragging');
    drag.list.classList.add('is-sorting');
    if (navigator.vibrate) navigator.vibrate(15);
    drag.raf = requestAnimationFrame(dragFrame);
  }

  function onDragMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.lifted && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > DRAG_START_PX) {
      clearTimeout(drag.timer);
      liftDrag();
    }
  }

  /** A cada quadro: troca de lugar com a tarefa embaixo do dedo, segue o dedo e rola a tela nas bordas. */
  function dragFrame() {
    if (!drag || !drag.lifted) return;
    const { item, list } = drag;
    const target = [...list.querySelectorAll(':scope > li.movable')].find((li) => {
      if (li === item) return false;
      const r = li.getBoundingClientRect();
      return drag.x >= r.left && drag.x <= r.right && drag.y >= r.top && drag.y <= r.bottom;
    });
    if (target) {
      // Move os vizinhos, nunca o item arrastado: tirá-lo do DOM, mesmo por um instante,
      // faria o navegador soltar o dedo (perde o pointer capture) no meio do arrasto.
      const after = Boolean(item.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
      let node;
      do {
        node = after ? item.nextElementSibling : item.previousElementSibling;
        list.insertBefore(node, after ? item : item.nextSibling);
      } while (node !== target);
    }
    item.style.transform = '';
    const home = item.getBoundingClientRect();
    item.style.transform = `translate(${drag.x - drag.grabX - home.left}px, ${drag.y - drag.grabY - home.top}px)`;

    if (drag.y < EDGE_SCROLL_PX) window.scrollBy(0, -8);
    else if (drag.y > window.innerHeight - EDGE_SCROLL_PX) window.scrollBy(0, 8);
    resetIdle();
    drag.raf = requestAnimationFrame(dragFrame);
  }

  const movableIds = (list) => [...list.querySelectorAll(':scope > li.movable')].map((li) => li.dataset.taskId);

  function endDrag() {
    if (!drag) return;
    const d = drag;
    drag = null;
    clearTimeout(d.timer);
    cancelAnimationFrame(d.raf);
    d.handle.removeEventListener('pointermove', onDragMove);
    d.handle.removeEventListener('pointerup', endDrag);
    d.handle.removeEventListener('pointercancel', endDrag);
    d.handle.removeEventListener('lostpointercapture', endDrag);
    try { d.handle.releasePointerCapture(d.pointerId); } catch (_) { /* já solta */ }
    d.item.classList.remove('dragging');
    d.item.style.transform = '';
    d.list.classList.remove('is-sorting');
    if (!d.lifted || !session.current) return;

    const ids = movableIds(d.list);
    if (ids.join() === d.before) return; // soltou no mesmo lugar
    if (Tasks.reorder(state, session.current, ids)) persist();
    renderTasks();
  }

  function onToggle(task, overdue, button) {
    if (overdue) {
      toast('Essa tarefa está atrasada. Procure o papai ou a mamãe.');
      return;
    }
    const today = Util.todayISO();
    // Posição do botão antes de redesenhar a lista (o confete sai dali).
    const rect = button ? button.getBoundingClientRect() : null;
    const hadStar = Tasks.weekStars(state, session.current, today).some((d) => d.today && d.earned);
    if (!Tasks.toggle(state, task, today)) return;
    // B5-01: a estrela de hoje acompanha o que foi marcado (desmarcar tira a estrela de hoje).
    const hasStar = Tasks.updateStar(state, session.current, today);
    persist();
    sendMark(task, today, hasStar); // B7-03: os outros aparelhos veem na hora
    renderTasks();

    // B5-02: confete só ao marcar (desmarcar não comemora); mais confete quando acaba tudo.
    if (Tasks.statusFor(state, task, today) !== Tasks.DONE) return;
    if (hasStar) {
      Confetti.burst(window.innerWidth / 2, window.innerHeight * 0.35, 120);
      if (!hadStar) toast('Você ganhou a estrela de hoje! ⭐');
    } else if (rect) {
      Confetti.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 40);
    }
  }

  function exitProfile(profile) {
    if (!profile.lockedIn) {
      goHome();
      return;
    }
    // Perfil "no cercadinho" (RF12): só sai com a chave de alguém de nível acima.
    // Quem não tem senha própria (Isabela) sai com a mesma chave que abre o perfil dela.
    const minLevel = profile.secret.type === 'none'
      ? profile.level
      : Math.min(...state.profiles.filter((p) => p.level > profile.level).map((p) => p.level));
    requestUnlock({
      target: profile,
      minLevel,
      title: 'Hora de sair?',
      hints: {
        figures: callHelpers(profile, minLevel),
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
    const taskKids = kids.filter((p) => p.mode !== 'game'); // B5-05: a Isabela joga, não tem tarefas
    if (!taskKids.some((k) => k.id === session.parentKid)) session.parentKid = taskKids[0].id;
    const selected = profileById(session.parentKid);
    const kidTasks = state.tasks.filter((t) => t.profileId === selected.id);
    const overdue = taskKids.flatMap((kid) => Tasks.forProfile(state, kid.id, today)
      .filter((i) => i.status === Tasks.OVERDUE)
      .map((i) => ({ ...i, kid })));
    const root = document.getElementById('view-parent');

    fill(root,
      el('header', { class: 'topbar' },
        el('div', { class: 'who' },
          avatar(profileById(session.current), 'who-avatar'),
          el('div', { class: 'who-text' }, el('h1', {}, 'Área do responsável'))),
        el('button', { type: 'button', class: 'btn-exit', onclick: goHome },
          el('span', { 'aria-hidden': 'true' }, '🚪'), 'Sair')),

      el('section', { class: 'card', id: 'manage-profiles' },
        el('h2', {}, 'Perfis'),
        kids.map((kid) => el('div', { class: 'row compact', 'data-profile-id': kid.id },
          avatar(kid, 'mini-avatar'),
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title' }, kid.name),
            el('div', { class: 'muted small week-count' }, (() => {
              if (kid.mode === 'game') return '🧩 Minijogo dos bichinhos';
              const n = Tasks.weekStars(state, kid.id, today).filter((d) => d.earned).length;
              return `⭐ ${n} nesta semana`;
            })()),
            // B7-03: o que ela já fez hoje (sincronizado entre os aparelhos)
            kid.mode === 'game' ? null : el('div', { class: 'muted small today-count' }, (() => {
              const items = Tasks.forProfile(state, kid.id, today).filter((i) => i.status !== Tasks.OVERDUE);
              const done = items.filter((i) => i.status === Tasks.DONE).length;
              return items.length ? `✅ ${done} de ${items.length} feitas hoje` : 'Nenhuma tarefa hoje';
            })())),
          el('div', { class: 'row-actions' },
            el('button', {
              type: 'button', class: 'btn btn-sq edit-profile', title: 'Editar perfil',
              'aria-label': `Editar perfil de ${kid.name}`, onclick: () => openProfileEditor(kid),
            }, '✏️'),
            el('button', { type: 'button', class: 'btn open-profile', onclick: () => openProfile(kid) }, 'Abrir'))))),

      el('section', { class: 'card', id: 'manage-tasks' },
        el('h2', {}, 'Tarefas'),
        catalogInfo(),
        el('div', { class: 'chips' }, taskKids.map((kid) => el('button', {
          type: 'button',
          class: `chip${kid.id === selected.id ? ' is-on' : ''}`,
          'aria-pressed': String(kid.id === selected.id),
          onclick: () => { session.parentKid = kid.id; renderParent(); },
        }, `${kid.avatar} ${kid.name}`))),
        // B7-04: o formulário grava na nuvem; sem a conta da família conectada, só leitura
        Cloud.hasTasks()
          ? el('button', { type: 'button', class: 'btn primary new-task-btn', id: 'new-task-btn', onclick: () => openEditor(null) },
            `➕ Nova tarefa para ${selected.name}`)
          : null,
        kidTasks.length
          ? kidTasks.map((task) => manageRow(task, today))
          : el('p', { class: 'muted' }, `${selected.name} ainda não tem tarefas.`)),

      el('section', { class: 'card' },
        el('h2', {}, 'Tarefas atrasadas'),
        overdue.length
          ? overdue.map(({ task, kid }) => el('div', { class: 'row' },
            el('span', { class: 'row-icon', 'aria-hidden': 'true' }, task.icon),
            el('div', { class: 'row-main' },
              el('div', { class: 'row-title' }, task.title),
              el('div', { class: 'muted' }, `${kid.name} · prazo era ${Util.formatShort(task.end)}`)),
            el('div', { class: 'row-actions' },
              el('button', { type: 'button', class: 'btn primary', onclick: () => forceComplete(task) }, 'Concluir'))))
          : el('p', { class: 'muted' }, 'Nenhuma tarefa atrasada 👍')),

      el('section', { class: 'card', id: 'manage-secrets' },
        el('h2', {}, 'Senhas'),
        state.profiles.map((p) => el('div', { class: 'row compact', 'data-profile-id': p.id },
          avatar(p, 'mini-avatar'),
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title' }, p.role === 'parent' ? 'PIN do responsável' : p.name),
            p.secret.type === 'figures' ? el('div', { class: 'figures-inline' }, p.secret.value.join(' '))
              : p.secret.type === 'pin' ? el('div', { class: 'muted' }, '● ● ● ●')
                : el('div', { class: 'muted small' }, callHelpers(p, p.level)
                  .replace(/^Chame (.*) ou o responsável para colocar a senha$/, 'Sem senha própria: abre com a senha de $1 ou do responsável')
                  .replace(/^Chame o responsável$/, 'Sem senha própria: abre com a senha do responsável'))),
          p.secret.type === 'none'
            ? null
            : el('button', { type: 'button', class: 'btn', onclick: () => openSecretEditor(p) }, 'Trocar')))),

      familyAccountCard(),
    );

    show('parent');
  }

  /** B7-01: qual conta da família está ligada neste aparelho, com opção de sair. */
  function familyAccountCard() {
    const cloud = Cloud.state();
    if (!cloud.available) {
      return el('section', { class: 'card', id: 'family-account' },
        el('h2', {}, 'Conta da família'),
        el('p', { class: 'muted' }, 'Sem conexão com a nuvem agora. O app segue com os dados deste aparelho.'));
    }
    if (!cloud.user) return null;
    return el('section', { class: 'card', id: 'family-account' },
      el('h2', {}, 'Conta da família'),
      el('div', { class: 'row compact' },
        el('div', { class: 'row-main' },
          el('div', { class: 'muted small' }, 'Este aparelho está conectado como'),
          el('div', { class: 'row-title account-email' }, cloud.user.email)),
        el('div', { class: 'row-actions' },
          el('button', { type: 'button', class: 'btn', id: 'family-signout', onclick: signOutFamily }, 'Sair da conta'))),
      // B7-05: perfis e senhas
      Cloud.hasTasks()
        ? (profilesInCloud
          ? el('p', { class: 'muted small', id: 'profiles-sync' }, '🔄 Perfis e senhas iguais em todos os aparelhos.')
          : el('div', { id: 'profiles-sync' },
            el('p', { class: 'help' }, 'Perfis e senhas ainda estão separados em cada aparelho. Aperte no aparelho que tem os valores certos:'),
            el('button', { type: 'button', class: 'btn primary', id: 'profiles-upload', onclick: useThisDeviceProfiles },
              'Usar os perfis e senhas deste aparelho em todos')))
        : null);
  }

  // ---------- Editar nome, avatar e cor (B3-04) ----------

  function openProfileEditor(profile) {
    session.profileDraft = {
      id: profile.id, name: profile.name, avatar: profile.avatar, color: profile.color,
    };
    renderProfileEditor();
  }

  function closeProfileEditor() {
    session.profileDraft = null;
    renderParent();
  }

  function renderProfileEditor() {
    const d = session.profileDraft;
    const root = document.getElementById('view-profile');
    const update = (patch) => { Object.assign(d, patch); renderProfileEditor(); };
    const avatars = Store.AVATARS.includes(d.avatar) ? Store.AVATARS : [d.avatar, ...Store.AVATARS];
    const colors = Store.COLORS.includes(d.color) ? Store.COLORS : [d.color, ...Store.COLORS];
    const previewName = el('span', { class: 'profile-name' }, d.name.trim() || ' ');

    const field = (label, ...content) => el('div', { class: 'field' },
      el('span', { class: 'field-label' }, label), ...content);

    fill(root,
      el('header', { class: 'topbar' },
        el('div', { class: 'who' },
          backButton(closeProfileEditor),
          el('h1', {}, 'Editar perfil'))),

      // Prévia de como o cartão aparece na tela inicial
      el('div', { class: 'profile-preview', 'aria-hidden': 'true' },
        el('div', { class: 'profile-card' },
          avatar(d, 'profile-avatar'),
          previewName)),

      el('section', { class: 'card' },
        field('Nome',
          el('input', {
            type: 'text', id: 'profile-name', class: 'input', maxlength: String(Store.NAME_MAX),
            autocomplete: 'off', value: d.name,
            oninput: (e) => { d.name = e.target.value; previewName.textContent = d.name.trim() || ' '; },
          })),

        field('Avatar',
          el('div', { class: 'icon-grid' }, avatars.map((a) => el('button', {
            type: 'button', class: `icon-btn${d.avatar === a ? ' is-on' : ''}`,
            'aria-pressed': String(d.avatar === a), 'aria-label': `Avatar ${a}`,
            onclick: () => update({ avatar: a }),
          }, a)))),

        field('Cor',
          el('div', { class: 'color-grid' }, colors.map((c) => el('button', {
            type: 'button', class: `color-btn${d.color === c ? ' is-on' : ''}`, style: `--swatch:${c}`,
            'aria-pressed': String(d.color === c), 'aria-label': `Cor ${c}`, 'data-color': c,
            onclick: () => update({ color: c }),
          })))),

        el('div', { class: 'form-actions' },
          el('button', { type: 'button', class: 'btn', onclick: closeProfileEditor }, 'Cancelar'),
          el('button', { type: 'button', class: 'btn primary', id: 'save-profile-btn', onclick: saveProfileDraft }, 'Salvar'))),
    );

    show('profile');
  }

  function saveProfileDraft() {
    const d = session.profileDraft;
    const error = Store.validateProfile(state, d.id, d);
    if (error) {
      toast(error);
      return;
    }
    const profile = Store.updateProfile(state, d.id, d);
    persist();
    sendProfile(d.id); // B7-05
    session.profileDraft = null;
    toast(`Perfil de ${profile.name} salvo.`);
    renderParent();
  }

  // ---------- Trocar senhas (B3-03) ----------
  // Bichinhos: nova sequência + confirmação; não pode repetir a de outra filha.
  // PIN: pede o PIN atual antes (erros contam para a trava de 5 tentativas).

  function openSecretEditor(profile) {
    session.secretEdit = {
      profileId: profile.id,
      type: profile.secret.type,
      step: profile.secret.type === 'pin' ? 'current' : 'new',
      first: null,
      input: [],
      busy: false,
    };
    renderSecretEditor();
  }

  function closeSecretEditor() {
    session.secretEdit = null;
    renderParent();
  }

  function renderSecretEditor({ shake = false, message = null } = {}) {
    const s = session.secretEdit;
    if (!s) return;
    const profile = profileById(s.profileId);
    const isFigures = s.type === 'figures';
    const waitMs = s.step === 'current' ? lockoutRemaining() : 0;
    const locked = waitMs > 0;

    const titles = {
      current: 'PIN atual',
      new: isFigures ? `Nova senha de ${profile.name}` : 'Novo PIN',
      confirm: 'Repita para confirmar',
    };
    const hints = {
      current: 'Digite o PIN atual do responsável',
      new: isFigures ? 'Toque em 3 bichinhos, na ordem que ela vai lembrar' : 'Digite 4 números',
      confirm: isFigures ? 'Toque nos mesmos 3 bichinhos, na mesma ordem' : 'Digite o novo PIN de novo',
    };
    const hint = locked ? `Muitas tentativas. Espere ${Math.ceil(waitMs / 1000)} segundos.` : (message || hints[s.step]);

    fill(document.getElementById('view-secret'),
      el('header', { class: 'topbar' },
        backButton(closeSecretEditor)),
      el('div', { class: 'unlock-head' },
        avatar(profile, 'unlock-avatar'),
        el('h1', {}, titles[s.step]),
        el('p', { class: `hint${locked || message ? ' is-locked' : ''}` }, hint)),
      slotsRow(s.input, isFigures, shake),
      isFigures
        ? figurePad({ locked, canErase: s.input.length > 0, onPick: secretPush, onErase: secretPop })
        : pinPad({ locked, onPick: secretPush, onErase: secretPop }),
    );

    if (document.getElementById('view-secret').hidden) show('secret');
    if (locked) startLockoutTicker();
  }

  function secretPush(value) {
    const s = session.secretEdit;
    if (!s || s.busy || (s.step === 'current' && lockoutRemaining())) return;
    s.input.push(value);
    renderSecretEditor();
    if (s.input.length === (s.type === 'figures' ? FIGURE_LEN : PIN_LEN)) {
      s.busy = true;
      setTimeout(secretAdvance, 180);
    }
  }

  function secretPop() {
    const s = session.secretEdit;
    if (!s || s.busy) return;
    s.input.pop();
    renderSecretEditor();
  }

  function secretAdvance() {
    const s = session.secretEdit;
    if (!s) return;
    const profile = profileById(s.profileId);
    const typed = s.input;
    s.input = [];
    s.busy = false;

    if (s.step === 'current') {
      if (secretMatches(profile.secret, typed)) {
        clearFailures();
        s.step = 'new';
        renderSecretEditor();
      } else {
        registerFailure();
        renderSecretEditor({ shake: true, message: 'PIN errado. Tente de novo.' });
      }
      return;
    }

    if (s.step === 'new') {
      if (s.type === 'figures') {
        const owner = state.profiles.find((p) => p.id !== profile.id
          && p.secret.type === 'figures' && sameSequence(p.secret.value, typed));
        if (owner) {
          renderSecretEditor({ shake: true, message: `Essa sequência já é de ${owner.name}. Escolha outra.` });
          return;
        }
      }
      s.first = typed;
      s.step = 'confirm';
      renderSecretEditor();
      return;
    }

    // Confirmação
    if (!sameSequence(s.first, typed)) {
      s.first = null;
      s.step = 'new';
      renderSecretEditor({ shake: true, message: 'Não ficou igual. Vamos começar de novo.' });
      return;
    }
    profile.secret.value = s.type === 'pin' ? typed.join('') : [...typed];
    persist();
    sendProfile(profile.id); // B7-05
    session.secretEdit = null;
    toast(s.type === 'pin' ? 'PIN trocado.' : `Senha de ${profile.name} trocada.`);
    renderParent();
  }

  /** Linha de uma tarefa na área do responsável, com editar e excluir (B7-04). */
  function manageRow(task, today) {
    let badge = null;
    if (task.type === 'fixed' && Tasks.statusFor(state, task, today) === Tasks.DONE) badge = ['Feita hoje', 'ok']; // B7-03
    if (task.type === 'once') {
      const status = Tasks.statusFor(state, task, today);
      if (status === Tasks.OVERDUE) badge = ['Atrasada', 'warn'];
      else if (status === null && today < task.start) badge = ['Agendada', 'muted'];
      else if (status === null) badge = ['Concluída', 'ok'];
    }
    return el('div', { class: 'row compact', 'data-task-id': task.id },
      el('span', { class: 'row-icon', 'aria-hidden': 'true' }, task.icon),
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title' }, task.title),
        el('div', { class: 'muted small' },
          task.type === 'fixed' ? `🔁 ${Tasks.describe(task)}` : `📅 ${Tasks.describe(task)}`,
          // B3-06: período da tarefa, para o responsável ver o que falta etiquetar
          el('span', { class: 'period-tag' }, (() => {
            const b = Tasks.BLOCKS.find((x) => x.id === (task.period || 'qualquer'));
            return ` · ${b.icon} ${task.period ? b.label : 'Sem período'}`;
          })()),
          badge ? el('span', { class: `badge ${badge[1]}` }, badge[0]) : null),
        el('div', { class: 'muted small task-id' }, task.id)),
      Cloud.hasTasks()
        ? el('div', { class: 'row-actions' },
          el('button', {
            type: 'button', class: 'btn btn-sq edit-task', title: 'Editar', 'aria-label': `Editar ${task.title}`,
            onclick: () => openEditor(task),
          }, '✏️'),
          el('button', {
            type: 'button', class: 'btn btn-sq danger delete-task', title: 'Excluir', 'aria-label': `Excluir ${task.title}`,
            onclick: () => removeTask(task),
          }, '🗑️'))
        : null);
  }

  // ---------- Formulário de tarefa (B7-04; volta do B3-01/B3-02, agora gravando no Firestore) ----------

  const TASK_ICONS = [
    '🪥', '🛏️', '🧸', '👕', '🧦', '👟', '🛁', '🚿', '🍽️', '🥛', '🍎', '💧',
    '📚', '📖', '✏️', '🎒', '🎨', '🎹', '⚽', '🚲', '🧹', '🧺', '🗑️', '🌱',
    '🐶', '🐱', '😴', '🙏', '📕', '⭐', '👚', '🧼', '🍳', '🪴', '🎵', '🧩',
  ];

  function openEditor(task) {
    const today = Util.todayISO();
    session.draft = {
      id: task ? task.id : null,
      profileId: task ? task.profileId : session.parentKid,
      type: task ? task.type : 'fixed',
      title: task ? task.title : '',
      icon: task ? task.icon : '⭐',
      period: task ? (task.period || '') : '',
      days: task && task.days ? [...task.days] : [0, 1, 2, 3, 4, 5, 6],
      start: (task && task.start) || today,
      end: (task && task.end) || Util.addDays(today, 6),
    };
    renderEditor();
  }

  function closeEditor() {
    session.draft = null;
    renderParent();
  }

  function renderEditor() {
    const d = session.draft;
    const kids = state.profiles.filter((p) => p.role === 'child' && p.mode !== 'game');
    const root = document.getElementById('view-editor');
    const update = (patch) => { Object.assign(d, patch); renderEditor(); };
    const icons = TASK_ICONS.includes(d.icon) ? TASK_ICONS : [d.icon, ...TASK_ICONS];
    const toggleDay = (day) => update({
      days: d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day],
    });
    const field = (label, ...content) => el('div', { class: 'field' },
      el('span', { class: 'field-label' }, label), ...content);
    const periods = [...Tasks.BLOCKS.filter((b) => b.id !== 'qualquer'), Tasks.BLOCKS.find((b) => b.id === 'qualquer')];

    fill(root,
      el('header', { class: 'topbar' },
        el('div', { class: 'who' },
          backButton(closeEditor),
          el('h1', {}, d.id ? 'Editar tarefa' : 'Nova tarefa'))),

      el('section', { class: 'card' },
        field('Para quem',
          // Ao editar, a dona não muda: as marcações e a estrela ficam presas ao id da tarefa.
          el('div', { class: 'chips', id: 'task-owner' }, kids.map((kid) => el('button', {
            type: 'button', class: `chip${d.profileId === kid.id ? ' is-on' : ''}`,
            'aria-pressed': String(d.profileId === kid.id), disabled: d.id && d.profileId !== kid.id ? true : null,
            onclick: () => { if (!d.id) update({ profileId: kid.id }); },
          }, `${kid.avatar} ${kid.name}`)))),

        field('Nome da tarefa',
          el('input', {
            type: 'text', id: 'task-title', class: 'input', maxlength: String(Store.TITLE_MAX),
            placeholder: 'Ex.: Escovar os dentes', autocomplete: 'off', value: d.title,
            oninput: (e) => { d.title = e.target.value; },
          })),

        field('Ícone',
          el('div', { class: 'icon-grid' }, icons.map((icon) => el('button', {
            type: 'button', class: `icon-btn${d.icon === icon ? ' is-on' : ''}`,
            'aria-pressed': String(d.icon === icon), 'aria-label': `Ícone ${icon}`,
            onclick: () => update({ icon }),
          }, icon)))),

        field('Período do dia',
          el('div', { class: 'chips', id: 'task-period' }, periods.map((b) => {
            const value = b.id === 'qualquer' ? '' : b.id;
            return el('button', {
              type: 'button', class: `chip${d.period === value ? ' is-on' : ''}`, 'data-period': b.id,
              'aria-pressed': String(d.period === value), onclick: () => update({ period: value }),
            }, `${b.icon} ${b.label}`);
          }))),

        field('Tipo',
          el('div', { class: 'seg' },
            el('button', {
              type: 'button', class: `chip${d.type === 'fixed' ? ' is-on' : ''}`, id: 'type-fixed',
              'aria-pressed': String(d.type === 'fixed'), onclick: () => update({ type: 'fixed' }),
            }, '🔁 Fixa (rotina)'),
            el('button', {
              type: 'button', class: `chip${d.type === 'once' ? ' is-on' : ''}`, id: 'type-once',
              'aria-pressed': String(d.type === 'once'), onclick: () => update({ type: 'once' }),
            }, '📅 Avulsa (com prazo)')),
          el('p', { class: 'help' }, d.type === 'fixed'
            ? 'Aparece nos dias escolhidos e volta desmarcada todo dia.'
            : 'Vale entre o início e o fim. Se não for feita até o fim, fica como atrasada.')),

        d.type === 'fixed'
          ? field('Dias da semana',
            el('div', { class: 'chips days' }, Tasks.DAY_ORDER.map((day) => el('button', {
              type: 'button', class: `chip${d.days.includes(day) ? ' is-on' : ''}`,
              'aria-pressed': String(d.days.includes(day)), 'data-day': String(day),
              onclick: () => toggleDay(day),
            }, Tasks.DAY_LABELS[day]))),
            el('div', { class: 'quick' },
              el('button', { type: 'button', class: 'link-inline', onclick: () => update({ days: [0, 1, 2, 3, 4, 5, 6] }) }, 'Todos os dias'),
              el('button', { type: 'button', class: 'link-inline', onclick: () => update({ days: [1, 2, 3, 4, 5] }) }, 'Seg a Sex'),
              el('button', { type: 'button', class: 'link-inline', onclick: () => update({ days: [0, 6] }) }, 'Fim de semana')))
          : field('Prazo',
            el('div', { class: 'date-row' },
              el('label', { class: 'date-field' }, el('span', { class: 'muted' }, 'Começa em'),
                el('input', {
                  type: 'date', id: 'task-start', class: 'input', value: d.start,
                  onchange: (e) => update({ start: e.target.value, end: e.target.value > d.end ? e.target.value : d.end }),
                })),
              el('label', { class: 'date-field' }, el('span', { class: 'muted' }, 'Termina em'),
                el('input', {
                  type: 'date', id: 'task-end', class: 'input', value: d.end, min: d.start,
                  onchange: (e) => update({ end: e.target.value }),
                })))),

        el('div', { class: 'form-actions' },
          el('button', { type: 'button', class: 'btn', onclick: closeEditor }, 'Cancelar'),
          el('button', { type: 'button', class: 'btn primary', id: 'save-task-btn', onclick: saveDraft }, 'Salvar'))),
    );

    show('editor');
  }

  function saveDraft() {
    const d = session.draft;
    const owner = profileById(d.profileId);
    const error = (!owner || owner.role !== 'child' || owner.mode === 'game') ? 'Escolha para quem é a tarefa.' : Store.validateTaskDraft(d);
    if (error) {
      toast(error);
      return;
    }
    const taken = [...state.tasks.map((t) => t.id), ...(state.catalog.keepIds || [])];
    const doc = Store.taskDocFromDraft(d, taken);
    // A gravação aparece na hora (o Firestore avisa a lista local antes de o servidor responder);
    // sem internet ela fica na fila e sobe quando a conexão voltar.
    Cloud.saveTask(doc).catch((err) => {
      console.warn('[Tarefinhas] Não consegui salvar a tarefa na nuvem', err);
      toast('Não consegui salvar a tarefa na nuvem. Tente de novo.');
    });
    session.parentKid = d.profileId;
    session.draft = null;
    toast(d.id ? 'Tarefa atualizada.' : 'Tarefa criada.');
    renderParent();
  }

  function removeTask(task) {
    if (!window.confirm(`Excluir a tarefa “${task.title}”? Ela some para ${profileById(task.profileId).name} em todos os aparelhos.`)) return;
    Cloud.deleteTask(task.id).catch((err) => {
      console.warn('[Tarefinhas] Não consegui excluir a tarefa na nuvem', err);
      toast('Não consegui excluir a tarefa. Tente de novo.');
    });
    toast('Tarefa excluída.');
  }

  /** Aviso sobre a lista de tarefas: de quando é, falhas e tarefas puladas. */
  function catalogInfo() {
    const c = state.catalog;
    const when = c.loadedAt
      ? new Date(c.loadedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : null;
    return el('div', { class: 'catalog-info' },
      Cloud.hasTasks()
        ? el('p', { class: 'help', id: 'catalog-source' }, 'As tarefas ficam na nuvem e atualizam sozinhas em todos os aparelhos. Crie com "Nova tarefa"; mude ou exclua com ✏️ e 🗑️.')
        : el('p', { class: 'help', id: 'catalog-source' }, 'Para criar, mudar ou excluir tarefas, este aparelho precisa estar conectado à conta da família.'),
      when ? el('p', { class: 'muted small', id: 'catalog-when' }, `Lista atualizada em ${when}`) : null,
      c.error ? el('p', { class: 'notice warn', id: 'catalog-error' }, `⚠️ ${c.error}`) : null,
      c.problems.length
        ? el('div', { class: 'notice warn', id: 'catalog-problems' },
          el('p', {}, `⚠️ ${c.problems.length === 1 ? '1 item da lista foi ignorado' : `${c.problems.length} itens da lista foram ignorados`}:`),
          el('ul', {}, c.problems.map((p) => el('li', {}, p))))
        : null);
  }

  function forceComplete(task) {
    Tasks.forceComplete(state, task);
    const today = Util.todayISO();
    const hasStar = Tasks.updateStar(state, task.profileId, today);
    persist();
    sendMark(task, today, hasStar);
    toast(`“${task.title}” marcada como feita.`);
    renderParent();
  }

  // ---------- Minijogo de repetir os bichinhos (B5-05) ----------
  // A sequência fica em cima, sempre à vista, e os campos logo abaixo, um sob o outro.
  // Ela toca nos bichinhos do painel da senha: acerto trava o campo (verde) e libera o
  // próximo; erro pisca o campo em vermelho com um som curto e ela tenta de novo.
  // Regras e progresso em js/game.js; o progresso fica salvo, então continua de onde parou.

  const ROUND_PAUSE_MS = 1300; // tempo para ver a sequência completa (verde) antes da próxima
  let gameTimers = { pause: null, rest: null };
  let gameShown = null; // { sequence, round } que acabou de ser completada (fica à vista, verde, na pausa)

  function stopGameTimers() {
    clearTimeout(gameTimers.pause);
    clearInterval(gameTimers.rest);
    gameTimers = { pause: null, rest: null };
    gameShown = null;
  }

  function renderGame(flash = false) {
    const profile = profileById(session.current);
    const s = Game.current(state, profile.id);
    persist(); // um jogo novo sorteado agora precisa ficar salvo
    const root = document.getElementById('view-game');

    const header = el('header', { class: 'topbar' },
      el('div', { class: 'who' },
        avatar(profile, 'who-avatar'),
        el('div', { class: 'who-text' }, el('h1', {}, `Olá, ${profile.name}!`))),
      el('button', { type: 'button', class: 'btn-exit', onclick: () => exitProfile(profile) },
        el('span', { 'aria-hidden': 'true' }, '🚪'), 'Sair'));

    if (s.mode === 'rest' && !gameShown) {
      fill(root, header,
        el('section', { class: 'game-rest', id: 'game-rest' },
          el('div', { class: 'game-rest-icon', 'aria-hidden': 'true' }, '😴'),
          el('p', { class: 'game-rest-title' }, 'Os bichinhos estão descansando'),
          el('p', { class: 'muted' }, 'Volte daqui a pouco para brincar de novo!'),
          el('p', { class: 'game-rest-clock', id: 'game-rest-clock' }, restClock(s.restUntil))));
      show('game');
      clearInterval(gameTimers.rest);
      gameTimers.rest = setInterval(() => {
        if (currentView !== 'game') return;
        if (s.restUntil <= Date.now()) { clearInterval(gameTimers.rest); renderGame(); return; }
        const clock = document.getElementById('game-rest-clock');
        if (clock) clock.textContent = restClock(s.restUntil);
      }, 1000);
      return;
    }

    // Na pausa depois de uma rodada, mostra a sequência que acabou de ser completada, toda verde.
    const sequence = gameShown ? gameShown.sequence : s.sequence;
    const filled = gameShown ? sequence.length : s.filled;
    const round = gameShown ? gameShown.round : s.round; // rodada mostrada (começa em 0)
    const total = Game.SIZES.length;
    const cols = `grid-template-columns: repeat(${sequence.length}, minmax(0, 96px))`;

    fill(root, header,
      el('div', { class: 'game-progress', 'aria-label': `Sequência ${round + 1} de ${total}` },
        Array.from({ length: total }, (_, i) => el('span', {
          class: `game-dot${i < round || (gameShown && i === round) ? ' done' : ''}${!gameShown && i === round ? ' now' : ''}`,
        }))),
      el('section', { class: 'game-board', 'data-size': String(sequence.length) },
        el('div', { class: 'game-row game-model', style: cols, 'aria-label': 'Sequência para copiar' },
          sequence.map((animal) => el('span', { class: 'game-cell model' }, animal))),
        el('div', { class: 'game-row game-slots', style: cols, 'aria-label': `${filled} de ${sequence.length} certos` },
          sequence.map((animal, i) => el('span', {
            class: `game-cell slot-cell${i < filled ? ' ok' : ''}${i === filled ? ' now' : ''}${flash && i === filled ? ' wrong' : ''}`,
          }, i < filled ? animal : '')))),
      el('div', { class: 'pad-wrap' },
        el('div', { class: 'figure-pad game-pad' }, Store.ANIMALS.map((animal) => el('button', {
          type: 'button', class: 'figure-btn', disabled: Boolean(gameShown),
          'aria-label': `Bichinho ${animal}`, onclick: (e) => onGameTap(animal, e.currentTarget),
        }, animal)))),
    );
    show('game');
  }

  function restClock(until) {
    const secs = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  }

  function onGameTap(animal, button) {
    if (gameShown) return; // pausa entre rodadas
    const profile = profileById(session.current);
    const before = Game.current(state, profile.id);
    const result = Game.tap(state, profile.id, animal);
    if (result === null) { renderGame(); return; }
    if (result === 'wrong') { // aviso leve: pisca vermelho e um som curto, sem pontos e sem travar
      wrongSound();
      renderGame(true);
      return;
    }
    persist();
    if (result === 'right') { renderGame(); return; }

    // Completou a sequência: confete, mostra ela toda verde e passa para a próxima.
    gameShown = { sequence: before.sequence, round: before.round };
    renderGame();
    const board = document.querySelector('#view-game .game-slots');
    const r = (board || button).getBoundingClientRect();
    if (result === 'gameDone') {
      Confetti.burst(window.innerWidth / 2, window.innerHeight * 0.35, 150);
      toast('Você montou todos os bichinhos! 🎉');
    } else {
      Confetti.burst(r.left + r.width / 2, r.top + r.height / 2, 60);
    }
    gameTimers.pause = setTimeout(() => {
      gameShown = null;
      if (currentView === 'game' && session.current === profile.id) renderGame();
    }, ROUND_PAUSE_MS);
  }

  /** Som curto e baixinho para o erro (sem arquivo de áudio: gerado na hora). */
  let audioCtx = null;
  function wrongSound() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(330, t);
      osc.frequency.exponentialRampToValueAtTime(196, t + 0.18);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
      window.__tarefinhasBeeps = (window.__tarefinhasBeeps || 0) + 1; // para os testes
    } catch (_) { /* sem som não é problema */ }
  }

  /** Depois de ler uma lista de tarefas (arquivo ou nuvem): grava e redesenha o que estiver na tela. */
  function afterCatalog(changed) {
    if (changed) persist(); // grava as marcações já sem as de tarefas que saíram da lista
    if (drag) return; // não redesenha a lista no meio de um arrasto
    if (currentView === 'tasks' && session.current) renderTasks();
    else if (currentView === 'parent') renderParent();
  }

  // ---------- Perfis e senhas sincronizados (B7-05) ----------
  // Até alguém apertar "Usar os perfis e senhas deste aparelho em todos", a coleção "perfis"
  // fica vazia e cada aparelho continua com os seus. Depois disso, todos seguem a nuvem e
  // cada edição (nome, avatar, cor, senha, PIN) vai para lá. Tentativas erradas e a trava
  // de 30 s continuam por aparelho.

  let stopProfilesWatch = null;
  let profilesInCloud = false;

  function startCloudProfiles() {
    if (stopProfilesWatch || !Cloud.hasTasks()) return;
    stopProfilesWatch = Cloud.watchProfiles((docs) => {
      const wasInCloud = profilesInCloud;
      profilesInCloud = docs.length > 0;
      const changed = profilesInCloud && Store.applyCloudProfiles(state, docs);
      if (changed) persist();
      if (!changed && wasInCloud === profilesInCloud) return;
      // Não tira ninguém do meio de uma senha ou edição: só redesenha telas "paradas".
      if (currentView === 'home') goHome();
      else if (currentView === 'parent') renderParent();
    }, (err) => {
      console.warn('[Tarefinhas] Não consegui ler os perfis da nuvem; seguindo com os deste aparelho.', err);
      stopProfilesWatch = null;
    });
  }

  function stopCloudProfiles() {
    if (stopProfilesWatch) stopProfilesWatch();
    stopProfilesWatch = null;
    profilesInCloud = false;
  }

  /** Depois de editar um perfil ou senha: manda para a nuvem, se os perfis já estão lá. */
  function sendProfile(profileId) {
    if (!Cloud.hasTasks() || !profilesInCloud) return;
    Cloud.saveProfile(profileId, Store.profileDoc(state, profileId)).catch((err) => {
      console.warn('[Tarefinhas] Não consegui enviar o perfil para a nuvem', err);
      toast('Salvo neste aparelho, mas não consegui enviar para os outros. Tente de novo.');
    });
  }

  function useThisDeviceProfiles() {
    if (!window.confirm('Os nomes, avatares, cores, senhas de bichinhos e o PIN deste aparelho vão valer em todos os aparelhos da família. Continuar?')) return;
    Cloud.uploadProfiles(Store.profileDocsFromState(state))
      .then(() => toast('Pronto! Perfis e senhas iguais em todos os aparelhos.'))
      .catch((err) => {
        console.warn('[Tarefinhas] Não consegui enviar os perfis', err);
        toast('Não consegui enviar os perfis. Tente de novo.');
      });
  }

  // ---------- Marcações e estrelas sincronizadas (B7-03) ----------

  const MARKS_SENT_KEY = 'tarefinhas:v1:marcas-enviadas'; // este aparelho já mandou o que tinha
  let stopMarksWatch = null;

  function startCloudMarks() {
    if (stopMarksWatch || !Cloud.hasTasks()) return;
    const from = Store.marksFrom();
    // Primeira vez neste aparelho: manda o que já estava marcado aqui (soma, não apaga).
    // Calculado ANTES de escutar, porque a primeira leitura da nuvem troca as marcações locais.
    if (!localStorage.getItem(MARKS_SENT_KEY) && state.tasks.length) {
      Cloud.uploadMarks(Store.localMarksForCloud(state, from))
        .then(() => localStorage.setItem(MARKS_SENT_KEY, String(Date.now())))
        .catch((err) => console.warn('[Tarefinhas] Não consegui enviar as marcações deste aparelho; tento na próxima abertura.', err));
    }
    stopMarksWatch = Cloud.watchMarks(from, (dayDocs, onceDocs) => {
      if (!Store.applyCloudMarks(state, dayDocs, onceDocs, from)) return;
      persist();
      if (drag) return;
      if (currentView === 'tasks' && session.current) renderTasks();
      else if (currentView === 'parent') renderParent();
    }, (err) => {
      console.warn('[Tarefinhas] Não consegui ler as marcações da nuvem; seguindo com as deste aparelho.', err);
      stopMarksWatch = null;
    });
  }

  function stopCloudMarks() {
    if (stopMarksWatch) stopMarksWatch();
    stopMarksWatch = null;
  }

  /** Manda uma marcação/desmarcação para a nuvem (se houver conta logada). */
  function sendMark(task, iso, hasStar) {
    if (!Cloud.hasTasks()) return;
    const done = Boolean(state.completions[task.type === 'fixed' ? `${task.id}@${iso}` : task.id]);
    Cloud.saveMark(task, iso, done, hasStar)
      .catch((err) => console.warn('[Tarefinhas] Não consegui enviar a marcação para a nuvem.', err));
  }

  // ---------- Tarefas em tempo real do Firestore (B7-02) ----------

  let stopTasksWatch = null;

  function startCloudTasks() {
    if (stopTasksWatch || !Cloud.hasTasks()) return;
    stopTasksWatch = Cloud.watchTasks((docs, meta) => {
      afterCatalog(Store.useCloudTasks(state, docs, meta.fromCache));
    }, (err) => {
      console.warn('[Tarefinhas] Não consegui ler as tarefas da nuvem; seguindo com a última lista.', err);
      stopTasksWatch = null;
      state.catalog.error = 'Não consegui ler as tarefas da nuvem; mostrando a última lista guardada neste aparelho.';
      if (currentView === 'parent') renderParent();
    });
  }

  function stopCloudTasks() {
    if (stopTasksWatch) stopTasksWatch();
    stopTasksWatch = null;
  }

  // ---------- Início ----------

  // Outra aba/janela do app alterou os dados: recarrega o estado e redesenha a tela atual.
  // B7-07: só a chave do app (ou o "limpar tudo", key null). O Firestore offline (v27) também
  // usa o localStorage para coordenar as abas e grava lá a cada poucos segundos; antes, cada
  // gravação dessas jogava para a tela inicial quem estivesse com o app aberto em dois lugares.
  // E não tira mais ninguém da tela: só redesenha as telas "paradas".
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== Store.KEY) return;
    state = Store.load();
    if (currentView === 'home') goHome();
    else if (currentView === 'parent') renderParent();
    else if (currentView === 'tasks' && session.current && profileById(session.current) && !drag) renderTasks();
  });

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // B6-05: rodapé da tela inicial com o ano e a versão do app.
  document.getElementById('footer-year').textContent = String(new Date().getFullYear());
  document.getElementById('app-version').textContent = typeof APP_VERSION === 'string' ? APP_VERSION : '';

  Cloud.init(); // B7-01: o aviso de "quem está logado" chega logo depois e pode trocar para o login
  goHome();
})();
