/* B6-04: reorganizar as tarefas segurando o puxador ⠿ e arrastando.
   Parte 1 (Node): regras da ordem — salva por filha no aparelho, tarefas que não
   aparecem hoje ficam no lugar, tarefa nova do arquivo entra no fim, tarefa que saiu
   do arquivo some da ordem.
   Parte 2 (Chrome): arrasto de verdade com o mouse, na lista (Laura) e na grade de
   ícones (Anna); tocar sem segurar continua marcando; atrasada fica fixa. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic, loadWithCatalog, eqJSON } from './lib/logic.mjs';
import { catalogoTeste, catalogoTexto } from './lib/catalogo.mjs';

// ---------- Regras ----------
{
  const { Util, Store, Tasks, storage } = loadLogic();
  const t = Util.todayISO();
  const s = loadWithCatalog(Store);
  const visible = () => Tasks.forProfile(s, 'filhaAnna', t).filter((i) => i.status !== 'overdue').map((i) => i.task.id);

  const original = visible();
  eqJSON(original, catalogoTeste().tarefas.filhaAnna.map((x) => x.id), 'sem ordem salva: ordem do arquivo');

  const novaOrdem = [original[2], original[0], original[1], ...original.slice(3)];
  assert.equal(Tasks.reorder(s, 'filhaAnna', novaOrdem), true);
  eqJSON(visible(), novaOrdem, 'lista segue a ordem nova');
  assert.equal(Tasks.reorder(s, 'filhaAnna', ['nao-existe']), false, 'recusa id desconhecido');
  assert.equal(Tasks.reorder(s, 'filhaAnna', [original[0], original[0]]), false, 'recusa id repetido');
  eqJSON(visible(), novaOrdem, 'recusa não muda nada');

  Store.save(s);
  eqJSON(JSON.parse(storage['tarefinhas:v1']).order.filhaAnna, novaOrdem, 'ordem salva no aparelho');
  const again = Store.load(); // sem internet: catálogo guardado + ordem salva
  eqJSON(Tasks.forProfile(again, 'filhaAnna', t).map((i) => i.task.id), novaOrdem, 'ordem sobrevive a reabrir');
  eqJSON(Tasks.forProfile(again, 'filhaLaura', t).filter((i) => i.status !== 'overdue').map((i) => i.task.id),
    Tasks.forProfile(s, 'filhaLaura', t).filter((i) => i.status !== 'overdue').map((i) => i.task.id), 'cada filha tem a sua ordem');

  // Atrasada continua no topo, qualquer que seja a ordem
  const laura = Tasks.forProfile(s, 'filhaLaura', t);
  const lauraIds = laura.filter((i) => i.status !== 'overdue').map((i) => i.task.id).reverse();
  Tasks.reorder(s, 'filhaLaura', lauraIds);
  assert.equal(Tasks.forProfile(s, 'filhaLaura', t)[0].status, 'overdue', 'atrasada fica no topo');

  // Tarefa nova no arquivo entra no fim; a que saiu do arquivo some da ordem
  const novo = catalogoTeste();
  novo.tarefas.filhaAnna = novo.tarefas.filhaAnna.filter((x) => x.id !== original[1]);
  novo.tarefas.filhaAnna.unshift({ id: 'filhaAnna-nova', titulo: 'Nova no começo do arquivo' });
  Store.useCatalog(s, catalogoTexto(novo));
  const depois = visible();
  assert.equal(depois[depois.length - 1], 'filhaAnna-nova', 'tarefa nova entra no fim');
  eqJSON(depois.slice(0, -1), novaOrdem.filter((id) => id !== original[1]), 'o resto mantém a ordem da criança');
  assert.equal(s.order.filhaAnna.includes(original[1]), false, 'tarefa que saiu do arquivo some da ordem salva');
}
{
  // Tarefas que não aparecem hoje ficam no lugar delas
  const { Store, Tasks } = loadLogic();
  const s = loadWithCatalog(Store, {
    tarefas: {
      filhaLaura: [
        { id: 'filhaLaura-a', titulo: 'A' },
        { id: 'filhaLaura-escondida', titulo: 'Não aparece hoje', inicio: '2099-01-01' },
        { id: 'filhaLaura-b', titulo: 'B' },
        { id: 'filhaLaura-c', titulo: 'C' },
      ],
    },
  });
  Tasks.reorder(s, 'filhaLaura', ['filhaLaura-c', 'filhaLaura-a', 'filhaLaura-b']);
  eqJSON(Tasks.orderFor(s, 'filhaLaura'), ['filhaLaura-c', 'filhaLaura-escondida', 'filhaLaura-a', 'filhaLaura-b'],
    'a escondida mantém a posição; só as visíveis trocam entre si');
}
{
  // Dados de versões anteriores (sem "order") continuam abrindo
  const { Store, storage } = loadLogic();
  const s = JSON.parse(JSON.stringify(Store.load()));
  delete s.order; delete s.tasks; delete s.catalog;
  storage['tarefinhas:v1'] = JSON.stringify(s);
  const again = Store.load();
  eqJSON(again.order, {}, 'order passa a existir');
}

// ---------- No navegador ----------
const ids = (b) => b.ev(`[...document.querySelectorAll('#view-tasks li.task-item')].map(li => li.dataset.taskId)`);
const center = (b, sel) => b.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const mouse = (b, type, p) => b.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });

/** Segura o puxador da tarefa `fromId` e solta em cima da tarefa `toId`. */
async function dragTo(b, fromId, toId) {
  const start = await center(b, `#view-tasks li[data-task-id="${fromId}"] .drag-handle`);
  const end = await center(b, `#view-tasks li[data-task-id="${toId}"] .task`);
  await mouse(b, 'mousePressed', start);
  await b.sleep(300); // segurando: levanta
  assert.equal(await b.ev(`!!document.querySelector('#view-tasks li.dragging')`), true, 'segurar levanta a tarefa');
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await b.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved', x: start.x + ((end.x - start.x) * i) / steps, y: start.y + ((end.y - start.y) * i) / steps, button: 'left', buttons: 1,
    });
    await b.sleep(40);
  }
  await b.sleep(80);
  await mouse(b, 'mouseReleased', end);
  await b.sleep(250);
}

