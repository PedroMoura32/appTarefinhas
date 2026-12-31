/* Regras das tarefas: fixas (RF07), avulsas (RF08) e atrasadas (RF09/RF10).
   O catálogo vem do data/tarefas.json (ver js/store.js); aqui só ficam as regras. */
const Tasks = (() => {
  'use strict';

  const PENDING = 'pending';
  const DONE = 'done';
  const OVERDUE = 'overdue';

  function completionKey(task, iso) {
    return task.type === 'fixed' ? `${task.id}@${iso}` : task.id;
  }

  function isDone(state, task, iso) {
    return Boolean(state.completions[completionKey(task, iso)]);
  }

  /** Status da tarefa no dia `iso`, ou null se ela não aparece nesse dia. */
  function statusFor(state, task, iso) {
    if (task.type === 'fixed') {
      if (!task.days.includes(Util.weekday(iso))) return null;
      return isDone(state, task, iso) ? DONE : PENDING;
    }
    // Avulsa
    if (iso < task.start) return null;
    const done = isDone(state, task, iso);
    if (iso <= task.end) return done ? DONE : PENDING;
    return done ? null : OVERDUE; // concluída some; não concluída fica como atrasada
  }

  /**
   * Ordem de todas as tarefas de uma filha (B6-04): primeiro a ordem que ela montou
   * arrastando (salva no aparelho em state.order), depois as que ainda não estão lá,
   * na ordem do data/tarefas.json — assim tarefa nova do arquivo entra no fim.
   */
  function orderFor(state, profileId) {
    const ids = state.tasks.filter((t) => t.profileId === profileId).map((t) => t.id);
    const known = new Set(ids);
    const saved = ((state.order && state.order[profileId]) || []).filter((id) => known.has(id));
    const placed = new Set(saved);
    return [...saved, ...ids.filter((id) => !placed.has(id))];
  }

  /** Tarefas visíveis de um perfil no dia, atrasadas primeiro, depois na ordem da filha. */
  function forProfile(state, profileId, iso) {
    const rank = { [OVERDUE]: 0, [PENDING]: 1, [DONE]: 1 };
    const pos = new Map(orderFor(state, profileId).map((id, i) => [id, i]));
    return state.tasks
      .filter((t) => t.profileId === profileId)
      .map((task) => ({ task, status: statusFor(state, task, iso) }))
      .filter((item) => item.status !== null)
      .sort((a, b) => rank[a.status] - rank[b.status] || pos.get(a.task.id) - pos.get(b.task.id));
  }

  /**
   * B3-06: blocos do dia, na ordem fixa Manhã → Tarde → Noite → A qualquer hora.
   * O período vem só do campo "periodo" do data/tarefas.json (nunca do título).
   */
  const BLOCKS = [
    { id: 'manha', label: 'Manhã', icon: '☀️' },
    { id: 'tarde', label: 'Tarde', icon: '🌤️' },
    { id: 'noite', label: 'Noite', icon: '🌙' },
    { id: 'qualquer', label: 'A qualquer hora', icon: '🕒' },
  ];

  /**
   * B3-07: período do relógio do aparelho, para destacar o bloco de agora (nunca para
   * decidir o período de uma tarefa, que vem só do arquivo). Mesmos cortes todos os dias:
   * Manhã até 11:59, Tarde de 12:00 a 17:59, Noite a partir das 18:00.
   */
  const NOON = 12;
  const EVENING = 18;
  function periodAt(date = new Date()) {
    const h = date.getHours();
    return h < NOON ? 'manha' : h < EVENING ? 'tarde' : 'noite';
  }

  /**
   * Monta a tela da filha em blocos. Devolve:
   *   { overdue, blocks: null, items }  — nenhuma tarefa dela tem período ainda: lista corrida,
   *                                       como antes (items = tudo, atrasadas no topo);
   *   { overdue, blocks: [...] }        — overdue vira um bloco próprio no topo; Manhã, Tarde e
   *                                       Noite sempre aparecem (podem vir vazios); "A qualquer
   *                                       hora" só quando tem tarefa no dia.
   * Dentro de cada bloco vale a ordem salva da filha (a mesma do forProfile).
   */
  function blocksFor(state, profileId, iso) {
    const items = forProfile(state, profileId, iso);
    const overdue = items.filter((i) => i.status === OVERDUE);
    const usesPeriods = state.tasks.some((t) => t.profileId === profileId && t.period);
    if (!usesPeriods) return { overdue, blocks: null, items };
    const active = items.filter((i) => i.status !== OVERDUE);
    const blocks = BLOCKS.map((b) => ({
      ...b,
      items: active.filter((i) => (b.id === 'qualquer' ? !i.task.period : i.task.period === b.id)),
    })).filter((b) => b.id !== 'qualquer' || b.items.length);
    return { overdue, blocks };
  }

  /**
   * A criança arrastou: visibleIds são as tarefas de hoje (não atrasadas) na ordem nova.
   * As tarefas que não aparecem hoje (ex.: só de segunda a sexta) ficam onde estavam;
   * só as posições das visíveis trocam entre si. Devolve false se a lista não confere.
   */
  function reorder(state, profileId, visibleIds) {
    const full = orderFor(state, profileId);
    const moving = new Set(visibleIds);
    if (moving.size !== visibleIds.length || !visibleIds.every((id) => full.includes(id))) return false;
    let i = 0;
    const result = full.map((id) => (moving.has(id) ? visibleIds[i++] : id));
    if (!state.order) state.order = {};
    state.order[profileId] = result;
    return true;
  }

  /** Marca/desmarca pela criança. Atrasadas não podem ser alteradas aqui. */
  function toggle(state, task, iso) {
    if (statusFor(state, task, iso) === OVERDUE) return false;
    const key = completionKey(task, iso);
    if (state.completions[key]) delete state.completions[key];
    else state.completions[key] = Date.now();
    return true;
  }

  /** Só área parental: conclui à força uma avulsa atrasada. */
  function forceComplete(state, task) {
    state.completions[task.id] = Date.now();
  }

  // ---------- Resumo para a área do responsável ----------

  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // semana começando na segunda
  const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  /** Resumo de quando a tarefa aparece: "Todos os dias", "Seg a Sex", "De 22/12 a 26/12"... */
  function describe(task) {
    if (task.type === 'fixed') {
      const key = [...task.days].sort().join(',');
      if (key === '0,1,2,3,4,5,6') return 'Todos os dias';
      if (key === '1,2,3,4,5') return 'Seg a Sex';
      if (key === '0,6') return 'Fim de semana';
      return DAY_ORDER.filter((d) => task.days.includes(d)).map((d) => DAY_LABELS[d]).join(', ');
    }
    return task.start === task.end
      ? `Só em ${Util.formatShort(task.start)}`
      : `De ${Util.formatShort(task.start)} a ${Util.formatShort(task.end)}`;
  }

  // ---------- Estrela do dia (B5-01) ----------
  // Um dia vale estrela quando todas as tarefas daquele dia (menos as atrasadas, que
  // são de dias anteriores) estão feitas. A estrela de HOJE acompanha o que a criança
  // marca/desmarca; dias passados ficam gravados como estavam.

  function isDayComplete(state, profileId, iso) {
    const active = forProfile(state, profileId, iso).filter((i) => i.status !== OVERDUE);
    return active.length > 0 && active.every((i) => i.status === DONE);
  }

  /** Recalcula a estrela de hoje. Devolve true se ela está ganha. */
  function updateStar(state, profileId, iso) {
    if (!state.stars) state.stars = {};
    const days = state.stars[profileId] || (state.stars[profileId] = {});
    if (isDayComplete(state, profileId, iso)) days[iso] = true;
    else delete days[iso];
    return Boolean(days[iso]);
  }

  /** Os 7 dias (segunda a domingo) da semana de `iso`, com a estrela de cada um. */
  function weekStars(state, profileId, iso) {
    const monday = Util.addDays(iso, -((Util.weekday(iso) + 6) % 7));
    const days = (state.stars && state.stars[profileId]) || {};
    return Array.from({ length: 7 }, (_, i) => {
      const day = Util.addDays(monday, i);
      return { iso: day, weekday: Util.weekday(day), earned: Boolean(days[day]), today: day === iso, future: day > iso };
    });
  }

  return {
    PENDING, DONE, OVERDUE, DAY_ORDER, DAY_LABELS, BLOCKS,
    statusFor, forProfile, blocksFor, periodAt, orderFor, reorder, toggle, forceComplete, describe,
    isDayComplete, updateStar, weekStars,
  };
})();
