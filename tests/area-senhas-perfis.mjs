/* Área do responsável: trocar senhas (B3-03) e editar nome, avatar e cor (B3-04). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const trocar = (b, id) => b.ev(`document.querySelector('#manage-secrets [data-profile-id="${id}"] .btn').click()`);
const editar = (b, id) => b.ev(`document.querySelector('#manage-profiles [data-profile-id="${id}"] .edit-profile').click()`);
const salvarPerfil = async (b) => { await b.click('#save-profile-btn'); await b.sleep(200); };

await withBrowser(async (b) => {
  await b.goto();
  await b.parentLogin();
  assert.equal(await b.view(), 'view-parent');

  // ---------- B3-03: bichinhos da Anna ----------
  await trocar(b, 'filhaAnna'); await b.sleep(200);
  assert.equal(await b.h1(), 'Nova senha de Anna');
  assert.ok(await b.cleanText(), 'sem "null" na troca de senha');
  await b.figs(SENHAS.laura);
  assert.equal(await b.hint(), 'Essa sequência já é de Laura. Escolha outra.');

  await b.figs(['🐷', '🐢', '🦄']);
  assert.equal(await b.h1(), 'Repita para confirmar');
  await b.figs(['🐷', '🐢', '🐙']);
  assert.equal(await b.hint(), 'Não ficou igual. Vamos começar de novo.');

  await b.figs(['🐷', '🐢']);
  await b.clickText('#view-secret .btn', 'Apagar'); await b.sleep(100);
  assert.equal(await b.ev(`document.querySelectorAll('#view-secret .slot.filled').length`), 1, 'apagar tira o último');
  await b.figs(['🐢', '🦄']);
  await b.figs(['🐷', '🐢', '🦄']);
  assert.equal(await b.view(), 'view-parent');
  assert.equal(await b.toast(), 'Senha de Anna trocada.');

  // ---------- B3-03: PIN ----------
  await trocar(b, 'pais'); await b.sleep(200);
  await b.back();
  assert.equal(await b.view(), 'view-parent', 'voltar no meio não muda nada');

  await trocar(b, 'pais'); await b.sleep(200);
  assert.equal(await b.h1(), 'PIN atual');
  await b.digits('0000');
  assert.equal(await b.hint(), 'PIN errado. Tente de novo.');
  assert.equal((await b.stored()).security.attempts, 1, 'erro conta para a trava');
  await b.digits(SENHAS.pin);
  await b.digits('5678');
  await b.digits('5678');
  assert.equal(await b.toast(), 'PIN trocado.');

  // ---------- B3-04: perfis ----------
  await editar(b, 'filhaAnna'); await b.sleep(200);
  assert.equal(await b.view(), 'view-profile');
  assert.ok(await b.cleanText(), 'sem "null" na edição de perfil');
  await b.setValue('#profile-name', '  '); await salvarPerfil(b);
  assert.equal(await b.toast(), 'Escreva o nome.');
  await b.setValue('#profile-name', 'laura'); await salvarPerfil(b);
  assert.equal(await b.toast(), 'Já existe um perfil com esse nome.');

  await b.setValue('#profile-name', 'Aninha');
  await b.click('[aria-label="Avatar 🦋"]'); await b.sleep(80);
  await b.click('[data-color="#b8e6c1"]'); await b.sleep(80);
  assert.equal(await b.ev(`document.querySelector('#profile-name').value`), 'Aninha', 'nome mantido ao trocar avatar');
  assert.equal(await b.ev(`document.querySelector('.profile-preview .profile-name').textContent`), 'Aninha');
  assert.equal(await b.ev(`document.querySelector('.profile-preview .profile-avatar').textContent`), '🦋');
  await salvarPerfil(b);
  assert.equal(await b.toast(), 'Perfil de Aninha salvo.');

  await editar(b, 'filhaLaura'); await b.sleep(200);
  await b.setValue('#profile-name', 'Nao salvar');
  await b.back();
  assert.equal(await b.view(), 'view-parent');
  assert.equal((await b.stored()).profiles.some((p) => p.name === 'Nao salvar'), false, 'voltar descarta');

  await editar(b, 'filhaLaura'); await b.sleep(200);
  await b.setValue('#profile-name', 'Lau'); await salvarPerfil(b);
  await b.exit();

  // ---------- Tudo junto na tela inicial e nas senhas ----------
  const home = await b.ev(`[...document.querySelectorAll('.profile-card')].map(c=>c.textContent)`);
  assert.ok(home.some((t) => t.includes('Aninha') && t.includes('🦋')));
  assert.ok(home.some((t) => t.includes('Lau')));
  const bg = await b.ev(`getComputedStyle([...document.querySelectorAll('.profile-card')].find(c=>c.textContent.includes('Aninha')).querySelector('.profile-avatar')).backgroundColor`);
  assert.equal(bg, 'rgb(184, 230, 193)', 'cor nova aplicada');

  await b.card('Aninha'); await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-unlock', 'senha antiga da Anna não abre');
  await b.figs(['🐷', '🐢', '🦄']);
  assert.equal(await b.h1(), 'Olá, Aninha!');
  await b.exit();
  assert.match(await b.hint(), /Chame Lau ou o responsável/, 'dica de saída usa o nome novo');
  await b.figs(['🐷', '🐢', '🦄']);
  assert.equal(await b.view(), 'view-unlock', 'Anna continua sem sair sozinha');
  await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-home');

  await b.parentLogin(SENHAS.pin);
  assert.equal(await b.view(), 'view-unlock', 'PIN antigo não abre');
  await b.digits('5678');
  assert.equal(await b.view(), 'view-parent');

  await b.reload();
  await b.parentLogin('5678');
  assert.equal(await b.view(), 'view-parent', 'PIN novo persiste');
  assert.ok((await b.stored()).profiles.some((p) => p.name === 'Aninha'), 'perfil persiste');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — area-senhas-perfis');
