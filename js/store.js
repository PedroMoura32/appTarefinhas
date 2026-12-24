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
   */
  function defaultProfiles() {
    return [
      {
        id: 'filha5', name: 'Filha de 5', avatar: '🌸', color: '#ffb3c7',
        role: 'child', level: 1, lockedIn: true, layout: 'icons',
        secret: { type: 'figures', value: ['🐶', '🐱', '🐰'] },
      },
      {
        id: 'filha8', name: 'Filha de 8', avatar: '⭐', color: '#a9c1ff',
        role: 'child', level: 2, lockedIn: false, layout: 'text',
        secret: { type: 'figures', value: ['🦁', '🐸', '🐼'] },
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
    ];
  }

  function defaultState() {
    return {
      schema: SCHEMA,
      profiles: defaultProfiles(),
      tasks: sampleTasks(Util.todayISO()),
      // fixa: "<id>@AAAA-MM-DD" -> timestamp | avulsa: "<id>" -> timestamp
      completions: {},
      security: { attempts: 0, lockoutUntil: 0 },
    };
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
        if (state && state.schema === SCHEMA) {
          state.security = state.security || { attempts: 0, lockoutUntil: 0 };
          return prune(state);
        }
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

  return { load, save, ANIMALS };
})();
