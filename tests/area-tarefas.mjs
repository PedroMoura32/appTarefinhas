/* Área do responsável: criar, editar e excluir tarefas (B3-01, B3-02) e o aviso
   da tarefa atrasada para a criança (B6-01). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const rowCount = (b) => b.ev(`document.querySelectorAll('#manage-tasks .row').length`);
const rowClick = (b, title, sel) =>
  b.ev(`[...document.querySelectorAll('#manage-tasks .row')].find(r=>r.textContent.includes(${JSON.stringify(title)})).querySelector(${JSON.stringify(sel)}).click()`);
const isoOffset = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

await withBrowser(async (b) => {
  await b.goto();

  // B6-01: aviso da atrasada
  await b.card('Laura'); await b.figs(SENHAS.laura);
  await b.click('.task.overdue'); await b.sleep(100);
  assert.equal(await b.toast(), 'Essa tarefa está atrasada. Procure o papai ou a mamãe.');
  assert.equal(await b.ev(`document.querySelectorAll('.task.overdue.done').length`), 0, 'continua atrasada');
  await b.exit();

  // Lista da área parental
  await b.parentLogin();
  const annaCount = await rowCount(b);
  assert.ok(annaCount >= 5, 'lista as tarefas da Anna');

  // Nova tarefa: validação
  await b.click('#new-task-btn'); await b.sleep(200);
  assert.equal(await b.view(), 'view-editor');
  assert.ok(await b.cleanText(), 'sem "null" no formulário');
  await b.click('#save-task-btn'); await b.sleep(100);
  assert.equal(await b.toast(), 'Escreva o nome da tarefa.');
  assert.equal(await b.view(), 'view-editor');
  assert.ok(await b.cleanText(), 'sem "null" no formulário');

  // Fixa para a Anna, só no dia da semana de hoje
  await b.setValue('#task-title', 'Comer uma fruta');
  await b.click('[aria-label="Ícone 🍎"]'); await b.sleep(50);
  assert.equal(await b.ev(`document.querySelector('#task-title').value`), 'Comer uma fruta', 'nome mantido ao trocar ícone');
  await b.clickText('.link-inline', 'Todos os dias');
  const dow = await b.ev('new Date().getDay()');
  for (const d of [0, 1, 2, 3, 4, 5, 6]) if (d !== dow) { await b.click(`.chips.days [data-day="${d}"]`); await b.sleep(30); }
  await b.click('#save-task-btn'); await b.sleep(200);
  assert.equal(await b.view(), 'view-parent');
  assert.equal(await b.toast(), 'Tarefa salva.');
  assert.equal(await rowCount(b), annaCount + 1);

  // A Anna vê a nova e não tem botão de editar
  await b.exit();
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.ok(await b.ev(`[...document.querySelectorAll('.task-title')].some(e=>e.textContent==='Comer uma fruta')`), 'Anna vê a nova');
  assert.equal(await b.ev(`!!document.querySelector('#view-tasks .btn-sq, #view-tasks #new-task-btn')`), false);
  await b.exit(); await b.figs(SENHAS.laura);

  // Editar: vira avulsa da Laura com prazo vencido
  await b.parentLogin();
  await rowClick(b, 'Comer uma fruta', '.btn'); await b.sleep(200);
  assert.equal(await b.h1(), 'Editar tarefa');
  await b.click('#type-once'); await b.sleep(100);
  await b.clickText('#view-editor .chip', 'Laura'); await b.sleep(50);
  await b.setValue('#task-start', isoOffset(-1)); await b.sleep(50);
  await b.setValue('#task-end', isoOffset(-3)); await b.sleep(50);
  await b.click('#save-task-btn'); await b.sleep(100);
  assert.equal(await b.toast(), 'A data de fim não pode ser antes do início.');
  await b.setValue('#task-start', isoOffset(-3)); await b.sleep(50);
  await b.setValue('#task-end', isoOffset(-1)); await b.sleep(50);
  await b.click('#save-task-btn'); await b.sleep(200);
  assert.ok(await b.ev(`document.querySelector('#manage-tasks .chip.is-on').textContent.includes('Laura')`), 'mostra a filha da tarefa salva');
  assert.match(await b.ev(`[...document.querySelectorAll('#manage-tasks .row')].find(r=>r.textContent.includes('Comer uma fruta')).textContent`), /Atrasada/);
  assert.ok(await b.ev(`[...document.querySelectorAll('.card')].find(c=>c.textContent.includes('Tarefas atrasadas')).textContent.includes('Comer uma fruta')`));

  // Concluir à força a atrasada (RF10)
  await b.ev(`[...document.querySelectorAll('.card')].find(c=>c.textContent.includes('Tarefas atrasadas')).querySelector('.row .btn.primary').click()`);
  await b.sleep(150);
  assert.match(await b.toast(), /marcada como feita/);

  // Voltar no formulário não salva
  await b.click('#new-task-btn'); await b.sleep(150);
  await b.setValue('#task-title', 'Nao salvar');
  await b.back();
  assert.equal(await b.view(), 'view-parent');
  assert.equal((await b.stored()).tasks.some((t) => t.title === 'Nao salvar'), false);

  // Excluir
  await b.ev('window.confirm = () => true');
  await b.clickText('#manage-tasks .chip', 'Laura'); await b.sleep(100);
  const before = await rowCount(b);
  await rowClick(b, 'Comer uma fruta', '.btn.danger'); await b.sleep(200);
  assert.equal(await rowCount(b), before - 1);
  await b.reload();
  assert.equal((await b.stored()).tasks.some((t) => t.title === 'Comer uma fruta'), false, 'exclusão persistida');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — area-tarefas');
