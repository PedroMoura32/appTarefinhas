/* B7-05: perfis e senhas (inclusive o PIN) sincronizados pelo Firestore.
   O "outro aparelho" é simulado gravando direto no Firestore de mentira. */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic, eqJSON } from './lib/logic.mjs';

// ---------- Regras (Node) ----------
{
  const { Store } = loadLogic();
  const s = Store.load();
  const docs = Store.profileDocsFromState(s);
  eqJSON(Object.keys(docs), ['filhaAnna', 'filhaLaura', 'filhaIsabela', 'pais']);
  eqJSON(docs.pais, { nome: 'Responsável', avatar: '🔒', cor: '#d9d2e3', senha: '1234' }, 'PIN vai junto');
  eqJSON(docs.filhaAnna.senha, SENHAS.anna);
  assert.equal('senha' in docs.filhaIsabela, false, 'Isabela não tem senha própria');

  const changed = Store.applyCloudProfiles(s, [
    { _id: 'filhaLaura', nome: 'Laurinha', avatar: '🦋', cor: '#b8e6c1', senha: ['🐷', '🐢', '🦄'] },
    { _id: 'pais', nome: 'Responsável', avatar: '🔒', cor: '#d9d2e3', senha: '9876' },
    { _id: 'filhaAnna', nome: '', cor: 'azul', senha: ['🐶', 'x', '🐰'] }, // tudo inválido: fica o do aparelho
    { _id: 'perfil-que-nao-existe', nome: 'X' },
  ]);
  assert.equal(changed, true);
  const laura = s.profiles.find((p) => p.id === 'filhaLaura');
  eqJSON([laura.name, laura.avatar, laura.color, laura.secret.value], ['Laurinha', '🦋', '#b8e6c1', ['🐷', '🐢', '🦄']]);
  assert.equal(s.profiles.find((p) => p.id === 'pais').secret.value, '9876');
  const anna = s.profiles.find((p) => p.id === 'filhaAnna');
  eqJSON([anna.name, anna.color, anna.secret.value], ['Anna', '#ffb3c7', SENHAS.anna], 'campos inválidos ignorados');
  assert.equal(s.profiles.find((p) => p.id === 'filhaLaura').level, 2, 'nível continua vindo do código');
}

// ---------- App ----------
const dump = (b) => b.ev('window.__fakeFirestore.dump()');
const otherDevice = (b, id, data) => b.ev(`window.__fakeFirestore.setDoc('perfis', ${JSON.stringify(id)}, ${JSON.stringify(data)})`);
const homeNames = (b) => b.ev(`[...document.querySelectorAll('.profile-card .profile-name')].map(n => n.textContent)`);

await withBrowser(async (b) => {
  await b.goto();
  await b.sleep(400);
  await b.ev('window.confirm = () => true');
  await b.parentLogin();

  // Antes do botão: cada aparelho com os seus; editar não vai para a nuvem
  assert.ok(await b.ev(`!!document.getElementById('profiles-upload')`), 'botão para começar a sincronizar');
  await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaAnna"] .edit-profile').click()`);
  await b.setValue('#profile-name', 'Aninha');
  await b.click('#save-profile-btn');
  await b.sleep(200);
  assert.equal((await dump(b)).perfis, undefined, 'sem o botão, nada vai para a nuvem');

  // "Usar os perfis e senhas deste aparelho em todos"
  await b.ev('window.confirm = () => false');
  await b.click('#profiles-upload');
  await b.sleep(150);
  assert.equal((await dump(b)).perfis, undefined, 'cancelou: não envia');
  await b.ev('window.confirm = () => true');
  await b.click('#profiles-upload');
  await b.sleep(300);
  let perfis = (await dump(b)).perfis;
  eqJSON(Object.keys(perfis).sort(), ['filhaAnna', 'filhaIsabela', 'filhaLaura', 'pais']);
  assert.equal(perfis.filhaAnna.nome, 'Aninha', 'foram os valores deste aparelho');
  assert.equal(perfis.pais.senha, '1234');
  assert.match(await b.toast(), /iguais em todos os aparelhos/);
  assert.match(await b.ev(`document.getElementById('profiles-sync').textContent`), /iguais em todos os aparelhos/);
  assert.equal(await b.ev(`!!document.getElementById('profiles-upload')`), false, 'depois de sincronizar, o botão some');

  // Editar aqui -> vai para a nuvem
  await b.ev(`document.querySelector('#manage-profiles [data-profile-id="filhaLaura"] .edit-profile').click()`);
  await b.click('[data-color="#b8e6c1"]');
  await b.click('#save-profile-btn');
  await b.sleep(200);
  assert.equal((await dump(b)).perfis.filhaLaura.cor, '#b8e6c1', 'cor nova na nuvem');

  // Trocar a senha de bichinhos aqui -> vai para a nuvem
  await b.ev(`document.querySelector('#manage-secrets [data-profile-id="filhaAnna"] .btn').click()`);
  await b.sleep(200);
  await b.figs(['🐷', '🐢', '🦄']);
  await b.figs(['🐷', '🐢', '🦄']);
  await b.sleep(150);
  eqJSON((await dump(b)).perfis.filhaAnna.senha, ['🐷', '🐢', '🦄'], 'senha nova da Anna na nuvem');
  await b.exit();

  // Outro aparelho troca o PIN -> aqui o antigo para de funcionar e o novo funciona
  perfis = (await dump(b)).perfis;
  await otherDevice(b, 'pais', { ...perfis.pais, senha: '9876' });
  await b.sleep(250);
  await b.parentLogin('1234');
  assert.equal(await b.view(), 'view-unlock', 'PIN antigo não abre mais');
  await b.digits('9876');
  assert.equal(await b.view(), 'view-parent', 'PIN trocado no outro aparelho vale aqui');
  await b.exit();

  // Outro aparelho troca nome e senha da Laura -> tela inicial e senha seguem
  await otherDevice(b, 'filhaLaura', { ...perfis.filhaLaura, nome: 'Laurinha', senha: ['🐵', '🐙', '🦊'] });
  await b.sleep(250);
  assert.ok((await homeNames(b)).includes('Laurinha'), 'nome novo na tela inicial, sem reabrir');
  await b.card('Laurinha');
  await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-unlock', 'senha antiga da Laura não abre');
  await b.figs(['🐵', '🐙', '🦊']);
  assert.equal(await b.view(), 'view-tasks', 'senha nova da Laura abre');
  await b.exit();

  // Dado quebrado na nuvem não estraga o perfil
  await otherDevice(b, 'filhaAnna', { nome: '', avatar: '', cor: 'rosa', senha: ['a'] });
  await b.sleep(250);
  assert.ok((await homeNames(b)).includes('Aninha'), 'nome inválido ignorado');

  // Reabrir: continua seguindo a nuvem
  await b.reload();
  await b.sleep(400);
  assert.ok((await homeNames(b)).includes('Laurinha'));
  await b.parentLogin('9876');
  assert.equal(await b.view(), 'view-parent');
  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { firestore: true });

console.log('OK — nuvem-perfis');
