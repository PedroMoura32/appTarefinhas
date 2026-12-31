# Tarefinhas

PWA de rotina para as filhas: cada uma tem seu perfil, protegido por senha de figuras, e marca as próprias tarefas. HTML, CSS e JS puros, sem build. Requisitos completos em [docs/REQUISITOS.md](docs/REQUISITOS.md).

## Rodar localmente

Use um servidor local: as tarefas vêm do `data/tarefas.json` por `fetch`, que não funciona abrindo o `index.html` com dois cliques (`file://`), e o service worker só funciona em `https` ou `localhost`:

```bash
npx serve .
# ou
python -m http.server 8080
```

Para instalar no Android, publique em HTTPS (ex.: GitHub Pages), abra no Chrome e use "Adicionar à tela inicial".

## Editar as tarefas

> **Desde a v23 (B7-02) as tarefas vêm da nuvem**, da coleção `tarefas` do Firestore, e não mais deste arquivo. Na primeira abertura logada, o app importou o `data/tarefas.json` uma única vez (marca `meta/importacao`). Mudanças no arquivo **não entram mais** no app. Até o formulário voltar (B7-04), crie ou mude tarefas no console do Firebase, em Firestore → Dados → `tarefas`. Cada documento tem como ID o id da tarefa (ex.: `filhaLaura-licao`) e os campos `perfil`, `tipo` (`fixa` ou `avulsa`), `icone`, `titulo`, `dias` (fixa) ou `inicio`/`fim` (avulsa), `periodo` e `ordem` (posição na lista). A validação e os avisos na área do responsável são os mesmos descritos abaixo. O arquivo sai de vez no B7-06.

As tarefas ficam em [`data/tarefas.json`](data/tarefas.json), separadas por perfil. Para criar, mudar ou tirar uma tarefa, edite esse arquivo (pelo próprio site do GitHub, no lápis ✏️, ou no computador) e faça o commit. Não precisa mexer no código nem subir `VERSION` no `sw.js`: o app busca o arquivo de novo toda vez que é aberto (e ao voltar do segundo plano). No celular, a mudança aparece na próxima abertura com internet; o GitHub Pages pode levar alguns minutos para publicar.

```json
{
  "tarefas": {
    "filhaAnna": [
      { "id": "filhaAnna-dentes", "icone": "🪥", "titulo": "Escovar os dentes", "dias": "todos", "periodo": "manha" }
    ],
    "filhaLaura": [
      { "id": "filhaLaura-licao", "icone": "📚", "titulo": "Fazer a lição de casa", "dias": "seg-sex", "periodo": "tarde" },
      { "id": "filhaLaura-mochila", "icone": "🎒", "titulo": "Arrumar a mochila", "dias": ["dom", "seg", "ter", "qua", "qui"], "periodo": "noite" },
      { "id": "filhaLaura-livro", "icone": "📕", "titulo": "Devolver o livro da biblioteca", "inicio": "2027-01-05", "fim": "2027-01-09" }
    ]
  }
}
```

Perfis: `filhaAnna` = Anna, `filhaLaura` = Laura. A Isabela (`filhaIsabela`) não tem lista de tarefas: o perfil dela é o minijogo dos bichinhos (veja abaixo). Tarefas colocadas para ela no arquivo são ignoradas, com aviso na área do responsável.

| Campo | O que é |
| --- | --- |
| `id` | Obrigatório. Identifica a tarefa para sempre: é por ele que o app lembra o que foi marcado. Use letras sem acento, números e `-` (maiúsculas e minúsculas contam como diferentes), no padrão `perfil-tarefa` (ex.: `filhaLaura-licao`). Não repita ids. |
| `titulo` | Obrigatório. O texto que a criança vê. |
| `icone` | Um emoji. Sem ele, fica ⭐. |
| `dias` | Tarefa **fixa** (rotina, volta desmarcada todo dia): `"todos"`, `"seg-sex"`, `"fim-de-semana"` ou uma lista com `"dom"`, `"seg"`, `"ter"`, `"qua"`, `"qui"`, `"sex"`, `"sab"`. Sem `dias`, vale todos os dias. |
| `periodo` | Opcional. Em que bloco da tela a tarefa aparece: `"manha"` (☀️ Manhã), `"tarde"` (🌤️ Tarde) ou `"noite"` (🌙 Noite), sem acento. Vazio (`""`) ou sem o campo: vai para o bloco **🕒 A qualquer hora**, no fim. Quem decide é você: o app nunca adivinha o período pelo título. |
| `inicio` / `fim` | Tarefa **avulsa** (com prazo), datas no formato `AAAA-MM-DD`. Aparece a partir do início; se não for feita até o fim, fica como **atrasada** até o responsável concluir. Sem `fim`, vale só no dia do início. |

### Blocos Manhã, Tarde e Noite

Na tela de cada filha as tarefas aparecem em blocos, sempre nesta ordem: **☀️ Manhã → 🌤️ Tarde → 🌙 Noite → 🕒 A qualquer hora**. Cada bloco tem ícone e cor próprios, para quem ainda não lê, e ganha um ✅ quando tudo nele está feito.

