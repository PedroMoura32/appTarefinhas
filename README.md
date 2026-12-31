# Tarefinhas

PWA de rotina para as filhas: cada uma tem seu perfil, protegido por senha de figuras, e marca as próprias tarefas. HTML, CSS e JS puros, sem build. Requisitos completos em [docs/REQUISITOS.md](docs/REQUISITOS.md).

## Rodar localmente

Use um servidor local: o service worker só funciona em `https` ou `localhost` (abrindo o `index.html` com dois cliques, `file://`, o app fica sem offline). As tarefas e o resto dos dados vêm da conta da família no Firebase, então o aparelho precisa entrar nela uma vez:

```bash
npx serve .
# ou
python -m http.server 8080
```

Para instalar no Android, publique em HTTPS (ex.: GitHub Pages), abra no Chrome e use "Adicionar à tela inicial".

## Editar as tarefas

As tarefas ficam na nuvem (coleção `tarefas` do Firestore) e são criadas, mudadas e excluídas pelo próprio app, na **Área do Responsável → Tarefas**, de qualquer aparelho conectado à conta da família (B7-04). A mudança aparece em segundos nos outros aparelhos.

- **➕ Nova tarefa para (filha):** abre o formulário com: para quem (Anna ou Laura; a Isabela tem o minijogo), nome, ícone, período do dia (☀️ Manhã, 🌤️ Tarde, 🌙 Noite ou 🕒 A qualquer hora) e tipo.
  - **Fixa (rotina):** escolha os dias da semana (atalhos "Todos os dias", "Seg a Sex", "Fim de semana"). Volta desmarcada todo dia.
  - **Avulsa (com prazo):** escolha início e fim. Se não for feita até o fim, fica como **atrasada** até o responsável concluir.
- **✏️ Editar:** muda nome, ícone, período, tipo, dias ou prazo. A dona da tarefa não muda ao editar, para as marcações e estrelas continuarem certas. A posição na lista também fica.
- **🗑️ Excluir:** pede confirmação e tira a tarefa de todos os aparelhos.
- Uma tarefa nova vai para o fim da lista da filha; ela pode reorganizar arrastando (⠿).
- Cada tarefa ganha um id fixo, criado do nome (ex.: `filhaLaura-estudar-piano`), que aparece em cinza na lista. É por ele que o app lembra o que foi marcado.
- Sem a conta da família conectada no aparelho, a lista aparece só para leitura.

O antigo `data/tarefas.json` serviu só para a importação inicial para a nuvem (B7-02, marca `meta/importacao`) e saiu do projeto no B7-06. No console do Firebase (Firestore → Dados → `tarefas`) cada documento tem como ID o id da tarefa e os campos `perfil`, `tipo` (`fixa`/`avulsa`), `icone`, `titulo`, `dias` ou `inicio`/`fim`, `periodo` e `ordem`. Dá para mexer por lá, mas o formulário é o caminho normal; um documento com erro é pulado e aparece como aviso na Área do Responsável.

### Blocos Manhã, Tarde e Noite

Na tela de cada filha as tarefas aparecem em blocos, sempre nesta ordem: **☀️ Manhã → 🌤️ Tarde → 🌙 Noite → 🕒 A qualquer hora**. Cada bloco tem ícone e cor próprios, para quem ainda não lê, e ganha um ✅ quando tudo nele está feito.

