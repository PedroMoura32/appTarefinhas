/* Regras sem navegador (rápido): tarefas fixas/avulsas/atrasadas, cadastro de
   tarefas, edição de perfis e persistência. Roda direto no Node. */

import assert from 'node:assert/strict';
import { loadLogic, eqJSON } from './lib/logic.mjs';

// ---------- Tarefas: fixa, avulsa, atrasada (RF07 a RF10) ----------
{
  const { Util, Store, Tasks } = loadLogic();
  const s = Store.load();
  const t = Util.todayISO();
  const laura = Tasks.forProfile(s, 'filha8', t);

  assert.equal(laura[0].status, 'overdue', 'atrasada aparece primeiro');
  assert.equal(Tasks.toggle(s, laura[0].task, t), false, 'criança não marca atrasada');

  const ler = laura.find((i) => i.task.title === 'Ler 15 minutos').task;
  Tasks.toggle(s, ler, t);
  assert.equal(Tasks.statusFor(s, ler, t), 'done', 'marcou');
  assert.equal(Tasks.statusFor(s, ler, Util.addDays(t, 1)), 'pending', 'fixa volta desmarcada amanhã');
  Tasks.toggle(s, ler, t);
  assert.equal(Tasks.statusFor(s, ler, t), 'pending', 'desmarcar se errou');

  const regar = Tasks.forProfile(s, 'filha5', t).find((i) => i.task.type === 'once').task;
  assert.equal(Tasks.statusFor(s, regar, Util.addDays(t, -1)), null, 'avulsa não aparece antes do início');
  assert.equal(Tasks.statusFor(s, regar, Util.addDays(t, 4)), 'overdue', 'avulsa não feita vira atrasada');
  Tasks.toggle(s, regar, t);
  assert.equal(Tasks.statusFor(s, regar, Util.addDays(t, 4)), null, 'avulsa feita some depois do fim');

  Tasks.forceComplete(s, laura[0].task);
  assert.ok(!Tasks.forProfile(s, 'filha8', t).some((i) => i.status === 'overdue'), 'responsável conclui atrasada');
}

// ---------- Cadastro de tarefas (B3-01, B3-02) ----------
{
  const { Util, Store, Tasks } = loadLogic();
  const s = Store.load();
  const t = Util.todayISO();

  assert.equal(Tasks.validate({ title: ' ', icon: '⭐', type: 'fixed', days: [1] }), 'Escreva o nome da tarefa.');
  assert.equal(Tasks.validate({ title: 'x', icon: '⭐', type: 'fixed', days: [] }), 'Escolha pelo menos um dia da semana.');
  assert.equal(Tasks.validate({ title: 'x', icon: '⭐', type: 'once', start: '2026-12-10', end: '2026-12-09' }),
    'A data de fim não pode ser antes do início.');
  assert.match(Tasks.validate({ title: 'x'.repeat(61), icon: '⭐', type: 'fixed', days: [1] }), /^O nome/);
  assert.equal(Tasks.validate({ title: 'Ok', icon: '⭐', type: 'once', start: t, end: t }), null);

  assert.equal(Tasks.describe({ type: 'fixed', days: [5, 1, 2, 3, 4] }), 'Seg a Sex');
  assert.equal(Tasks.describe({ type: 'fixed', days: [0, 3, 1] }), 'Seg, Qua, Dom');
  assert.equal(Tasks.describe({ type: 'fixed', days: [6, 0] }), 'Fim de semana');
  assert.equal(Tasks.describe({ type: 'fixed', days: [0, 1, 2, 3, 4, 5, 6] }), 'Todos os dias');

  const n = s.tasks.length;
  const a = Tasks.save(s, { id: null, profileId: 'filha5', type: 'fixed', icon: '🍎', title: '  Comer fruta ', days: [0, 1, 2, 3, 4, 5, 6] });
  assert.equal(s.tasks.length, n + 1, 'criou');
  assert.equal(a.title, 'Comer fruta', 'tira espaços');
  eqJSON(a.days, [1, 2, 3, 4, 5, 6, 0], 'dias em ordem de segunda a domingo');
  assert.equal('start' in a, false, 'fixa não guarda datas');

  Tasks.toggle(s, a, t);
  const b = Tasks.save(s, { ...a, type: 'once', start: t, end: Util.addDays(t, 2) });
  assert.equal(s.tasks.length, n + 1, 'editar não duplica');
  assert.equal('days' in b, false, 'avulsa não guarda dias');
  assert.ok(!Object.keys(s.completions).some((k) => k.startsWith(a.id)), 'mudar de tipo limpa marcações');

  Tasks.toggle(s, b, t);
  Tasks.save(s, { ...b, title: 'Comer 2 frutas' });
  assert.equal(Tasks.statusFor(s, s.tasks.find((x) => x.id === a.id), t), 'done', 'mudar só o nome mantém marcação');

  Tasks.remove(s, a.id);
  assert.equal(s.tasks.length, n, 'excluiu');
  assert.ok(!Object.keys(s.completions).some((k) => k.startsWith(a.id)), 'excluir apaga marcações');
}

