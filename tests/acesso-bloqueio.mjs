/* Regras de acesso e bloqueio (B4-02): hierarquia das chaves, trava de 5 erros,
   bloqueio por inatividade, app em segundo plano e dados corrompidos (RNF01 a RNF04, RNF09). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const IDLE_FAKE_MS = 1500;
const V = '.view:not([hidden])';

// Encurta só o timer de inatividade (2 min) dentro do Chrome de teste; o app não muda.
// Fica desligado até o teste gravar a chave 'teste:inatividade-rapida' (os cliques do
// teste são feitos por script e não contam como toque, então o resto precisa dos 2 min).
const FAST_IDLE = `(() => {
  const original = window.setTimeout;
  window.setTimeout = function (fn, ms, ...args) {
    const fast = ms === 120000 && localStorage.getItem('teste:inatividade-rapida');
    return original.call(this, fn, fast ? ${IDLE_FAKE_MS} : ms, ...args);
  };
})();`;

/** Toque "de verdade" (gera pointerdown), num canto vazio da tela. */
const touch = async (b) => {
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 4, y: 700, button: 'left', clickCount: 1 });
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 4, y: 700, button: 'left', clickCount: 1 });
};
const figuresDisabled = (b) => b.ev(`[...document.querySelectorAll('${V} .figure-btn')].every(x => x.disabled)`);
const attempts = async (b) => (await b.stored()).security.attempts;

