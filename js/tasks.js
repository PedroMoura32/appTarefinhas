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

  /** Tarefas visíveis de um perfil no dia, atrasadas primeiro. */
  function forProfile(state, profileId, iso) {
    const rank = { [OVERDUE]: 0, [PENDING]: 1, [DONE]: 1 };
    return state.tasks
      .filter((t) => t.profileId === profileId)
      .map((task, index) => ({ task, index, status: statusFor(state, task, iso) }))
      .filter((item) => item.status !== null)
      .sort((a, b) => rank[a.status] - rank[b.status] || a.index - b.index);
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
    PENDING, DONE, OVERDUE, DAY_ORDER, DAY_LABELS,
    statusFor, forProfile, toggle, forceComplete, describe,
    isDayComplete, updateStar, weekStars,
  };
})();
