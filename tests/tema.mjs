/* B6-10: botão de tema na tela inicial. Segue o tema do aparelho até a primeira troca;
   🌙 no claro (vai para o escuro), ☀️ no escuro (vai para o claro); a escolha fica
   guardada no aparelho e vale ao reabrir; o fundo muda de verdade. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const btn = (b) => b.ev(`(() => { const e = document.getElementById('theme-btn'); return e ? [e.textContent, e.getAttribute('aria-label')] : null; })()`);
const theme = (b) => b.ev(`document.documentElement.getAttribute('data-theme')`);
const bg = (b) => b.ev(`getComputedStyle(document.body).backgroundColor`);
const bar = (b) => b.ev(`[...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content)`);
const scheme = (b, value) => b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });

await withBrowser(async (b) => {
  // Aparelho no claro: segue o aparelho, mostra a lua
  await scheme(b, 'light');
  await b.goto();
  assert.equal(await theme(b), null, 'sem escolha: segue o aparelho');
  assert.deepEqual(await btn(b), ['🌙', 'Mudar para o tema escuro']);
  const light = await bg(b);
  assert.equal(light, 'rgb(255, 232, 240)');

  // Aparelho muda para o escuro com o app aberto: acompanha
  await scheme(b, 'dark');
  await b.sleep(150);
  assert.deepEqual(await btn(b), ['☀️', 'Mudar para o tema claro']);
  assert.equal(await bg(b), 'rgb(20, 15, 40)');

  // Tocar no sol: fica claro mesmo com o aparelho no escuro, e a barra do sistema acompanha
  await b.click('#theme-btn');
  await b.sleep(100);
  assert.equal(await theme(b), 'light');
  assert.deepEqual(await btn(b), ['🌙', 'Mudar para o tema escuro']);
  assert.equal(await bg(b), light);
  assert.deepEqual(await bar(b), ['#ffe3ee', '#ffe3ee']);
  assert.equal(await b.ev(`localStorage.getItem('tarefinhas:tema')`), 'light');

  // Reabrir: a escolha continua (sem piscar o tema do aparelho)
  await b.reload();
  assert.equal(await theme(b), 'light');
  assert.equal(await bg(b), light);

  // Tocar na lua: escuro, mesmo com o aparelho no claro
  await scheme(b, 'light');
  await b.click('#theme-btn');
  await b.sleep(100);
  assert.equal(await theme(b), 'dark');
  assert.equal(await bg(b), 'rgb(20, 15, 40)');
  assert.deepEqual(await bar(b), ['#130e26', '#130e26']);

  // O tema vale no app todo; o botão fica só na tela inicial
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-tasks');
  assert.equal(await bg(b), 'rgb(20, 15, 40)');
  assert.equal(await b.ev(`!!document.querySelector('#view-tasks #theme-btn')`), false);
  await b.exit();
  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — tema');
