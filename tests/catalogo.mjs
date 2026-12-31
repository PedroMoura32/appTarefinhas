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
  for (const p of ['filhaAnna', 'filhaLaura']) {
    assert.ok(parsed.tasks.some((t) => t.profileId === p), `tem tarefas de ${p}`);
  }
  assert.equal(parsed.tasks.some((t) => t.profileId === 'filhaIsabela'), false, 'B5-05: Isabela não tem tarefas (é o minijogo)');
  assert.equal((JSON.parse(text).tarefas.filhaIsabela || []).length, 0, 'B5-05: nenhuma tarefa para a Isabela no arquivo (lista vazia pode)');
}

// ---------- B5-05: tarefas para a Isabela no arquivo são ignoradas com aviso ----------
{
  const { Store } = loadLogic();
  const r = Store.parseCatalog(JSON.stringify({ tarefas: {
    filhaAnna: [{ id: 'filhaAnna-a', titulo: 'A', icone: '🪥', dias: 'todos' }],
    filhaIsabela: [{ id: 'filhaIsabela-x', titulo: 'X', icone: '🧸', dias: 'todos' }],
  } }));
  eqJSON(r.tasks.map((t) => t.id), ['filhaAnna-a']);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /filhaIsabela.*minijogo/);
  const vazio = Store.parseCatalog(JSON.stringify({ tarefas: { filhaAnna: [{ id: 'filhaAnna-a', titulo: 'A', icone: '🪥', dias: 'todos' }], filhaIsabela: [] } }));
  eqJSON(vazio.problems, [], 'lista vazia da Isabela não gera aviso');
}