- Os blocos só aparecem depois que pelo menos uma tarefa da filha tiver período. Até lá a lista dela continua corrida, como antes, e dá para etiquetar aos poucos.
- Manhã, Tarde e Noite sempre aparecem; num dia sem tarefa naquele período, o bloco mostra "Nada por aqui hoje 🎈". O bloco "A qualquer hora" só aparece quando tem tarefa sem período no dia.
- As **atrasadas** ficam fora dos períodos, num bloco vermelho **⚠️ Ficou para trás** no topo, antes da Manhã.
- Dentro de cada bloco vale a ordem que a filha montou arrastando (⠿); o arrasto só troca tarefas do mesmo bloco.
- O bloco do **horário de agora** fica em evidência (borda forte e selo "Agora"), pelo relógio do aparelho: Manhã até 11:59, Tarde de 12:00 a 17:59, Noite a partir das 18:00, igual em todos os dias. Ao abrir o perfil, a tela já rola até ele (menos de manhã, que já é o primeiro, e quando há atrasada, para o bloco vermelho do topo ser visto). Se o app estiver aberto na virada, o destaque muda sozinho.
- Um bloco que já passou e está todo feito fica apagado e riscado. Se ainda tem tarefa pendente, continua normal, para não passar despercebida.
- Um valor errado no banco (ex.: `periodo: "madrugada"`) não some com a tarefa: ela vai para "A qualquer hora" e a Área do Responsável mostra o aviso. Lá também aparece o período de cada tarefa ("Sem período" nas que faltam).

## Conta da família (Firebase)

Desde a v21 o app usa o Firebase (projeto `tarefinhas-7f191`): login (v21), tarefas (v23), marcações e estrelas (v24), formulário de tarefas (v25), perfis e senhas (v26) e o modo offline completo (v27). Ver o bloco B7 do Kanban.

- **Uma conta só para a família** (e-mail e senha), criada no console do Firebase em Authentication → Usuários. O app não deixa criar nem excluir conta.
- **Cada aparelho entra uma vez** e fica logado, mesmo fechando o app ou sem internet. As crianças nunca veem o login. Na área do responsável, o cartão "Conta da família" mostra o e-mail conectado e tem o botão "Sair da conta".
- **A config web** está em `js/firebase-config.js`. Ela não é segredo. Chave de conta de serviço, `.env` e afins **nunca** entram no Git (`.gitignore`).
- **O SDK** (versão compat 13.5.1) fica em `vendor/firebase/` e é guardado pelo service worker, para abrir sem internet.
- **O Firestore** fica em São Paulo. As regras (cópia em `firestore.rules`) só deixam a conta da família (pelo UID) ler e gravar; qualquer outro acesso é negado.
- **Tarefas em tempo real** (v23): o app escuta a coleção `tarefas`. Uma mudança feita pelo formulário (ou no console) aparece em segundos em todos os aparelhos abertos.
- **Marcações e estrelas sincronizadas** (v24): o que cada filha marca ou desmarca, e a estrela do dia, vão para o Firestore e aparecem em segundos nos outros aparelhos. Os dados ficam em `dias/{perfil}_{AAAA-MM-DD}` (fixas marcadas no dia e a estrela) e `avulsas/{perfil}` (avulsas concluídas). Cada aparelho escuta só as últimas 2 semanas. A gravação é campo a campo, então dois aparelhos marcando ao mesmo tempo não apagam um ao outro. Na área do responsável, cada filha mostra "✅ X de Y feitas hoje" e as tarefas feitas ganham o selo "Feita hoje". A regra de atrasada não mudou: a criança não marca, só o responsável conclui. Na primeira abertura sincronizada, cada aparelho envia o que já tinha marcado (só soma, nunca apaga).
- **Perfis e senhas sincronizados** (v26): nome, avatar e cor das filhas, as senhas de bichinhos e o PIN do responsável ficam em `perfis/{id}`. Para começar, aperte **Área do Responsável → Conta da família → "Usar os perfis e senhas deste aparelho em todos"** no aparelho que tem os valores certos; até lá cada aparelho fica com os seus. Depois, qualquer troca feita em um aparelho vale em todos, em segundos. As tentativas erradas e a trava de 30 s continuam por aparelho. As senhas ficam no banco, que só a conta da família lê.
- **Funciona sem internet** (v27): o Firestore guarda uma cópia do banco no próprio aparelho (IndexedDB). Sem conexão, o app abre com as tarefas, marcações e perfis que já tinha; o que for marcado, criado ou trocado fica numa fila, mesmo se o app for fechado, e sobe sozinho quando a internet volta. Dois aparelhos que mexeram offline na mesma coisa: vale a última gravação que chegar (as marcações são campo a campo, então marcar tarefas diferentes nunca se perde). Se o banco da nuvem não responder (ou negar acesso), o app segue com a última lista e a área do responsável avisa.
- **Regras conferidas** (B7-06): sem login, qualquer leitura ou gravação em qualquer coleção volta 403 (`PERMISSION_DENIED`).