// ---------- Perfis (B3-04) ----------
{
  const { Store } = loadLogic();
  const s = Store.load();
  const ok = { name: 'Aninha', avatar: '🦋', color: '#b8e6c1' };
  assert.equal(Store.validateProfile(s, 'filha5', ok), null);
  assert.equal(Store.validateProfile(s, 'filha5', { ...ok, name: '   ' }), 'Escreva o nome.');
  assert.equal(Store.validateProfile(s, 'filha5', { ...ok, name: 'x'.repeat(21) }), 'O nome pode ter até 20 letras.');
  assert.equal(Store.validateProfile(s, 'filha5', { ...ok, name: ' laura ' }), 'Já existe um perfil com esse nome.');
  assert.equal(Store.validateProfile(s, 'filha5', { ...ok, name: 'Anna' }), null, 'pode manter o próprio nome');
  assert.equal(Store.validateProfile(s, 'filha5', { ...ok, color: 'red' }), 'Escolha uma cor.');
  assert.equal(Store.validateProfile(s, 'filha5', { ...ok, avatar: '' }), 'Escolha um avatar.');

  const p = Store.updateProfile(s, 'filha5', { ...ok, name: '  Aninha  ' });
  assert.equal(p.name, 'Aninha');
  assert.equal(p.level, 1, 'nível não muda');
  assert.equal(p.lockedIn, true, 'cercadinho não muda');
  assert.equal(p.secret.value.join(''), '🐶🐱🐰', 'senha não muda');
}

// ---------- Persistência (RNF09) ----------
{
  const { Util, Store, Tasks, storage, logged } = loadLogic();
  const s = Store.load();
  const task = s.tasks.find((t) => t.profileId === 'filha5');
  Tasks.toggle(s, task, Util.todayISO());
  Store.save(s);
  const again = Store.load();
  assert.equal(Tasks.statusFor(again, again.tasks.find((t) => t.id === task.id), Util.todayISO()), 'done', 'marcação sobrevive');

  // Dados ilegíveis: guarda cópia antes de recomeçar com o padrão
  storage['tarefinhas:v1'] = '{isso não é json';
  const fresh = Store.load();
  assert.equal(fresh.profiles.length, 4, 'recomeça com o padrão');
  assert.ok(Object.keys(storage).some((k) => k.startsWith('tarefinhas:v1:backup-')), 'guardou cópia dos dados ilegíveis');
  assert.ok(logged.some((m) => m.includes('Dados corrompidos')), 'avisou no console');
}

// ---------- JSON válido mas com formato errado (B4-02) ----------
{
  const tortos = [
    '{}', '[]', '42', '"texto"', 'null',
    '{"schema":1}',
    '{"schema":1,"profiles":{},"tasks":[],"completions":{}}',
    '{"schema":1,"profiles":[],"tasks":[],"completions":{}}',
    '{"schema":1,"profiles":[{"id":"x","name":"X","level":1,"role":"child","secret":{"type":"pin","value":"1"}}],"tasks":[],"completions":{}}',
    '{"schema":1,"profiles":[{"id":"p","name":"P","level":3,"role":"parent","secret":{"type":"pin","value":"1"}},{"id":"c","name":"C","level":1,"role":"child","secret":{"type":"figures","value":"🐶"}}],"tasks":[],"completions":{}}',
  ];
  for (const raw of tortos) {
    const { Store, storage } = loadLogic();
    storage['tarefinhas:v1'] = raw;
    const s = Store.load();
    assert.equal(s.profiles.length, 4, `formato errado vira padrão: ${raw.slice(0, 40)}`);
    assert.ok(Object.keys(storage).some((k) => k.startsWith('tarefinhas:v1:backup-')), `guardou cópia: ${raw.slice(0, 40)}`);
  }

  // Dados bons com "security" torto: mantém os dados e só conserta a trava
  const { Store, storage } = loadLogic();
  const s = Store.load();
  s.profiles[0].name = 'Mantida';
  s.security = 'quebrado';
  storage['tarefinhas:v1'] = JSON.stringify(s);
  const again = Store.load();
  assert.equal(again.profiles[0].name, 'Mantida', 'não descarta dados bons');
  assert.equal(again.security.attempts, 0);
  assert.equal(again.security.lockoutUntil, 0);
}

