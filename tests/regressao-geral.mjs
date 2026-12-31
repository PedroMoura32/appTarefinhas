/* Regressão geral: o caminho principal do app de ponta a ponta. Rode depois de
   QUALQUER mudança — é a rede de segurança "não quebrei o resto". */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

await withBrowser(async (b) => {
  await b.goto();

  // Tela inicial (RF01)
  assert.equal(await b.view(), 'view-home');
  const cards = await b.ev(`[...document.querySelectorAll('.profile-card')].map(c=>c.textContent)`);
  assert.equal(cards.length, 4);
  assert.ok(cards[0].includes('Anna') && cards[1].includes('Laura'));

  // Senha errada não entra e balança (RF02)
  await b.card('Anna');
  // B6-03: botão de voltar com seta desenhada, sem o caractere "←"
  assert.equal(await b.ev(`(() => { const x = document.querySelector('.view:not([hidden]) .btn-back');
    return !!x && !!x.querySelector('svg') && x.textContent.trim() === '' && x.getAttribute('aria-label') === 'Voltar'; })()`), true);
  await b.figs(['🐵', '🐷', '🦊']);
  assert.equal(await b.view(), 'view-unlock');
  assert.ok(await b.ev(`!!document.querySelector('.view:not([hidden]) .slots.shake')`), 'balança no erro');

  // Senha certa entra; marca e desmarca (RF04)
  await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-tasks');
  assert.equal(await b.h1(), 'Olá, Anna!');
  assert.ok(await b.cleanText(), 'sem "null" escrito na tela da Anna');
  const total = await b.ev(`document.querySelectorAll('.task:not(.overdue)').length`);
  assert.ok(total > 0, 'Anna tem tarefas hoje');
  // B6-06: tocar no cartão (fora da bolinha) não marca; a bolinha só pulsa
  const card = `document.querySelector('#view-tasks .task.pending')`;
  for (const part of ['.task-title', '.task-icon']) {
    await b.ev(`${card}.querySelector('${part}').click()`); await b.sleep(80);
    assert.equal(await b.ev(`document.querySelectorAll('.task.done').length`), 0, `tocar em ${part} não marca`);
  }
  assert.equal(await b.ev(`${card}.querySelector('.task-check').classList.contains('hint')`), true, 'bolinha pulsa para mostrar onde tocar');
  // Toque de verdade (mouse do Chrome) no meio do cartão também não marca
  const mid = await b.ev(`(() => { const r = ${card}.querySelector('.task-body').getBoundingClientRect(); return { x: r.left + 5, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x: mid.x, y: mid.y, button: 'left', clickCount: 1 });
  await b.sleep(120);
  assert.equal(await b.ev(`document.querySelectorAll('.task.done').length`), 0, 'toque no meio do cartão não marca');

  await b.click('.task.pending .task-check'); await b.sleep(100);
  assert.equal(await b.ev(`document.querySelectorAll('.task.done').length`), 1);
  assert.equal(await b.ev(`document.querySelector('.progress-label').textContent`), `1 de ${total} feitas`);
  await b.click('.task.done .task-check'); await b.sleep(100);
  assert.equal(await b.ev(`document.querySelectorAll('.task.done').length`), 0, 'desmarca se errou');
  await b.click('.task.pending .task-check'); await b.sleep(100);
  const doneTitle = await b.ev(`document.querySelector('.task.done .task-title').textContent`);

  // Criança não tem como criar/editar/excluir (RF05)
  assert.equal(await b.ev(`!!document.querySelector('#view-tasks input, #view-tasks .btn.danger, #view-tasks .btn-sq')`), false);

  // Recarregar volta à tela inicial pedindo senha (RNF03) e a marcação continua (RNF09)
  await b.reload();
  assert.equal(await b.view(), 'view-home');
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.equal(await b.ev(`document.querySelector('.task.done .task-title').textContent`), doneTitle, 'marcação persistiu');

  // Anna não sai sozinha (RF12); Laura tira ela de lá
  await b.exit();
  assert.equal(await b.view(), 'view-unlock');
  await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-unlock', 'a senha da própria Anna não a tira');
  await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-home');

  // Laura abre o perfil da Anna com a própria senha (RF11)
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.h1(), 'Olá, Laura!');
  assert.ok(await b.cleanText(), 'sem "null" na tela da Laura');
  await b.clickText('.btn-soft', 'Anna'); await b.sleep(150);
  await b.figs(SENHAS.laura);
  assert.equal(await b.h1(), 'Olá, Anna!');
  assert.ok(await b.cleanText(), 'sem "null" escrito na tela da Anna');
  await b.exit(); await b.figs(SENHAS.laura);

  // Listas isoladas (RF03): a tarefa marcada da Anna não aparece na Laura
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.ev(`document.querySelectorAll('.task.done').length`), 0, 'nada marcado na Laura');
  await b.exit();

  // Área do responsável só com PIN (RF06): sem opção de bichinhos
  assert.equal(await b.ev(`document.querySelector('.profile-card.is-parent .profile-name').textContent`), 'Área do Responsável', 'B6-02');
  await b.click('.profile-card.is-parent'); await b.sleep(150);
  assert.equal(await b.h1(), 'Área do Responsável', 'título da tela do PIN');
  assert.equal(await b.ev(`!!document.querySelector('.view:not([hidden]) .figure-pad:not(.pin-pad)')`), false, 'só teclado de PIN');
  assert.equal(await b.ev(`!!document.querySelector('.view:not([hidden]) .link-btn')`), false, 'sem trocar para bichinhos');
  await b.digits(SENHAS.pin);
  assert.equal(await b.view(), 'view-parent');
  assert.ok(await b.cleanText(), 'sem "null" na área parental');
  await b.shot('regressao-area-parental');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — regressao-geral');
