/* Bloco do horário de agora em evidência (B3-07). Cortes iguais todos os dias:
   Manhã até 11:59, Tarde 12:00–17:59, Noite a partir das 18:00. O horário vem do
   relógio do aparelho (no teste, simulado trocando o fuso do Chrome). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic } from './lib/logic.mjs';
import { isoOffset } from './lib/catalogo.mjs';

// ---------- Regra dos cortes ----------
{
  const { Tasks } = loadLogic();
  const at = (h, m) => Tasks.periodAt(new Date(2027, 0, 4, h, m));
  assert.equal(at(0, 0), 'manha');
  assert.equal(at(11, 59), 'manha');
  assert.equal(at(12, 0), 'tarde');
  assert.equal(at(17, 59), 'tarde');
  assert.equal(at(18, 0), 'noite');
  assert.equal(at(23, 59), 'noite');
  // sábado e domingo: os mesmos cortes
  assert.equal(Tasks.periodAt(new Date(2027, 0, 9, 11, 59)), 'manha');
  assert.equal(Tasks.periodAt(new Date(2027, 0, 10, 12, 0)), 'tarde');
}

// ---------- Na tela ----------
/** Fuso em que o relógio local marca `hour` agora (Etc/GMT tem o sinal invertido). */
function zoneFor(hour) {
  let o = hour - new Date().getUTCHours();
  if (o > 12) o -= 24;
  if (o < -12) o += 24;
  return o === 0 ? 'Etc/GMT' : o > 0 ? `Etc/GMT-${o}` : `Etc/GMT+${-o}`;
}
const setHour = (b, hour) => b.send('Emulation.setTimezoneOverride', { timezoneId: zoneFor(hour) });

const tarefas = (periodo, n) => Array.from({ length: n }, (_, i) => (
  { id: `filhaLaura-${periodo}-${i}`, icone: '⭐', titulo: `Tarefa ${periodo} ${i}`, dias: 'todos', periodo }));
const catalogo = (extra = []) => ({ tarefas: {
  filhaAnna: [{ id: 'filhaAnna-a', titulo: 'A', dias: 'todos', periodo: 'manha' }],
  filhaLaura: [...tarefas('manha', 4), ...tarefas('tarde', 3), ...tarefas('noite', 3), ...extra],
} });
const blockInfo = (b) => b.ev(`[...document.querySelectorAll('#view-tasks .task-block')].map(s => ({
  id: s.dataset.block, now: s.classList.contains('is-now'), past: s.classList.contains('is-past'),
  badge: s.querySelector('.block-now')?.textContent || null, opacity: getComputedStyle(s).opacity }))`);
const nowBlock = async (b) => (await blockInfo(b)).filter((x) => x.now).map((x) => x.id);

await withBrowser(async (b) => {
  // ---- Noite ----
  await setHour(b, 20);
  await b.goto();
  assert.equal(await b.ev('new Date().getHours()'), 20, 'relógio simulado');
  await b.card('Laura'); await b.figs(SENHAS.laura);
  let info = await blockInfo(b);
  assert.deepEqual(await nowBlock(b), ['noite'], 'à noite, a Noite fica em evidência');
  assert.equal(info.find((x) => x.id === 'noite').badge, 'Agora', 'selo "Agora"');
  assert.deepEqual(info.filter((x) => x.past).map((x) => x.id), ['manha', 'tarde']);
  assert.ok(await b.ev('window.scrollY') > 0, 'ao abrir, rola até o bloco de agora');
  const r = await b.ev(`(() => { const r = document.querySelector('.block-noite').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; })()`);
  assert.ok(r.top >= -1 && (r.bottom <= r.vh + 1 || r.top < 5), `bloco da Noite inteiro à vista (${JSON.stringify(r)})`);
  assert.equal(info.find((x) => x.id === 'manha').opacity, '1', 'manhã pendente continua bem visível');
  await b.shot('horario-noite');

  // Completar a Manhã: apagada e riscada. Marcar não faz a tela pular de novo.
  await b.ev('window.scrollTo(0, 0)');
  for (let i = 0; i < 4; i++) {
    await b.ev(`document.querySelector('li[data-task-id="filhaLaura-manha-${i}"] .task-check').click()`);
    await b.sleep(120);
  }
  assert.equal(await b.ev('window.scrollY'), 0, 'marcar tarefa não rola a tela');
  info = await blockInfo(b);
  assert.equal(info.find((x) => x.id === 'manha').opacity, '0.5', 'bloco que passou e está completo fica apagado');
  assert.equal(await b.ev(`getComputedStyle(document.querySelector('.block-manha .task-title')).textDecorationLine`), 'line-through', 'e riscado');
  assert.equal(info.find((x) => x.id === 'tarde').opacity, '1', 'tarde pendente não apaga');
  assert.equal(info.find((x) => x.id === 'noite').opacity, '1');
  await b.shot('horario-manha-feita');

  // ---- Virada com o app aberto: muda sozinho ----
  await setHour(b, 9);
  await b.sleep(11000);
  assert.deepEqual(await nowBlock(b), ['manha'], 'virou manhã: destaque mudou sozinho');
  assert.deepEqual((await blockInfo(b)).filter((x) => x.past).map((x) => x.id), [], 'de manhã nada passou');
  assert.equal((await blockInfo(b)).find((x) => x.id === 'manha').opacity, '1', 'bloco de agora completo não apaga');
  await b.exit();

  // De manhã não precisa rolar: a Manhã já é o primeiro bloco
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.ev('window.scrollY'), 0);

  // ---- Tarde ----
  await b.exit();
  await setHour(b, 14);
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.deepEqual(await nowBlock(b), ['tarde']);
  assert.ok(await b.ev('window.scrollY') > 0, 'à tarde rola até a Tarde');
  await b.exit();

  // ---- Com atrasada: não rola, o bloco vermelho do topo tem de ser visto ----
  await b.setCatalog(catalogo([{ id: 'filhaLaura-livro', titulo: 'Livro', inicio: isoOffset(-10), fim: isoOffset(-5), periodo: 'noite' }]));
  await b.reload();
  await setHour(b, 20);
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.ev(`!!document.querySelector('.block-atrasadas')`), true);
  assert.deepEqual(await nowBlock(b), ['noite']);
  assert.equal(await b.ev('window.scrollY'), 0, 'com atrasada, a tela fica no topo');
  assert.equal(await b.ev(`document.querySelector('.block-atrasadas').classList.contains('is-now')`), false);
  await b.exit();

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { catalogo: catalogo() });

console.log('OK — horario');
