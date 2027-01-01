// B7-07: app aberto em dois lugares (app instalado + aba do Chrome) não derruba ninguém da tela.
// O Firestore offline usa o localStorage para coordenar as abas e grava lá a cada poucos
// segundos; cada gravação chega às outras abas como evento "storage". Antes, qualquer evento
// desses mandava para a tela inicial no meio da área do responsável.
import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

// Simula o aviso que o navegador manda quando OUTRA aba mexe no localStorage.
const fromOtherTab = (b, key, newValue = 'x') => b.ev(`(() => {
  ${key === null ? '' : `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(newValue)});`}
  window.dispatchEvent(new StorageEvent('storage', { key: ${JSON.stringify(key)}, newValue: ${JSON.stringify(newValue)} }));
})()`);

await withBrowser(async (b) => {
  await b.goto();
  await b.parentLogin();
  assert.equal(await b.view(), 'view-parent', 'entrou na área do responsável');

  // ---------- Firestore de outra aba: várias gravações seguidas, como o heartbeat ----------
  for (const key of ['firestore_clients_tarefinhas-7f191_[DEFAULT]_abc', 'firestore_online_state_tarefinhas-7f191_[DEFAULT]',
    'firestore_targets_tarefinhas-7f191_[DEFAULT]_2', 'firestore_sequence_number_tarefinhas-7f191_[DEFAULT]']) {
    await fromOtherTab(b, key, '{"x":1}');
    await b.sleep(100);
  }
  assert.equal(await b.view(), 'view-parent', 'chaves do Firestore não tiram da área do responsável');

  // ---------- Dados do app mudaram em outra aba: recarrega e redesenha, sem sair ----------
  await b.ev(`(() => { const s = JSON.parse(localStorage.getItem('tarefinhas:v1'));
    s.profiles.find(p => p.id === 'filhaLaura').name = 'Laurinha';
    localStorage.setItem('tarefinhas:v1', JSON.stringify(s)); })()`);
  await fromOtherTab(b, 'tarefinhas:v1', await b.ev(`localStorage.getItem('tarefinhas:v1')`));
  await b.sleep(200);
  assert.equal(await b.view(), 'view-parent', 'dados do app em outra aba: continua na área do responsável');
  assert.ok((await b.ev(`document.getElementById('view-parent').textContent`)).includes('Laurinha'), 'redesenhou com o nome novo');

  // ---------- Tema trocado em outra aba acompanha ----------
  await fromOtherTab(b, 'tarefinhas:tema', 'dark');
  assert.equal(await b.ev(`document.documentElement.dataset.theme`), 'dark', 'tema de outra aba aplicado');

  // ---------- Na lista de tarefas também não sai ----------
  await b.exit();
  await b.card('Laurinha'); await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-tasks');
  await fromOtherTab(b, 'firestore_clients_tarefinhas-7f191_[DEFAULT]_def', '{"y":2}');
  await fromOtherTab(b, 'tarefinhas:v1', await b.ev(`localStorage.getItem('tarefinhas:v1')`));
  await b.sleep(200);
  assert.equal(await b.view(), 'view-tasks', 'lista de tarefas continua aberta');

  // ---------- Na tela inicial, dados de outra aba redesenham a grade ----------
  await b.exit();
  await b.ev(`(() => { const s = JSON.parse(localStorage.getItem('tarefinhas:v1'));
    s.profiles.find(p => p.id === 'filhaLaura').name = 'Laura';
    localStorage.setItem('tarefinhas:v1', JSON.stringify(s)); })()`);
  await fromOtherTab(b, 'tarefinhas:v1', await b.ev(`localStorage.getItem('tarefinhas:v1')`));
  await b.sleep(200);
  assert.ok((await b.ev(`document.getElementById('profile-grid').textContent`)).includes('Laura'), 'tela inicial redesenhada');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, {});

console.log('OK — abas');
