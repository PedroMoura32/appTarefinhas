/* Confete ao marcar tarefa (B5-02): só ao marcar, mais quando acaba tudo, nada na
   atrasada, some sozinho e respeita "reduzir movimento" do aparelho. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const confetti = (b) => b.ev(`(() => { const c = document.getElementById('confetti');
  return c ? Number(c.dataset.count) : 0; })()`);
const waitGone = async (b) => {
  for (let i = 0; i < 30 && await confetti(b); i++) await b.sleep(100);
  return confetti(b);
};

await withBrowser(async (b) => {
  await b.goto();
  await b.card('Laura'); await b.figs(SENHAS.laura);

  // Marcar solta confete, que some sozinho e não bloqueia toques
  assert.equal(await confetti(b), 0);
  await b.click('.task.pending .task-check'); await b.sleep(120);
  assert.equal(await confetti(b), 40, 'confete ao marcar');
  assert.equal(await b.ev(`getComputedStyle(document.getElementById('confetti')).pointerEvents`), 'none');
  await b.shot('confete');
  assert.equal(await waitGone(b), 0, 'some sozinho');

  // Desmarcar não comemora
  await b.click('.task.done .task-check'); await b.sleep(120);
  assert.equal(await confetti(b), 0, 'desmarcar não solta confete');

  // Atrasada não solta confete
  await b.click('.task.overdue .task-check'); await b.sleep(120);
  assert.equal(await confetti(b), 0, 'atrasada não solta confete');

  // Última tarefa do dia: confete maior + "Tudo feito"
  let pending = await b.ev(`document.querySelectorAll('.task.pending').length`);
  while (pending > 1) {
    await b.click('.task.pending .task-check'); await b.sleep(80);
    pending = await b.ev(`document.querySelectorAll('.task.pending').length`);
  }
  await waitGone(b);
  await b.click('.task.pending .task-check'); await b.sleep(120);
  assert.ok(await confetti(b) >= 120, 'confete maior quando acaba tudo');
  assert.equal(await b.ev(`document.querySelector('.progress-label').textContent`), 'Tudo feito hoje! 🎉');

  // Sair no meio do confete limpa a tela
  await b.exit();
  assert.equal(await confetti(b), 0, 'confete não fica na tela inicial');

  // Reduzir movimento ligado: nada de confete
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await b.card('Anna'); await b.figs(SENHAS.anna);
  await b.click('.task.pending .task-check'); await b.sleep(120);
  assert.equal(await confetti(b), 0, 'respeita reduzir movimento');
  assert.equal(await b.ev(`document.querySelectorAll('.task.done').length`), 1, 'mas marca normalmente');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — confete');
