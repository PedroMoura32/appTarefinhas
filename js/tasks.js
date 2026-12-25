/* Regras das tarefas: fixas (RF07), avulsas (RF08) e atrasadas (RF09/RF10). */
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

  function clearCompletions(state, taskId) {
    for (const key of Object.keys(state.completions)) {
      if (key === taskId || key.startsWith(`${taskId}@`)) delete state.completions[key];
    }
  }

  /** Só área parental: remove a tarefa e suas marcações. */
  function remove(state, taskId) {
    state.tasks = state.tasks.filter((t) => t.id !== taskId);
    clearCompletions(state, taskId);
  }

  // ---------- Cadastro pela área parental (B3-01, B3-02) ----------

  const TITLE_MAX = 60;
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // semana começando na segunda
  const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const isISODate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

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

  /** Confere um rascunho de tarefa. Devolve a mensagem de erro, ou null se está ok. */
  function validate(draft) {
    const title = (draft.title || '').trim();
    if (!title) return 'Escreva o nome da tarefa.';
    if (title.length > TITLE_MAX) return `O nome pode ter até ${TITLE_MAX} letras.`;
    if (!draft.icon) return 'Escolha um ícone.';
    if (draft.type === 'fixed') {
      if (!Array.isArray(draft.days) || !draft.days.length) return 'Escolha pelo menos um dia da semana.';
    } else if (draft.type === 'once') {
      if (!isISODate(draft.start) || !isISODate(draft.end)) return 'Escolha as datas de início e de fim.';
      if (draft.end < draft.start) return 'A data de fim não pode ser antes do início.';
    } else {
      return 'Escolha o tipo da tarefa.';
    }
    return null;
  }

  /** Cria ou atualiza uma tarefa a partir de um rascunho já validado. */
  function save(state, draft) {
    const task = {
      id: draft.id || Util.uid(),
      profileId: draft.profileId,
      type: draft.type,
      icon: draft.icon,
      title: draft.title.trim(),
    };
    if (task.type === 'fixed') task.days = DAY_ORDER.filter((d) => draft.days.includes(d));
    else { task.start = draft.start; task.end = draft.end; }

    const index = state.tasks.findIndex((t) => t.id === task.id);
    if (index === -1) {
      state.tasks.push(task);
    } else {
      const old = state.tasks[index];
      // Mudou de tipo ou de filha: as marcações antigas não fazem mais sentido.
      if (old.type !== task.type || old.profileId !== task.profileId) clearCompletions(state, task.id);
      state.tasks[index] = task;
    }
    return task;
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
    PENDING, DONE, OVERDUE, TITLE_MAX, DAY_ORDER, DAY_LABELS,
    statusFor, forProfile, toggle, forceComplete, remove, describe, validate, save,
    isDayComplete, updateStar, weekStars,
  };
})();