// ---------- Estrela do dia (B5-01) ----------
{
  const { Util, Store, Tasks } = loadLogic();
  const s = Store.load();
  const t = Util.todayISO();
  const anna = () => Tasks.forProfile(s, 'filha5', t).filter((i) => i.status !== 'overdue');

  assert.equal(Tasks.updateStar(s, 'filha5', t), false, 'sem nada feito, sem estrela');
  for (const { task } of anna()) Tasks.toggle(s, task, t);
  assert.equal(Tasks.updateStar(s, 'filha5', t), true, 'tudo feito ganha a estrela');
  Tasks.toggle(s, anna()[0].task, t);
  assert.equal(Tasks.updateStar(s, 'filha5', t), false, 'desmarcar tira a estrela de hoje');

  const vazio = { ...s, tasks: [] };
  assert.equal(Tasks.isDayComplete(vazio, 'filha5', t), false, 'dia sem tarefas não vale estrela');

  // Semana de segunda a domingo, com a de hoje marcada
  const week = Tasks.weekStars(s, 'filha5', t);
  assert.equal(week.length, 7);
  assert.equal(week[0].weekday, 1, 'começa na segunda');
  assert.equal(week[6].weekday, 0, 'termina no domingo');
  assert.equal(week.filter((d) => d.today).length, 1);
  assert.ok(week.every((d) => (d.iso > t) === d.future));

  // Dias passados ficam como estavam, mesmo que as tarefas mudem depois
  s.stars.filha5[week[0].iso] = true;
  Tasks.updateStar(s, 'filha5', t);
  assert.equal(Tasks.weekStars(s, 'filha5', t)[0].earned, true, 'estrela passada não some');
}

// ---------- Isabela e migração (B5-03) ----------
{
  const { Store } = loadLogic();
  const s = Store.load();
  const isa = s.profiles.find((p) => p.id === 'filha3');
  assert.equal(isa.name, 'Isabela');
  assert.equal(isa.secret.type, 'none', 'sem senha própria');
  assert.equal(isa.lockedIn, true, 'não sai sozinha');
  assert.equal(isa.level, 2, 'nível da Laura: Anna não abre');
  eqJSON(s.profiles.map((p) => p.id), ['filha5', 'filha8', 'filha3', 'pais']);
}
{
  // Dados salvos por uma versão anterior (sem Isabela e sem estrelas)
  const { Store, storage } = loadLogic();
  const old = Store.load();
  old.profiles = old.profiles.filter((p) => p.id !== 'filha3');
  old.tasks = old.tasks.filter((t) => t.profileId !== 'filha3');
  delete old.stars;
  old.profiles[0].name = 'Aninha';
  storage['tarefinhas:v1'] = JSON.stringify(old);

  const migrated = Store.load();
  eqJSON(migrated.profiles.map((p) => p.id), ['filha5', 'filha8', 'filha3', 'pais'], 'Isabela entra antes do responsável');
  assert.equal(migrated.profiles[0].name, 'Aninha', 'migração não mexe no que já existia');
  eqJSON(migrated.stars, {}, 'estrelas passam a existir');
  assert.equal(migrated.tasks.some((t) => t.profileId === 'filha3'), false, 'não inventa tarefas na migração');
  assert.ok(JSON.parse(storage['tarefinhas:v1']).profiles.some((p) => p.id === 'filha3'), 'migração foi salva');
}

console.log('OK — regras');
