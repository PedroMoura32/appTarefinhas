/* Tarefas vindas do data/tarefas.json, no navegador: lista na área do responsável
   (só leitura), atrasadas (B6-01, RF10), mudança do arquivo entre uma abertura e
   outra, aviso de itens ignorados e de arquivo quebrado, e primeiro acesso sem
   conseguir baixar as tarefas. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { catalogoTeste } from './lib/catalogo.mjs';

const rowCount = (b) => b.ev(`document.querySelectorAll('#manage-tasks .row').length`);
const titles = (b) => b.ev(`[...document.querySelectorAll('#view-tasks .task-title')].map(e => e.textContent)`);
const tap = (b, title) => b.ev(`[...document.querySelectorAll('#view-tasks .task')]
  .find(e => e.textContent.includes(${JSON.stringify(title)})).querySelector('.task-check').click()`);

await withBrowser(async (b) => {
  await b.goto();

  // B6-01: aviso da atrasada
  await b.card('Laura'); await b.figs(SENHAS.laura);
  await b.click('.task.overdue .task-check'); await b.sleep(100);
  assert.equal(await b.toast(), 'Essa tarefa está atrasada. Procure o papai ou a mamãe.');
  assert.equal(await b.ev(`document.querySelectorAll('.task.overdue.done').length`), 0, 'continua atrasada');
  await b.exit();

  // Área do responsável: lista do catálogo, sem botões de criar/editar/excluir
  await b.parentLogin();
  assert.equal(await rowCount(b), catalogoTeste().tarefas.filhaAnna.length, 'lista as tarefas da Anna do arquivo');
  assert.match(await b.ev(`document.querySelector('#manage-tasks').textContent`), /data\/tarefas\.json/, 'explica onde editar');
  assert.ok(await b.ev(`!!document.querySelector('#catalog-when')`), 'mostra quando a lista foi atualizada');
  assert.equal(await b.ev(`!!document.querySelector('#new-task-btn, #manage-tasks .btn-sq, #catalog-problems, #catalog-error')`), false);
  assert.ok(await b.ev(`[...document.querySelectorAll('#manage-tasks .task-id')].some(e => e.textContent === 'filhaAnna-dentes')`), 'mostra o id');
  assert.ok(await b.cleanText(), 'sem "null" na área do responsável');

  // Concluir à força a atrasada (RF10); não existe mais "Remover" (sai pelo arquivo)
  const overdueCard = `[...document.querySelectorAll('.card')].find(c=>c.textContent.includes('Tarefas atrasadas'))`;
  assert.match(await b.ev(`${overdueCard}.textContent`), /Devolver o livro/);
  assert.equal(await b.ev(`!!${overdueCard}.querySelector('.btn.danger')`), false);
  await b.ev(`${overdueCard}.querySelector('.row .btn.primary').click()`); await b.sleep(150);
  assert.match(await b.toast(), /marcada como feita/);
  assert.match(await b.ev(`${overdueCard}.textContent`), /Nenhuma tarefa atrasada/);
  await b.exit();

  // Anna marca duas tarefas
  await b.card('Anna'); await b.figs(SENHAS.anna);
  await tap(b, 'Escovar os dentes'); await b.sleep(100);
  await tap(b, 'Arrumar a cama'); await b.sleep(100);
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.done').length`), 2);
  assert.equal('tasks' in (await b.stored()), false, 'tarefas não vão para o localStorage');
  await b.exit(); await b.figs(SENHAS.laura);

  // O arquivo muda no GitHub: título editado, "cama" sai, tarefa nova entra
  const novo = catalogoTeste();
  novo.tarefas.filhaAnna = novo.tarefas.filhaAnna.filter((t) => t.id !== 'filhaAnna-cama');
  novo.tarefas.filhaAnna[0].titulo = 'Escovar os dentinhos';
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-fruta', icone: '🍎', titulo: 'Comer uma fruta' });
  b.setCatalog(novo);
  await b.reload();
  await b.card('Anna'); await b.figs(SENHAS.anna);
  const t1 = await titles(b);
  assert.ok(t1.includes('Escovar os dentinhos') && t1.includes('Comer uma fruta'), 'abre com a lista nova');
  assert.equal(t1.includes('Arrumar a cama'), false, 'tarefa tirada do arquivo some');
  assert.equal(await b.ev(`[...document.querySelectorAll('#view-tasks .task.done')].map(e=>e.textContent).join()`).then((s) => s.includes('dentinhos')), true,
    'marcação continua (mesmo id)');
  assert.equal(Object.keys((await b.stored()).completions).some((k) => k.startsWith('filhaAnna-cama')), false, 'marcação órfã limpa');
  await b.exit(); await b.figs(SENHAS.laura);

  // Voltar para o app (sem recarregar) também busca o arquivo de novo
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-agua', icone: '💧', titulo: 'Beber água' });
  b.setCatalog(novo);
  await b.ev(`document.dispatchEvent(new Event('visibilitychange'))`); await b.sleep(500);
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.ok((await titles(b)).includes('Beber água'), 'atualiza ao voltar para o app');
  await b.exit(); await b.figs(SENHAS.laura);

  // Itens com erro no arquivo: os outros continuam e o responsável vê o aviso
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-ruim', titulo: 'Dia errado', dias: ['segunda'] });
  novo.tarefas.filhaLaura.push({ id: 'filhaAnna-dentes', titulo: 'ID repetido' });
  b.setCatalog(novo);
  await b.reload();
  await b.parentLogin();
  const problems = await b.ev(`document.querySelector('#catalog-problems')?.textContent || ''`);
  assert.match(problems, /2 itens do arquivo foram ignorados/);
  assert.match(problems, /filhaAnna-ruim/);
  assert.match(problems, /repetido/);
  await b.exit();

  // Arquivo quebrado: continua com a última versão boa e avisa
  b.setCatalog('{ "tarefas": { "filhaAnna": [ ');
  await b.reload();
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.ok((await titles(b)).includes('Beber água'), 'arquivo quebrado não apaga a lista');
  await b.exit(); await b.figs(SENHAS.laura);
  await b.parentLogin();
  assert.match(await b.ev(`document.querySelector('#catalog-error')?.textContent || ''`), /JSON válido/);
  await b.exit();

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

// Primeiro acesso sem conseguir baixar as tarefas: o app abre e explica
await withBrowser(async (b) => {
  await b.goto();
  assert.equal(await b.view(), 'view-home');
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-tasks');
  assert.match(await b.ev(`document.querySelector('#no-catalog')?.textContent || ''`), /Conecte à internet/);
  assert.ok(await b.cleanText());
  await b.exit();
  await b.parentLogin();
  assert.match(await b.ev(`document.querySelector('#catalog-error')?.textContent || ''`), /Ainda não consegui baixar/);
  assert.equal(await b.ev(`!!document.getElementById('error-fallback')`), false, 'sem tela de erro');

  // A internet voltou: na próxima abertura as tarefas aparecem
  b.setCatalog(catalogoTeste());
  await b.reload();
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.ok((await titles(b)).includes('Ler 15 minutos'));
  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { catalogo: null });

console.log('OK — area-tarefas');