await withBrowser(async (b) => {
  await b.goto();
  await b.setViewport(390, 1700); // a lista inteira cabe na tela: o mouse do teste só alcança o que está à vista

  // Laura (lista com texto): a atrasada não tem puxador e fica no topo
  await b.card('Laura'); await b.figs(SENHAS.laura);
  const antes = await ids(b);
  assert.equal(antes[0], 'filhaLaura-livro-biblioteca');
  assert.equal(await b.ev(`!!document.querySelector('#view-tasks li[data-task-id="filhaLaura-livro-biblioteca"] .drag-handle')`), false, 'atrasada não arrasta');
  const movable = antes.slice(1);
  await dragTo(b, movable[movable.length - 1], movable[0]);
  const depois = await ids(b);
  eqJSON(depois, [antes[0], movable[movable.length - 1], ...movable.slice(0, -1)], 'última foi para o primeiro lugar');
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.done').length`), 0, 'arrastar não marca nada');
  assert.equal(await b.ev(`!!document.querySelector('#view-tasks li.dragging')`), false, 'soltou');

  // Tocar no puxador sem arrastar não muda nada; tocar na tarefa continua marcando
  const p = await center(b, `#view-tasks li[data-task-id="${depois[1]}"] .drag-handle`);
  await mouse(b, 'mousePressed', p); await mouse(b, 'mouseReleased', p); await b.sleep(250);
  eqJSON(await ids(b), depois, 'toque rápido no puxador não reorganiza');
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.done').length`), 0, 'nem marca');
  await b.ev(`document.querySelector('#view-tasks li[data-task-id="${depois[1]}"] .task-check').click()`); await b.sleep(150);
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.done').length`), 1, 'tocar na bolinha marca');

  // Fica salvo: sair, recarregar e voltar
  await b.exit();
  await b.reload();
  await b.card('Laura'); await b.figs(SENHAS.laura);
  eqJSON(await ids(b), depois, 'ordem continua depois de recarregar');
  eqJSON((await b.stored()).order.filhaLaura.slice(0, 2), [movable[movable.length - 1], movable[0]]);
  await b.exit();

  // Anna (grade de ícones): arrastar a primeira para cima da terceira
  await b.card('Anna'); await b.figs(SENHAS.anna);
  const grade = await ids(b);
  await dragTo(b, grade[0], grade[2]);
  eqJSON(await ids(b), [grade[1], grade[2], grade[0], ...grade.slice(3)], 'na grade também troca de lugar');
  assert.ok(await b.cleanText());
  await b.shot('ordem-anna');
  await b.exit(); await b.figs(SENHAS.laura);

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — ordem');
