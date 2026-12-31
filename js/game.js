/* Minijogo de repetir a sequência de bichinhos (B5-05), do perfil da Isabela.
 *
 * Regras (sem tela; a tela fica no js/app.js):
 * - 10 sequências: 2, 2, 3, 3, 4, 4, 5, 5, 6 e 6 bichinhos, sorteados de Store.ANIMALS,
 *   sem repetir bichinho dentro da mesma sequência e sem repetir a sequência anterior.
 * - Ela copia a sequência (que fica sempre à vista) posição por posição: acerto trava a
 *   posição e libera a próxima; erro só avisa e ela tenta de novo (sem pontos, sem trava).
 * - Ao terminar as 10, o jogo descansa por REST_MS e depois um jogo novo é sorteado.
 * - O progresso fica salvo no aparelho (state.game[profileId]): se o jogo for
 *   interrompido, continua de onde parou na próxima abertura.
 */
const Game = (() => {
  'use strict';

  const SIZES = [2, 2, 3, 3, 4, 4, 5, 5, 6, 6];
  const REST_MS = 5 * 60 * 1000; // a validar com o Pedro: é só ponto de partida

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  /** Sorteia `size` bichinhos diferentes entre si. */
  function pick(size, rand) {
    const pool = [...Store.ANIMALS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, size);
  }

  /** As 10 sequências de um jogo novo; duas seguidas nunca são iguais. */
  function newPlan(rand = Math.random) {
    const plan = [];
    for (const size of SIZES) {
      let seq = pick(size, rand);
      for (let tries = 0; plan.length && seq.join() === plan[plan.length - 1].join() && tries < 20; tries++) {
        seq = pick(size, rand);
      }
      plan.push(seq);
    }
    return plan;
  }

  /** O plano salvo ainda serve? (dado torto no aparelho vira um jogo novo, sem quebrar) */
  function validPlan(plan) {
    return Array.isArray(plan) && plan.length === SIZES.length
      && plan.every((seq, i) => Array.isArray(seq) && seq.length === SIZES[i]
        && seq.every((a) => Store.ANIMALS.includes(a)) && new Set(seq).size === seq.length);
  }

  /**
   * Situação do jogo agora:
   *   { mode: 'rest', restUntil }                     — descansando depois de terminar;
   *   { mode: 'play', round, total, sequence, filled } — jogando (round começa em 0).
   * Prepara um jogo novo quando precisa (primeira vez, dado torto ou fim do descanso).
   */
  function current(state, profileId, now = Date.now(), rand = Math.random) {
    if (!isObject(state.game)) state.game = {};
    let g = state.game[profileId];
    if (!isObject(g)) g = state.game[profileId] = {};

    if (Number.isFinite(g.restUntil) && g.restUntil > now) return { mode: 'rest', restUntil: g.restUntil };

    const ok = validPlan(g.plan) && Number.isInteger(g.round) && g.round >= 0 && g.round < SIZES.length
      && Number.isInteger(g.filled) && g.filled >= 0 && g.filled < g.plan[g.round].length;
    if (!ok) {
      state.game[profileId] = g = { plan: newPlan(rand), round: 0, filled: 0, restUntil: 0 };
    }
    return { mode: 'play', round: g.round, total: SIZES.length, sequence: g.plan[g.round], filled: g.filled };
  }

  /**
   * Tocou num bichinho. Devolve:
   *   'wrong'     — não é o da posição atual (nada muda);
   *   'right'     — acertou a posição, a próxima foi liberada;
   *   'roundDone' — acertou a última posição; a próxima sequência já está pronta;
   *   'gameDone'  — terminou a última sequência; o jogo entra em descanso;
   *   null        — o jogo não está em andamento (descansando).
   */
  function tap(state, profileId, animal, now = Date.now(), rand = Math.random) {
    const s = current(state, profileId, now, rand);
    if (s.mode !== 'play') return null;
    const g = state.game[profileId];
    if (animal !== s.sequence[s.filled]) return 'wrong';
    g.filled += 1;
    if (g.filled < s.sequence.length) return 'right';
    if (g.round + 1 < SIZES.length) {
      g.round += 1;
      g.filled = 0;
      return 'roundDone';
    }
    state.game[profileId] = { plan: null, round: 0, filled: 0, restUntil: now + REST_MS };
    return 'gameDone';
  }

  return { SIZES, REST_MS, newPlan, current, tap };
})();
