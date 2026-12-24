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

  /** Só área parental: remove a tarefa e suas marcações. */
  function remove(state, taskId) {
    state.tasks = state.tasks.filter((t) => t.id !== taskId);
    for (const key of Object.keys(state.completions)) {
      if (key === taskId || key.startsWith(`${taskId}@`)) delete state.completions[key];
    }
  }

  return { PENDING, DONE, OVERDUE, forProfile, toggle, forceComplete, remove };
})();
