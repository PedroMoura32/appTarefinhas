/* Catálogo de tarefas vindo do data/tarefas.json: leitura do arquivo, IDs fixos,
   junção com as marcações do aparelho, limpeza das marcações órfãs e o que
   acontece quando o download falha. Roda direto no Node (sem navegador). */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './lib/harness.mjs';
import { loadLogic, loadWithCatalog, eqJSON } from './lib/logic.mjs';
import { catalogoTeste, catalogoTexto } from './lib/catalogo.mjs';

const KEY = 'tarefinhas:v1';
const CATALOG_KEY = 'tarefinhas:v1:catalogo';
const today = () => loadLogic().Util.todayISO();

// ---------- O data/tarefas.json de verdade está bom ----------
{
  const { Store } = loadLogic();
  const text = readFileSync(join(REPO_ROOT, 'data', 'tarefas.json'), 'utf8');
  const parsed = Store.parseCatalog(text);
  assert.equal(parsed.error, undefined, `data/tarefas.json abre: ${parsed.error}`);
  eqJSON(parsed.problems, [], 'data/tarefas.json sem itens ignorados');
  const ids = parsed.tasks.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'IDs únicos');
  for (const t of parsed.tasks) {
    assert.ok(t.id.startsWith(`${t.profileId}-`), `ID no padrão perfil-tarefa: ${t.id}`);
  }
  for (const p of ['filha5', 'filha8', 'filha3']) {
    assert.ok(parsed.tasks.some((t) => t.profileId === p), `tem tarefas de ${p}`);
  }
}

// ---------- Formato do arquivo ----------
{
  const { Store } = loadLogic();
  const parse = (tarefas) => Store.parseCatalog(JSON.stringify({ tarefas }));

  const ok = parse({
    filha5: [
      { id: 'filha5-a', icone: '🪥', titulo: ' Dentes ', dias: 'todos' },
      { id: 'filha5-b', titulo: 'Sem ícone e sem dias' },
      { id: 'filha5-c', icone: '📚', titulo: 'Lição', dias: 'seg-sex' },
      { id: 'filha5-d', icone: '⚽', titulo: 'Jogo', dias: 'fim-de-semana' },
      { id: 'filha5-e', icone: '🎒', titulo: 'Mochila', dias: ['qui', 'DOM', 'seg', 'seg', 'sáb'] },
      { id: 'filha5-f', icone: '🌱', titulo: 'Regar', inicio: '2026-12-30', fim: '2027-01-02' },
      { id: 'filha5-g', icone: '🎂', titulo: 'Festa', inicio: '2027-01-10' },
    ],
  });
  eqJSON(ok.problems, []);
  const by = Object.fromEntries(ok.tasks.map((t) => [t.id, t]));
  assert.equal(by['filha5-a'].title, 'Dentes', 'tira espaços do título');
  assert.equal(by['filha5-a'].type, 'fixed');
  eqJSON(by['filha5-a'].days, [1, 2, 3, 4, 5, 6, 0], '"todos"');
  assert.equal(by['filha5-b'].icon, '⭐', 'ícone padrão');
  eqJSON(by['filha5-b'].days, [1, 2, 3, 4, 5, 6, 0], 'sem "dias" = todos os dias');
  eqJSON(by['filha5-c'].days, [1, 2, 3, 4, 5], '"seg-sex"');
  eqJSON(by['filha5-d'].days, [6, 0], '"fim-de-semana"');
  eqJSON(by['filha5-e'].days, [1, 4, 6, 0], 'lista de dias, sem repetir, em ordem');
  assert.equal(by['filha5-f'].type, 'once', 'com "inicio" é avulsa');
  assert.equal(by['filha5-f'].start, '2026-12-30');
  assert.equal(by['filha5-f'].end, '2027-01-02');
  assert.equal(by['filha5-g'].end, '2027-01-10', 'sem "fim": vale só no dia do início');
  assert.equal(by['filha5-a'].profileId, 'filha5', 'perfil vem do grupo');

  // Itens com problema são pulados, um por um, sem derrubar o resto
  const mixed = parse({
    filha5: [
      { id: 'filha5-boa', titulo: 'Boa' },
      { id: 'Filha5 Ruim', titulo: 'ID com maiúscula e espaço' },
      { titulo: 'Sem id' },
      { id: 'filha5-x@1', titulo: 'ID com @' },
      { id: 'filha5-sem-titulo' },
      { id: 'filha5-dia-ruim', titulo: 'x', dias: ['segunda'] },
      { id: 'filha5-dias-vazio', titulo: 'x', dias: [] },
      { id: 'filha5-data-ruim', titulo: 'x', inicio: '30/12/2026', fim: '2027-01-02' },
      { id: 'filha5-ao-contrario', titulo: 'x', inicio: '2027-01-02', fim: '2026-12-30' },
      { id: 'filha5-boa', titulo: 'Repetida' },
      'texto solto',
    ],
    filha9: [{ id: 'filha9-a', titulo: 'Perfil que não existe' }],
    filha8: { id: 'nao-e-lista' },
  });
  eqJSON(mixed.tasks.map((t) => t.id), ['filha5-boa']);
  assert.equal(mixed.tasks[0].title, 'Boa', 'id repetido: vale a primeira');
  assert.equal(mixed.problems.length, 12, `um aviso por item ruim: ${mixed.problems.join(' | ')}`);
  assert.ok(mixed.problems.some((p) => p.includes('filha9')), 'avisa perfil desconhecido');
  assert.ok(mixed.problems.some((p) => p.includes('repetido')), 'avisa id repetido');
  assert.ok(mixed.keepIds.includes('filha5-dia-ruim'), 'tarefa com erro de digitação não perde as marcações');

  // Arquivo que não dá para usar
  for (const [text, msg] of [
    ['{ "tarefas": { "filha5": [ { "id": "a" ', /JSON válido/],
    ['[]', /bloco "tarefas"/],
    ['{"tarefas": {}}', /nenhuma tarefa/],
    ['{"tarefas": {"filha5": [{"titulo": "sem id"}]}}', /nenhuma tarefa válida/],
  ]) {
    assert.match(Store.parseCatalog(text).error || '', msg, `recusa: ${text}`);
  }
}

