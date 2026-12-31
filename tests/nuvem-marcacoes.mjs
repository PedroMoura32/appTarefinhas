/* B7-03: marcações e estrelas sincronizadas pelo Firestore.
   O "outro aparelho" é simulado gravando direto no Firestore de mentira
   (window.__fakeFirestore), como faria o celular da mamãe ou o tablet. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic, loadWithCatalog, eqJSON } from './lib/logic.mjs';
import { catalogoTeste, isoOffset } from './lib/catalogo.mjs';

const today = isoOffset(0);

// ---------- Regras (Node) ----------
{
  const { Store } = loadLogic();
  const s = loadWithCatalog(Store, catalogoTeste());
  const from = Store.marksFrom(today);
  assert.equal(from, isoOffset(-13), 'janela de 14 dias');

  s.completions = {
    [`filhaAnna-dentes@${today}`]: 1, [`filhaAnna-dentes@${isoOffset(-30)}`]: 2, // a antiga fica fora da janela
    'filhaAnna-plantinha': 3, [`tarefa-que-saiu@${today}`]: 4,
  };
  s.stars = { filhaAnna: { [today]: true, [isoOffset(-30)]: true } };
  const up = Store.localMarksForCloud(s, from);
  eqJSON(up, {
    days: { [`filhaAnna_${today}`]: { perfil: 'filhaAnna', dia: today, marcadas: { 'filhaAnna-dentes': 1 }, estrela: true } },
    once: { filhaAnna: { perfil: 'filhaAnna', feitas: { 'filhaAnna-plantinha': 3 } } },
  }, 'primeiro envio: só a janela, com perfil, e sem tarefas desconhecidas');

  // A nuvem manda: dentro da janela vale o que está lá; fora dela, o local fica
  const changed = Store.applyCloudMarks(s,
    [{ perfil: 'filhaLaura', dia: today, marcadas: { 'filhaLaura-dentes': 9 }, estrela: true }],
    [{ perfil: 'filhaLaura', feitas: { 'filhaLaura-livro-biblioteca': 8 } }], from);
  assert.equal(changed, true);
  eqJSON(Object.keys(s.completions).sort(), [`filhaAnna-dentes@${isoOffset(-30)}`, 'filhaLaura-livro-biblioteca', `filhaLaura-dentes@${today}`].sort());
  eqJSON(s.stars, { filhaAnna: { [isoOffset(-30)]: true }, filhaLaura: { [today]: true } });
  assert.equal(Store.applyCloudMarks(s,
    [{ perfil: 'filhaLaura', dia: today, marcadas: { 'filhaLaura-dentes': 9 }, estrela: true }],
    [{ perfil: 'filhaLaura', feitas: { 'filhaLaura-livro-biblioteca': 8 } }], from), false, 'mesma coisa de novo: nada muda');
  assert.equal(Store.applyCloudMarks(s, null, null, from), false, 'nada chegou ainda: não mexe');
}

// ---------- App ----------
const status = (b, id) => b.ev(`(() => { const t = document.querySelector('#view-tasks [data-task-id="${id}"] .task'); return t ? t.className.replace('task ', '') : null; })()`);
const dump = (b) => b.ev('window.__fakeFirestore.dump()');
const dayDoc = async (b, perfil) => ((await dump(b)).dias || {})[`${perfil}_${today}`];
const otherDevice = (b, col, id, data) => b.ev(`window.__fakeFirestore.setDoc(${JSON.stringify(col)}, ${JSON.stringify(id)}, ${JSON.stringify(data)})`);

await withBrowser(async (b) => {
  await b.goto();
  await b.sleep(400);
  await b.card('Laura');
  await b.figs(SENHAS.laura);

  // Marcar aqui -> vai para a nuvem
  await b.click('[data-task-id="filhaLaura-dentes"] .task-check');
  await b.sleep(200);
  let doc = await dayDoc(b, 'filhaLaura');
  assert.ok(doc && doc.marcadas['filhaLaura-dentes'], 'marcação gravada em dias/filhaLaura_hoje');
  assert.equal(doc.perfil, 'filhaLaura');
  assert.equal(doc.dia, today);
  assert.equal(doc.estrela, false);

  // Outro aparelho marca a leitura -> aparece aqui sem reabrir
  await otherDevice(b, 'dias', `filhaLaura_${today}`, { ...doc, marcadas: { ...doc.marcadas, 'filhaLaura-leitura': Date.now() } });
  await b.sleep(250);
  assert.equal(await status(b, 'filhaLaura-leitura'), 'done', 'marcação de outro aparelho aparece na hora');
  assert.equal(await status(b, 'filhaLaura-dentes'), 'done');

  // Outro aparelho desmarca os dentes
  doc = await dayDoc(b, 'filhaLaura');
  const { 'filhaLaura-dentes': _gone, ...rest } = doc.marcadas;
  await otherDevice(b, 'dias', `filhaLaura_${today}`, { ...doc, marcadas: rest });
  await b.sleep(250);
  assert.equal(await status(b, 'filhaLaura-dentes'), 'pending', 'desmarcação de outro aparelho aparece');

  // Desmarcar aqui apaga só aquele campo na nuvem
  await b.click('[data-task-id="filhaLaura-leitura"] .task-check');
  await b.sleep(200);
  doc = await dayDoc(b, 'filhaLaura');
  assert.ok(!('filhaLaura-leitura' in doc.marcadas), 'desmarcar apaga o campo na nuvem');

  // Atrasada: a criança não marca, e nada vai para a nuvem
  await b.click('[data-task-id="filhaLaura-livro-biblioteca"] .task-check');
  await b.sleep(200);
  assert.equal(await status(b, 'filhaLaura-livro-biblioteca'), 'overdue', 'atrasada continua atrasada');
  assert.equal(((await dump(b)).avulsas || {}).filhaLaura, undefined, 'nada de avulsa gravada pela criança');

  // Fazer tudo de hoje -> estrela na nuvem
  for (let i = 0; i < 20 && await b.ev(`document.querySelectorAll('#view-tasks .task.pending').length`); i++) {
    await b.click('#view-tasks .task.pending .task-check');
    await b.sleep(120);
  }
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.pending').length`), 0, 'todas marcadas (e nenhuma marcação some sozinha)');
  await b.sleep(200);
  assert.equal((await dayDoc(b, 'filhaLaura')).estrela, true, 'estrela do dia gravada na nuvem');
  await b.exit();

  // Responsável vê o que cada uma fez hoje
  await b.parentLogin();
  const laura = await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaLaura"] .today-count').textContent`);
  assert.match(laura, /^✅ (\d+) de \1 feitas hoje$/, 'Laura: tudo feito hoje');
  assert.match(await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaLaura"] .week-count').textContent`), /^⭐ [1-9] nesta semana$/);
  assert.match(await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaAnna"] .today-count').textContent`), /^✅ 0 de \d+ feitas hoje$/);

  // Anna marca no tablet (outro aparelho) -> o responsável vê na hora, no próprio celular
  await otherDevice(b, 'dias', `filhaAnna_${today}`, { perfil: 'filhaAnna', dia: today, marcadas: { 'filhaAnna-dentes': Date.now(), 'filhaAnna-cama': Date.now() }, estrela: false });
  await b.sleep(250);
  assert.match(await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaAnna"] .today-count').textContent`), /^✅ 2 de \d+ feitas hoje$/);
  await b.clickText('#manage-tasks .chip', 'Anna');
  await b.sleep(100);
  assert.match(await b.ev(`document.querySelector('#manage-tasks [data-task-id="filhaAnna-dentes"]').textContent`), /Feita hoje/);

  // Só o responsável conclui a atrasada, e isso também sincroniza
  await b.clickText('#view-parent .btn.primary', 'Concluir');
  await b.sleep(200);
  const avulsas = (await dump(b)).avulsas || {};
  assert.ok(avulsas.filhaLaura && avulsas.filhaLaura.feitas['filhaLaura-livro-biblioteca'], 'concluída pelo responsável vai para a nuvem');

  // Reabrir: tudo vem da nuvem, igual
  await b.reload();
  await b.sleep(400);
  await b.card('Laura');
  await b.figs(SENHAS.laura);
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.pending, #view-tasks .task.overdue').length`), 0, 'depois de reabrir continua tudo feito');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { firestore: true });

// ---------- Primeiro envio: o que o aparelho marcou antes da sincronização não se perde ----------
await withBrowser(async (b) => {
  await b.goto();
  await b.ev(`localStorage.setItem('fake-firebase:signedOut', '1')`);
  await b.reload();
  // sem login a nuvem não liga; o app está no login, então a marcação entra direto no estado salvo
  await b.ev(`(() => { const s = JSON.parse(localStorage.getItem('tarefinhas:v1')); s.completions['filhaAnna-dentes@${today}'] = Date.now(); localStorage.setItem('tarefinhas:v1', JSON.stringify(s)); })()`);
  // aparelho que vinha da v23: nunca mandou as marcações dele
  await b.ev(`localStorage.removeItem('tarefinhas:v1:marcas-enviadas')`);
  await b.ev(`localStorage.removeItem('fake-firebase:signedOut')`);
  await b.reload();
  await b.sleep(500);
  const doc = await dayDoc(b, 'filhaAnna');
  assert.ok(doc && doc.marcadas['filhaAnna-dentes'], 'marcação antiga deste aparelho foi enviada');
  assert.ok(await b.ev(`localStorage.getItem('tarefinhas:v1:marcas-enviadas')`), 'envio feito uma vez só');
  assert.ok(await b.ev(`Boolean(JSON.parse(localStorage.getItem('tarefinhas:v1')).completions['filhaAnna-dentes@${today}'])`), 'e continua marcada aqui');
  assert.deepEqual(b.consoleErrors, []);
}, { firestore: true });

console.log('OK — nuvem-marcacoes');
