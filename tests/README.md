# Testes do Tarefinhas

Testes de ponta a ponta rodando o app de verdade num Chrome headless (via CDP puro, sem instalar Playwright ou Puppeteer, só o Node 22+ e o Chrome que já está na máquina), mais um arquivo de regras que roda direto no Node. Mesmo modelo dos testes do MouseGame. Não fazem parte do site publicado; servem para rodar localmente antes de publicar uma mudança.

## Como rodar

```
node tests/run-all.mjs             # todos, um de cada vez (~1 min)
node tests/regressao-geral.mjs     # só um arquivo
```

Cada teste sobe seu próprio Chrome com perfil novo (localStorage limpo), numa janela de celular (390 x 844), e não mexe no seu navegador de verdade. Capturas de tela (`b.shot('nome')`) vão para `tests/.shots/`, que fica fora do Git.

Se o Chrome não estiver no caminho padrão do Windows (`C:\Program Files\Google\Chrome\Application\chrome.exe`):

```
set CHROME_PATH=C:\caminho\do\chrome.exe
node tests/run-all.mjs
```

## O que existe hoje

| Arquivo | O que cobre |
| --- | --- |
| `regressao-geral.mjs` | Caminho principal: perfis, senha errada/certa, marcar e desmarcar, recarregar e continuar marcado, Anna presa no perfil, Laura abrindo a Anna, listas isoladas, área parental só com PIN. **Rode depois de qualquer mudança.** |
| `periodos.mjs` | B3-06: campo `periodo` (válido, vazio, ausente, inválido vira aviso sem sumir com a tarefa) e blocos Manhã → Tarde → Noite → A qualquer hora; atrasadas no bloco do topo; arrasto só dentro do bloco; ✅ no bloco feito; estrela do dia; lista corrida quando ninguém tem período. |
| `regras.mjs` | Regras sem navegador (rápido): fixa/avulsa/atrasada, edição de perfis, persistência e dados corrompidos. |
| `catalogo.mjs` | B3-05, sem navegador: leitura da lista de tarefas (formato interno, montado dos documentos da nuvem), itens com erro pulados, junção com as marcações pelo ID, limpeza das órfãs, migração de quem tinha tarefas no localStorage e lista quebrada que mantém a última boa. |
| `pwa.mjs` | Bloco B2: botão voltar do Android, service worker e offline (inclusive as tarefas, pelo banco offline do Firestore), tarefa nova da nuvem chegando com o app no cache, tela de erro amigável. |
| `area-tarefas.mjs` | B3-05/B6-01: lista da nuvem na área do responsável, concluir atrasada, lista mudando na nuvem (entre aberturas e em tempo real, marcação mantida pelo ID, órfãs limpas), aviso de itens ignorados, nuvem vazia e excluir tudo, navegador sem Firestore (só leitura com a lista guardada); aviso da atrasada para a criança. |
| `login.mjs` | B7-01: login da conta da família — aparelho logado abre direto; sem login cai na tela de login (também ao recarregar, voltar e trocar de app); erros em português; sessão persistente; "Sair da conta" na área do responsável; sem SDK o app segue só no aparelho; config e SDK no PRECACHE, `.gitignore` cobrindo segredos. Usa o Firebase de mentira de `lib/fake-firebase.js` (todos os testes usam; `realFirebase: true` troca pelo SDK de verdade). |
| `tema.mjs` | B6-10: botão de tema na tela inicial — segue o aparelho até a primeira troca (e acompanha se ele mudar), 🌙/☀️ com rótulo certo, escolha guardada e mantida ao reabrir, fundo e barra do sistema mudam, vale no app todo, botão só na tela inicial. |
| `abas.mjs` | B7-07: app aberto em dois lugares — as gravações do Firestore de outra aba (chaves `firestore_*` no localStorage) não tiram da área do responsável nem da lista; dados do app mudados em outra aba recarregam e redesenham a tela sem sair; tema de outra aba acompanha. |
| `nuvem-perfis.mjs` | B7-05: perfis e senhas no Firestore — formato dos documentos (PIN junto, Isabela sem senha), dados inválidos ignorados, nada sobe antes do botão, "Usar os perfis e senhas deste aparelho em todos" (com cancelar), editar perfil e trocar senha sobem, PIN e senha trocados em outro aparelho valem aqui na hora, nome novo na tela inicial. |
| `formulario-tarefas.mjs` | B7-04: formulário de tarefas na área do responsável — validação, id criado do nome (sem acento, sem repetir), dias no formato do arquivo, criar/editar/excluir gravando no Firestore, editar mantém dona e ordem e troca fixa↔avulsa limpando os campos, confirmação ao excluir, voltar do Android, a filha vê na hora, aviso quando a nuvem recusa. |
| `nuvem-marcacoes.mjs` | B7-03: marcações e estrelas no Firestore — janela de 14 dias, a nuvem manda dentro da janela, marcar/desmarcar grava campo a campo, marcação de outro aparelho aparece na hora, atrasada não sincroniza pela criança, estrela do dia, responsável vê "X de Y feitas hoje" e "Feita hoje", "Concluir" do responsável sincroniza, primeiro envio do que o aparelho já tinha. O outro aparelho é simulado gravando direto no Firestore de mentira. |
| `nuvem-tarefas.mjs` | B7-02/B7-06: tarefas do Firestore — documentos → lista (ordem mantida, avisos), lista vazia do servidor vale e vazia do cache offline não apaga, `data/tarefas.json` e o código que o lia removidos, persistência offline ligada antes de tudo (com abas sincronizadas), tempo real (criar, mudar, apagar), sem acesso usa a última lista e avisa o responsável. |
| `horario.mjs` | B3-07: bloco do horário de agora — cortes 12h/18h, selo "Agora", rolagem ao abrir (não de manhã nem com atrasada), bloco passado completo apagado e riscado, troca sozinha na virada. O horário é simulado trocando o fuso do Chrome. |
| `minijogo.mjs` | B5-05: minijogo da Isabela — regras no Node (10 sequências de 2 a 6 bichinhos, sem repetir, erro não avança, descanso de 5 min, dados tortos) e a tela no Chrome: abre direto, modelo em cima e campos alinhados embaixo, piscada vermelha e som no erro, campo verde no acerto, confete, continua de onde parou e descanso que sobrevive a recarregar. |
| `ordem.mjs` | B6-04: reorganizar segurando o puxador ⠿ — regras da ordem salva por filha (tarefa nova no fim, escondidas no lugar, atrasada no topo) e arrasto real com o mouse na lista da Laura e na grade da Anna. |
| `area-senhas-perfis.mjs` | B3-03/B3-04: trocar bichinhos e PIN; editar nome, avatar e cor. |
| `confete.mjs` | B5-02: confete ao marcar, maior no dia completo, nada ao desmarcar/na atrasada, respeita "reduzir movimento". |
| `v2-estrelas-isabela.mjs` | B5-01/B5-03: estrela do dia e semana; perfil da Isabela (abre com a Laura ou o responsável e vai ao minijogo; sai sem senha) e migração de quem já tinha o app. |
| `acesso-bloqueio.mjs` | B4-02: hierarquia das chaves, trava de 5 erros (inclusive depois de recarregar), bloqueio por inatividade (com o tempo encurtado só no teste), app em segundo plano e dados corrompidos no navegador. |