// ---------- Junção: tarefas do JSON + marcações do aparelho ----------
{
  const { Util, Store, Tasks, storage } = loadLogic();
  const t = Util.todayISO();
  const s = loadWithCatalog(Store);
  assert.equal(s.catalog.status, 'fresh');
  const dentes = s.tasks.find((x) => x.id === 'filha5-dentes');
  const cama = s.tasks.find((x) => x.id === 'filha5-cama');
  Tasks.toggle(s, dentes, t);
  Tasks.toggle(s, cama, t);
  Store.save(s);
  eqJSON(Object.keys(JSON.parse(storage[KEY])).sort(), ['completions', 'profiles', 'schema', 'security', 'stars'],
    'localStorage guarda só o estado do aparelho');

  // O arquivo muda: título editado, "cama" sai, tarefa nova entra
  const novo = catalogoTeste();
  novo.tarefas.filha5 = novo.tarefas.filha5.filter((x) => x.id !== 'filha5-cama');
  novo.tarefas.filha5[0].titulo = 'Escovar os dentinhos';
  novo.tarefas.filha5.push({ id: 'filha5-fruta', icone: '🍎', titulo: 'Comer uma fruta' });
  const s2 = Store.load();
  assert.equal(Store.useCatalog(s2, catalogoTexto(novo)), true, 'percebe que a lista mudou');
  const d2 = s2.tasks.find((x) => x.id === 'filha5-dentes');
  assert.equal(d2.title, 'Escovar os dentinhos', 'lista vem sempre do JSON');
  assert.equal(Tasks.statusFor(s2, d2, t), 'done', 'marcação casada pelo ID sobrevive à edição do título');
  assert.ok(s2.tasks.some((x) => x.id === 'filha5-fruta'), 'tarefa nova aparece');
  assert.equal(Object.keys(s2.completions).some((k) => k.startsWith('filha5-cama')), false, 'marcação de tarefa removida é limpa');
  Store.save(s2);

  // Recarregar o mesmo arquivo não "muda" nada
  const s3 = Store.load();
  assert.equal(Store.useCatalog(s3, catalogoTexto(novo)), false);
}