// ---------- Formato do arquivo ----------
{
  const { Store } = loadLogic();
  const parse = (tarefas) => Store.parseCatalog(JSON.stringify({ tarefas }));

  const ok = parse({
    filhaAnna: [
      { id: 'filhaAnna-a', icone: '🪥', titulo: ' Dentes ', dias: 'todos' },
      { id: 'filhaAnna-b', titulo: 'Sem ícone e sem dias' },
      { id: 'filhaAnna-c', icone: '📚', titulo: 'Lição', dias: 'seg-sex' },
      { id: 'filhaAnna-d', icone: '⚽', titulo: 'Jogo', dias: 'fim-de-semana' },
      { id: 'filhaAnna-e', icone: '🎒', titulo: 'Mochila', dias: ['qui', 'DOM', 'seg', 'seg', 'sáb'] },
      { id: 'filhaAnna-f', icone: '🌱', titulo: 'Regar', inicio: '2026-12-30', fim: '2027-01-02' },
      { id: 'filhaAnna-g', icone: '🎂', titulo: 'Festa', inicio: '2027-01-10' },
    ],
  });
  eqJSON(ok.problems, []);
  const by = Object.fromEntries(ok.tasks.map((t) => [t.id, t]));
  assert.equal(by['filhaAnna-a'].title, 'Dentes', 'tira espaços do título');
  assert.equal(by['filhaAnna-a'].type, 'fixed');
  eqJSON(by['filhaAnna-a'].days, [1, 2, 3, 4, 5, 6, 0], '"todos"');
  assert.equal(by['filhaAnna-b'].icon, '⭐', 'ícone padrão');
  eqJSON(by['filhaAnna-b'].days, [1, 2, 3, 4, 5, 6, 0], 'sem "dias" = todos os dias');
  eqJSON(by['filhaAnna-c'].days, [1, 2, 3, 4, 5], '"seg-sex"');
  eqJSON(by['filhaAnna-d'].days, [6, 0], '"fim-de-semana"');
  eqJSON(by['filhaAnna-e'].days, [1, 4, 6, 0], 'lista de dias, sem repetir, em ordem');
  assert.equal(by['filhaAnna-f'].type, 'once', 'com "inicio" é avulsa');
  assert.equal(by['filhaAnna-f'].start, '2026-12-30');
  assert.equal(by['filhaAnna-f'].end, '2027-01-02');
  assert.equal(by['filhaAnna-g'].end, '2027-01-10', 'sem "fim": vale só no dia do início');
  assert.equal(by['filhaAnna-a'].profileId, 'filhaAnna', 'perfil vem do grupo');

  // Itens com problema são pulados, um por um, sem derrubar o resto
  const mixed = parse({
    filhaAnna: [
      { id: 'filhaAnna-boa', titulo: 'Boa' },
      { id: 'filhaAnna ruim', titulo: 'ID com espaço' },
      { titulo: 'Sem id' },
      { id: 'filhaAnna-x@1', titulo: 'ID com @' },
      { id: 'filhaAnna-sem-titulo' },
      { id: 'filhaAnna-dia-ruim', titulo: 'x', dias: ['segunda'] },
      { id: 'filhaAnna-dias-vazio', titulo: 'x', dias: [] },
      { id: 'filhaAnna-data-ruim', titulo: 'x', inicio: '30/12/2026', fim: '2027-01-02' },
      { id: 'filhaAnna-ao-contrario', titulo: 'x', inicio: '2027-01-02', fim: '2026-12-30' },
      { id: 'filhaAnna-boa', titulo: 'Repetida' },
      'texto solto',
    ],
    filha9: [{ id: 'filha9-a', titulo: 'Perfil que não existe' }],
    filhaLaura: { id: 'nao-e-lista' },
  });
  eqJSON(mixed.tasks.map((t) => t.id), ['filhaAnna-boa']);
  assert.equal(mixed.tasks[0].title, 'Boa', 'id repetido: vale a primeira');
  assert.equal(mixed.problems.length, 12, `um aviso por item ruim: ${mixed.problems.join(' | ')}`);
  assert.ok(mixed.problems.some((p) => p.includes('filha9')), 'avisa perfil desconhecido');
  assert.ok(mixed.problems.some((p) => p.includes('repetido')), 'avisa id repetido');
  assert.ok(mixed.keepIds.includes('filhaAnna-dia-ruim'), 'tarefa com erro de digitação não perde as marcações');

  // Arquivo que não dá para usar
  for (const [text, msg] of [
    ['{ "tarefas": { "filhaAnna": [ { "id": "a" ', /JSON válido/],
    ['[]', /bloco "tarefas"/],
    ['{"tarefas": {}}', /nenhuma tarefa/],
    ['{"tarefas": {"filhaAnna": [{"titulo": "sem id"}]}}', /nenhuma tarefa válida/],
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
  const dentes = s.tasks.find((x) => x.id === 'filhaAnna-dentes');
  const cama = s.tasks.find((x) => x.id === 'filhaAnna-cama');
  Tasks.toggle(s, dentes, t);
  Tasks.toggle(s, cama, t);
  Store.save(s);
  eqJSON(Object.keys(JSON.parse(storage[KEY])).sort(), ['completions', 'game', 'order', 'profiles', 'schema', 'security', 'stars'],
    'localStorage guarda só o estado do aparelho');

  // O arquivo muda: título editado, "cama" sai, tarefa nova entra
  const novo = catalogoTeste();
  novo.tarefas.filhaAnna = novo.tarefas.filhaAnna.filter((x) => x.id !== 'filhaAnna-cama');
  novo.tarefas.filhaAnna[0].titulo = 'Escovar os dentinhos';
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-fruta', icone: '🍎', titulo: 'Comer uma fruta' });
  const s2 = Store.load();
  assert.equal(Store.useCatalog(s2, catalogoTexto(novo)), true, 'percebe que a lista mudou');
  const d2 = s2.tasks.find((x) => x.id === 'filhaAnna-dentes');
  assert.equal(d2.title, 'Escovar os dentinhos', 'lista vem sempre do JSON');
  assert.equal(Tasks.statusFor(s2, d2, t), 'done', 'marcação casada pelo ID sobrevive à edição do título');
  assert.ok(s2.tasks.some((x) => x.id === 'filhaAnna-fruta'), 'tarefa nova aparece');
  assert.equal(Object.keys(s2.completions).some((k) => k.startsWith('filhaAnna-cama')), false, 'marcação de tarefa removida é limpa');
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
  s.completions[`filhaAnna-dentes@${t}`] = 1;
  Store.save(s);
  const again = Store.load();
  assert.ok(again.completions[`filhaAnna-dentes@${t}`], 'não limpa marcações sem saber quais tarefas existem');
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
    tasks: [{ id: 'k3x9a', profileId: 'filhaAnna', type: 'fixed', icon: '🪥', title: 'Escovar', days: [0, 1, 2, 3, 4, 5, 6] }],
    completions: { [`k3x9a@${t}`]: 1 },
    stars: { filhaAnna: { [t]: true } },
    security: { attempts: 0, lockoutUntil: 0 },
  };
  storage[KEY] = JSON.stringify(old);
  const s = Store.load();
  assert.equal('tasks' in JSON.parse(storage[KEY]), false, 'migração tira as tarefas do blob');
  assert.ok(s.completions[`k3x9a@${t}`], 'antes do catálogo chegar, nada é apagado');
  Store.useCatalog(s, catalogoTexto());
  assert.equal(s.completions[`k3x9a@${t}`], undefined, 'marcação de ID antigo é ignorada e limpa');
  assert.equal(s.stars.filhaAnna[t], true, 'estrelas ficam');
  assert.ok(s.tasks.length > 0);
}

// ---------- Ids antigos dos perfis (filha5/filha8/filha3) viram os com nome ----------
{
  const { Util, Store, storage } = loadLogic();
  const t = Util.todayISO();
  const fresh = JSON.parse(JSON.stringify(Store.load()));
  const ren = { filhaAnna: 'filha5', filhaLaura: 'filha8', filhaIsabela: 'filha3' };
  const old = {
    schema: 1,
    profiles: fresh.profiles.map((p) => ({ ...p, id: ren[p.id] || p.id })),
    completions: { [`filha5-dentes@${t}`]: 1, [`filha8-licao@${t}`]: 2 },
    stars: { filha5: { [t]: true }, filha8: { '2026-12-28': true } },
    security: { attempts: 0, lockoutUntil: 0 },
  };
  old.profiles[0].name = 'Aninha';
  storage[KEY] = JSON.stringify(old);
  const s = Store.load();
  eqJSON(s.profiles.map((p) => p.id), ['filhaAnna', 'filhaLaura', 'filhaIsabela', 'pais'], 'ids com nome, sem duplicar perfis');
  assert.equal(s.profiles[0].name, 'Aninha', 'mantém o que foi editado');
  eqJSON(s.stars, { filhaAnna: { [t]: true }, filhaLaura: { '2026-12-28': true } }, 'estrelas acompanham');
  Store.useCatalog(s, catalogoTexto());
  assert.equal(s.completions[`filhaAnna-dentes@${t}`], 1, 'marcação acompanha o novo id da tarefa');
  assert.equal(s.completions[`filhaLaura-licao@${t}`], 2);
  assert.ok(JSON.parse(storage[KEY]).profiles.some((p) => p.id === 'filhaLaura'), 'migração foi salva');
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
