/* Persistência no localStorage (RNF09). */
const Store = (() => {
  'use strict';

  const KEY = 'tarefinhas:v1';
  const SCHEMA = 1;
  const KEEP_HISTORY_DAYS = 60;

  /** Bichinhos disponíveis para a senha de figuras (grade 4 x 3). */
  const ANIMALS = ['🐶', '🐱', '🐰', '🦁', '🐸', '🐼', '🐵', '🐷', '🦊', '🐢', '🐙', '🦄'];

  /*
   * Hierarquia de chaves: quem tem nível N abre qualquer perfil de nível <= N.
   *   1 = filha de 5 (só o próprio perfil)
   *   2 = filha de 8 (o próprio e o da de 5)
   *   3 = responsável (tudo, inclusive a área parental)
   * lockedIn: o perfil não sai sozinho; para sair precisa de uma chave de nível maior (RF12).
   * layout: 'icons' (ícones grandes, para quem não lê) ou 'text' (lista com texto).
   *
   * Isabela (3 anos, B5-03) não tem senha própria (secret.type 'none'): fica no nível 2
   * para que só a Laura e o responsável abram o perfil dela (a Anna, nível 1, não abre),
   * e como ela não tem chave nenhuma, não consegue abrir nada. Também não sai sozinha.
   */
  function defaultProfiles() {
    return [
      {
        id: 'filha5', name: 'Anna', avatar: '🌸', color: '#ffb3c7',
        role: 'child', level: 1, lockedIn: true, layout: 'icons',
        secret: { type: 'figures', value: ['🐶', '🐱', '🐰'] },
      },
      {
        id: 'filha8', name: 'Laura', avatar: '⭐', color: '#a9c1ff',
        role: 'child', level: 2, lockedIn: false, layout: 'text',
        secret: { type: 'figures', value: ['🦁', '🐸', '🐼'] },
      },
      {
        id: 'filha3', name: 'Isabela', avatar: '🌈', color: '#fff09e',
        role: 'child', level: 2, lockedIn: true, layout: 'icons',
        secret: { type: 'none' },
      },
      {
        id: 'pais', name: 'Responsável', avatar: '🔒', color: '#d9d2e3',
        role: 'parent', level: 3, lockedIn: false,
        secret: { type: 'pin', value: '1234' },
      },
    ];
  }

  /** Tarefas de exemplo, só para a primeira execução. */
  function sampleTasks(today) {
    const everyDay = [0, 1, 2, 3, 4, 5, 6];
    const weekdays = [1, 2, 3, 4, 5];
    const fixed = (profileId, icon, title, days = everyDay) =>
      ({ id: Util.uid(), profileId, type: 'fixed', icon, title, days });
    const once = (profileId, icon, title, start, end) =>
      ({ id: Util.uid(), profileId, type: 'once', icon, title, start, end });

    return [
      fixed('filha5', '🪥', 'Escovar os dentes'),
      fixed('filha5', '🛏️', 'Arrumar a cama'),
      fixed('filha5', '🧸', 'Guardar os brinquedos'),
      fixed('filha5', '👕', 'Vestir a roupa sozinha'),
      once('filha5', '🌱', 'Regar a plantinha', today, Util.addDays(today, 3)),

      fixed('filha8', '🪥', 'Escovar os dentes'),
      fixed('filha8', '📚', 'Fazer a lição de casa', weekdays),
      fixed('filha8', '📖', 'Ler 15 minutos'),
      fixed('filha8', '🎒', 'Arrumar a mochila', [0, 1, 2, 3, 4]),
      fixed('filha8', '🧸', 'Ajudar a irmãzinha a guardar os brinquedos'),
      once('filha8', '📕', 'Devolver o livro da biblioteca',
        Util.addDays(today, -5), Util.addDays(today, -1)),

      fixed('filha3', '🪥', 'Escovar os dentes'),
      fixed('filha3', '🧸', 'Guardar os brinquedos'),
    ];
  }

  function defaultState() {
    return {
      schema: SCHEMA,
      profiles: defaultProfiles(),
      tasks: sampleTasks(Util.todayISO()),
      // fixa: "<id>@AAAA-MM-DD" -> timestamp | avulsa: "<id>" -> timestamp
      completions: {},
      // B5-01: estrela do dia com tudo feito — { [profileId]: { 'AAAA-MM-DD': true } }
      stars: {},
      security: { attempts: 0, lockoutUntil: 0 },
    };
  }

  /**
   * Atualiza dados salvos por versões anteriores do app:
   * - perfis padrão que ainda não existem (ex.: Isabela) entram antes do responsável;
   * - "stars" passa a existir.
   * Devolve true se mudou algo.
   */
  function migrate(state) {
    let changed = false;
    for (const def of defaultProfiles()) {
      if (state.profiles.some((p) => p.id === def.id)) continue;
      const parentIndex = state.profiles.findIndex((p) => p.role === 'parent');
      state.profiles.splice(parentIndex === -1 ? state.profiles.length : parentIndex, 0, def);
      changed = true;
    }
    if (!isObject(state.stars)) { state.stars = {}; changed = true; }
    return changed;
  }

  /** Apaga marcações de tarefas fixas muito antigas e de tarefas que não existem mais. */
  function prune(state) {
    const cutoff = Util.addDays(Util.todayISO(), -KEEP_HISTORY_DAYS);
    const ids = new Set(state.tasks.map((t) => t.id));
    for (const key of Object.keys(state.completions)) {
      const [id, date] = key.split('@');
      if (!ids.has(id) || (date && date < cutoff)) delete state.completions[key];
    }
    return state;
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error('[Tarefinhas] Falha ao salvar', err);
      return false;
    }
  }

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  /**
   * O dado salvo tem o formato que o app espera? Um JSON válido mas "torto"
   * (ex.: sem a lista de perfis) passaria pelo JSON.parse e derrubaria o app
   * na primeira tela — mesmo achado da auditoria do MouseGame (F2-42).
   */
  function isUsable(s) {
    if (!isObject(s) || s.schema !== SCHEMA) return false;
    if (!Array.isArray(s.profiles) || !isObject(s.completions) || !Array.isArray(s.tasks)) return false;
    const profilesOk = s.profiles.every((p) => isObject(p)
      && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.level === 'number'
      && isObject(p.secret)
      && ((p.secret.type === 'pin' && typeof p.secret.value === 'string')
        || (p.secret.type === 'figures' && Array.isArray(p.secret.value))
        || (p.secret.type === 'none' && p.role === 'child')));
    if (!profilesOk) return false;
    if (!s.profiles.some((p) => p.role === 'parent') || !s.profiles.some((p) => p.role === 'child')) return false;
    return s.tasks.every((t) => isObject(t) && typeof t.id === 'string'
      && (t.type === 'fixed'
        ? Array.isArray(t.days)
        : t.type === 'once' && typeof t.start === 'string' && typeof t.end === 'string'));
  }

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (err) {
      console.error('[Tarefinhas] localStorage indisponível', err);
    }

    if (raw) {
      try {
        const state = JSON.parse(raw);
        if (isUsable(state)) {
          const sec = state.security;
          state.security = {
            attempts: isObject(sec) && Number.isFinite(sec.attempts) ? sec.attempts : 0,
            lockoutUntil: isObject(sec) && Number.isFinite(sec.lockoutUntil) ? sec.lockoutUntil : 0,
          };
          if (migrate(state)) save(state);
          return prune(state);
        }
        console.error('[Tarefinhas] Dados em formato inesperado; guardando cópia');
      } catch (err) {
        console.error('[Tarefinhas] Dados corrompidos; guardando cópia', err);
      }
      // Nunca descarta dados ilegíveis sem antes guardar uma cópia.
      try { localStorage.setItem(`${KEY}:backup-${Date.now()}`, raw); } catch (_) { /* sem espaço */ }
    }

    const state = defaultState();
    save(state);
    return state;
  }

  // ---------- Edição dos perfis pela área parental (B3-04) ----------

  const NAME_MAX = 20;
  const AVATARS = [
    '🌸', '⭐', '🦋', '🌈', '🐱', '🐶', '🦄', '🐰', '🐼', '🦊', '🐸', '🐢',
    '🐬', '🦁', '🍓', '🌻', '🎀', '👑', '⚽', '🎨', '🚀', '🌙', '🍦', '🧁',
  ];
  // Tons claros: o avatar continua visível por cima de qualquer um deles.
  const COLORS = [
    '#ffb3c7', '#a9c1ff', '#b8e6c1', '#ffd59e', '#d9c2ff',
    '#fff09e', '#9fe3e0', '#ffc2a8', '#c9d6e3', '#f5b5e8',
  ];

  /** Confere nome, avatar e cor de um perfil. Devolve a mensagem de erro, ou null. */
  function validateProfile(state, profileId, draft) {
    const name = (draft.name || '').trim();
    if (!name) return 'Escreva o nome.';
    if (name.length > NAME_MAX) return `O nome pode ter até ${NAME_MAX} letras.`;
    const taken = state.profiles.some((p) => p.id !== profileId
      && p.name.trim().toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'));
    if (taken) return 'Já existe um perfil com esse nome.';
    if (!draft.avatar) return 'Escolha um avatar.';
    if (!/^#[0-9a-f]{6}$/i.test(draft.color || '')) return 'Escolha uma cor.';
    return null;
  }

  /** Aplica um rascunho já validado ao perfil. */
  function updateProfile(state, profileId, draft) {
    const profile = state.profiles.find((p) => p.id === profileId);
    profile.name = draft.name.trim();
    profile.avatar = draft.avatar;
    profile.color = draft.color;
    return profile;
  }

  return { load, save, ANIMALS, NAME_MAX, AVATARS, COLORS, validateProfile, updateProfile };
})();
