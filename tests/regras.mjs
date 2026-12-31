/* Regras sem navegador (rápido): tarefas fixas/avulsas/atrasadas, edição de perfis
   e persistência. Roda direto no Node. O catálogo de tarefas (data/tarefas.json)
   tem seus próprios testes em catalogo.mjs. */

import assert from 'node:assert/strict';
import { loadLogic, loadWithCatalog, eqJSON } from './lib/logic.mjs';

// ---------- Tarefas: fixa, avulsa, atrasada (RF07 a RF10) ----------
{
  const { Util, Store, Tasks } = loadLogic();
  const s = loadWithCatalog(Store);
  const t = Util.todayISO();
  const laura = Tasks.forProfile(s, 'filhaLaura', t);

  assert.equal(laura[0].status, 'overdue', 'atrasada aparece primeiro');
  assert.equal(Tasks.toggle(s, laura[0].task, t), false, 'criança não marca atrasada');

  const ler = laura.find((i) => i.task.title === 'Ler 15 minutos').task;
  Tasks.toggle(s, ler, t);
  assert.equal(Tasks.statusFor(s, ler, t), 'done', 'marcou');
  assert.equal(Tasks.statusFor(s, ler, Util.addDays(t, 1)), 'pending', 'fixa volta desmarcada amanhã');
  Tasks.toggle(s, ler, t);
  assert.equal(Tasks.statusFor(s, ler, t), 'pending', 'desmarcar se errou');

  const regar = Tasks.forProfile(s, 'filhaAnna', t).find((i) => i.task.type === 'once').task;
  assert.equal(Tasks.statusFor(s, regar, Util.addDays(t, -1)), null, 'avulsa não aparece antes do início');
  assert.equal(Tasks.statusFor(s, regar, Util.addDays(t, 4)), 'overdue', 'avulsa não feita vira atrasada');
  Tasks.toggle(s, regar, t);
  assert.equal(Tasks.statusFor(s, regar, Util.addDays(t, 4)), null, 'avulsa feita some depois do fim');

  Tasks.forceComplete(s, laura[0].task);
  assert.ok(!Tasks.forProfile(s, 'filhaLaura', t).some((i) => i.status === 'overdue'), 'responsável conclui atrasada');
}

// ---------- Resumo dos dias na área do responsável ----------
{
  const { Tasks } = loadLogic();
  assert.equal(Tasks.describe({ type: 'fixed', days: [5, 1, 2, 3, 4] }), 'Seg a Sex');
  assert.equal(Tasks.describe({ type: 'fixed', days: [0, 3, 1] }), 'Seg, Qua, Dom');
  assert.equal(Tasks.describe({ type: 'fixed', days: [6, 0] }), 'Fim de semana');
  assert.equal(Tasks.describe({ type: 'fixed', days: [0, 1, 2, 3, 4, 5, 6] }), 'Todos os dias');
}

// ---------- Perfis (B3-04) ----------
{
  const { Store } = loadLogic();
  const s = Store.load();
  const ok = { name: 'Aninha', avatar: '🦋', color: '#b8e6c1' };
  assert.equal(Store.validateProfile(s, 'filhaAnna', ok), null);
  assert.equal(Store.validateProfile(s, 'filhaAnna', { ...ok, name: '   ' }), 'Escreva o nome.');
  assert.equal(Store.validateProfile(s, 'filhaAnna', { ...ok, name: 'x'.repeat(21) }), 'O nome pode ter até 20 letras.');
  assert.equal(Store.validateProfile(s, 'filhaAnna', { ...ok, name: ' laura ' }), 'Já existe um perfil com esse nome.');
  assert.equal(Store.validateProfile(s, 'filhaAnna', { ...ok, name: 'Anna' }), null, 'pode manter o próprio nome');
  assert.equal(Store.validateProfile(s, 'filhaAnna', { ...ok, color: 'red' }), 'Escolha uma cor.');
  assert.equal(Store.validateProfile(s, 'filhaAnna', { ...ok, avatar: '' }), 'Escolha um avatar.');

  const p = Store.updateProfile(s, 'filhaAnna', { ...ok, name: '  Aninha  ' });
  assert.equal(p.name, 'Aninha');
  assert.equal(p.level, 1, 'nível não muda');
  assert.equal(p.lockedIn, false, 'B6-07: Anna sai sozinha');
  assert.equal(p.secret.value.join(''), '🐶🐱🐰', 'senha não muda');
}

