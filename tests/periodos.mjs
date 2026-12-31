/* Blocos Manhã / Tarde / Noite (B3-06). O período vem SÓ do campo "periodo" da
   tarefa; tarefa sem ele (ou com valor errado) vai para "A qualquer hora",
   nunca some. Atrasadas ficam num bloco próprio no topo. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic, loadWithCatalog, eqJSON } from './lib/logic.mjs';
import { isoOffset } from './lib/catalogo.mjs';

// Catálogo com períodos fora de ordem no arquivo, para provar que a tela ordena pelos blocos.
// Títulos "enganosos" provam que nada é adivinhado pelo texto.
const catalogo = () => ({
  tarefas: {
    filhaAnna: [
      { id: 'filhaAnna-jantar', icone: '🍽️', titulo: 'Arrumar a mesa do jantar', periodo: 'noite' },
      { id: 'filhaAnna-dentes', icone: '🪥', titulo: 'Escovar os dentes de manhã', periodo: 'manha' },
      { id: 'filhaAnna-cama', icone: '🛏️', titulo: 'Arrumar a cama', periodo: 'manha' },
      { id: 'filhaAnna-livre', icone: '🧸', titulo: 'Guardar os brinquedos à noite' },
      { id: 'filhaAnna-errado', icone: '🌱', titulo: 'Regar a plantinha', periodo: 'madrugada' },
    ],
    filhaLaura: [
      { id: 'filhaLaura-leitura', icone: '📖', titulo: 'Ler 15 minutos', periodo: 'noite' },
      { id: 'filhaLaura-dentes', icone: '🪥', titulo: 'Escovar os dentes', periodo: 'manha' },
      { id: 'filhaLaura-licao', icone: '📚', titulo: 'Fazer a lição de casa', periodo: 'tarde' },
      { id: 'filhaLaura-mochila', icone: '🎒', titulo: 'Arrumar a mochila', periodo: 'noite' },
      { id: 'filhaLaura-banho', icone: '🛁', titulo: 'Tomar banho', periodo: 'noite' },
      { id: 'filhaLaura-livro', icone: '📕', titulo: 'Devolver o livro', inicio: isoOffset(-5), fim: isoOffset(-1), periodo: 'manha' },
    ],
  },
});

// ---------- Leitura do campo (store.js) ----------
{
  const { Store } = loadLogic();
  const r = Store.parseCatalog(JSON.stringify({ tarefas: { filhaAnna: [
    { id: 'filhaAnna-a', titulo: 'A', periodo: 'manha' },
    { id: 'filhaAnna-b', titulo: 'B', periodo: 'tarde' },
    { id: 'filhaAnna-c', titulo: 'C', periodo: 'noite' },
    { id: 'filhaAnna-d', titulo: 'D' },
    { id: 'filhaAnna-e', titulo: 'E', periodo: '' },
    { id: 'filhaAnna-f', titulo: 'F', periodo: null },
    { id: 'filhaAnna-g', titulo: 'G', periodo: ' Noite ' },
    { id: 'filhaAnna-h', titulo: 'H', periodo: 'madrugada' },
    { id: 'filhaAnna-i', titulo: 'I', periodo: 3 },
    { id: 'filhaAnna-j', titulo: 'J', inicio: '2027-01-05', periodo: 'tarde' },
  ] } }));
  eqJSON(r.tasks.map((t) => [t.id, t.period ?? null]), [
    ['filhaAnna-a', 'manha'], ['filhaAnna-b', 'tarde'], ['filhaAnna-c', 'noite'],
    ['filhaAnna-d', null], ['filhaAnna-e', null], ['filhaAnna-f', null],
    ['filhaAnna-g', 'noite'], ['filhaAnna-h', null], ['filhaAnna-i', null], ['filhaAnna-j', 'tarde'],
  ], 'períodos lidos; valor inválido não some com a tarefa');
  assert.equal(r.problems.length, 2, 'só os dois valores inválidos viram aviso (vazio e sem campo não)');
  assert.match(r.problems[0], /"filhaAnna-h": "periodo" deve ser "manha", "tarde" ou "noite".*madrugada.*A qualquer hora/);
  assert.match(r.problems[1], /"filhaAnna-i"/);
  assert.equal(r.tasks.find((t) => t.id === 'filhaAnna-j').type, 'once', 'período vale também para avulsa');
  // Um arquivo só com períodos inválidos continua valendo (as tarefas não somem)
  const so = Store.parseCatalog(JSON.stringify({ tarefas: { filhaAnna: [{ id: 'filhaAnna-x', titulo: 'X', periodo: 'x' }] } }));
  assert.equal(so.error, undefined);
  assert.equal(so.tasks.length, 1);
}

// ---------- Montagem dos blocos (tasks.js) ----------
{
  const { Util, Store, Tasks } = loadLogic();
  const t = Util.todayISO();
  eqJSON(Tasks.BLOCKS.map((b) => b.id), ['manha', 'tarde', 'noite', 'qualquer']);

  // Sem nenhum período: lista corrida, como antes
  const flat = loadWithCatalog(Store); // catálogo padrão dos testes, sem "periodo"
  const g0 = Tasks.blocksFor(flat, 'filhaLaura', t);
  assert.equal(g0.blocks, null, 'sem períodos não monta blocos');
  eqJSON(g0.items.map((i) => i.task.id), Tasks.forProfile(flat, 'filhaLaura', t).map((i) => i.task.id), 'mesma lista de antes');

  const s = loadWithCatalog(Store, catalogo());
  const anna = Tasks.blocksFor(s, 'filhaAnna', t);
  eqJSON(anna.blocks.map((b) => [b.id, b.items.map((i) => i.task.id)]), [
    ['manha', ['filhaAnna-dentes', 'filhaAnna-cama']],
    ['tarde', []],
    ['noite', ['filhaAnna-jantar']],
    ['qualquer', ['filhaAnna-livre', 'filhaAnna-errado']],
  ], 'ordem Manhã → Tarde → Noite → A qualquer hora; Tarde vazia aparece; nada adivinhado pelo título');
  eqJSON(anna.overdue, []);

  const laura = Tasks.blocksFor(s, 'filhaLaura', t);
  eqJSON(laura.overdue.map((i) => i.task.id), ['filhaLaura-livro'], 'atrasada sai do bloco dela (Manhã) para o bloco do topo');
  eqJSON(laura.blocks.map((b) => b.id), ['manha', 'tarde', 'noite'], 'sem "A qualquer hora" quando não tem tarefa sem período');
  eqJSON(laura.blocks[2].items.map((i) => i.task.id), ['filhaLaura-leitura', 'filhaLaura-mochila', 'filhaLaura-banho'], 'dentro do bloco: ordem do arquivo');

  // Ordem montada arrastando continua valendo dentro do bloco
  Tasks.reorder(s, 'filhaLaura', ['filhaLaura-banho', 'filhaLaura-leitura', 'filhaLaura-mochila']);
  eqJSON(Tasks.blocksFor(s, 'filhaLaura', t).blocks[2].items.map((i) => i.task.id),
    ['filhaLaura-banho', 'filhaLaura-leitura', 'filhaLaura-mochila'], 'ordem da criança dentro do bloco');
  eqJSON(Tasks.blocksFor(s, 'filhaLaura', t).blocks[0].items.map((i) => i.task.id), ['filhaLaura-dentes'], 'outros blocos intactos');

  // Estrela do dia: continua valendo para o dia inteiro, não por bloco
  for (const b of Tasks.blocksFor(s, 'filhaAnna', t).blocks) for (const i of b.items) Tasks.toggle(s, i.task, t);
  assert.equal(Tasks.isDayComplete(s, 'filhaAnna', t), true);
}

// ---------- Na tela ----------
const blocks = (b) => b.ev(`[...document.querySelectorAll('#view-tasks .task-block')].map(s => ({
  id: s.dataset.block, icon: s.querySelector('.block-icon').textContent, label: s.querySelector('.block-label').textContent,
  ids: [...s.querySelectorAll('li.task-item')].map(li => li.dataset.taskId),
  empty: s.querySelector('.block-empty')?.textContent || null, done: s.classList.contains('all-done') }))`);
const center = (b, sel) => b.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const mouse = (b, type, p) => b.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
async function dragTo(b, fromId, toId) {
  const start = await center(b, `#view-tasks li[data-task-id="${fromId}"] .drag-handle`);
  const end = await center(b, `#view-tasks li[data-task-id="${toId}"] .task`);
  await mouse(b, 'mousePressed', start);
  await b.sleep(300);
  for (let i = 1; i <= 8; i++) {
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: start.x + ((end.x - start.x) * i) / 8, y: start.y + ((end.y - start.y) * i) / 8, button: 'left', buttons: 1 });
    await b.sleep(40);
  }
  await b.sleep(80);
  await mouse(b, 'mouseReleased', end);
  await b.sleep(250);
}

await withBrowser(async (b) => {
  await b.goto();
  await b.setViewport(390, 2000); // cabe tudo: o mouse do teste só alcança o que está à vista

  // Laura: atrasada em bloco vermelho no topo, depois Manhã → Tarde → Noite
  await b.card('Laura'); await b.figs(SENHAS.laura);
  let bl = await blocks(b);
  eqJSON(bl.map((x) => [x.id, x.icon, x.label]), [
    ['atrasadas', '⚠️', 'Ficou para trás'], ['manha', '☀️', 'Manhã'], ['tarde', '🌤️', 'Tarde'], ['noite', '🌙', 'Noite'],
  ], 'cabeçalhos com ícone, na ordem fixa');
  eqJSON(bl[0].ids, ['filhaLaura-livro']);
  eqJSON(bl[1].ids, ['filhaLaura-dentes'], 'a atrasada não aparece de novo no bloco da manhã');
  assert.equal(await b.ev(`getComputedStyle(document.querySelector('.block-atrasadas')).getPropertyValue('--block').trim()`), '#ff5a6a', 'bloco das atrasadas em vermelho (--overdue)');
  assert.match(await b.ev(`getComputedStyle(document.querySelector('.block-atrasadas .block-head')).backgroundImage`), /gradient/, 'cabeçalho em pílula com gradiente');
  assert.equal(await b.ev(`!!document.querySelector('.block-atrasadas li[data-task-id="filhaLaura-livro"] .task.overdue')`), true, 'mantém o visual de atrasada');
  const colors = await b.ev(`['manha','tarde','noite'].map(id => getComputedStyle(document.querySelector('.block-' + id)).backgroundColor)`);
  assert.equal(new Set(colors).size, 3, 'cada período com sua cor');
  await b.shot('periodos-laura');

  // Arrastar só troca dentro do bloco: soltar a da Noite em cima da Manhã não muda de bloco
  await dragTo(b, 'filhaLaura-banho', 'filhaLaura-leitura');
  bl = await blocks(b);
  eqJSON(bl[3].ids, ['filhaLaura-banho', 'filhaLaura-leitura', 'filhaLaura-mochila'], 'reordenou dentro da Noite');
  await dragTo(b, 'filhaLaura-mochila', 'filhaLaura-dentes');
  bl = await blocks(b);
  eqJSON(bl[1].ids, ['filhaLaura-dentes'], 'Manhã não recebeu tarefa da Noite');
  eqJSON(bl[3].ids, ['filhaLaura-mochila', 'filhaLaura-banho', 'filhaLaura-leitura'], 'a mochila parou no topo da Noite, sem sair do bloco');

  // Marcar continua igual (só a bolinha); bloco todo feito ganha ✅; confete e estrela do dia
  await b.click('li[data-task-id="filhaLaura-dentes"] .task-check'); await b.sleep(150);
  bl = await blocks(b);
  assert.equal(bl[1].done, true, 'Manhã toda feita ganha ✅');
  assert.equal(await b.ev(`!!document.querySelector('.block-manha .block-done')`), true);
  for (const id of ['filhaLaura-licao', 'filhaLaura-banho', 'filhaLaura-leitura', 'filhaLaura-mochila']) {
    await b.click(`li[data-task-id="${id}"] .task-check`); await b.sleep(120);
  }
  assert.equal(await b.ev(`document.querySelector('#week-stars .star-day.today').classList.contains('earned')`), true, 'estrela do dia com a atrasada pendente (como antes)');
  assert.equal(await b.toast(), 'Você ganhou a estrela de hoje! ⭐');
  await b.exit();

  // Anna (grade de ícones): Tarde vazia aparece com aviso; "A qualquer hora" no fim
  await b.card('Anna'); await b.figs(SENHAS.anna);
  bl = await blocks(b);
  eqJSON(bl.map((x) => x.id), ['manha', 'tarde', 'noite', 'qualquer']);
  assert.equal(bl[1].empty, 'Nada por aqui hoje 🎈', 'bloco vazio mostra aviso');
  eqJSON(bl[3].ids, ['filhaAnna-livre', 'filhaAnna-errado'], 'sem período e período errado: A qualquer hora');
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task-block .task-list.icons').length`), 3, 'grade de ícones dentro dos blocos');
  await b.shot('periodos-anna');
  await b.exit();

  // Área do responsável: período de cada tarefa e aviso do valor errado
  await b.parentLogin();
  assert.match(await b.ev(`document.querySelector('#manage-tasks [data-task-id="filhaAnna-dentes"]').textContent`), /☀️ Manhã/);
  assert.match(await b.ev(`document.querySelector('#manage-tasks [data-task-id="filhaAnna-livre"]').textContent`), /Sem período/);
  assert.match(await b.ev(`document.getElementById('catalog-problems').textContent`), /filhaAnna-errado.*madrugada/);
  await b.exit();

  // Sem nenhum período no arquivo: lista corrida, exatamente como antes
  await b.setCatalog(undefined);
  await b.reload();
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task-block').length`), 0, 'sem blocos');
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks > .task-list > li').length > 0`), true, 'lista corrida');
  await b.exit();

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { catalogo: catalogo() });

console.log('OK — periodos');
