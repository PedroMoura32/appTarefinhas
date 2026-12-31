/* Persistência (RNF09).
 *
 * Duas fontes de dados:
 * - data/tarefas.json (versionado no GitHub): o catálogo de tarefas. É buscado a cada
 *   abertura do app; a última versão lida fica guardada no aparelho para quando não
 *   houver internet.
 * - localStorage: só o estado do aparelho — perfis (nome, avatar, cor, senhas),
 *   marcações, estrelas, a ordem das tarefas de cada filha e a trava de senha.
 *   As tarefas em si NÃO ficam nesse blob.
 *
 * As marcações são casadas com as tarefas pelo id fixo de cada tarefa do JSON.
 *
 * B7-02: com a conta da família logada, as tarefas passam a vir da coleção "tarefas" do
 * Firestore (um documento por tarefa, id do documento = id da tarefa). Os documentos são
 * convertidos para o mesmo formato do JSON (catalogFromDocs) e passam pela MESMA leitura
 * e validação; a última lista boa continua guardada no aparelho para abrir offline.
 * Depois que a nuvem entregou a lista uma vez, o data/tarefas.json não é mais lido.
 */
const Store = (() => {
  'use strict';

  const KEY = 'tarefinhas:v1';
  const CATALOG_KEY = 'tarefinhas:v1:catalogo'; // última versão boa do data/tarefas.json
  const TASKS_URL = 'data/tarefas.json';
  const FETCH_TIMEOUT_MS = 6000;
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
   * e como ela não tem chave nenhuma, não consegue abrir nada.
   *
   * B6-07: ninguém fica mais "no cercadinho" — Anna e Isabela saem sozinhas para a tela
   * inicial, que é segura porque os outros perfis pedem senha. O lockedIn continua
   * funcionando no app, caso algum perfil volte a precisar.
   */
  function defaultProfiles() {
    return [
      {
        id: 'filhaAnna', name: 'Anna', avatar: '🌸', color: '#ffb3c7',
        role: 'child', level: 1, lockedIn: false, layout: 'icons',
        secret: { type: 'figures', value: ['🐶', '🐱', '🐰'] },
      },
      {
        id: 'filhaLaura', name: 'Laura', avatar: '⭐', color: '#a9c1ff',
        role: 'child', level: 2, lockedIn: false, layout: 'text',
        secret: { type: 'figures', value: ['🦁', '🐸', '🐼'] },
      },
      {
        id: 'filhaIsabela', name: 'Isabela', avatar: '🌈', color: '#fff09e',
        // B5-05: em vez de lista de tarefas, o perfil dela abre direto o minijogo (js/game.js).
        role: 'child', level: 2, lockedIn: false, layout: 'icons', mode: 'game',
        secret: { type: 'none' },
      },
      {
        id: 'pais', name: 'Responsável', avatar: '🔒', color: '#d9d2e3',
        role: 'parent', level: 3, lockedIn: false,
        secret: { type: 'pin', value: '1234' },
      },
    ];
  }

  function defaultState() {
    return {
      schema: SCHEMA,
      profiles: defaultProfiles(),
      // fixa: "<id>@AAAA-MM-DD" -> timestamp | avulsa: "<id>" -> timestamp
      completions: {},
      // B5-01: estrela do dia com tudo feito — { [profileId]: { 'AAAA-MM-DD': true } }
      stars: {},
      // B6-04: ordem das tarefas que cada filha montou arrastando — { [profileId]: [ids] }
      order: {},
      // B5-05: progresso do minijogo (sequência atual e descanso) — { [profileId]: {...} }
      game: {},
      security: { attempts: 0, lockoutUntil: 0 },
    };
  }

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  // ---------- Catálogo de tarefas (data/tarefas.json) ----------

  const DAY_NAMES = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6, 'sáb': 6 };
  const DAY_PRESETS = {
    todos: [1, 2, 3, 4, 5, 6, 0],
    'seg-sex': [1, 2, 3, 4, 5],
    'fim-de-semana': [6, 0],
  };
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]*$/; // maiúsculas valem (filhaLaura-licao); "@" e espaço não
  const isISODate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
    && !Number.isNaN(Date.parse(`${v}T00:00:00`));

  /** Converte o campo "dias" do JSON em números (0 = domingo). Devolve null se inválido. */
  function parseDays(value) {
    if (value === undefined) return DAY_PRESETS.todos;
    if (typeof value === 'string') return DAY_PRESETS[value.trim().toLowerCase()] || null;
    if (!Array.isArray(value) || !value.length) return null;
    const days = new Set();
    for (const name of value) {
      const day = typeof name === 'string' ? DAY_NAMES[name.trim().toLowerCase()] : undefined;
      if (day === undefined) return null;
      days.add(day);
    }
    return WEEK_ORDER.filter((d) => days.has(d));
  }

  /** Uma tarefa do JSON no formato interno do app, ou a mensagem do problema. */
  /**
   * B3-06: período opcional ("manha", "tarde" ou "noite"), definido pelo Pedro no arquivo —
   * nunca adivinhado pelo título. Sem o campo: tarefa "a qualquer hora". Valor inválido não
   * derruba a tarefa: ela fica, sem período, e o problema aparece como aviso.
   */
  const PERIODS = ['manha', 'tarde', 'noite'];

  function parsePeriod(raw, id) {
    if (!('periodo' in raw) || raw.periodo === null || raw.periodo === '') return {};
    const value = typeof raw.periodo === 'string' ? raw.periodo.trim().toLowerCase() : raw.periodo;
    if (PERIODS.includes(value)) return { period: value };
    return { warning: `"${id}": "periodo" deve ser "manha", "tarde" ou "noite" (veio ${JSON.stringify(raw.periodo)}); a tarefa ficou em "A qualquer hora"` };
  }

  function parseTask(raw, profileId) {
    if (!isObject(raw)) return { problem: 'item que não é uma tarefa' };
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!ID_PATTERN.test(id)) {
      return { problem: `tarefa sem id válido (${JSON.stringify(raw.titulo || raw.id || '?')}); use só letras sem acento, números e "-"` };
    }
    const title = typeof raw.titulo === 'string' ? raw.titulo.trim() : '';
    if (!title) return { id, problem: `"${id}" está sem "titulo"` };
    const icon = typeof raw.icone === 'string' && raw.icone.trim() ? raw.icone.trim() : '⭐';
    const { period, warning } = parsePeriod(raw, id);
    const base = { id, profileId, icon, title, ...(period ? { period } : {}) };
    const ok = (task) => (warning ? { task, warning } : { task });

    if ('inicio' in raw || 'fim' in raw) {
      const start = raw.inicio;
      const end = raw.fim === undefined ? raw.inicio : raw.fim;
      if (!isISODate(start) || !isISODate(end)) {
        return { id, problem: `"${id}": "inicio" e "fim" precisam estar no formato AAAA-MM-DD` };
      }
      if (end < start) return { id, problem: `"${id}": o "fim" está antes do "inicio"` };
      return ok({ ...base, type: 'once', start, end });
    }

    const days = parseDays(raw.dias);
    if (!days) {
      return { id, problem: `"${id}": "dias" deve ser "todos", "seg-sex", "fim-de-semana" ou uma lista como ["seg", "qua"]` };
    }
    return ok({ ...base, type: 'fixed', days });
  }

  /**
   * Lê o texto do data/tarefas.json.
   * Devolve { tasks, problems, keepIds } ou { error } se o arquivo não dá para usar.
   * Tarefas com problema são puladas (e listadas em problems) sem derrubar as outras.
   */
  function parseCatalog(text, profiles = defaultProfiles()) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return { error: `o arquivo não é um JSON válido (${err.message})` };
    }
    if (!isObject(data) || !isObject(data.tarefas)) return { error: 'falta o bloco "tarefas" no arquivo' };

    // Perfis com minijogo (B5-05: Isabela) não têm lista de tarefas.
    const gameIds = new Set(profiles.filter((p) => p.role === 'child' && p.mode === 'game').map((p) => p.id));
    const childIds = new Set(profiles.filter((p) => p.role === 'child' && !gameIds.has(p.id)).map((p) => p.id));
    const tasks = [];
    const problems = [];
    const seen = new Set();
    const keepIds = new Set(); // ids citados no arquivo, mesmo com problema: não apaga as marcações deles

    for (const [profileId, list] of Object.entries(data.tarefas)) {
      if (gameIds.has(profileId)) {
        if (Array.isArray(list) && list.length) problems.push(`"${profileId}" usa o minijogo e não tem lista de tarefas; as tarefas desse perfil foram ignoradas`);
        continue;
      }
      if (!childIds.has(profileId)) { problems.push(`perfil "${profileId}" não existe; use ${[...childIds].join(', ')}`); continue; }
      if (!Array.isArray(list)) { problems.push(`"${profileId}" precisa ser uma lista [ ... ]`); continue; }
      for (const raw of list) {
        const r = parseTask(raw, profileId);
        if (r.id) keepIds.add(r.id);
        if (r.problem) { problems.push(r.problem); continue; }
        if (seen.has(r.task.id)) { problems.push(`id repetido: "${r.task.id}" (só a primeira vale)`); continue; }
        seen.add(r.task.id);
        if (r.warning) problems.push(r.warning);
        keepIds.add(r.task.id);
        tasks.push(r.task);
      }
    }
    if (!tasks.length) {
      return { error: problems.length ? `nenhuma tarefa válida (${problems[0]})` : 'o arquivo não tem nenhuma tarefa' };
    }
    return { tasks, problems, keepIds: [...keepIds] };
  }

  // ---------- Firestore <-> formato do data/tarefas.json (B7-02) ----------

  const TASK_FIELDS = ['icone', 'titulo', 'dias', 'inicio', 'fim', 'periodo'];

  /**
   * Documentos para a coleção "tarefas" a partir do texto do data/tarefas.json (importação).
   * Cada um: { id, perfil, tipo: 'fixa' | 'avulsa', ordem, icone, titulo, dias | inicio/fim, periodo }.
   * ordem = posição na lista do arquivo, para a nuvem manter a mesma sequência.
   */
  function docsFromCatalog(text) {
    const data = JSON.parse(text);
    if (!isObject(data) || !isObject(data.tarefas)) throw new Error('falta o bloco "tarefas" no arquivo');
    const docs = [];
    for (const [perfil, list] of Object.entries(data.tarefas)) {
      if (!Array.isArray(list)) continue;
      list.forEach((raw, ordem) => {
        if (!isObject(raw) || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id.trim())) return;
        const doc = { id: raw.id.trim(), perfil, tipo: ('inicio' in raw || 'fim' in raw) ? 'avulsa' : 'fixa', ordem };
        for (const f of TASK_FIELDS) if (raw[f] !== undefined) doc[f] = raw[f];
        docs.push(doc);
      });
    }
    return docs;
  }

  /** Texto no formato do data/tarefas.json a partir dos documentos lidos do Firestore. */
  function catalogFromDocs(docs) {
    const byProfile = {};
    const sorted = [...docs].sort((a, b) => {
      const oa = typeof a.ordem === 'number' ? a.ordem : Infinity;
      const ob = typeof b.ordem === 'number' ? b.ordem : Infinity;
      return oa - ob || String(a.id).localeCompare(String(b.id));
    });
    for (const doc of sorted) {
      const perfil = typeof doc.perfil === 'string' && doc.perfil.trim() ? doc.perfil.trim() : '(sem "perfil")';
      const raw = { id: doc.id };
      for (const f of ['icone', 'titulo', 'periodo']) if (doc[f] !== undefined) raw[f] = doc[f];
      if (doc.tipo === 'avulsa') {
        raw.inicio = doc.inicio === undefined ? null : doc.inicio; // sem data vira aviso, não "fixa"
        if (doc.fim !== undefined) raw.fim = doc.fim;
      } else if (doc.tipo === 'fixa') {
        if (doc.dias !== undefined) raw.dias = doc.dias;
      } else {
        for (const f of ['dias', 'inicio', 'fim']) if (doc[f] !== undefined) raw[f] = doc[f];
      }
      (byProfile[perfil] = byProfile[perfil] || []).push(raw);
    }
    return JSON.stringify({ tarefas: byProfile });
  }

  // ---------- Formulário de tarefas da área do responsável (B7-04) ----------

  const TITLE_MAX = 60;
  const DAY_KEYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

  /** O que está errado no rascunho do formulário, ou null se dá para salvar. */
  function validateTaskDraft(d) {
    const title = String(d.title || '').trim();
    if (!title) return 'Dê um nome para a tarefa.';
    if (title.length > TITLE_MAX) return `O nome pode ter até ${TITLE_MAX} letras.`;
    if (d.type === 'fixed') {
      if (!Array.isArray(d.days) || !d.days.length) return 'Escolha pelo menos um dia da semana.';
    } else {
      if (!isISODate(d.start) || !isISODate(d.end)) return 'Escolha as datas de início e de fim.';
      if (d.end < d.start) return 'O fim não pode ser antes do início.';
    }
    if (d.period && !PERIODS.includes(d.period)) return 'Escolha um período válido.';
    return null;
  }

  /** "dias" no mesmo formato do arquivo: "todos", "seg-sex", "fim-de-semana" ou ["seg", "qua"]. */
  function daysField(days) {
    const set = new Set(days);
    const same = (list) => list.length === set.size && list.every((d) => set.has(d));
    for (const [name, list] of Object.entries(DAY_PRESETS)) if (same(list)) return name;
    return WEEK_ORDER.filter((d) => set.has(d)).map((d) => DAY_KEYS[d]);
  }

  /** Id novo e fixo para a tarefa: perfil + nome sem acento ("filhaLaura-estudar-piano"), sem repetir. */
  function newTaskId(profileId, title, takenIds) {
    const slug = String(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'tarefa';
    const taken = new Set(takenIds);
    const base = `${profileId}-${slug}`;
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    return id;
  }

  /**
   * Documento do Firestore a partir do rascunho: { id, data, remove }.
   * remove = campos do tipo antigo para apagar (ex.: virou avulsa, sai "dias").
   */
  function taskDocFromDraft(d, takenIds, now = Date.now()) {
    const id = d.id || newTaskId(d.profileId, d.title, takenIds);
    const data = {
      perfil: d.profileId,
      tipo: d.type === 'fixed' ? 'fixa' : 'avulsa',
      icone: d.icon || '⭐',
      titulo: String(d.title).trim(),
      periodo: d.period || '',
    };
    if (!d.id) data.ordem = now; // nova: vai para o fim da lista (a ordem das antigas é a posição no arquivo)
    let remove;
    if (d.type === 'fixed') { data.dias = daysField(d.days); remove = ['inicio', 'fim']; } else { data.inicio = d.start; data.fim = d.end; remove = ['dias']; }
    return { id, data, remove };
  }

  // ---------- Marcações e estrelas na nuvem (B7-03) ----------
  // Firestore: dias/{perfil}_{AAAA-MM-DD} = { perfil, dia, marcadas: { idDaFixa: quando }, estrela }
  //            avulsas/{perfil}          = { perfil, feitas: { idDaAvulsa: quando } }
  // O app continua trabalhando com state.completions/state.stars; estas funções fazem a ponte.

  const MARKS_WINDOW_DAYS = 14; // cada aparelho escuta só as últimas 2 semanas (a semana das estrelas cabe folgada)

  function marksFrom(today = Util.todayISO()) {
    return Util.addDays(today, -(MARKS_WINDOW_DAYS - 1));
  }

  /**
   * Troca as marcações locais da janela (dias >= fromISO) e as das avulsas pelas da nuvem.
   * dayDocs/onceDocs = documentos lidos; null = ainda não chegou, não mexe naquela parte.
   * Devolve true se algo mudou.
   */
  function applyCloudMarks(state, dayDocs, onceDocs, fromISO) {
    const before = JSON.stringify([state.completions, state.stars]);
    if (!isObject(state.stars)) state.stars = {};
    if (Array.isArray(dayDocs)) {
      for (const key of Object.keys(state.completions)) {
        const at = key.indexOf('@');
        if (at > 0 && key.slice(at + 1) >= fromISO) delete state.completions[key];
      }
      for (const days of Object.values(state.stars)) {
        if (isObject(days)) for (const d of Object.keys(days)) if (d >= fromISO) delete days[d];
      }
      for (const doc of dayDocs) {
        if (!isObject(doc) || !isISODate(doc.dia) || doc.dia < fromISO) continue;
        if (isObject(doc.marcadas)) {
          for (const [id, when] of Object.entries(doc.marcadas)) {
            state.completions[`${id}@${doc.dia}`] = typeof when === 'number' ? when : Date.now();
          }
        }
        if (doc.estrela === true && typeof doc.perfil === 'string') {
          (state.stars[doc.perfil] = isObject(state.stars[doc.perfil]) ? state.stars[doc.perfil] : {})[doc.dia] = true;
        }
      }
    }
    if (Array.isArray(onceDocs)) {
      for (const key of Object.keys(state.completions)) if (!key.includes('@')) delete state.completions[key];
      for (const doc of onceDocs) {
        if (!isObject(doc) || !isObject(doc.feitas)) continue;
        for (const [id, when] of Object.entries(doc.feitas)) state.completions[id] = typeof when === 'number' ? when : Date.now();
      }
    }
    return JSON.stringify([state.completions, state.stars]) !== before;
  }

  /**
   * O que este aparelho já tinha marcado (janela + avulsas), no formato da nuvem, para o
   * primeiro envio quando a sincronização começa. Marcações de tarefas que não estão na
   * lista atual ficam de fora (não dá para saber de qual perfil são).
   */
  function localMarksForCloud(state, fromISO) {
    const profileOf = new Map(state.tasks.map((t) => [t.id, t.profileId]));
    const days = {};
    const once = {};
    const day = (perfil, dia) => (days[`${perfil}_${dia}`] = days[`${perfil}_${dia}`] || { perfil, dia, marcadas: {} });
    for (const [key, when] of Object.entries(state.completions)) {
      const at = key.indexOf('@');
      const id = at > 0 ? key.slice(0, at) : key;
      const perfil = profileOf.get(id);
      if (!perfil) continue;
      const stamp = typeof when === 'number' ? when : Date.now();
      if (at > 0) {
        const dia = key.slice(at + 1);
        if (dia >= fromISO) day(perfil, dia).marcadas[id] = stamp;
      } else {
        (once[perfil] = once[perfil] || { perfil, feitas: {} }).feitas[id] = stamp;
      }
    }
    for (const [perfil, list] of Object.entries(isObject(state.stars) ? state.stars : {})) {
      if (!isObject(list)) continue;
      for (const [dia, earned] of Object.entries(list)) if (earned && dia >= fromISO) day(perfil, dia).estrela = true;
    }
    return { days, once };
  }

  /** De onde veio a última lista boa guardada no aparelho: 'firestore', 'arquivo' ou null. */
  function catalogSource() {
    try {
      const cached = JSON.parse(localStorage.getItem(CATALOG_KEY));
      return isObject(cached) ? (cached.source || 'arquivo') : null;
    } catch (_) { return null; }
  }

  /** Apaga marcações antigas e, se o catálogo já foi lido, as de tarefas que saíram do arquivo. */
  function prune(state) {
    const cutoff = Util.addDays(Util.todayISO(), -KEEP_HISTORY_DAYS);
    const known = state.catalog.status === 'none' ? null : new Set(state.catalog.keepIds);
    for (const key of Object.keys(state.completions)) {
      const [id, date] = key.split('@');
      if ((known && !known.has(id)) || (date && date < cutoff)) delete state.completions[key];
    }
    // B6-04: a ordem montada arrastando também esquece as tarefas que saíram do arquivo.
    if (known && isObject(state.order)) {
      for (const profileId of Object.keys(state.order)) {
        const ids = Array.isArray(state.order[profileId]) ? state.order[profileId].filter((id) => known.has(id)) : [];
        if (ids.length) state.order[profileId] = ids;
        else delete state.order[profileId];
      }
    }
    return state;
  }

  /** Coloca um catálogo já lido no estado e limpa as marcações órfãs. */
  function applyCatalog(state, parsed, status, loadedAt, source = 'arquivo') {
    state.tasks = parsed.tasks;
    state.catalog = {
      status, loadedAt, error: null, problems: parsed.problems, keepIds: parsed.keepIds, source,
    };
    prune(state);
  }

  /**
   * Usa o texto de um data/tarefas.json recém-baixado. Se estiver bom, vira o catálogo
   * do app e fica guardado para uso offline. Se não, mantém o que já havia.
   * Devolve true se as tarefas mudaram.
   */
  function useCatalog(state, text, loadedAt = Date.now(), source = 'arquivo') {
    const parsed = parseCatalog(text, state.profiles);
    if (parsed.error) {
      const where = source === 'firestore' ? 'a lista da nuvem' : 'o data/tarefas.json';
      console.warn(`[Tarefinhas] ${where} ignorado:`, parsed.error);
      state.catalog.error = `Não deu para usar ${where}: ${parsed.error}.`;
      return false;
    }
    const before = JSON.stringify(state.tasks);
    applyCatalog(state, parsed, 'fresh', loadedAt, source);
    try {
      localStorage.setItem(CATALOG_KEY, JSON.stringify({ text, loadedAt, source }));
    } catch (err) {
      console.warn('[Tarefinhas] Não consegui guardar o catálogo para uso offline', err);
    }
    return JSON.stringify(state.tasks) !== before;
  }

  /** A última versão boa do catálogo guardada no aparelho (para abrir sem internet). */
  function loadCachedCatalog(state) {
    try {
      const cached = JSON.parse(localStorage.getItem(CATALOG_KEY));
      if (isObject(cached) && typeof cached.text === 'string') {
        const parsed = parseCatalog(cached.text, state.profiles);
        if (!parsed.error) { applyCatalog(state, parsed, 'cache', cached.loadedAt || 0, cached.source || 'arquivo'); return; }
      }
    } catch (_) { /* cache ilegível: segue sem ele */ }
    prune(state); // sem catálogo: só tira as marcações antigas, nunca as "órfãs"
  }

  /**
   * Busca o data/tarefas.json (a cada abertura do app). Sem internet ou com erro,
   * fica com a última versão guardada. Devolve true se a lista de tarefas mudou.
   */
  async function refreshTasks(state) {
    if (catalogSource() === 'firestore') return false; // B7-02: a lista agora vem da nuvem
    let text;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      const res = await fetch(TASKS_URL, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      text = await res.text();
    } catch (err) {
      console.warn('[Tarefinhas] Não consegui baixar as tarefas; usando a última versão guardada.', err);
      state.catalog.error = state.catalog.status === 'none'
        ? 'Ainda não consegui baixar as tarefas. Conecte à internet e abra o app de novo.'
        : 'Sem conexão agora: mostrando a última versão das tarefas.';
      return false;
    } finally {
      clearTimeout(timer);
    }
    return useCatalog(state, text);
  }

  // ---------- Estado do aparelho (localStorage) ----------

  /**
   * Atualiza dados salvos por versões anteriores do app:
   * - perfis padrão que ainda não existem (ex.: Isabela) entram antes do responsável;
   * - "stars" passa a existir;
   * - "tasks" sai do blob (agora vem do data/tarefas.json);
   * - ids antigos dos perfis (filha5/filha8/filha3) viram os com nome (filhaAnna...),
   *   levando junto as estrelas e as marcações das tarefas "filha5-..." .
   * Devolve true se mudou algo.
   */
  const OLD_PROFILE_IDS = { filha5: 'filhaAnna', filha8: 'filhaLaura', filha3: 'filhaIsabela' };

  function renameOldProfileIds(state) {
    let changed = false;
    for (const [oldId, newId] of Object.entries(OLD_PROFILE_IDS)) {
      const profile = state.profiles.find((p) => p.id === oldId);
      if (!profile || state.profiles.some((p) => p.id === newId)) continue;
      profile.id = newId;
      if (isObject(state.stars) && isObject(state.stars[oldId])) {
        state.stars[newId] = state.stars[oldId];
        delete state.stars[oldId];
      }
      for (const key of Object.keys(state.completions)) {
        if (!key.startsWith(`${oldId}-`)) continue;
        state.completions[newId + key.slice(oldId.length)] = state.completions[key];
        delete state.completions[key];
      }
      changed = true;
    }
    return changed;
  }

  /**
   * Papel, nível, "não sai sozinha", layout e modo (minijogo) são regras do app, não edições feitas no
   * aparelho (a área parental só edita nome, avatar, cor e senha): seguem sempre o
   * código, para que uma mudança aqui (ex.: B6-07, a Anna sair sem senha) chegue a quem
   * já tem o app instalado.
   */
  function syncProfileRules(state) {
    let changed = false;
    for (const def of defaultProfiles()) {
      const profile = state.profiles.find((p) => p.id === def.id);
      if (!profile) continue;
      for (const field of ['role', 'level', 'lockedIn', 'layout', 'mode']) {
        if (profile[field] !== def[field]) { profile[field] = def[field]; changed = true; }
      }
    }
    return changed;
  }

  function migrate(state) {
    let changed = renameOldProfileIds(state);
    for (const def of defaultProfiles()) {
      if (state.profiles.some((p) => p.id === def.id)) continue;
      const parentIndex = state.profiles.findIndex((p) => p.role === 'parent');
      state.profiles.splice(parentIndex === -1 ? state.profiles.length : parentIndex, 0, def);
      changed = true;
    }
    if (!isObject(state.stars)) { state.stars = {}; changed = true; }
    if (!isObject(state.order)) { state.order = {}; changed = true; }
    if (!isObject(state.game)) { state.game = {}; changed = true; }
    if ('tasks' in state) { delete state.tasks; changed = true; }
    if (syncProfileRules(state)) changed = true;
    return changed;
  }

  /** Grava só o estado do aparelho (sem as tarefas, que vêm do JSON). */
  function save(state) {
    try {
      const { schema, profiles, completions, stars, order, game, security } = state;
      localStorage.setItem(KEY, JSON.stringify({ schema, profiles, completions, stars, order, game, security }));
      return true;
    } catch (err) {
      console.error('[Tarefinhas] Falha ao salvar', err);
      return false;
    }
  }

  /**
   * O dado salvo tem o formato que o app espera? Um JSON válido mas "torto"
   * (ex.: sem a lista de perfis) passaria pelo JSON.parse e derrubaria o app
   * na primeira tela — mesmo achado da auditoria do MouseGame (F2-42).
   */
  function isUsable(s) {
    if (!isObject(s) || s.schema !== SCHEMA) return false;
    if (!Array.isArray(s.profiles) || !isObject(s.completions)) return false;
    const profilesOk = s.profiles.every((p) => isObject(p)
      && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.level === 'number'
      && isObject(p.secret)
      && ((p.secret.type === 'pin' && typeof p.secret.value === 'string')
        || (p.secret.type === 'figures' && Array.isArray(p.secret.value))
        || (p.secret.type === 'none' && p.role === 'child')));
    if (!profilesOk) return false;
    return s.profiles.some((p) => p.role === 'parent') && s.profiles.some((p) => p.role === 'child');
  }

  /** Estado do aparelho + a última versão guardada das tarefas (a nova vem por refreshTasks). */
  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (err) {
      console.error('[Tarefinhas] localStorage indisponível', err);
    }

    let state = null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (isUsable(parsed)) {
          state = parsed;
          const sec = state.security;
          state.security = {
            attempts: isObject(sec) && Number.isFinite(sec.attempts) ? sec.attempts : 0,
            lockoutUntil: isObject(sec) && Number.isFinite(sec.lockoutUntil) ? sec.lockoutUntil : 0,
          };
          if (migrate(state)) save(state);
        } else {
          console.error('[Tarefinhas] Dados em formato inesperado; guardando cópia');
        }
      } catch (err) {
        console.error('[Tarefinhas] Dados corrompidos; guardando cópia', err);
      }
      // Nunca descarta dados ilegíveis sem antes guardar uma cópia.
      if (!state) {
        try { localStorage.setItem(`${KEY}:backup-${Date.now()}`, raw); } catch (_) { /* sem espaço */ }
      }
    }
    if (!state) {
      state = defaultState();
      save(state);
    }

    state.tasks = [];
    state.catalog = { status: 'none', loadedAt: 0, error: null, problems: [], keepIds: [], source: null };
    loadCachedCatalog(state);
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

  // ---------- Perfis e senhas na nuvem (B7-05) ----------
  // Firestore: perfis/{idDoPerfil} = { nome, avatar, cor, senha } (senha: lista de 3 bichinhos
  // ou PIN de 4 dígitos; a Isabela, sem senha própria, não tem "senha"). Papel, nível, layout,
  // modo e o tipo de senha continuam vindo do código (syncProfileRules).

  /** Documentos de todos os perfis, como estão neste aparelho (o botão "usar os deste aparelho"). */
  function profileDocsFromState(state) {
    const docs = {};
    for (const p of state.profiles) {
      const doc = { nome: p.name, avatar: p.avatar, cor: p.color };
      if (p.secret.type === 'figures') doc.senha = [...p.secret.value];
      else if (p.secret.type === 'pin') doc.senha = String(p.secret.value);
      docs[p.id] = doc;
    }
    return docs;
  }

  /** Um perfil no formato da nuvem (depois de editar nome/avatar/cor ou a senha). */
  function profileDoc(state, profileId) {
    return profileDocsFromState({ profiles: state.profiles.filter((p) => p.id === profileId) })[profileId];
  }

  /**
   * Aplica os perfis vindos da nuvem (docs = [{ _id, nome, avatar, cor, senha }]).
   * Campo inválido é ignorado (fica o do aparelho). Devolve true se mudou algo.
   */
  function applyCloudProfiles(state, docs) {
    const before = JSON.stringify(state.profiles);
    for (const doc of docs) {
      const p = isObject(doc) && state.profiles.find((x) => x.id === doc._id);
      if (!p) continue;
      const name = typeof doc.nome === 'string' ? doc.nome.trim() : '';
      if (name && name.length <= NAME_MAX) p.name = name;
      if (typeof doc.avatar === 'string' && doc.avatar.trim()) p.avatar = doc.avatar;
      if (typeof doc.cor === 'string' && /^#[0-9a-f]{6}$/i.test(doc.cor)) p.color = doc.cor;
      if (p.secret.type === 'figures' && Array.isArray(doc.senha) && doc.senha.length === 3
        && doc.senha.every((a) => ANIMALS.includes(a))) p.secret.value = [...doc.senha];
      if (p.secret.type === 'pin' && typeof doc.senha === 'string' && /^\d{4}$/.test(doc.senha)) p.secret.value = doc.senha;
    }
    return JSON.stringify(state.profiles) !== before;
  }

  /** Aplica um rascunho já validado ao perfil. */
  function updateProfile(state, profileId, draft) {
    const profile = state.profiles.find((p) => p.id === profileId);
    profile.name = draft.name.trim();
    profile.avatar = draft.avatar;
    profile.color = draft.color;
    return profile;
  }

  return {
    load, save, parseCatalog, useCatalog, refreshTasks, TASKS_URL, PERIODS,
    docsFromCatalog, catalogFromDocs, catalogSource,
    marksFrom, applyCloudMarks, localMarksForCloud, MARKS_WINDOW_DAYS,
    TITLE_MAX, validateTaskDraft, taskDocFromDraft, newTaskId,
    profileDocsFromState, profileDoc, applyCloudProfiles,
    ANIMALS, NAME_MAX, AVATARS, COLORS, validateProfile, updateProfile,
  };
})();
