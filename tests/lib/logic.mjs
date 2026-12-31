/* Carrega js/util.js, js/store.js e js/tasks.js direto no Node (sem navegador),
   com um localStorage de mentira, para testar as regras rapidamente.

   Atenção: objetos e arrays criados lá dentro vêm de outro "realm" do Node, então
   compare-os com JSON (eqJSON abaixo) em vez de assert.deepStrictEqual.

   loadLogic({ fetch }) permite simular o download do data/tarefas.json. */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { REPO_ROOT } from './harness.mjs';
import { catalogoTexto } from './catalogo.mjs';

export function loadLogic(opts = {}) {
  const data = {};
  const logged = []; // console.error/warn do app ficam aqui, para não poluir a saída
  const ctx = {
    console: {
      log: console.log,
      error: (...args) => logged.push(args.join(' ')),
      warn: (...args) => logged.push(args.join(' ')),
    },
    localStorage: {
      getItem: (k) => (k in data ? data[k] : null),
      setItem: (k, v) => { data[k] = String(v); },
      removeItem: (k) => { delete data[k]; },
    },
    fetch: opts.fetch || (() => Promise.reject(new Error('sem fetch neste teste'))),
    AbortController,
    setTimeout,
    clearTimeout,
  };
  vm.createContext(ctx);
  for (const file of ['util', 'store', 'tasks', 'game']) {
    const code = readFileSync(join(REPO_ROOT, 'js', `${file}.js`), 'utf8')
      // "const Util = ..." no topo vira global do contexto, para os outros arquivos enxergarem
      .replace(/^const (\w+) =/m, 'globalThis.$1 =');
    vm.runInContext(code, ctx, { filename: `${file}.js` });
  }
  return { Util: ctx.Util, Store: ctx.Store, Tasks: ctx.Tasks, Game: ctx.Game, storage: data, logged };
}

/** Store.load() já com o catálogo de teste aplicado (como depois do download na abertura). */
export function loadWithCatalog(Store, catalogo) {
  const s = Store.load();
  Store.useCatalog(s, typeof catalogo === 'string' ? catalogo : catalogoTexto(catalogo));
  return s;
}

export function eqJSON(actual, expected, message) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected), message);
}
