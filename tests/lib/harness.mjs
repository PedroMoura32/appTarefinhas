/* ============================================================
   Harness de teste — Chrome headless via CDP puro (sem Playwright/
   Puppeteer instalado). Mesmo modelo do harness do MouseGame.

   Uso básico:
     import assert from 'node:assert/strict';
     import { withBrowser, SENHAS } from './lib/harness.mjs';

     await withBrowser(async (b) => {
         await b.goto();                       // abre o app com localStorage limpo
         await b.card('Anna');
         await b.figs(SENHAS.anna);
         assert.equal(await b.view(), 'view-tasks');
     });

   Cada teste sobe seu próprio Chrome (perfil novo, localStorage limpo),
   numa porta de depuração sorteada, e fecha o Chrome no final.
   O app é servido por um servidor local (http://localhost), porque o service
   worker não funciona por file://. O Firebase é o de mentira (lib/fake-firebase.js),
   já logado e com a coleção "tarefas" começando com o catálogo de teste
   (lib/catalogo.mjs); await b.setCatalog(...) troca as tarefas "na nuvem" no meio do teste.
   Por padrão a janela simula um celular (390 x 844).
   ============================================================ */

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { serve } from './server.mjs';
import { catalogoTeste, docsDe } from './catalogo.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, '..', '..');
/** O app aberto direto do arquivo (sem servidor). */
export const FILE_URL = pathToFileURL(join(REPO_ROOT, 'index.html')).href;
// B7-01: Firebase de mentira no lugar do SDK de verdade (ver lib/fake-firebase.js).
const FAKE_FIREBASE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fake-firebase.js'), 'utf8');
const FIREBASE_ROUTES = {
  '/vendor/firebase/firebase-app-compat.js': FAKE_FIREBASE,
  '/vendor/firebase/firebase-auth-compat.js': '/* fake: tudo está em firebase-app-compat.js */',
  '/vendor/firebase/firebase-firestore-compat.js': '/* fake: tudo está em firebase-app-compat.js */',
};

// Windows: caminho padrão do Chrome. Ajuste com a variável CHROME_PATH se o seu for outro.
const CHROME_PATH = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** Senhas padrão do primeiro uso (js/store.js). */
export const SENHAS = {
  anna: ['🐶', '🐱', '🐰'],
  laura: ['🦁', '🐸', '🐼'],
  pin: '1234',
};

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Seletor da tela visível no momento (as outras ficam com [hidden]). */
const V = '.view:not([hidden])';
const J = JSON.stringify;

async function getWsUrl(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch (_) { /* Chrome ainda subindo */ }
    await sleep(250);
  }
  throw new Error(`Chrome não respondeu a tempo na porta ${port}`);
}

/**
 * Sobe um Chrome headless, conecta via CDP e chama fn(b) com os utilitários abaixo.
 * opts: { width, height, mobile, shotsDir,
 *         catalogo (tarefas iniciais "na nuvem", no formato de lib/catalogo.mjs; null = nenhuma),
 *         realFirebase (true = SDK de verdade em vendor/; padrão: lib/fake-firebase.js) }
 */