// ---------- Sem catálogo nenhum ainda, as marcações não são apagadas ----------
{
  const { Util, Store, storage } = loadLogic();
  const t = Util.todayISO();
  const s = Store.load();
  assert.equal(s.catalog.status, 'none');
  eqJSON(s.tasks, [], 'sem catálogo: lista vazia, sem quebrar');
  s.completions[`filha5-dentes@${t}`] = 1;
  Store.save(s);
  const again = Store.load();
  assert.ok(again.completions[`filha5-dentes@${t}`], 'não limpa marcações sem saber quais tarefas existem');
  delete storage[CATALOG_KEY];
}

// ---------- Dados salvos pela versão antiga (tarefas dentro do localStorage) ----------
{
  const { Util, Store, storage } = loadLogic();
  const t = Util.todayISO();
  const fresh = Store.load();
  const old = {
    schema: 1,
    profiles: fresh.profiles,
    tasks: [{ id: 'k3x9a', profileId: 'filha5', type: 'fixed', icon: '🪥', title: 'Escovar', days: [0, 1, 2, 3, 4, 5, 6] }],
    completions: { [`k3x9a@${t}`]: 1 },
    stars: { filha5: { [t]: true } },
    security: { attempts: 0, lockoutUntil: 0 },
  };
  storage[KEY] = JSON.stringify(old);
  const s = Store.load();
  assert.equal('tasks' in JSON.parse(storage[KEY]), false, 'migração tira as tarefas do blob');
  assert.ok(s.completions[`k3x9a@${t}`], 'antes do catálogo chegar, nada é apagado');
  Store.useCatalog(s, catalogoTexto());
  assert.equal(s.completions[`k3x9a@${t}`], undefined, 'marcação de ID antigo é ignorada e limpa');
  assert.equal(s.stars.filha5[t], true, 'estrelas ficam');
  assert.ok(s.tasks.length > 0);
}

// ---------- Arquivo quebrado depois de um bom: mantém a última versão ----------
{
  const { Util, Store, Tasks, logged } = loadLogic();
  const t = Util.todayISO();
  const s = loadWithCatalog(Store);
  Tasks.toggle(s, s.tasks[0], t);
  const n = s.tasks.length;
  assert.equal(Store.useCatalog(s, '{ "tarefas": '), false);
  assert.equal(s.tasks.length, n, 'continua com as tarefas que tinha');
  assert.match(s.catalog.error, /JSON válido/, 'guarda o motivo para mostrar ao responsável');
  assert.ok(Object.keys(s.completions).length > 0, 'não apaga marcações');
  assert.ok(logged.some((m) => m.includes('ignorado')));
}

// ---------- Download (refreshTasks) ----------
{
  const t = today();
  let calls = 0;
  let mode = 'ok';
  const fakeFetch = async (url, init) => {
    calls++;
    assert.equal(url, 'data/tarefas.json');
    assert.equal(init.cache, 'no-store', 'não usa cópia velha do cache HTTP');
    if (mode === 'offline') throw new TypeError('Failed to fetch');
    if (mode === '404') return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => catalogoTexto() };
  };
  const { Store, Tasks } = loadLogic({ fetch: fakeFetch });

  // Primeiro acesso já sem internet: não quebra, só avisa
  mode = 'offline';
  const s0 = Store.load();
  assert.equal(await Store.refreshTasks(s0), false);
  eqJSON(s0.tasks, []);
  assert.match(s0.catalog.error, /Ainda não consegui baixar/);

  // Com internet: baixa, aplica e guarda a cópia
  mode = 'ok';
  const s1 = Store.load();
  assert.equal(await Store.refreshTasks(s1), true);
  assert.equal(s1.catalog.status, 'fresh');
  assert.equal(s1.catalog.error, null);
  Tasks.toggle(s1, s1.tasks[0], t);
  Store.save(s1);

  // Abre de novo sem internet (ou com erro no servidor): usa a cópia guardada
  for (const m of ['offline', '404']) {
    mode = m;
    const s2 = Store.load();
    assert.equal(s2.catalog.status, 'cache', `${m}: começa da cópia`);
    assert.equal(await Store.refreshTasks(s2), false);
    assert.equal(s2.tasks.length, s1.tasks.length, `${m}: mantém as tarefas`);
    assert.equal(Tasks.statusFor(s2, s2.tasks[0], t), 'done', `${m}: mantém a marcação`);
    assert.match(s2.catalog.error, /Sem conexão/);
  }
  assert.equal(calls, 4);
}

console.log('OK — catalogo');