await withBrowser(async (b) => {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: FAST_IDLE });
  await b.goto();

  // ---------- Hierarquia das chaves (RNF01) ----------
  await b.card('Laura'); await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-unlock', 'senha da Anna não abre a Laura');
  await b.back();

  await b.click('.profile-card.is-parent'); await b.sleep(150);
  assert.equal(await b.ev(`!!document.querySelector('${V} [aria-label^="Bichinho"]')`), false, 'área parental não aceita bichinhos');
  await b.back();

  await b.card('Anna'); await b.figs(SENHAS.laura);
  assert.equal(await b.h1(), 'Olá, Anna!', 'senha da Laura abre a Anna direto da tela inicial');
  await b.exit();
  assert.equal(await b.ev(`!!document.querySelector('${V} .pin-btn')`), false, 'saída da Anna começa nos bichinhos');
  await b.click(`${V} .link-btn`); await b.sleep(100);
  await b.digits(SENHAS.pin);
  assert.equal(await b.view(), 'view-home', 'responsável também tira a Anna');
  assert.equal(await attempts(b), 0, 'acerto zera o contador de erros');

  // ---------- Trava de 5 erros (RNF02) ----------
  await b.card('Laura');
  for (let i = 1; i <= 4; i++) {
    await b.figs(['🐵', '🐷', '🦊']);
    assert.equal(await attempts(b), i);
  }
  assert.equal(await figuresDisabled(b), false, 'com 4 erros ainda dá para tentar');
  await b.figs(['🐵', '🐷', '🦊']);
  assert.match(await b.hint(), /Muitas tentativas\. Espere \d+ segundos\./);
  assert.equal(await figuresDisabled(b), true, 'bichinhos travados');
  await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-unlock', 'senha certa não entra durante a trava');

  await b.click(`${V} .link-btn`); await b.sleep(100);
  assert.equal(await b.ev(`[...document.querySelectorAll('${V} .pin-btn')].every(x => x.disabled)`), true, 'PIN também travado');
  await b.shot('trava-5-erros');

  await b.reload();
  await b.card('Laura');
  assert.match(await b.hint(), /Muitas tentativas/, 'recarregar o app não solta a trava');

  // Faltando ~1,5 s: a trava solta sozinha e a senha volta a funcionar
  await b.ev(`(() => { const s = JSON.parse(localStorage.getItem('tarefinhas:v1'));
    s.security.lockoutUntil = Date.now() + 1500; localStorage.setItem('tarefinhas:v1', JSON.stringify(s)); })()`);
  await b.reload();
  await b.card('Laura');
  assert.match(await b.hint(), /Muitas tentativas/);
  await b.sleep(2600);
  assert.equal(await b.hint(), 'Toque nos 3 bichinhos da sua senha', 'trava soltou');
  await b.figs(SENHAS.laura);
  assert.equal(await b.h1(), 'Olá, Laura!');
  await b.exit();

  // ---------- Inatividade (RNF04) ----------
  await b.ev(`localStorage.setItem('teste:inatividade-rapida', '1')`);
  // nas tarefas
  await b.card('Laura'); await b.figs(SENHAS.laura);
  await b.sleep(IDLE_FAKE_MS + 700);
  assert.equal(await b.view(), 'view-home', 'tarefas paradas voltam ao início');
  assert.ok(await b.ev(`!(history.state && history.state.tarefinhas)`), 'sem guarda sobrando no histórico');

  // tocar na tela adia o bloqueio
  await b.card('Laura'); await b.figs(SENHAS.laura);
  await b.sleep(IDLE_FAKE_MS - 600);
  await touch(b);
  await b.sleep(IDLE_FAKE_MS - 600);
  assert.equal(await b.view(), 'view-tasks', 'toque reinicia a contagem');
  await b.sleep(1200);
  assert.equal(await b.view(), 'view-home');

  // na senha, na Anna (cercadinho) e na área parental
  await b.card('Anna');
  await b.sleep(IDLE_FAKE_MS + 700);
  assert.equal(await b.view(), 'view-home', 'tela de senha parada volta ao início');

  await b.card('Anna'); await b.figs(SENHAS.anna);
  await b.sleep(IDLE_FAKE_MS + 700);
  assert.equal(await b.view(), 'view-home', 'Anna parada volta ao início');
  await b.card('Anna');
  assert.equal(await b.view(), 'view-unlock', 'e pede a senha de novo');
  await b.back();

  await b.parentLogin();
  await b.click('#new-task-btn'); await b.sleep(150);
  await b.setValue('#task-title', 'Rascunho');
  await b.sleep(IDLE_FAKE_MS + 700);
  assert.equal(await b.view(), 'view-home', 'formulário parado volta ao início');
  assert.equal((await b.stored()).tasks.some((t) => t.title === 'Rascunho'), false, 'rascunho não é salvo');
  await b.ev(`localStorage.removeItem('teste:inatividade-rapida')`);

  // ---------- App em segundo plano / tela bloqueada (RNF03) ----------
  const hide = () => b.ev(`(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  })()`);
  await b.card('Anna'); await b.figs(SENHAS.anna);
  await hide(); await b.sleep(400);
  assert.equal(await b.view(), 'view-home', 'Anna em segundo plano volta ao início');
  await b.parentLogin();
  await hide(); await b.sleep(400);
  assert.equal(await b.view(), 'view-home', 'área parental em segundo plano volta ao início');

  // ---------- Dados corrompidos no navegador (RNF09) ----------
  for (const raw of ['{lixo', '{"schema":1}', '[]',
    '{"schema":1,"tasks":[],"completions":{}}',
    '{"schema":1,"profiles":[],"tasks":[],"completions":{}}']) {
    await b.ev(`localStorage.setItem('tarefinhas:v1', ${JSON.stringify(raw)})`);
    await b.reload();
    assert.equal(await b.view(), 'view-home', `abre com dados ${raw}`);
    assert.equal(await b.ev(`document.querySelectorAll('.profile-card').length`), 3);
    assert.equal(await b.ev(`!!document.getElementById('error-fallback')`), false, `sem tela de erro com ${raw}`);
    assert.ok(await b.ev(`Object.keys(localStorage).some(k => k.startsWith('tarefinhas:v1:backup-'))`), 'guardou cópia');
    await b.ev(`Object.keys(localStorage).filter(k => k.includes('backup')).forEach(k => localStorage.removeItem(k))`);
  }
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.equal(await b.h1(), 'Olá, Anna!', 'app usável depois de recomeçar');

  const esperados = /Dados corrompidos|Dados em formato inesperado/;
  assert.deepEqual(b.consoleErrors.filter((e) => !esperados.test(e)), [], 'sem erros inesperados no console');
});

console.log('OK — acesso-bloqueio');