export async function withBrowser(fn, opts = {}) {
  const port = 9500 + Math.floor(Math.random() * 400);
  const width = opts.width || 390;
  const height = opts.height || 844;
  const mobile = opts.mobile !== false;
  const shotsDir = opts.shotsDir || join(REPO_ROOT, 'tests', '.shots');
  const profileDir = mkdtempSync(join(tmpdir(), 'tarefinhas-test-'));
  const seedDocs = (c) => (c === null ? {} : docsDe(c === undefined ? catalogoTeste() : c));
  const fakeApp = (c) => `window.__FAKE_SEED__ = ${JSON.stringify(seedDocs(c))};\n${FAKE_FIREBASE}`;
  const server = await serve(undefined, opts.realFirebase ? {} : {
    ...FIREBASE_ROUTES, '/vendor/firebase/firebase-app-compat.js': fakeApp(opts.catalogo),
  });

  const chrome = spawn(CHROME_PATH, [
    '--headless=new', `--remote-debugging-port=${port}`, '--no-first-run', '--disable-gpu',
    `--user-data-dir=${profileDir}`, 'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  try {
    ws = new WebSocket(await getWsUrl(port));
    await new Promise((res, rej) => {
      ws.addEventListener('open', res);
      ws.addEventListener('error', rej);
    });

    let id = 0;
    const pending = new Map();
    const consoleErrors = [];
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
      if (d.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      }
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
        consoleErrors.push(d.params.args.map((a) => a.value || a.description).join(' '));
      }
    });
    const send = (method, params = {}) => new Promise((res) => {
      const i = ++id;
      pending.set(i, res);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    const ev = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) {
        throw new Error(`ev() falhou: ${expr.slice(0, 200)} -> ${J(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)}`);
      }
      return r.result?.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    const setViewport = (w, h, isMobile = mobile) =>
      send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: isMobile ? 2 : 1, mobile: isMobile });
    await setViewport(width, height);

    // ---------- Utilitários genéricos ----------
    const click = (sel) => ev(`document.querySelector(${J(sel)}).click()`);
    const clickText = (sel, text) =>
      ev(`[...document.querySelectorAll(${J(sel)})].find(e=>e.textContent.includes(${J(text)})).click()`);
    const setValue = (sel, value) => ev(`(()=>{const i=document.querySelector(${J(sel)}); i.value=${J(value)};
      i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));})()`);
    const shot = async (name) => {
      mkdirSync(shotsDir, { recursive: true });
      const r = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(shotsDir, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    };

    /** Abre o app com o localStorage limpo (dados padrão do primeiro uso). */
    const goto = async (url = server.url) => {
      await send('Page.navigate', { url });
      await sleep(700);
      await ev('localStorage.clear()').catch(() => {});
      await send('Page.navigate', { url });
      await sleep(1000);
    };
    const reload = async () => { await ev('location.reload()'); await sleep(1000); };

    // ---------- Utilitários do Tarefinhas ----------
    const view = () => ev(`document.querySelector('${V}').id`);
    const h1 = () => ev(`document.querySelector('${V} h1').textContent`);
    const hint = () => ev(`document.querySelector('${V} .hint').textContent`);
    const toast = () => ev(`document.getElementById('toast').textContent`);
    const stored = () => ev(`JSON.parse(localStorage.getItem('tarefinhas:v1'))`);
    /** A tela visível não tem "null"/"undefined" escrito por engano? (Achado no B5-03.)
        Sem \b de propósito: o textContent junta os textos sem espaço ("dezembronull"). */
    const cleanText = () => ev(`!/null|undefined|NaN/.test(document.querySelector('${V}').textContent)`);

    /** Toca no cartão de perfil da tela inicial que contém esse nome. */
    const card = async (name) => {
      await ev(`[...document.querySelectorAll('.profile-card')].find(c=>c.textContent.includes(${J(name)})).click()`);
      await sleep(150);
    };
    /** Toca nos bichinhos, em ordem, na tela visível, e espera a conferência. */
    const figs = async (list) => {
      for (const f of list) { await ev(`document.querySelector('${V} [aria-label="Bichinho ${f}"]').click()`); await sleep(60); }
      await sleep(400);
    };
    /** Digita números no teclado do PIN da tela visível e espera a conferência. */
    const digits = async (str) => {
      for (const d of str) { await ev(`document.querySelector('${V} .pin-btn[aria-label="${d}"]').click()`); await sleep(50); }
      await sleep(400);
    };
    /** Entra na área do responsável a partir da tela inicial. */
    const parentLogin = async (pin = SENHAS.pin) => {
      await click('.profile-card.is-parent'); await sleep(150);
      await digits(pin);
    };
    const exit = async () => { await click(`${V} .btn-exit`); await sleep(350); };
    const back = async () => { await ev('history.back()'); await sleep(450); };

    const b = {
      send, ev, click, clickText, setValue, shot, sleep, setViewport, goto, reload,
      view, h1, hint, toast, stored, cleanText, card, figs, digits, parentLogin, exit, back,
      consoleErrors, port, server,
      /** Troca as tarefas "na nuvem" (catálogo de teste; null = nenhuma; undefined = o padrão).
          Chega ao app aberto em tempo real, e vale também para os próximos goto(). */
      setCatalog: async (c) => {
        server.setRoute('/vendor/firebase/firebase-app-compat.js', fakeApp(c));
        await ev(`window.__fakeFirestore && window.__fakeFirestore.setCollection('tarefas', ${JSON.stringify(seedDocs(c))})`);
      },
      setRoute: (path, body) => server.setRoute(path, body),
    };
    await fn(b);
  } finally {
    try { ws?.close(); } catch (_) { /* ignorado */ }
    try { chrome.kill(); } catch (_) { /* ignorado */ }
    await server.close().catch(() => {});
    await sleep(300);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) { /* Chrome ainda soltando arquivos */ }
  }
}