## Minijogo da Isabela

O perfil da Isabela abre direto um minijogo, sem lista de tarefas. A sequência de bichinhos aparece em cima e os campos logo abaixo, um sob o outro; ela toca nos bichinhos do painel da senha para copiar a mesma ordem. Acerto deixa o campo verde e libera o próximo; erro dá uma piscada vermelha e um som curto, e ela tenta de novo (sem pontos e sem travar).

São 10 sequências: 2, 3, 4, 5 e 6 bichinhos, duas vezes cada, sempre com bichinhos diferentes entre si. Cada rodada solta confete e a última solta o confete final. Depois disso o jogo descansa por 5 minutos (vale mesmo fechando o app) e volta com um jogo novo. Se ela sair no meio, continua de onde parou. Tudo fica só no aparelho.

## Senhas padrão

| Perfil | Senha | Abre |
| --- | --- | --- |
| Anna (5) | 🐶 🐱 🐰 | Só o próprio perfil; sai sozinha para a tela inicial |
| Laura (8) | 🦁 🐸 🐼 | O próprio, o da Anna e o da Isabela |
| Isabela (3) | sem senha própria | Abre com a senha da Laura ou do responsável; sai sozinha para a tela inicial |
| Responsável | PIN `1234` | Tudo, inclusive a área parental |

Troque as senhas logo no primeiro uso, pela **Área do responsável → Senhas**. Nome, avatar e cor de cada filha também se editam por lá (**Perfis → ✏️**). Os padrões só valem na primeira execução; depois disso vale o que está salvo no aparelho (`localStorage`) e, depois de sincronizar os perfis (v26), o que está na nuvem. O aparelho guarda só perfis, senhas, marcações, estrelas e a ordem em que cada filha arrumou a própria lista; as tarefas, marcações e estrelas também ficam na nuvem (veja "Conta da família").

## Estrutura

```
index.html            telas (seções trocadas via JS)
css/style.css         estilos, mobile first
js/version.js         versão do app mostrada no rodapé (igual à do sw.js)
js/util.js            datas locais e helper de DOM
js/store.js           estado do aparelho (localStorage), leitura e validação das tarefas, ponte com a nuvem
js/tasks.js           regras: fixa, avulsa e atrasada
js/game.js            minijogo de repetir os bichinhos (perfil da Isabela)
js/app.js             telas, senha, bloqueio por inatividade, botão voltar, login da família
js/cloud.js           login da conta da família no Firebase (B7)
js/firebase-config.js config web do Firebase (não é segredo)
vendor/firebase/      SDK do Firebase (compat), servido pelo próprio site
js/pwa.js             service worker e botão "Instalar app"
sw.js                 cache offline + checagem diária de atualização
manifest.webmanifest  instalação como app
tests/                testes automatizados (ver tests/README.md)
```

## Comportamentos de segurança

- Volta para a tela inicial após 2 minutos sem toque, ou quando o app sai da tela (trocou de app, bloqueou o celular).
- Todas as filhas saem sozinhas para a tela inicial (o "Sair" e o voltar do Android não pedem senha): de lá, qualquer outro perfil pede a própria senha, e a Isabela, sem senha própria, só abre com a da Laura ou do responsável.
- 5 erros seguidos de senha travam a digitação por 30 segundos.

## Publicar uma atualização

1. Rode `node tests/run-all.mjs` e confira que tudo passa.
2. Suba `VERSION` em `sw.js` (ex.: `v2` → `v3`) e `APP_VERSION` em `js/version.js` com o mesmo valor (é a versão que aparece no rodapé da tela inicial; o teste avisa se ficarem diferentes). Se criou um arquivo novo, coloque-o também em `PRECACHE`.
3. Faça o commit e o push. O app instalado pega a versão nova na próxima vez que for aberto (ou em até 1 dia, pela checagem automática).
