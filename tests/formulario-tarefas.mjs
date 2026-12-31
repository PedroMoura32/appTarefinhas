/* B7-04: formulário de tarefas de volta na área do responsável, gravando no Firestore.
   Regras no Node e o app com o Firestore de mentira ({ firestore: true }). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic, eqJSON } from './lib/logic.mjs';
import { isoOffset } from './lib/catalogo.mjs';

// ---------- Regras (Node) ----------
{
  const { Store } = loadLogic();
  const base = { profileId: 'filhaLaura', type: 'fixed', title: 'Ler', icon: '📖', period: '', days: [1, 2] };
  assert.equal(Store.validateTaskDraft(base), null);
  assert.equal(Store.validateTaskDraft({ ...base, title: '   ' }), 'Dê um nome para a tarefa.');
  assert.match(Store.validateTaskDraft({ ...base, title: 'x'.repeat(61) }), /até 60/);
  assert.equal(Store.validateTaskDraft({ ...base, days: [] }), 'Escolha pelo menos um dia da semana.');
  assert.equal(Store.validateTaskDraft({ ...base, type: 'once', start: '2027-01-05', end: '2027-01-04' }), 'O fim não pode ser antes do início.');
  assert.equal(Store.validateTaskDraft({ ...base, type: 'once', start: '', end: '' }), 'Escolha as datas de início e de fim.');

  assert.equal(Store.newTaskId('filhaLaura', 'Lição de Matemática!', []), 'filhaLaura-licao-de-matematica', 'sem acento nem símbolo');
  assert.equal(Store.newTaskId('filhaLaura', 'Ler', ['filhaLaura-ler', 'filhaLaura-ler-2']), 'filhaLaura-ler-3', 'não repete id');
  assert.equal(Store.newTaskId('filhaAnna', '🎹🎹', []), 'filhaAnna-tarefa', 'nome só com emoji');

  const fixed = Store.taskDocFromDraft({ ...base, days: [0, 1, 2, 3, 4, 5, 6], period: 'noite' }, [], 123);
  eqJSON(fixed, { id: 'filhaLaura-ler', data: { perfil: 'filhaLaura', tipo: 'fixa', icone: '📖', titulo: 'Ler', periodo: 'noite', ordem: 123, dias: 'todos' }, remove: ['inicio', 'fim'] });
  eqJSON(Store.taskDocFromDraft({ ...base, days: [5, 1, 3] }, []).data.dias, ['seg', 'qua', 'sex'], 'dias soltos viram lista, em ordem');
  eqJSON(Store.taskDocFromDraft({ ...base, days: [1, 2, 3, 4, 5] }, []).data.dias, 'seg-sex');
  eqJSON(Store.taskDocFromDraft({ ...base, days: [6, 0] }, []).data.dias, 'fim-de-semana');
  const edited = Store.taskDocFromDraft({ ...base, id: 'filhaLaura-ler', type: 'once', start: '2027-01-02', end: '2027-01-03' }, []);
  assert.equal('ordem' in edited.data, false, 'editar mantém a ordem que já existe');
  eqJSON(edited.remove, ['dias'], 'virou avulsa: sai o "dias"');
  // O documento gerado passa na mesma leitura das tarefas
  const parsed = Store.parseCatalog(Store.catalogFromDocs([{ id: fixed.id, ...fixed.data }]));
  eqJSON(parsed.problems, []);
  assert.equal(parsed.tasks[0].period, 'noite');
}

// ---------- App ----------
const dump = (b) => b.ev('window.__fakeFirestore.dump()');
const rows = (b) => b.ev(`[...document.querySelectorAll('#manage-tasks [data-task-id]')].map(r => r.dataset.taskId)`);
const editorH1 = (b) => b.ev(`document.querySelector('#view-editor h1').textContent`);

await withBrowser(async (b) => {
  await b.goto();
  await b.sleep(400);
  await b.ev('window.confirm = () => true');
  await b.parentLogin();

  assert.equal(await b.ev(`document.getElementById('new-task-btn').textContent`), '➕ Nova tarefa para Anna');
  assert.ok(await b.ev(`!!document.querySelector('#manage-tasks .edit-task') && !!document.querySelector('#manage-tasks .delete-task')`), 'cada tarefa tem editar e excluir');

  // ---------- Criar ----------
  await b.click('#new-task-btn');
  assert.equal(await b.view(), 'view-editor');
  assert.equal(await editorH1(b), 'Nova tarefa');
  const owners = await b.ev(`[...document.querySelectorAll('#task-owner .chip')].map(c => c.textContent)`);
  assert.ok(!owners.some((o) => o.includes('Isabela')), 'Isabela (minijogo) não recebe tarefas');
  await b.click('#save-task-btn');
  assert.equal(await b.toast(), 'Dê um nome para a tarefa.');
  assert.equal(await b.view(), 'view-editor', 'com erro, continua no formulário');

  await b.clickText('#task-owner .chip', 'Laura');
  await b.setValue('#task-title', 'Estudar piano');
  await b.click('[aria-label="Ícone 🎹"]');
  await b.click('#task-period [data-period="tarde"]');
  await b.clickText('.quick .link-inline', 'Todos os dias');
  await b.click('#save-task-btn');
  await b.sleep(200);
  assert.equal(await b.view(), 'view-parent');
  assert.equal(await b.toast(), 'Tarefa criada.');
  let doc = (await dump(b)).tarefas['filhaLaura-estudar-piano'];
  assert.ok(doc, 'gravou em tarefas/filhaLaura-estudar-piano');
  assert.equal(doc.perfil, 'filhaLaura');
  assert.equal(doc.tipo, 'fixa');
  assert.equal(doc.dias, 'todos');
  assert.equal(doc.periodo, 'tarde');
  assert.equal(doc.icone, '🎹');
  assert.equal(typeof doc.ordem, 'number');
  const ordem = doc.ordem;
  const lauraRows = await rows(b);
  assert.equal(lauraRows[lauraRows.length - 1], 'filhaLaura-estudar-piano', 'aparece na lista da Laura, no fim');

  // Mesmo nome de novo: id diferente
  await b.click('#new-task-btn');
  await b.setValue('#task-title', 'Estudar piano');
  await b.click('#save-task-btn');
  await b.sleep(200);
  assert.ok((await dump(b)).tarefas['filhaLaura-estudar-piano-2'], 'nome repetido ganha "-2"');

  // ---------- Editar ----------
  await b.click('#manage-tasks [data-task-id="filhaLaura-estudar-piano"] .edit-task');
  assert.equal(await editorH1(b), 'Editar tarefa');
  assert.equal(await b.ev(`document.getElementById('task-title').value`), 'Estudar piano');
  assert.equal(await b.ev(`document.querySelector('#task-period [data-period="tarde"]').getAttribute('aria-pressed')`), 'true');
  assert.equal(await b.ev(`[...document.querySelectorAll('#task-owner .chip')].filter(c => !c.disabled).length`), 1, 'ao editar, a dona não muda');
  await b.setValue('#task-title', 'Piano 20 minutos');
  await b.click('#type-once');
  await b.setValue('#task-end', isoOffset(-1));
  await b.click('#save-task-btn');
  assert.equal(await b.toast(), 'O fim não pode ser antes do início.');
  await b.setValue('#task-end', isoOffset(2));
  await b.click('#save-task-btn');
  await b.sleep(200);
  doc = (await dump(b)).tarefas['filhaLaura-estudar-piano'];
  assert.equal(doc.titulo, 'Piano 20 minutos');
  assert.equal(doc.tipo, 'avulsa');
  assert.equal(doc.inicio, isoOffset(0));
  assert.equal(doc.fim, isoOffset(2));
  assert.equal('dias' in doc, false, 'virou avulsa: "dias" saiu');
  assert.equal(doc.ordem, ordem, 'a posição na lista não mudou');
  assert.equal(await b.toast(), 'Tarefa atualizada.');

  // Dias: sem nenhum não salva
  await b.click('#manage-tasks [data-task-id="filhaLaura-estudar-piano-2"] .edit-task');
  for (const d of await b.ev(`[...document.querySelectorAll('.chips.days .chip.is-on')].map(c => c.dataset.day)`)) {
    await b.click(`.chips.days .chip[data-day="${d}"]`);
  }
  await b.click('#save-task-btn');
  assert.equal(await b.toast(), 'Escolha pelo menos um dia da semana.');
  // Voltar do Android no formulário: volta para a área, sem salvar
  await b.back();
  assert.equal(await b.view(), 'view-parent');

  // ---------- A filha vê na hora ----------
  await b.exit();
  await b.card('Laura');
  await b.figs(SENHAS.laura);
  const titles = await b.ev(`[...document.querySelectorAll('#view-tasks .task-title')].map(e => e.textContent)`);
  assert.ok(titles.includes('Piano 20 minutos'), 'tarefa criada/editada aparece para a Laura');
  await b.exit();

  // ---------- Excluir ----------
  await b.parentLogin();
  await b.clickText('#manage-tasks .chip', 'Laura');
  await b.ev('window.confirm = () => false');
  await b.click('#manage-tasks [data-task-id="filhaLaura-estudar-piano-2"] .delete-task');
  await b.sleep(150);
  assert.ok((await dump(b)).tarefas['filhaLaura-estudar-piano-2'], 'cancelou: não exclui');
  await b.ev('window.confirm = () => true');
  await b.click('#manage-tasks [data-task-id="filhaLaura-estudar-piano-2"] .delete-task');
  await b.sleep(250);
  assert.equal((await dump(b)).tarefas['filhaLaura-estudar-piano-2'], undefined, 'excluída da nuvem');
  assert.ok(!(await rows(b)).includes('filhaLaura-estudar-piano-2'), 'some da lista');
  assert.equal(await b.toast(), 'Tarefa excluída.');

  // Sem permissão na nuvem: avisa
  await b.ev(`localStorage.setItem('fake-firestore:denied', '1')`);
  await b.click('#manage-tasks [data-task-id="filhaLaura-estudar-piano"] .delete-task');
  await b.sleep(250);
  assert.equal(await b.toast(), 'Não consegui excluir a tarefa. Tente de novo.');
  await b.ev(`localStorage.removeItem('fake-firestore:denied')`);

  assert.ok(await b.cleanText());
  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
  await b.shot('b7-04-area');
  await b.click('#manage-tasks [data-task-id="filhaLaura-estudar-piano"] .edit-task');
  await b.shot('b7-04-form');
}, { firestore: true });

console.log('OK — formulario-tarefas');