// ---------- Persistência (RNF09) ----------
{
  const { Util, Store, Tasks, storage, logged } = loadLogic();
  const s = loadWithCatalog(Store);
  const task = s.tasks.find((t) => t.profileId === 'filhaAnna');
  Tasks.toggle(s, task, Util.todayISO());
  Store.save(s);
  assert.equal('tasks' in JSON.parse(storage['tarefinhas:v1']), false, 'tarefas não vão para o blob do localStorage');
  const again = Store.load(); // sem internet: usa a cópia guardada do catálogo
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
    '{"schema":1,"profiles":{},"completions":{}}',
    '{"schema":1,"profiles":[],"completions":{}}',
    '{"schema":1,"profiles":[{"id":"x","name":"X","level":1,"role":"child","secret":{"type":"pin","value":"1"}}],"completions":{}}',
    '{"schema":1,"profiles":[{"id":"p","name":"P","level":3,"role":"parent","secret":{"type":"pin","value":"1"}},{"id":"c","name":"C","level":1,"role":"child","secret":{"type":"figures","value":"🐶"}}],"completions":{}}',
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
  const s = loadWithCatalog(Store);
  const t = Util.todayISO();
  const anna = () => Tasks.forProfile(s, 'filhaAnna', t).filter((i) => i.status !== 'overdue');

  assert.equal(Tasks.updateStar(s, 'filhaAnna', t), false, 'sem nada feito, sem estrela');
  for (const { task } of anna()) Tasks.toggle(s, task, t);
  assert.equal(Tasks.updateStar(s, 'filhaAnna', t), true, 'tudo feito ganha a estrela');
  Tasks.toggle(s, anna()[0].task, t);
  assert.equal(Tasks.updateStar(s, 'filhaAnna', t), false, 'desmarcar tira a estrela de hoje');

  const vazio = { ...s, tasks: [] };
  assert.equal(Tasks.isDayComplete(vazio, 'filhaAnna', t), false, 'dia sem tarefas não vale estrela');

  // Semana de segunda a domingo, com a de hoje marcada
  const week = Tasks.weekStars(s, 'filhaAnna', t);
  assert.equal(week.length, 7);
  assert.equal(week[0].weekday, 1, 'começa na segunda');
  assert.equal(week[6].weekday, 0, 'termina no domingo');
  assert.equal(week.filter((d) => d.today).length, 1);
  assert.ok(week.every((d) => (d.iso > t) === d.future));

  // Dias passados ficam como estavam, mesmo que as tarefas mudem depois
  s.stars.filhaAnna[week[0].iso] = true;
  Tasks.updateStar(s, 'filhaAnna', t);
  assert.equal(Tasks.weekStars(s, 'filhaAnna', t)[0].earned, true, 'estrela passada não some');
}

// ---------- Isabela e migração (B5-03) ----------
{
  const { Store } = loadLogic();
  const s = Store.load();
  const isa = s.profiles.find((p) => p.id === 'filhaIsabela');
  assert.equal(isa.name, 'Isabela');
  assert.equal(isa.secret.type, 'none', 'sem senha própria');
  assert.equal(isa.lockedIn, false, 'B6-07: Isabela sai sozinha');
  assert.equal(isa.level, 2, 'nível da Laura: Anna não abre');
  eqJSON(s.profiles.map((p) => p.id), ['filhaAnna', 'filhaLaura', 'filhaIsabela', 'pais']);
}
{
  // Dados salvos por uma versão anterior (sem Isabela e sem estrelas)
  const { Store, storage } = loadLogic();
  const old = JSON.parse(JSON.stringify(Store.load()));
  delete old.catalog;
  old.profiles = old.profiles.filter((p) => p.id !== 'filhaIsabela');
  delete old.stars;
  old.profiles[0].name = 'Aninha';
  old.profiles[0].lockedIn = true; // como era salvo antes do B6-07
  old.profiles[0].secret = { type: 'figures', value: ['🐷', '🐢', '🦄'] }; // senha trocada no aparelho
  storage['tarefinhas:v1'] = JSON.stringify(old);

  const migrated = Store.load();
  eqJSON(migrated.profiles.map((p) => p.id), ['filhaAnna', 'filhaLaura', 'filhaIsabela', 'pais'], 'Isabela entra antes do responsável');
  assert.equal(migrated.profiles[0].name, 'Aninha', 'migração não mexe no que já existia');
  assert.equal(migrated.profiles[0].lockedIn, false, 'B6-07: regra nova do código chega a quem já tinha o app');
  assert.equal(migrated.profiles[0].secret.value.join(''), '🐷🐢🦄', 'senha trocada no aparelho fica');
  assert.equal(migrated.profiles.find((p) => p.id === 'filhaIsabela').lockedIn, false);
  eqJSON(migrated.stars, {}, 'estrelas passam a existir');
  assert.ok(JSON.parse(storage['tarefinhas:v1']).profiles.some((p) => p.id === 'filhaIsabela'), 'migração foi salva');
}

console.log('OK — regras');