- Os blocos só aparecem depois que pelo menos uma tarefa da filha tiver `periodo` no arquivo. Até lá a lista dela continua corrida, como antes, e dá para etiquetar aos poucos.
- Manhã, Tarde e Noite sempre aparecem; num dia sem tarefa naquele período, o bloco mostra "Nada por aqui hoje 🎈". O bloco "A qualquer hora" só aparece quando tem tarefa sem período no dia.
- As **atrasadas** ficam fora dos períodos, num bloco vermelho **⚠️ Ficou para trás** no topo, antes da Manhã.
- Dentro de cada bloco vale a ordem que a filha montou arrastando (⠿); o arrasto só troca tarefas do mesmo bloco.
- O bloco do **horário de agora** fica em evidência (borda forte e selo "Agora"), pelo relógio do aparelho: Manhã até 11:59, Tarde de 12:00 a 17:59, Noite a partir das 18:00, igual em todos os dias. Ao abrir o perfil, a tela já rola até ele (menos de manhã, que já é o primeiro, e quando há atrasada, para o bloco vermelho do topo ser visto). Se o app estiver aberto na virada, o destaque muda sozinho.
- Um bloco que já passou e está todo feito fica apagado e riscado. Se ainda tem tarefa pendente, continua normal, para não passar despercebida.
- Um valor errado (ex.: `"periodo": "madrugada"`) não some com a tarefa: ela vai para "A qualquer hora" e a Área do Responsável mostra o aviso. Lá também aparece o período de cada tarefa ("Sem período" nas que faltam).

Cuidados:

- **Nunca troque o `id` de uma tarefa que já existe.** Pode mudar título, ícone, dias e datas à vontade; as marcações continuam. Trocar o id é o mesmo que apagar a tarefa e criar outra.
- Apagar uma tarefa do arquivo tira ela do app e limpa as marcações dela no aparelho.
- Uma tarefa com erro (dia escrito errado, data em outro formato, id repetido) é pulada e as outras continuam funcionando. A **Área do Responsável → Tarefas** mostra o aviso do que foi ignorado e de quando a lista foi atualizada.
- Se o arquivo inteiro ficar inválido (uma vírgula ou aspas faltando), o app ignora a versão nova e continua com a última que funcionou, também com aviso na Área do Responsável. Para conferir antes do commit: `node tests/catalogo.mjs`.
- Sem internet, o app usa a última versão do arquivo que conseguiu baixar.

## Conta da família (Firebase)

Desde a v21 o app usa o Firebase (projeto `tarefinhas-7f191`) para o login. Por enquanto só o login: tarefas e marcações continuam como antes, e passam para a nuvem nas próximas fases (bloco B7 do Kanban).

- **Uma conta só para a família** (e-mail e senha), criada no console do Firebase em Authentication → Usuários. O app não deixa criar nem excluir conta.
- **Cada aparelho entra uma vez** e fica logado, mesmo fechando o app ou sem internet. As crianças nunca veem o login. Na área do responsável, o cartão "Conta da família" mostra o e-mail conectado e tem o botão "Sair da conta".
- **A config web** está em `js/firebase-config.js`. Ela não é segredo. Chave de conta de serviço, `.env` e afins **nunca** entram no Git (`.gitignore`).
- **O SDK** (versão compat 13.5.1) fica em `vendor/firebase/` e é guardado pelo service worker, para abrir sem internet.
- **O Firestore** fica em São Paulo. As regras (cópia em `firestore.rules`) só deixam a conta da família (pelo UID) ler e gravar; qualquer outro acesso é negado.
- **Tarefas em tempo real** (v23): o app escuta a coleção `tarefas`. Uma mudança no console aparece em segundos em todos os aparelhos abertos. Sem conexão, o app usa a última lista guardada.
- **Marcações e estrelas sincronizadas** (v24): o que cada filha marca ou desmarca, e a estrela do dia, vão para o Firestore e aparecem em segundos nos outros aparelhos. Os dados ficam em `dias/{perfil}_{AAAA-MM-DD}` (fixas marcadas no dia e a estrela) e `avulsas/{perfil}` (avulsas concluídas). Cada aparelho escuta só as últimas 2 semanas. A gravação é campo a campo, então dois aparelhos marcando ao mesmo tempo não apagam um ao outro. Na área do responsável, cada filha mostra "✅ X de Y feitas hoje" e as tarefas feitas ganham o selo "Feita hoje". A regra de atrasada não mudou: a criança não marca, só o responsável conclui. Na primeira abertura sincronizada, cada aparelho envia o que já tinha marcado (só soma, nunca apaga).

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

Troque as senhas logo no primeiro uso, pela **Área do responsável → Senhas**. Nome, avatar e cor de cada filha também se editam por lá (**Perfis → ✏️**). Os padrões só valem na primeira execução; depois disso vale o que está salvo no aparelho (`localStorage`). O aparelho guarda só perfis, senhas, marcações, estrelas e a ordem em que cada filha arrumou a própria lista; as tarefas vêm sempre do `data/tarefas.json`.

## Estrutura

```
index.html            telas (seções trocadas via JS)
css/style.css         estilos, mobile first
js/version.js         versão do app mostrada no rodapé (igual à do sw.js)
js/util.js            datas locais e helper de DOM
data/tarefas.json     as tarefas de cada filha (edite aqui)
js/store.js           estado do aparelho (localStorage) e leitura do data/tarefas.json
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
2. Suba `VERSION` em `sw.js` (ex.: `v2` → `v3`) e `APP_VERSION` em `js/version.js` com o mesmo valor (é a versão que aparece no rodapé da tela inicial; o teste avisa se ficarem diferentes). Se criou um arquivo novo, coloque-o também em `PRECACHE`. (Mudou só o `data/tarefas.json`? Não precisa: veja "Editar as tarefas".)
3. Faça o commit e o push. O app instalado pega a versão nova na próxima vez que for aberto (ou em até 1 dia, pela checagem automática).
