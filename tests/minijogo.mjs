/* Minijogo de repetir os bichinhos, no perfil da Isabela (B5-05).
   Primeiro as regras no Node (js/game.js), depois a tela no Chrome. */

import assert from 'node:assert/strict';
import { loadLogic, eqJSON } from './lib/logic.mjs';
import { withBrowser, SENHAS } from './lib/harness.mjs';

const ISA = 'filhaIsabela';

// ---------- Regras (sem navegador) ----------
{
  const { Store, Game } = loadLogic();

  // 10 sequências: 2, 2, 3, 3, 4, 4, 5, 5, 6, 6; sem bichinho repetido; todas do painel
  assert.deepEqual([...Game.SIZES], [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  for (let n = 0; n < 200; n++) {
    const plan = Game.newPlan();
    eqJSON(plan.map((s) => s.length), [...Game.SIZES]);
    for (const seq of plan) {
      assert.equal(new Set(seq).size, seq.length, 'sem repetir bichinho na sequência');
      assert.ok(seq.every((a) => Store.ANIMALS.includes(a)), 'só bichinhos do painel da senha');
    }
    for (let i = 1; i < plan.length; i++) {
      assert.notEqual(plan[i].join(), plan[i - 1].join(), 'cada vez com bichinhos diferentes');
    }
  }
  // As duas vezes de um mesmo tamanho saem diferentes mesmo com um sorteio "viciado"
  let k = 0;
  const stuck = () => [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.9][k++ % 12];
  const p2 = Game.newPlan(stuck);
  for (let i = 1; i < p2.length; i++) assert.notEqual(p2[i].join(), p2[i - 1].join());

  // Jogo completo: erro não muda nada; acerto trava e avança; fim entra em descanso
  const s = Store.load();
  const t0 = 1_000_000;
  let st = Game.current(s, ISA, t0);
  assert.equal(st.mode, 'play');
  assert.equal(st.round, 0);
  assert.equal(st.filled, 0);
  assert.equal(st.sequence.length, 2);

  const wrongFor = (seq, pos) => Store.ANIMALS.find((a) => a !== seq[pos]);
  const results = [];
  for (let round = 0; round < 10; round++) {
    st = Game.current(s, ISA, t0);
    assert.equal(st.round, round);
    assert.equal(st.sequence.length, Game.SIZES[round]);
    for (let pos = 0; pos < st.sequence.length; pos++) {
      assert.equal(Game.tap(s, ISA, wrongFor(st.sequence, pos), t0), 'wrong');
      assert.equal(Game.current(s, ISA, t0).filled, pos, 'erro não avança nem volta');
      results.push(Game.tap(s, ISA, st.sequence[pos], t0));
    }
  }
  assert.equal(results.filter((r) => r === 'roundDone').length, 9, '9 rodadas concluídas');
  assert.equal(results.at(-1), 'gameDone', 'a última encerra o jogo');
  assert.equal(results.filter((r) => r === 'right').length, 40 - 10);

  // Descanso de ~5 min; depois um jogo novo
  assert.equal(Game.REST_MS, 5 * 60 * 1000);
  eqJSON(Game.current(s, ISA, t0 + 1000), { mode: 'rest', restUntil: t0 + Game.REST_MS });
  assert.equal(Game.tap(s, ISA, '🐶', t0 + 1000), null, 'descansando não joga');
  st = Game.current(s, ISA, t0 + Game.REST_MS + 1);
  assert.equal(st.mode, 'play');
  assert.equal(st.round, 0, 'depois do descanso começa de novo');

  // Dados tortos no aparelho viram um jogo novo, sem quebrar
  for (const bad of [null, 5, 'x', { plan: [['🐶']], round: 0, filled: 0 }, { plan: Game.newPlan(), round: 99, filled: 0 },
    { plan: Game.newPlan(), round: 0, filled: 7 }, { plan: Game.newPlan().map(() => ['👽', '👾']), round: 0, filled: 0 }]) {
    const s2 = Store.load();
    s2.game = { [ISA]: bad };
    const r = Game.current(s2, ISA, t0);
    assert.equal(r.mode, 'play');
    assert.equal(r.round, 0);
  }
  const s3 = Store.load();
  s3.game = 'quebrado';
  assert.equal(Game.current(s3, ISA, t0).mode, 'play');

  // O progresso entra no que é salvo e volta ao recarregar; Isabela tem modo minijogo
  const { Store: S4, Game: G4, storage } = loadLogic();
  const s4 = S4.load();
  const seq = G4.current(s4, ISA).sequence;
  G4.tap(s4, ISA, seq[0]);
  S4.save(s4);
  const saved = JSON.parse(storage['tarefinhas:v1']);
  assert.equal(saved.game[ISA].filled, 1);
  assert.equal(saved.profiles.find((p) => p.id === ISA).mode, 'game');
  assert.equal(saved.profiles.find((p) => p.id === 'filhaAnna').mode, undefined, 'Anna segue com tarefas');
}

// ---------- Tela ----------
const V = '#view-game';
const state = (b) => b.ev(`JSON.parse(localStorage.getItem('tarefinhas:v1')).game.${ISA}`);
const confetti = (b) => b.ev(`(() => { const c = document.getElementById('confetti'); return c ? Number(c.dataset.count) : 0; })()`);
const tapAnimal = (b, a) => b.click(`${V} .figure-btn[aria-label="Bichinho ${a}"]`);
const model = (b) => b.ev(`[...document.querySelectorAll('${V} .game-model .game-cell')].map(c => c.textContent)`);
const slots = (b) => b.ev(`[...document.querySelectorAll('${V} .game-slots .game-cell')].map(c => ({
  text: c.textContent, ok: c.classList.contains('ok'), now: c.classList.contains('now'), wrong: c.classList.contains('wrong') }))`);

await withBrowser(async (b) => {
  await b.goto();
  await b.setViewport(390, 900);

  // Abre direto o minijogo, pela senha da Laura (ou do responsável), sem lista de tarefas
  await b.card('Isabela'); await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-game', 'vai direto ao minijogo');
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task').length`), 0, 'sem lista de tarefas');
  assert.equal(await b.ev(`!!document.querySelector('${V} .btn-exit')`), true);
  assert.equal(await b.ev(`document.querySelectorAll('${V} .figure-btn').length`), 12, 'painel dos bichinhos da senha');
  assert.ok(await b.cleanText());

  // Sequência em cima, campos embaixo, um sob o outro (mesmas colunas)
  let seq = await model(b);
  assert.equal(seq.length, 2, 'começa com 2 bichinhos');
  const geo = await b.ev(`(() => {
    const m = [...document.querySelectorAll('${V} .game-model .game-cell')].map(c => c.getBoundingClientRect());
    const s = [...document.querySelectorAll('${V} .game-slots .game-cell')].map(c => c.getBoundingClientRect());
    const pad = document.querySelector('${V} .figure-pad').getBoundingClientRect();
    return { aligned: m.every((r, i) => Math.abs(r.left - s[i].left) < 1 && Math.abs(r.width - s[i].width) < 1),
      above: m.every((r, i) => r.bottom <= s[i].top), padBelow: s[0].bottom <= pad.top };
  })()`);
  assert.deepEqual(geo, { aligned: true, above: true, padBelow: true }, 'modelo em cima, campos alinhados embaixo, painel depois');
  let sl = await slots(b);
  assert.deepEqual(sl.map((x) => x.now), [true, false], 'primeira posição liberada');
  await b.shot('minijogo-inicio');

  // Erro: pisca vermelho, toca um som, nada avança e dá para tentar de novo
  const wrong = await b.ev(`Store.ANIMALS.find(a => !${JSON.stringify(seq)}.includes(a))`);
  await tapAnimal(b, wrong); await b.sleep(60);
  sl = await slots(b);
  assert.equal(sl[0].wrong, true, 'piscada vermelha');
  assert.equal(sl[0].ok, false);
  assert.equal(await b.ev(`window.__tarefinhasBeeps || 0`), 1, 'som curto');
  assert.equal(await b.ev(`[...document.querySelectorAll('${V} .figure-btn')].every(x => !x.disabled)`), true, 'não trava o jogo');
  // o bichinho certo, mas fora de ordem (o da segunda posição), também é erro
  await tapAnimal(b, seq[1]); await b.sleep(60);
  assert.equal((await slots(b))[0].ok, false, 'fora de ordem não conta');

  // Acerto: campo trava verde e libera o próximo
  await tapAnimal(b, seq[0]); await b.sleep(60);
  sl = await slots(b);
  assert.deepEqual(sl[0], { text: seq[0], ok: true, now: false, wrong: false }, 'primeira posição verde e travada');
  assert.equal(sl[1].now, true, 'próxima liberada');
  assert.deepEqual(await model(b), seq, 'a sequência continua à vista');

  // Rodada concluída: confete e a próxima sequência (mesmo tamanho, outros bichinhos)
  await tapAnimal(b, seq[1]); await b.sleep(120);
  assert.ok(await confetti(b) > 0, 'confete ao concluir a rodada');
  assert.equal((await slots(b)).every((x) => x.ok), true, 'mostra a sequência completa verde');
  await b.sleep(1500);
  let next = await model(b);
  assert.equal(next.length, 2, 'cada tamanho é jogado 2 vezes');
  assert.notDeepEqual(next, seq, 'bichinhos diferentes na segunda vez');
  assert.equal((await state(b)).round, 1);

  // Interrompido no meio: sair e voltar continua de onde parou
  await tapAnimal(b, next[0]); await b.sleep(60);
  await b.exit();
  assert.equal(await b.view(), 'view-home', 'sai sem senha (B6-07)');
  await b.reload();
  await b.card('Isabela'); await b.figs(SENHAS.laura);
  assert.deepEqual(await model(b), next, 'mesma sequência depois de recarregar');
  sl = await slots(b);
  assert.deepEqual(sl.map((x) => x.ok), [true, false], 'acerto que já tinha fica');

  // Joga até o fim: tamanhos 2, 3, 4, 5 e 6, duas vezes cada
  await tapAnimal(b, next[1]); await b.sleep(1500);
  const sizes = [2, 2];
  for (let round = 2; round < 10; round++) {
    seq = await model(b);
    sizes.push(seq.length);
    if (round === 8) await b.shot('minijogo-6');
    for (const a of seq) { await tapAnimal(b, a); await b.sleep(40); }
    if (round === 9) break;
    await b.sleep(1450);
  }
  assert.deepEqual(sizes, [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  await b.sleep(150);
  assert.ok(await confetti(b) >= 150, 'confete final, maior');
  assert.match(await b.toast(), /todos os bichinhos/);
  assert.equal((await slots(b)).length, 6, 'mostra a última sequência completa antes do descanso');
  assert.equal((await slots(b)).every((x) => x.ok), true);
  await b.shot('minijogo-fim');
  await b.sleep(1500);

  // Depois de encerrar: descanso de ~5 min, que vale mesmo recarregando o app
  assert.equal(await b.ev(`!!document.getElementById('game-rest')`), true, 'tela de descanso');
  assert.match(await b.ev(`document.getElementById('game-rest-clock').textContent`), /^[45]:\d\d$/);
  assert.equal(await b.ev(`document.querySelectorAll('${V} .figure-btn').length`), 0, 'sem jogo no descanso');
  await b.shot('minijogo-descanso');
  await b.exit();
  await b.reload();
  await b.card('Isabela'); await b.figs(SENHAS.laura);
  assert.equal(await b.ev(`!!document.getElementById('game-rest')`), true, 'recarregar não pula o descanso');

  // Fim do descanso (simulado): abre um jogo novo sozinho, começando com 2
  await b.ev(`(() => { const s = JSON.parse(localStorage.getItem('tarefinhas:v1'));
    s.game.${ISA}.restUntil = Date.now() + 4000; localStorage.setItem('tarefinhas:v1', JSON.stringify(s)); })()`);
  await b.exit();
  await b.reload();
  await b.card('Isabela'); await b.figs(SENHAS.laura);
  assert.equal(await b.ev(`!!document.getElementById('game-rest')`), true);
  await b.sleep(4300);
  assert.equal(await b.ev(`!!document.getElementById('game-rest')`), false, 'descanso acabou');
  assert.equal((await model(b)).length, 2, 'jogo novo começa com 2');

  // O responsável também abre; voltar do Android sai direto
  await b.back();
  assert.equal(await b.view(), 'view-home');
  await b.card('Isabela');
  await b.click('.view:not([hidden]) .link-btn'); await b.sleep(100);
  await b.digits(SENHAS.pin);
  assert.equal(await b.view(), 'view-game', 'responsável abre o minijogo');
  await b.exit();

  // As outras filhas continuam com as tarefas
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-tasks');
  assert.ok(await b.ev(`document.querySelectorAll('#view-tasks .task').length`) > 0);
  await b.exit();

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — minijogo');
