/* Servidor estático mínimo para testes que precisam de http://localhost
   (o service worker não funciona com o app aberto por file://).
   setOnline(false) faz o servidor derrubar as conexões, simulando o celular sem internet.
   setRoute(caminho, texto) troca o conteúdo de um caminho (null = 404); o harness usa
   para entregar o Firebase de mentira com as tarefas de teste. */

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { REPO_ROOT } from './harness.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
};

export async function serve(root = REPO_ROOT, routes = {}) {
  let online = true;
  const overrides = new Map(Object.entries(routes));
  const server = http.createServer(async (req, res) => {
    if (!online) { req.socket.destroy(); return; }
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    if (overrides.has(path)) {
      const body = overrides.get(path);
      if (body === null) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/plain; charset=utf-8' });
      res.end(body);
      return;
    }
    const file = normalize(join(root, path));
    if (!file.startsWith(normalize(root))) { res.writeHead(403); res.end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch (_) {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://localhost:${server.address().port}/`,
    setOnline: (value) => { online = value; },
    setRoute: (path, body) => { overrides.set(path, body); },
    close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }),
  };
}