`lib/harness.mjs` sobe o Chrome e dá os utilitários (`goto`, `card`, `figs`, `digits`, `parentLogin`, `exit`, `back`, `view`, `h1`, `hint`, `toast`, `stored`, `setValue`, `shot`...). `lib/server.mjs` é o servidor local onde todos os testes de navegador rodam (o service worker não funciona por `file://`); ele entrega o Firebase de mentira (`lib/fake-firebase.js`, já logado, com o Firestore guardado no localStorage) no lugar do SDK, com a coleção `tarefas` começando com o catálogo de teste de `lib/catalogo.mjs` (avulsas em datas relativas a hoje). `await b.setCatalog(...)` troca as tarefas "na nuvem" no meio do teste e chega ao app em tempo real (`null` = nenhuma tarefa). O `withBrowser(fn, { catalogo })` escolhe as tarefas iniciais; `{ realFirebase: true }` usa o SDK de verdade. `lib/logic.mjs` carrega as regras no Node.

## Escrevendo um teste novo

```js
import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';

await withBrowser(async (b) => {
  await b.goto();
  await b.card('Anna');
  await b.figs(SENHAS.anna);
  assert.equal(await b.view(), 'view-tasks');
});

console.log('OK — nome-do-teste');
```

Dicas que evitam teste falso:

- As telas que não estão à vista continuam no DOM (só ficam com `hidden`). Use os utilitários do harness, que já procuram só na tela visível, ou o seletor `.view:not([hidden])`.
- A senha é conferida ~180 ms depois do último toque; `figs()` e `digits()` já esperam isso.
- No Node, `loadWithCatalog(Store)` (de `lib/logic.mjs`) devolve o estado já com o catálogo de teste, como depois do download na abertura.
- Compare objetos vindos de `lib/logic.mjs` com `eqJSON`, não com `deepStrictEqual` (eles vêm de outro "realm" do Node).
