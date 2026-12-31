/* Versão 2: estrela do dia (B5-01) e perfil da Isabela, sem senha própria (B5-03). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const V = '.view:not([hidden])';
const starLabel = (b) => b.ev(`document.querySelector('#week-stars .stars-label').textContent`);
const todayEarned = (b) => b.ev(`document.querySelector('#week-stars .star-day.today').classList.contains('earned')`);
const markAll = async (b) => {
  while (await b.ev(`document.querySelectorAll('.task.pending').length`)) {
    await b.click('.task.pending .task-check'); await b.sleep(80);
  }
};

await withBrowser(async (b) => {
  await b.goto();

  // ---------- B5-03: Isabela na tela inicial ----------
  const names = await b.ev(`[...document.querySelectorAll('.profile-card .profile-name')].map(n => n.textContent)`);
  assert.deepEqual(names, ['Anna', 'Laura', 'Isabela', 'Área do Responsável']);

  // B6-07: cartões centralizados — a Isabela, sozinha na segunda linha, fica no meio
  const offset = await b.ev(`(() => { const g = document.getElementById('profile-grid').getBoundingClientRect();
    const c = [...document.querySelectorAll('.profile-card')].find(e => e.textContent.includes('Isabela')).getBoundingClientRect();
    return Math.abs((c.left + c.width / 2) - (g.left + g.width / 2)); })()`);
  assert.ok(offset < 2, `cartão da Isabela centralizado (desvio de ${offset}px)`);

  await b.card('Isabela');
  assert.equal(await b.hint(), 'Chame Laura ou o responsável para colocar a senha');
  await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-unlock', 'senha da Anna não abre a Isabela');
  await b.figs(SENHAS.laura);
  assert.equal(await b.h1(), 'Olá, Isabela!', 'senha da Laura abre a Isabela');
  assert.ok(await b.cleanText(), 'sem "null" escrito na tela da Isabela');
  assert.equal(await b.view(), 'view-game', 'B5-05: Isabela vai direto ao minijogo');
  assert.equal(await b.ev(`document.querySelectorAll('#view-game .btn-soft').length`), 0, 'Isabela não abre outros perfis');
  await b.shot('isabela');

  // B6-07: sai sozinha para a tela inicial (lá os outros perfis pedem senha)
  await b.exit();
  assert.equal(await b.view(), 'view-home', 'Isabela sai sem senha');
  await b.card('Isabela'); await b.figs(SENHAS.laura);
  await b.back();
  assert.equal(await b.view(), 'view-home', 'voltar do Android na Isabela também sai direto');

  // Laura abre Anna e Isabela pelos atalhos
  await b.card('Laura'); await b.figs(SENHAS.laura);
  const shortcuts = await b.ev(`[...document.querySelectorAll('${V} .btn-soft')].map(x => x.textContent)`);
  assert.deepEqual(shortcuts, ['🌸Abrir o perfil de Anna', '🌈Abrir o perfil de Isabela']);

  // ---------- B5-01: estrela do dia ----------
  assert.equal(await starLabel(b), '0 estrelas nesta semana');
  assert.equal(await b.ev(`document.querySelectorAll('#week-stars .star-day').length`), 7);
  assert.equal(await todayEarned(b), false);
  await markAll(b);
  assert.equal(await todayEarned(b), true, 'tudo feito ganha a estrela');
  assert.equal(await starLabel(b), '1 estrela nesta semana');
  assert.equal(await b.toast(), 'Você ganhou a estrela de hoje! ⭐');
  await b.shot('estrela');

  await b.click('.task.done .task-check'); await b.sleep(100);
  assert.equal(await todayEarned(b), false, 'desmarcar tira a estrela de hoje');
  assert.equal(await starLabel(b), '0 estrelas nesta semana');
  await b.click('.task.pending .task-check'); await b.sleep(100);
  assert.equal(await todayEarned(b), true);

  await b.reload();
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await todayEarned(b), true, 'estrela persiste');

  // Uma estrela de dia passado da semana aparece também
  const monday = await b.ev(`document.querySelector('#week-stars .star-day').dataset.day`);
  const today = await b.ev(`document.querySelector('#week-stars .star-day.today').dataset.day`);
  if (monday !== today) {
    await b.exit();
    // B7-06: as estrelas vêm da nuvem (dias/{perfil}_{dia})
    await b.ev(`window.__fakeFirestore.setDoc('dias', 'filhaLaura_' + ${JSON.stringify(monday)}, { perfil: 'filhaLaura', dia: ${JSON.stringify(monday)}, marcadas: {}, estrela: true })`);
    await b.sleep(300);
    await b.card('Laura'); await b.figs(SENHAS.laura);
    assert.equal(await starLabel(b), '2 estrelas nesta semana');
    assert.equal(await b.ev(`document.querySelector('#week-stars .star-day').classList.contains('earned')`), true);
  }
  await b.exit();

  // ---------- Área do responsável ----------
  await b.parentLogin();
  const laura = await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaLaura"] .week-count').textContent`);
  assert.match(laura, /^⭐ [12] nesta semana$/, 'responsável vê as estrelas da semana');
  const isaSecret = await b.ev(`document.querySelector('#manage-secrets [data-profile-id="filhaIsabela"]').textContent`);
  assert.match(isaSecret, /Sem senha própria: abre com a senha de Laura ou do responsável/);
  assert.equal(await b.ev(`!!document.querySelector('#manage-secrets [data-profile-id="filhaIsabela"] .btn')`), false, 'sem botão Trocar');
  assert.equal(await b.ev(`[...document.querySelectorAll('#manage-tasks .chip')].some(c => c.textContent.includes('Isabela'))`), false, 'B5-05: Isabela não aparece na lista de tarefas');
  assert.match(await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaIsabela"] .week-count').textContent`), /Minijogo/);
  await b.exit();

  // ---------- Migração: dados de antes da Isabela ----------
  await b.ev(`(() => { const s = JSON.parse(localStorage.getItem('tarefinhas:v1'));
    s.profiles = s.profiles.filter(p => p.id !== 'filhaIsabela'); delete s.stars;
    localStorage.setItem('tarefinhas:v1', JSON.stringify(s)); })()`);
  await b.reload();
  assert.deepEqual(await b.ev(`[...document.querySelectorAll('.profile-card .profile-name')].map(n => n.textContent)`),
    ['Anna', 'Laura', 'Isabela', 'Área do Responsável'], 'quem já tinha o app ganha a Isabela');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — v2-estrelas-isabela');
