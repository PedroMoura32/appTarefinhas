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
  const session = { current: null, unlock: null, parentKid: null, draft: null, secretEdit: null, profileDraft: null };
  let idleTimer = null;
  let lockoutTicker = null;

  // ---------- Infra ----------

  const VIEWS = ['home', 'unlock', 'tasks', 'parent', 'editor', 'secret', 'profile'];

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
    parent: () => goHome(),
    editor: () => closeEditor(),
    secret: () => closeSecretEditor(),
    profile: () => closeProfileEditor(),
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
  document.addEventListener('visibilitychange', () => { if (document.hidden) goHome(); });
  window.addEventListener('pagehide', goHome);

  // ---------- Tela inicial (RF01) ----------

  function goHome() {
    session.current = null;
    session.unlock = null;
    session.draft = null;
    session.secretEdit = null;
    session.profileDraft = null;
    clearTimeout(idleTimer);
    Confetti.stop();

    // B6-02: o acesso do responsável aparece como "Área do Responsável" (só o rótulo;
    // o nome guardado do perfil não muda, então não precisa migrar dados salvos).
    const label = (p) => (p.role === 'parent' ? 'Área do Responsável' : p.name);
    const grid = document.getElementById('profile-grid');
    grid.replaceChildren(...state.profiles.map((p) => el('button', {
      type: 'button',
      class: `profile-card${p.role === 'parent' ? ' is-parent' : ''}`,
      onclick: () => requestUnlock({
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
      }),
    }, avatar(p, 'profile-avatar'), el('span', { class: 'profile-name' }, label(p)))));

    show('home');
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
    const lowerProfiles = profile.lockedIn ? [] : state.profiles.filter(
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
        ? el('ul', { class: `task-list ${profile.layout === 'icons' ? 'icons' : 'text'}` },
          items.map((item) => taskItem(item)))
        : el('div', { class: 'empty' }, el('span', { 'aria-hidden': 'true' }, '🎈'), 'Nenhuma tarefa para hoje!'),
    );

    show('tasks');
  }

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
    return el('li', {},
      el('button', {
        type: 'button',
        class: `task ${status}`,
        role: 'checkbox',
        'aria-checked': String(done),
        'aria-disabled': overdue ? 'true' : null,
        onclick: (e) => onToggle(task, overdue, e.currentTarget),
      },
      el('span', { class: 'task-icon', 'aria-hidden': 'true' }, task.icon),
      el('span', { class: 'task-body' },
        el('span', { class: 'task-title' }, task.title),
        overdue ? el('span', { class: 'task-note' }, `⚠️ Atrasada: o prazo era ${Util.formatShort(task.end)}`) : null),
      el('span', { class: 'task-check', 'aria-hidden': 'true' }, done ? '✓' : overdue ? '!' : '')));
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
    if (!kids.some((k) => k.id === session.parentKid)) session.parentKid = kids[0].id;
    const selected = profileById(session.parentKid);
    const kidTasks = state.tasks.filter((t) => t.profileId === selected.id);
    const overdue = kids.flatMap((kid) => Tasks.forProfile(state, kid.id, today)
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
              const n = Tasks.weekStars(state, kid.id, today).filter((d) => d.earned).length;
              return `⭐ ${n} nesta semana`;
            })())),
          el('div', { class: 'row-actions' },
            el('button', {
              type: 'button', class: 'btn btn-sq edit-profile', title: 'Editar perfil',
              'aria-label': `Editar perfil de ${kid.name}`, onclick: () => openProfileEditor(kid),
            }, '✏️'),
            el('button', { type: 'button', class: 'btn open-profile', onclick: () => openProfile(kid) }, 'Abrir'))))),

      el('section', { class: 'card', id: 'manage-tasks' },
        el('div', { class: 'card-head' },
          el('h2', {}, 'Tarefas'),
          el('button', { type: 'button', class: 'btn primary', id: 'new-task-btn', onclick: () => openEditor(null) },
            '+ Nova tarefa')),
        el('div', { class: 'chips' }, kids.map((kid) => el('button', {
          type: 'button',
          class: `chip${kid.id === selected.id ? ' is-on' : ''}`,
          'aria-pressed': String(kid.id === selected.id),
          onclick: () => { session.parentKid = kid.id; renderParent(); },
        }, `${kid.avatar} ${kid.name}`))),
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
              el('button', { type: 'button', class: 'btn primary', onclick: () => forceComplete(task) }, 'Concluir'),
              el('button', { type: 'button', class: 'btn danger', onclick: () => removeTask(task) }, 'Remover'))))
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
    );

    show('parent');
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
    session.secretEdit = null;
    toast(s.type === 'pin' ? 'PIN trocado.' : `Senha de ${profile.name} trocada.`);
    renderParent();
  }

  /** Linha de uma tarefa na lista de gerenciamento, com Editar e Excluir. */
  function manageRow(task, today) {
    let badge = null;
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
          badge ? el('span', { class: `badge ${badge[1]}` }, badge[0]) : null)),
      el('div', { class: 'row-actions' },
        el('button', {
          type: 'button', class: 'btn btn-sq', title: 'Editar', 'aria-label': `Editar ${task.title}`,
          onclick: () => openEditor(task),
        }, '✏️'),
        el('button', {
          type: 'button', class: 'btn btn-sq danger', title: 'Excluir', 'aria-label': `Excluir ${task.title}`,
          onclick: () => removeTask(task),
        }, '🗑️')));
  }

  // ---------- Formulário de tarefa (B3-01, B3-02) ----------

  const TASK_ICONS = [
    '🪥', '🛏️', '🧸', '👕', '🧦', '👟', '🛁', '🚿', '🍽️', '🥛', '🍎', '💧',
    '📚', '📖', '✏️', '🎒', '🎨', '🎹', '⚽', '🚲', '🧹', '🧺', '🗑️', '🌱',
    '🐶', '🐱', '😴', '🙏', '📕', '⭐',
  ];

  function openEditor(task) {
    const today = Util.todayISO();
    session.draft = {
      id: task ? task.id : null,
      profileId: task ? task.profileId : session.parentKid,
      type: task ? task.type : 'fixed',
      title: task ? task.title : '',
      icon: task ? task.icon : '⭐',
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
    const kids = state.profiles.filter((p) => p.role === 'child');
    const root = document.getElementById('view-editor');
    const update = (patch) => { Object.assign(d, patch); renderEditor(); };
    const icons = TASK_ICONS.includes(d.icon) ? TASK_ICONS : [d.icon, ...TASK_ICONS];
    const toggleDay = (day) => update({
      days: d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day],
    });

    const field = (label, ...content) => el('div', { class: 'field' },
      el('span', { class: 'field-label' }, label), ...content);

    fill(root,
      el('header', { class: 'topbar' },
        el('div', { class: 'who' },
          backButton(closeEditor),
          el('h1', {}, d.id ? 'Editar tarefa' : 'Nova tarefa'))),

      el('section', { class: 'card' },
        field('Para quem',
          el('div', { class: 'chips' }, kids.map((kid) => el('button', {
            type: 'button', class: `chip${d.profileId === kid.id ? ' is-on' : ''}`,
            'aria-pressed': String(d.profileId === kid.id),
            onclick: () => update({ profileId: kid.id }),
          }, `${kid.avatar} ${kid.name}`)))),

        field('Nome da tarefa',
          el('input', {
            type: 'text', id: 'task-title', class: 'input', maxlength: String(Tasks.TITLE_MAX),
            placeholder: 'Ex.: Escovar os dentes', autocomplete: 'off', value: d.title,
            oninput: (e) => { d.title = e.target.value; },
          })),

        field('Ícone',
          el('div', { class: 'icon-grid' }, icons.map((icon) => el('button', {
            type: 'button', class: `icon-btn${d.icon === icon ? ' is-on' : ''}`,
            'aria-pressed': String(d.icon === icon), 'aria-label': `Ícone ${icon}`,
            onclick: () => update({ icon }),
          }, icon)))),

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
          : field('Período',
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
    const error = (!owner || owner.role !== 'child') ? 'Escolha para quem é a tarefa.' : Tasks.validate(d);
    if (error) {
      toast(error);
      return;
    }
    const saved = Tasks.save(state, d);
    persist();
    session.parentKid = saved.profileId;
    session.draft = null;
    toast('Tarefa salva.');
    renderParent();
  }

  function forceComplete(task) {
    Tasks.forceComplete(state, task);
    persist();
    toast(`“${task.title}” marcada como feita.`);
    renderParent();
  }

  function removeTask(task) {
    if (!window.confirm(`Excluir a tarefa “${task.title}”?`)) return;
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
