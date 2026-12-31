/* B7-01: login da conta única da família (Firebase).
   Usa o Firebase de mentira (lib/fake-firebase.js): senha certa = 'senha-certa'. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser, REPO_ROOT } from './lib/harness.mjs';
import { join } from 'node:path';

const OUT = 'fake-firebase:signedOut';
const loginError = (b) => b.ev(`(() => { const e = document.getElementById('login-error'); return e.hidden ? '' : e.textContent; })()`);
const submit = async (b, email, password) => {
  await b.setValue('#login-email', email);
  await b.setValue('#login-password', password);
  await b.click('#login-submit');
  await b.sleep(250);
};

// ---------- Config e SDK no código ----------
const config = readFileSync(join(REPO_ROOT, 'js/firebase-config.js'), 'utf8');
assert.match(config, /projectId: 'tarefinhas-7f191'/, 'config web do projeto no código');
assert.doesNotMatch(config, /private_key|BEGIN PRIVATE KEY|client_email/, 'nada de chave de conta de serviço');
const sw = readFileSync(join(REPO_ROOT, 'sw.js'), 'utf8');
for (const f of ['js/cloud.js', 'js/firebase-config.js', 'vendor/firebase/firebase-app-compat.js', 'vendor/firebase/firebase-auth-compat.js', 'vendor/firebase/firebase-firestore-compat.js']) {
  assert.ok(sw.includes(`'${f}'`), `${f} no PRECACHE (abre sem internet)`);
}
const gitignore = readFileSync(join(REPO_ROOT, '.gitignore'), 'utf8');
for (const p of ['.env', 'serviceAccount', '*-firebase-adminsdk-*.json']) assert.ok(gitignore.includes(p), `.gitignore cobre ${p}`);

await withBrowser(async (b) => {
  // ---------- Aparelho já logado: comportamento de sempre, sem tela de login ----------
  await b.goto();
  assert.equal(await b.view(), 'view-home', 'logado: abre direto na tela inicial');
  assert.equal(await b.ev(`window.__fakeFirebaseConfig.projectId`), 'tarefinhas-7f191', 'Firebase iniciado com a config do projeto');

  // Área do responsável mostra a conta e o botão de sair
  await b.parentLogin();
  assert.equal(await b.view(), 'view-parent');
  assert.equal(await b.ev(`document.querySelector('#family-account .account-email').textContent`), 'familia@teste.local');

  // ---------- Sair da conta -> tela de login ----------
  await b.click('#family-signout');
  await b.sleep(200);
  assert.equal(await b.view(), 'view-login', 'saiu da conta: tela de login');
  assert.equal(await b.h1(), 'Entrar com a conta da família');

  // Recarregar sem login continua no login (as crianças não passam daqui sem os pais)
  await b.reload();
  await b.sleep(200);
  assert.equal(await b.view(), 'view-login', 'sem login, reabrir cai no login');
  assert.equal(await b.ev(`document.querySelectorAll('.profile-card').length > 0 && !document.getElementById('view-home').hidden`), false);

  // Visibilidade (app em segundo plano e de volta) não pula o login
  await b.ev(`document.dispatchEvent(new Event('visibilitychange'))`);
  await b.sleep(100);
  assert.equal(await b.view(), 'view-login');

  // ---------- Erros amigáveis ----------
  await submit(b, '', '');
  assert.equal(await loginError(b), 'Preencha o e-mail e a senha.');
  await submit(b, 'familia@teste.local', 'errada');
  assert.equal(await loginError(b), 'E-mail ou senha incorretos.');
  await b.ev(`localStorage.setItem('fake-firebase:offline', '1')`);
  await submit(b, 'familia@teste.local', 'senha-certa');
  assert.equal(await loginError(b), 'Sem internet. Conecte o aparelho e tente de novo.');
  await b.ev(`localStorage.removeItem('fake-firebase:offline')`);
  assert.equal(await b.view(), 'view-login');
  assert.equal(await b.cleanText(), true);
  await b.shot('b7-01-login');

  // No tablet (tela larga) o formulário fica centralizado — achado do Pedro na v21
  await b.setViewport(1280, 800, false);
  await b.sleep(150);
  const off = await b.ev(`(() => { const f = document.getElementById('login-form').getBoundingClientRect();
    return Math.abs((f.left + f.width / 2) - window.innerWidth / 2); })()`);
  assert.ok(off < 2, `formulário de login centralizado no tablet (desvio ${off}px)`);
  await b.shot('b7-01-login-tablet');
  await b.setViewport(390, 844);

  // ---------- Login certo -> tela inicial; a sessão fica (reabrir não pede de novo) ----------
  await submit(b, '  familia@teste.local ', 'senha-certa');
  assert.equal(await b.view(), 'view-home', 'logou: tela inicial');
  assert.equal(await b.ev(`document.getElementById('login-password').value`), '', 'senha não fica no campo');
  await b.reload();
  await b.sleep(200);
  assert.equal(await b.view(), 'view-home', 'sessão persistente: reabrir não pede login');

  // Botão voltar na tela de login não abre nada por trás
  await b.ev(`localStorage.setItem('${OUT}', '1')`);
  await b.reload();
  await b.sleep(200);
  assert.equal(await b.view(), 'view-login');
  await b.ev(`history.back()`);
  await b.sleep(300);
  assert.equal(await b.view(), 'view-login', 'voltar no login continua no login');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

// ---------- SDK não carregou (primeira abertura sem internet): app segue com os dados do aparelho ----------
await withBrowser(async (b) => {
  b.setRoute('/vendor/firebase/firebase-app-compat.js', null);
  await b.goto();
  assert.equal(await b.view(), 'view-home', 'sem SDK: app abre normalmente');
  await b.parentLogin();
  assert.match(await b.ev(`document.querySelector('#family-account').textContent`), /Sem conexão com a nuvem/);
});

console.log('OK — login');
