# Kanban: Tarefinhas

Atualizado em: 01/01/2027

**Regras para o Claude Code**

- Este arquivo é a fonte da verdade do quadro. Atualize-o sempre que uma tarefa mudar de estado.
- Para mover um cartão, recorte a seção `### ID · Título` inteira e cole embaixo da coluna nova.
- Colunas, nesta ordem: Backlog, Em andamento (limite de 3), Impedimento, Concluído.
- Não altere os IDs. Um cartão novo recebe o próximo número do bloco (exemplo: B2-07).
- Cartão em Impedimento leva uma linha `- Nota:` dizendo o que está travando.
- Antes de mover um cartão para Concluído, confira a linha "Pronto quando".
- Mantenha cada campo em uma única linha e atualize a data acima.
- Requisitos de referência (RFxx/RNFxx) estão em `docs/REQUISITOS.md`.

**Blocos**

- B1 · Fundação: primeira versão funcional (perfis, senha, lista de tarefas)
- B2 · PWA no Android: instalar, voltar do Android, offline e atualização (padrão do MouseGame)
- B3 · Área do responsável: montar tarefas e configurar perfis
- B4 · Qualidade: testes automatizados e verificações de segurança
- B5 · Versão 2: recompensas e perfil da filha de 3 (fora do escopo da v1)
- B6 · Ajustes visuais: textos, cores e detalhes de tela
- B7 · Nuvem (Firebase): tarefas, marcações e perfis num banco compartilhado entre os aparelhos da família, com login único

## Backlog

### B5-04 · Pontos trocáveis por prêmios
- Bloco: B5 · Versão 2
- Prioridade: Baixa
- Pronto quando: a definir com o Pedro numa versão futura; ideia: tarefas valem pontos, o responsável cadastra prêmios com preço (ex.: sorvete = 20 pontos) e registra as trocas, e a criança vê o saldo e o que falta para cada prêmio
- Nota: pedido do Pedro em 25/12/2026 como evolução das estrelas (B5-01). Pontos de trabalho levantados: (1) saldo que precisa de histórico confiável (ganhos e gastos), não só um número, para não "sumir ponto" ao editar/excluir tarefa ou desmarcar; (2) regras a decidir: pontos por tarefa ou por dia, atrasada vale?, desmarcar depois de trocar; (3) telas novas: cadastro de prêmios e trocas na área parental, saldo/vitrine para a criança (a Anna não lê números); (4) tudo fica só no aparelho — trocar de celular ou limpar dados zera o saldo, o que dói mais com pontos que com estrelas; vale pensar em exportar/importar antes. As estrelas já gravadas por dia podem virar a base dos pontos

## Em andamento

## Impedimento

## Concluído

### B7-07 · Área do responsável voltava sozinha para a tela inicial
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Alta
- Pronto quando: com o app aberto em mais de um lugar no mesmo aparelho (app instalado + aba do Chrome), a área do responsável e a lista de tarefas não voltam sozinhas para a tela inicial; teste automático cobrindo
- Nota: 01/01/2027 — relatado pelo Pedro: segundos depois do PIN, a área do responsável voltava para a tela inicial. Causa: o app voltava à tela inicial a cada evento `storage` (outra aba mexeu no localStorage), e o Firestore offline com `synchronizeTabs` (B7-06) grava chaves `firestore_*` no localStorage o tempo todo para coordenar as abas. Correção em `js/app.js`: só a chave do app (`tarefinhas:v1`) conta, e em vez de ir para a tela inicial o app recarrega os dados e redesenha a tela atual (inicial, responsável ou lista); `js/theme.js` passou a acompanhar o tema trocado em outra aba. Teste novo `tests/abas.mjs` (falha sem a correção). Publicado como v32

### B6-12 · Home cabe na tela sem rolar (celular e tablet)
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: a tela inicial mostra tudo (marca, título, crianças, botão do responsável e rodapé) sem precisar rolar, do celular pequeno ao tablet em pé ou deitado
- Nota: 31/12/2026 — pedido do Pedro: no tablet em pé era preciso rolar para ver o rodapé. O avatar das crianças agora tem o tamanho pela largura e pela altura da tela (variável `--av` com `clamp`/`dvh`), os espaços verticais da home encolhem em telas baixas e, a partir de 560px de largura (tablet), as três ficam lado a lado numa fileira só; no celular continuam Anna e Laura em cima e Isabela no meio embaixo. `regressao-geral.mjs` confere que não rola em 7 tamanhos (360×640 até 1280×800). Publicado como v31

### B6-11 · Home repaginada e logo/ícones novos (ursinho)
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: login e home usam o ursinho (icons/urso-logo.png, ~72px no login e ~48px na home); a home tem a marca discreta à esquerda, o título "Escolha seu perfil" centralizado numa linha só, as crianças como protagonistas (avatar grande em argila com gradiente da cor do perfil e o nome embaixo) e a "Área do Responsável" fora da grade, num botão em pílula no rodapé que pede o PIN como antes, com o copyright/versão logo abaixo, colado na base; ícones do app trocados; testes passando
- Nota: 31/12/2026 — código pronto (v30): `index.html` (ursinho no login e na home, título novo, `#parent-slot` no rodapé), `js/app.js` (a grade lista só as crianças; o botão `#parent-btn` usa o mesmo fluxo de desbloqueio), `css/style.css` (só tokens), `sw.js` v30 com `icons/urso-logo.png` (PNG transparente 762×906, mostrado pela altura para não distorcer) no PRECACHE, junto com os ícones novos; testes ajustados (responsável fora da grade, layout da home em `regressao-geral.mjs`) e passando. Publicado como v30

### B6-10 · Botão para trocar entre tema claro e escuro
- Bloco: B6 · Ajustes visuais
- Prioridade: Baixa
- Pronto quando: a tela inicial tem um botão com a lua no tema claro e o sol no escuro que troca o tema do app inteiro; a escolha fica guardada no aparelho; sem escolha, o app segue o tema do celular
- Nota: 31/12/2026 — pedido do Pedro depois do B6-09. Botão redondo de argila no canto direito do topo da tela inicial (só lá). `js/theme.js`, carregado no `<head>` antes de desenhar (não pisca o tema errado), põe `data-theme` no `<html>` e acerta a cor da barra do sistema; escolha em localStorage `tarefinhas:tema`, por aparelho (não sincroniza: cada tablet/celular pode ter o seu). Testes: `tests/tema.mjs`. Publicado como v29

### B6-09 · Visual novo em claymorphism (argila macia, cores vivas)
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: o app inteiro usa o visual de argila (botões táteis em pílula, cartões e linhas com sombra de argila, paleta viva no lugar do pastel), com fontes Fredoka (títulos, números, botões) e Nunito (texto), tema escuro automático, foco visível e sem animação para quem pede menos movimento, sem mudar nenhum comportamento
- Nota: 31/12/2026 — pedido do Pedro com tokens e receitas prontos. `css/style.css` reescrito sobre as mesmas classes: todas as cores e gradientes viraram tokens no topo (`--surface`, `--ink`, `--clay`, `--grad-pink`, `--grad-manha`...), nenhuma cor fixa espalhada; tema escuro pelo sistema ou forçado com `<html data-theme>`. Botões em pílula com gradiente (rosa = principal, verde = "Nova tarefa", azul = enviar perfis), cabeçalhos de período em pílula com gradiente, check redondo de 40px que vira verde (alvo de toque de 56px), atrasada com "!" vermelho, estrelas em quadradinhos que ficam dourados, avatares com a cor do perfil e brilho de argila. `theme-color` e manifest acompanham o fundo novo. Teste de períodos passou a conferir a cor pelo token. Publicado como v28
- Nota: as cores dos perfis (rosa, azul e amarelo claros) são dados salvos e sincronizados, então não foram trocadas; o brilho de argila vai por cima delas

### B7-06 · Trancar o banco e funcionar offline
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Alta
- Pronto quando: as regras do Firestore só deixam ler e escrever a conta da família; a persistência offline está ligada (o tablet funciona sem internet e sincroniza depois); o data/tarefas.json e o código que lia dele foram removidos; testes atualizados e passando
- Nota: 31/12/2026 — regras conferidas no banco de verdade: sem login, leitura e gravação em tarefas, dias, avulsas, perfis e meta voltam 403 (só o UID da família passa; cadastro de contas segue desligado). Persistência offline ligada no `Cloud.init` (`enablePersistence({ synchronizeTabs: true })`, antes de qualquer leitura): sem internet o app abre com o que já tinha e as gravações ficam na fila, inclusive com o app fechado
- Nota: `data/tarefas.json`, a importação única (`importTasksOnce`), o download a cada abertura (`refreshTasks`, rede primeiro no `sw.js`) e a conversão arquivo → documentos saíram. Lista vazia vinda do servidor agora vale (excluir tudo esvazia; antes reimportaria o arquivo); vazia vinda só do cache offline não apaga. Erro ao ler a nuvem aparece na área do responsável. Achado no caminho: marcação de tarefa excluída voltava da nuvem para o aparelho (corrigido com limpeza depois de aplicar). Testes: o Firestore de mentira agora vale em todos (já com as tarefas de teste), `area-tarefas`, `nuvem-tarefas`, `catalogo`, `pwa` e `v2-estrelas-isabela` reescritos sem o arquivo. Publicado como v27

### B7-05 · Perfis no Firestore (opcional)
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Baixa
- Pronto quando: nome, avatar, cor e senha de figuras dos perfis ficam no banco, editáveis e sincronizados entre aparelhos; a hierarquia das três chaves continua intacta; testes passando
- Nota: 31/12/2026 — pedido do Pedro depois de trocar o PIN no tablet e não refletir no navegador. Decisões dele: sincroniza tudo, inclusive o PIN do responsável; o ponto de partida é um botão ("Usar os perfis e senhas deste aparelho em todos", na Conta da família), não o primeiro aparelho que abrir. Firestore `perfis/{id}` = { nome, avatar, cor, senha } (Isabela sem senha); papel, nível, layout, modo e tipo de senha seguem do código. Tentativas erradas e trava de 30 s continuam por aparelho
- Nota: até o botão, a coleção fica vazia e cada aparelho segue com os seus; depois, editar perfil ou trocar senha/PIN sobe na hora e os outros aparelhos aplicam em segundos (sem tirar ninguém do meio de uma senha). Campo inválido na nuvem é ignorado. Testes: `tests/nuvem-perfis.mjs` (mutação conferida). Publicado como v26

### B7-04 · Formulário de tarefas de volta na área do responsável
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Média
- Pronto quando: a área do responsável volta a criar, editar e excluir tarefas fixas e avulsas, por perfil, gravando no Firestore a partir de qualquer aparelho logado; a orientação de editar o JSON à mão sai do app e do README; testes passando
- Nota: 31/12/2026 — formulário do B3-01/B3-02 de volta (tela `view-editor`), agora gravando no Firestore: "➕ Nova tarefa para (filha)", ✏️ e 🗑️ (com confirmação) em cada tarefa. Campos: para quem (Anna/Laura; Isabela fica de fora por ser o minijogo), nome (até 60), ícone, período do dia (novo em relação ao formulário antigo), tipo fixa/avulsa, dias ou prazo. Id criado do nome (`perfil-nome-sem-acento`, com -2 se repetir); `ordem` = momento da criação, então a nova vai para o fim
- Nota: editar grava com merge (mantém `ordem`) e apaga os campos do tipo antigo; a dona não muda ao editar (as marcações ficam presas ao id). Sem a conta conectada, a lista fica só leitura. A orientação de editar o JSON saiu do app e do README (o arquivo fica só como origem da importação até o B7-06). Lógica em `Store.validateTaskDraft`/`taskDocFromDraft`, gravação em `Cloud.saveTask`/`deleteTask`. Testes: `tests/formulario-tarefas.mjs` (mutação conferida). Publicado como v25

### B7-03 · Marcações e estrelas sincronizadas
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Alta
- Pronto quando: marcar/desmarcar uma tarefa e a estrela do dia sincronizam entre aparelhos; o responsável vê do próprio celular o que cada filha cumpriu; a regra de atrasada e o "só o responsável remove" continuam valendo; testes passando
- Nota: 31/12/2026 — Firestore: `dias/{perfil}_{AAAA-MM-DD}` = { perfil, dia, marcadas: { idDaFixa: quando }, estrela } e `avulsas/{perfil}` = { perfil, feitas }. Cada aparelho escuta só os últimos 14 dias (where dia >=), para ficar folgado na cota grátis. Gravação com merge campo a campo (dois aparelhos ao mesmo tempo não se apagam; checado quebrando o merge de propósito). `Store.applyCloudMarks` troca as marcações locais da janela pelas da nuvem; `Store.localMarksForCloud` faz o primeiro envio do que o aparelho já tinha (uma vez por aparelho, só soma)
- Nota: área do responsável ganhou "✅ X de Y feitas hoje" por filha e o selo "Feita hoje" nas tarefas; atrasada continua sem marcar pela criança e o "Concluir" do responsável também sincroniza. A ordem arrastada e o progresso do minijogo continuam só no aparelho (não pedidos). Sem persistência offline ainda: marcação feita sem internet vale no aparelho e sobe quando a conexão volta com o app aberto; a persistência completa é o B7-06. Testes: `tests/nuvem-marcacoes.mjs`. Publicado como v24

### B7-02 · Tarefas vindas do Firestore
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Alta
- Pronto quando: as tarefas vêm de uma coleção do Firestore, um documento por tarefa com os mesmos campos (perfil, tipo, icone, titulo, dias, inicio/fim, periodo) e os mesmos IDs (ex.: filhaLaura-licao); o app lê em tempo real (mudança no banco aparece sem reabrir); o data/tarefas.json atual foi importado uma única vez; testes passando
- Nota: 31/12/2026 — coleção `tarefas`, um documento por tarefa (id do documento = id da tarefa), campos perfil, tipo (fixa/avulsa), icone, titulo, dias ou inicio/fim, periodo, mais `ordem` (posição no arquivo, para manter a sequência da lista). `Store.catalogFromDocs` converte os documentos para o formato do JSON e reaproveita a mesma validação e o cache offline; leitura em tempo real com `onSnapshot` (`js/cloud.js`); depois da primeira lista da nuvem o app não lê mais o data/tarefas.json
- Nota: importação única feita pelo primeiro aparelho logado que abrir a v23, em um lote com a marca `meta/importacao`; se a marca existe, não importa de novo (apagar tarefas na nuvem não as traz de volta). Regras do Firestore publicadas no console já liberando só o UID da conta da família (cópia em `firestore.rules`); acesso sem login conferido: PERMISSION_DENIED. SDK do Firestore compat 13.5.1 em `vendor/firebase/` (PRECACHE). Testes: `tests/nuvem-tarefas.mjs` com Firestore de mentira. Publicado como v23

### B7-01 · Fundação Firebase: projeto, SDK e login da família
- Bloco: B7 · Nuvem (Firebase)
- Prioridade: Alta
- Pronto quando: existe um projeto Firebase com Firestore e Authentication (e-mail/senha) ativos; o SDK é carregado no app e a config web está no código; a conta única da família faz login uma vez por aparelho e a sessão persiste (as crianças nunca veem tela de login); o app continua funcionando exatamente como hoje; testes passando
- Nota: 31/12/2026 — projeto `tarefinhas-7f191` (plano Spark, sem Gemini e sem Analytics); login por e-mail/senha com criação e exclusão de conta pelo app desligadas (só o console cria a conta, já criada pelo Pedro); Firestore em southamerica-east1, modo de produção (tudo bloqueado; as regras com o UID da conta entram na fase 2/B7-06)
- Nota: SDK compat 13.5.1 em `vendor/firebase/` (no PRECACHE, abre offline; só app + auth por enquanto, o Firestore entra no B7-02); config em `js/firebase-config.js`; `js/cloud.js` cuida do login; tela `view-login` aparece só sem conta no aparelho; cartão "Conta da família" com "Sair da conta" na área do responsável; se o SDK não carregar, o app segue só com os dados do aparelho. Testes usam um Firebase de mentira (`tests/lib/fake-firebase.js`), novo `tests/login.mjs`. Publicado como v21
- Nota: Pedro conferiu no tablet (login aparece uma vez, reabrir não pede de novo). Ajuste pedido: formulário de login ficava à esquerda em tela larga (a regra `.card` zerava o `margin: auto`); centralizado e coberto em `tests/login.mjs`. Publicado como v22. UID da conta da família recebido para as regras do Firestore na próxima fase

### B6-08 · Logo do bichinho com o nome na tela inicial
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: a tela inicial mostra o ícone do bichinho ao lado do nome "Tarefinhas" (fonte arredondada Fredoka) no lugar do emoji ✅; sem internet, o nome aparece numa fonte do sistema
- Nota: 31/12/2026 — pedido do Pedro, com o desenho em `docs/logo-tarefinhas.svg`. SVG embutido no `index.html` (sem arquivo extra para o cache) e fonte carregada do Google Fonts; o service worker ignora pedidos de outros endereços, então a fonte fica com o cache do navegador. O nome usa a cor do texto do tema. Nenhum teste dependia do emoji antigo. Publicado como v20

### B3-07 · Bloco do horário de agora em evidência
- Bloco: B3 · Área do responsável
- Prioridade: Média
- Por que B3: é a continuação direta do B3-06 (blocos por período), na mesma tela e com as mesmas regras de período
- Pronto quando: pelo relógio do aparelho (Manhã até 11:59, Tarde 12:00–17:59, Noite a partir das 18:00, todos os dias), o bloco de agora fica em evidência com selo "Agora"; ao abrir o perfil a tela rola até ele; blocos que já passaram e estão completos ficam apagados e riscados; a virada de horário com o app aberto troca o destaque sozinha; o período das tarefas continua vindo só do arquivo
- Nota: 31/12/2026 — ideia levantada no B3-06 e aprovada pelo Pedro com os cortes padrão. Decisões: bloco que passou só apaga se estiver completo (pendente continua bem visível); não rola de manhã (já é o primeiro bloco) nem quando há atrasada (o bloco vermelho do topo não pode ser pulado); marcar tarefa não faz a tela pular
- Nota: `Tasks.periodAt` em `js/tasks.js`; destaque, rolagem (`scrollToCurrentBlock`) e checagem a cada 10 s da virada em `js/app.js`; estilos `.is-now`, `.block-now`, `.is-past.all-done`. Testes em `tests/horario.mjs` (cortes no Node; no Chrome o horário é simulado trocando o fuso). Publicado como v19

### B3-06 · Tarefas em blocos Manhã, Tarde e Noite, com período definido no arquivo
- Bloco: B3 · Área do responsável
- Prioridade: Média
- Por que B3: o centro da mudança é um campo novo que o responsável escreve no `data/tarefas.json` (continuação do B3-05); os blocos na tela são a consequência dele
- Pronto quando: cada tarefa aceita `"periodo"` opcional ("manha", "tarde" ou "noite"), definido só pelo Pedro e nunca adivinhado pelo título; valor inválido vira aviso e a tarefa fica; tarefa sem período vai para o bloco final "A qualquer hora"; a tela da filha mostra os blocos sempre na ordem Manhã → Tarde → Noite → A qualquer hora, com cabeçalho de ícone e cor; dentro do bloco vale a ordem atual; as atrasadas continuam em destaque; senhas, fixa/avulsa/atrasada, estrela do dia e confete seguem funcionando; README explica o campo
- Nota: 31/12/2026 — decisões do Pedro: atrasadas num bloco vermelho próprio "⚠️ Ficou para trás" no topo; Manhã, Tarde e Noite sempre aparecem (vazios mostram "Nada por aqui hoje 🎈"); "A qualquer hora" só quando tem tarefa no dia; enquanto nenhuma tarefa da filha tem período, a lista continua corrida como antes (decidido pelo arquivo, não pelo dia, para a tela não alternar de um dia para o outro)
- Nota: `parsePeriod` em `js/store.js` (vazio ou sem campo = sem período, sem aviso; aceita maiúsculas e espaços), `Tasks.BLOCKS` e `Tasks.blocksFor` em `js/tasks.js`, `taskArea` em `js/app.js`. Cada bloco é uma lista própria, então o arrasto (B6-04) só troca dentro do bloco; bloco todo feito ganha ✅; a área do responsável mostra o período de cada tarefa ("Sem período" nas que faltam). Todas as tarefas do `data/tarefas.json` ganharam `"periodo": ""` para o Pedro preencher. Testes em `tests/periodos.mjs`. Publicado como v18

### B5-05 · Minijogo de repetir a sequência de bichinhos (perfil da Isabela)
- Bloco: B5 · Versão 2
- Prioridade: Baixa
- Pronto quando: o perfil da Isabela não tem lista de tarefas — ao abri-lo (pela Laura ou pelo responsável, como já funciona hoje), o app vai DIRETO para o minijogo, sem tela de tarefas e sem botão separado; a sequência de bichinhos a montar aparece EM CIMA e os campos de preenchimento logo ABAIXO, um alinhado sob o outro, para ela comparar posição a posição; ela toca nos bichinhos (painel da senha, `Store.ANIMALS`) para repetir a mesma ordem; a sequência fica sempre à vista para copiar (não é de memória); à medida que ela acerta cada posição, aquele campo trava e fica verde, mostrando o acerto e liberando a próxima posição; se tocar no bichinho errado para aquela posição, dá um aviso leve (piscada vermelha e um som curto) e ela tenta de novo, sem pontuação e sem travar o jogo; a dificuldade cresce por tamanho de sequência — 2, 3, 4, 5 e 6 bichinhos — e CADA tamanho é jogado 2 vezes, com bichinhos aleatórios diferentes a cada vez (10 sequências no total); a cada rodada concluída solta um confete, e ao terminar a última (6 bichinhos) solta o confete final e encerra; depois de encerrar, o jogo fica em espera por ~5 minutos antes de abrir de novo; tudo local, sem sincronizar entre aparelhos
- Nota: pedido do Pedro em 31/12/2026, refinado na conversa. Objetivo: dar à Isabela (3 anos) a experiência de "montar os bichinhos" como as irmãs fazem com a senha. Não é desafio nem vale recompensa — é só diversão, dificuldade baixa de propósito
- Nota: como parte deste trabalho, remova as tarefas da Isabela do `data/tarefas.json` (a seção `filhaIsabela`), já que o perfil dela não terá mais lista de tarefas
- Nota: a validar depois — (1) a espera de 5 min é só ponto de partida; (2) estender além de 6 bichinhos só se ele quiser; (3) nada muda na segurança: o perfil dela continua sendo aberto pela Laura ou pelo responsável, e ela não sai sozinha
- Nota: reaproveita o painel de bichinhos da senha e o confete; não mexe nas tarefas das outras filhas nem na segurança
- Nota: feito em 31/12/2026, publicado como v17. Decisões do Pedro nas ambiguidades: (a) a saída segue o B6-07 — a Isabela sai sem senha; a frase "não sai sozinha" da nota acima ficou superada; (b) a espera de 5 min mostra uma tela de descanso com contagem e fica salva no aparelho (fechar e abrir o app não pula); (c) interrompido no meio, continua de onde parou; (d) sem bichinho repetido dentro de uma sequência
- Nota: regras em `js/game.js` (`Game.SIZES`, `REST_MS`, `current`, `tap`), progresso em `state.game` no localStorage; perfil da Isabela ganhou `mode: 'game'` (segue o código via `syncProfileRules`). Tela `#view-game` no `js/app.js`: modelo e campos nas mesmas colunas, painel dos bichinhos da senha, piscada vermelha + som curto gerado na hora (Web Audio, sem arquivo), confete por rodada e final maior, ~1,3 s mostrando a sequência completa verde antes da próxima. Seção `filhaIsabela` saiu do `data/tarefas.json`; tarefas para ela no arquivo são ignoradas com aviso; a área do responsável mostra "Minijogo dos bichinhos" no lugar das estrelas e não lista a Isabela nas tarefas
- Nota: testes em `tests/minijogo.mjs` (regras no Node e a tela no Chrome, jogando as 10 sequências até o descanso); `catalogo.mjs` e `v2-estrelas-isabela.mjs` atualizados

### B6-07 · Anna e Isabela saem sem senha; perfis centralizados na tela inicial
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: o "Sair" e o voltar do Android na Anna e na Isabela vão direto para a tela inicial, sem pedir senha; os cartões de perfil da tela inicial ficam centralizados
- Nota: 31/12/2026 — pedido do Pedro: a tela inicial já é protegida, porque os outros perfis pedem senha; não precisa prender as pequenas no perfil delas. Revê o RF12 (anotado em `docs/REQUISITOS.md`). Isabela, sem senha própria, continua só abrindo com a senha da Laura ou do responsável e não ganha atalhos para outros perfis
- Nota: papel, nível, "não sai sozinha" e layout dos perfis agora seguem sempre o código (`syncProfileRules` em `js/store.js`), para a mudança chegar a quem já tinha o app; nome, avatar, cor e senhas editados no aparelho ficam. O mecanismo de "sair com a chave de alguém acima" continua no código, só não é mais usado
- Nota: grade de perfis passou a ser flex centralizado (a Isabela, sozinha na segunda linha, fica no meio); `v2-estrelas-isabela.mjs` confere o centro. Publicado como v16

### B6-06 · Só a bolinha marca a tarefa como feita
- Bloco: B6 · Ajustes visuais
- Prioridade: Alta
- Pronto quando: a tarefa só é marcada ou desmarcada tocando na bolinha do check; tocar no resto do cartão não marca nada
- Nota: 31/12/2026 — pedido do Pedro: tocar em qualquer lugar da linha gerava "falso positivo" (a criança marcava sem querer). Agora o cartão é só visual e a bolinha é o botão (com `role="checkbox"` e nome para leitor de tela); ela cresceu para 54 px na lista e 50 px na grade de ícones
- Nota: tocar fora da bolinha faz ela "pulsar" por meio segundo, mostrando onde tocar (sem animação com "reduzir movimento"). Atrasada continua mostrando o aviso de procurar o papai ou a mamãe, agora ao tocar na bolinha "!". Testes: `regressao-geral.mjs` confere que tocar no título, no ícone e no meio do cartão (toque real do Chrome) não marca; os outros testes passaram a tocar na bolinha. Publicado como v15

### B6-05 · Rodapé com copyright e versão na tela inicial
- Bloco: B6 · Ajustes visuais
- Prioridade: Baixa
- Pronto quando: a tela inicial mostra no rodapé "© <ano> Pedro Moura · Tarefinhas <versão>", com a mesma versão do `sw.js`
- Nota: 31/12/2026 — pedido do Pedro. Rodapé discreto embaixo do botão "Instalar app"; o ano é o atual do aparelho. A versão fica em `js/version.js` (`APP_VERSION`), que precisa subir junto com `VERSION` do `sw.js`: `tests/pwa.mjs` confere que as duas são iguais e que o rodapé aparece certo. Publicado como v14

### B6-04 · Reorganizar as tarefas segurando e arrastando
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: na lista de tarefas de cada filha dá para segurar o começo da tarefa e arrastar para cima ou para baixo; a ordem nova fica salva no aparelho, por filha, e continua depois de fechar o app
- Nota: 31/12/2026 — pedido do Pedro; decisões dele: o arrasto fica na lista da criança (não na Área do Responsável) e tarefa nova do `data/tarefas.json` entra no fim de uma lista já reorganizada
- Nota: puxador ⠿ no começo de cada linha (no canto do cartão na grade de ícones da Anna e da Isabela). Segurar um instante (ou começar a mexer o dedo) levanta a tarefa, com vibração curta; ela troca de lugar com a que estiver embaixo do dedo, na lista e na grade, e a tela rola sozinha perto das bordas. Tocar na tarefa continua só marcando
- Nota: atrasadas não têm puxador e ficam fixas no topo. Tarefas que não aparecem hoje (ex.: lição só de segunda a sexta) mantêm a posição delas; só as visíveis trocam entre si. A ordem fica em `order` no localStorage (`Tasks.orderFor/reorder`) e esquece as tarefas que saem do arquivo
- Nota: testes em `tests/ordem.mjs` (regras no Node e arrasto de verdade com o mouse no Chrome headless, na lista da Laura e na grade da Anna). Achado no teste: mover o próprio item arrastado no DOM fazia o navegador soltar o dedo; a troca passou a mover os vizinhos

### B3-05 · Tarefas administradas pelo data/tarefas.json no GitHub
- Bloco: B3 · Área do responsável
- Prioridade: Alta
- Pronto quando: as tarefas saem de `data/tarefas.json` (por perfil, com IDs fixos no padrão perfil-tarefa), são buscadas a cada abertura do app, o localStorage guarda só o estado do aparelho, as marcações casam pelo ID e o app continua funcionando sem internet
- Nota: 30/12/2026 — pedido do Pedro: administrar as tarefas editando um arquivo versionado, sem mexer no código. `sampleTasks()` virou `data/tarefas.json` (IDs como `filhaLaura-licao`, `filhaAnna-dentes`); `js/store.js` lê o arquivo com `fetch` (sem cache HTTP, desiste em 6 s), junta com as marcações do aparelho e guarda a última versão boa em `tarefinhas:v1:catalogo` para abrir offline
- Nota: marcações de IDs que saíram do arquivo são limpas, mas só depois de um catálogo válido chegar (no primeiro acesso offline nada é apagado). Item com erro é pulado sozinho e aparece como aviso na Área do Responsável; arquivo quebrado ou sem nenhuma tarefa válida é ignorado e o app fica com a última versão boa
- Nota: `sw.js` (v11) trata `data/tarefas.json` como "rede primeiro": mudança só no arquivo chega na próxima abertura sem subir VERSION; sem internet, entrega a cópia guardada. O app também busca de novo ao voltar do segundo plano
- Nota: consequência — o formulário de criar/editar/excluir tarefa no app (B3-01/B3-02) saiu, porque o que fosse salvo no aparelho seria sobrescrito pelo arquivo. O cartão "Tarefas" virou lista só de leitura (com o ID de cada uma) e as atrasadas ficaram só com "Concluir"; para tirar uma tarefa de vez, apaga-se do arquivo
- Nota: 30/12/2026 — a pedido do Pedro, os ids dos perfis ganharam o nome das filhas em todo o projeto (JSON, código, testes e README): `filha5` → `filhaAnna`, `filha8` → `filhaLaura`, `filha3` → `filhaIsabela`. Quem já tinha o app é convertido na abertura (perfis, estrelas e marcações `filha5-...` → `filhaAnna-...`), sem perder nada; ids de tarefa agora aceitam maiúsculas
- Nota: na primeira abertura da versão nova, as marcações e tarefas antigas do aparelho (IDs aleatórios) são descartadas; estrelas, senhas e perfis ficam. Testes: `tests/catalogo.mjs` (novo) e `area-tarefas.mjs` reescrito; os testes do navegador agora rodam num servidor local com um catálogo de teste (`tests/lib/catalogo.mjs`)

### B2-05 · Publicar no GitHub Pages e instalar no celular
- Bloco: B2 · PWA no Android
- Prioridade: Alta
- Pronto quando: o repositório `PedroMoura32/appTarefinhas` está com o Pages ativo, o app abre em HTTPS no Chrome do Android, instala com ícone na tela inicial e abre offline depois da primeira visita
- Depende de: B2-02 (para as atualizações chegarem certinho ao app instalado)
- Nota: 25/12/2026 — Pages ativado pelo Pedro; conferido pelo terminal que `https://pedromoura32.github.io/appTarefinhas/` responde, com `sw.js` na v5 e o manifest servido como `application/manifest+json`. Falta o Pedro instalar no Android e confirmar ícone e abertura sem internet
- Nota: 25/12/2026 — Pedro confirmou no Android: instala com ícone na tela inicial e abre como app. Falta só conferir no aparelho a abertura sem internet (modo avião depois de já ter aberto uma vez); no teste automático (`tests/pwa.mjs`) ela funciona
- Nota: 25/12/2026 — Pedro confirmou no Android a abertura em modo avião depois da primeira visita. Pages ativo em `https://pedromoura32.github.io/appTarefinhas/`, app instalado com ícone e funcionando offline

### B6-03 · Seta de voltar mais bonita
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: o botão redondo de voltar (senha, formulário de tarefa, troca de senha, edição de perfil) mostra uma seta bem desenhada e igual em todos os aparelhos, no lugar do caractere "←"
- Nota: pedido do Pedro em 25/12/2026 depois do teste no celular ("a setinha está um pouco feia, não parece um emoji")
- Nota: 25/12/2026 — novo `backButton()` em `js/app.js`: seta em SVG de traço arredondado, na cor do texto (`currentColor`), centralizada no botão redondo; descartado o emoji ⬅️ porque aparece como um quadrado azul que destoa do resto. Usado nas 4 telas com voltar. A regressão confere que o botão tem a seta desenhada, sem texto, e continua com o nome "Voltar" para leitores de tela. Service worker v10

### B1-03 · Teste manual da primeira versão
- Bloco: B1 · Fundação
- Prioridade: Alta
- Pronto quando: o Pedro testou no computador (e se possível no celular) e os ajustes que surgirem viraram cartões ou foram corrigidos
- Nota: senhas padrão: Anna 🐶🐱🐰, Laura 🦁🐸🐼, responsável `1234`
- Nota: 25/12/2026 — Pedro testou no Android: instalação com ícone, Isabela pedindo a senha da Laura ou do responsável, estrela e confete, botão voltar pedindo senha no perfil da Anna — tudo ok. Ajuste pedido virou o B6-03 (feito). Troca das senhas padrão ainda não conferida por ele (coberta pelos testes automáticos)

### B5-03 · Perfil próprio da filha de 3 anos
- Bloco: B5 · Versão 2
- Prioridade: Baixa
- Pronto quando: a definir; o modelo de níveis em `js/store.js` já comporta um perfil novo
- Nota: 25/12/2026 — decisão do Pedro: perfil da **Isabela**, sem senha própria; quem abre é a Laura ou o responsável, e ela não sai sozinha. Implementado com `secret: { type: 'none' }` no nível 2 (a Anna, nível 1, não abre; a Isabela não tem chave, então não abre nada); para sair vale a mesma chave que abre. Layout de ícones grandes; a Laura ganhou o atalho "Abrir o perfil de Isabela"; na área parental a linha de senha dela explica que abre com a senha da Laura ou do responsável (sem botão Trocar)
- Nota: migração (`migrate()` em `js/store.js`): quem já tinha o app ganha a Isabela (antes do responsável, sem tarefas) e o campo de estrelas, sem mexer no que já existia
- Nota: **achado e corrigido** — telas com partes ausentes (ex.: perfil sem atalhos, como o da Anna desde a v1) escreviam o texto "null" na tela. Novo `Util.fill()` ignora partes ausentes; o harness ganhou `cleanText()` e os testes conferem as telas principais (provado: com o jeito antigo, a regressão falha na tela da Anna)
- Nota: testes em `tests/v2-estrelas-isabela.mjs` e `tests/regras.mjs`

### B5-01 · Recompensas visuais (estrelinhas, pontos, bônus)
- Bloco: B5 · Versão 2
- Prioridade: Baixa
- Pronto quando: a definir com o Pedro quando a v1 estiver em uso
- Nota: 25/12/2026 — decisão do Pedro: **estrela por dia** (pontos trocáveis por prêmios ficam para uma versão futura, ver B5-04). Um dia vale ⭐ quando todas as tarefas daquele dia (menos as atrasadas) estão feitas; a estrela de hoje acompanha marcar/desmarcar e os dias passados ficam gravados em `state.stars`. Fileira segunda→domingo no topo do perfil ("N estrelas nesta semana"), aviso "Você ganhou a estrela de hoje! ⭐" e, na área parental, "⭐ N nesta semana" em cada filha
- Nota: regra em `Tasks.isDayComplete/updateStar/weekStars`; se o responsável acrescentar tarefa depois da estrela ganha, ela continua (só muda quando a criança marca/desmarca)

### B5-02 · Confete ou animação curta ao marcar tarefa
- Bloco: B5 · Versão 2
- Prioridade: Baixa
- Pronto quando: marcar uma tarefa dispara uma animação curta (sem pontuação) e respeita "reduzir movimento" do aparelho
- Nota: o MouseGame já tem um `confetti.js` que pode servir de base
- Nota: 25/12/2026 — `js/confetti.js` (canvas por cima de tudo, sem receber toques, some em ~1,3 s): 40 pedacinhos saindo da tarefa marcada, 120 quando o dia fica completo; desmarcar e tarefa atrasada não soltam; sair do perfil limpa; com "reduzir movimento" ligado não aparece. Testado em `tests/confete.mjs`

### B6-02 · Tela inicial: "Responsável" vira "Área do Responsável"
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: o botão discreto do responsável na tela inicial mostra "Área do Responsável" no lugar de "Responsável"
- Nota: pedido do Pedro em 25/12/2026. Hoje o texto vem do nome do perfil (`name: 'Responsável'` em `defaultProfiles()`, `js/store.js`), que também aparece como título na tela do PIN; decidir na hora se troca só o rótulo da tela inicial ou o nome do perfil todo. Quem já tem dados salvos no aparelho precisa de uma migração simples (o padrão só vale no primeiro uso)
- Nota: 25/12/2026 — decidido trocar só o rótulo: botão da tela inicial e título da tela do PIN mostram "Área do Responsável"; o nome guardado do perfil continua "Responsável", então não precisou migrar dados. Coberto em `tests/regressao-geral.mjs`

### B4-02 · Testes das regras de acesso e bloqueio
- Bloco: B4 · Qualidade
- Prioridade: Média
- Pronto quando: há testes para a hierarquia (senha da Anna não abre a Laura nem a área parental; a da Laura abre a Anna), o cercadinho (Anna não sai sozinha), a trava de 5 erros, o bloqueio por inatividade e o `localStorage` corrompido não travando o app (RNF01 a RNF04, RNF09)
- Depende de: B4-01
- Nota: 25/12/2026 — parte já coberta pelo B4-01: cercadinho (`regressao-geral`, `pwa`), Laura abrindo a Anna e área parental só com PIN (`regressao-geral`), dados ilegíveis no Node (`regras`). Falta: senha da Anna tentando abrir a Laura e a área parental, trava de 5 erros (inclusive sobrevivendo a recarregar), bloqueio por 2 min de inatividade, app indo para segundo plano e `localStorage` corrompido no navegador
- Nota: 25/12/2026 — `tests/acesso-bloqueio.mjs`: senha da Anna não abre a Laura; área parental não aceita bichinhos; senha da Laura abre a Anna direto da tela inicial; responsável também tira a Anna; trava de 5 erros (bichinhos e PIN travados, senha certa não entra, recarregar não solta, solta sozinha no fim do tempo); inatividade nas tarefas, na senha, na Anna, no formulário (rascunho não salvo) e toque reiniciando a contagem; app em segundo plano; dados corrompidos no navegador
- Nota: para testar a inatividade sem esperar 2 min, o teste encurta o timer só dentro do Chrome de teste (`Page.addScriptToEvaluateOnNewDocument`), ligado por uma chave no localStorage apenas naquela parte; o app não ganhou nenhum gancho de teste
- Nota: **achado e corrigido** — JSON válido mas com formato errado (ex.: com tarefas mas sem perfis, ou com a lista de perfis vazia) era aceito e deixava a tela inicial sem nenhum perfil, sem jeito de entrar. Agora `isUsable()` em `js/store.js` confere o formato; se não servir, guarda cópia e recomeça com o padrão. `security` torta é consertada sem descartar o resto. Confirmado rodando o teste com o `store.js` antigo (falha: 0 perfis) e com o novo (passa). Casos também cobertos em `regras.mjs`
- Nota: service worker v6 (mudou `js/store.js`); `node tests/run-all.mjs` passa 6 de 6

### B4-01 · Testes automatizados com Chrome headless
- Bloco: B4 · Qualidade
- Prioridade: Média
- Pronto quando: existe `tests/` com harness via CDP (sem Playwright/Puppeteer, como no MouseGame), `node tests/run-all.mjs` roda tudo e há um teste de regressão geral (entrar, marcar tarefa, recarregar e continuar marcada)
- Nota: 25/12/2026 — `tests/` com `lib/harness.mjs` (Chrome headless via CDP, adaptado do MouseGame, janela de celular e utilitários do app: `card`, `figs`, `digits`, `parentLogin`, `exit`, `back`...), `lib/server.mjs` (servidor local com modo sem internet, para o service worker), `lib/logic.mjs` (carrega as regras no Node) e `run-all.mjs`. Instruções em `tests/README.md`
- Nota: 5 arquivos: `regressao-geral` (novo: entrar, marcar/desmarcar, recarregar e continuar marcado, cercadinho, Laura abrindo a Anna, listas isoladas, área parental só com PIN), `regras` (Node), `pwa`, `area-tarefas`, `area-senhas-perfis` — os testes que rodavam só na pasta temporária durante B2/B3 viraram estes. `node tests/run-all.mjs` passa 5 de 5 (~1 min)
- Nota: conferido que os testes pegam erro de verdade — com o cercadinho da Anna quebrado de propósito, a regressão falhou; desfeito, voltou a passar
- Nota: o teste do service worker lê `VERSION` e `PRECACHE` do próprio `sw.js`, então não precisa mudar a cada versão nova

### B3-04 · Editar nome, avatar e cor dos perfis
- Bloco: B3 · Área do responsável
- Prioridade: Baixa
- Pronto quando: o responsável muda nome, avatar e cor de cada filha pela área parental, sem mexer no código
- Nota: 25/12/2026 — o cartão "Abrir um perfil" virou "Perfis", com ✏️ (editar) e Abrir em cada filha; tela própria `view-profile` com prévia do cartão da tela inicial, nome (até 20 letras, sem repetir o de outro perfil, sem diferenciar maiúscula), avatar (grade de 24) e cor (10 tons claros). Regras em `Store.validateProfile/updateProfile` (`js/store.js`); nível, senha e cercadinho do perfil não mudam
- Nota: testado no Chrome headless (tela de celular): nome vazio e nome repetido recusados; prévia acompanha nome, avatar e cor; voltar do Android descarta; tela inicial mostra nome, avatar e cor novos; a senha continua a mesma; a dica de saída da Anna usa o nome novo da Laura; persiste após recarregar. Regras também testadas por script em Node; testes anteriores repetidos e passando
- Nota: o perfil do responsável não entra na edição (nome fixo "Responsável"); ver B6-02
- Nota: o cartão "Em construção" da área parental saiu, já que o bloco B3 ficou completo

### B3-03 · Trocar senhas (bichinhos e PIN)
- Bloco: B3 · Área do responsável
- Prioridade: Alta
- Pronto quando: o responsável troca a sequência de bichinhos de cada filha e o próprio PIN; o app recusa duas filhas com a mesma sequência e pede o PIN atual antes de trocar o PIN
- Nota: hoje as senhas padrão (🐶🐱🐰, 🦁🐸🐼, 1234) só mudam editando `js/store.js`
- Nota: 25/12/2026 — cartão "Senhas" na área parental (Anna, Laura e PIN, cada um com "Trocar"); tela própria `view-secret` que reaproveita a grade de bichinhos e o teclado da tela de entrar. Bichinhos: nova sequência + confirmação; recusa sequência que já é de outra filha. PIN: pede o atual (erro conta para a trava de 5 tentativas), depois novo + confirmação. Confirmação diferente recomeça a troca
- Nota: o código da senha foi separado em peças (`slotsRow`, `figurePad`, `pinPad`, `secretMatches`, `registerFailure`) usadas pela entrada e pela troca, sem mudar o comportamento da entrada
- Nota: testado no Chrome headless (tela de celular): sequência da Laura recusada para a Anna; confirmação errada recomeça; Apagar no meio; PIN atual errado recusado e contado; voltar do Android no meio não muda nada; depois da troca a senha antiga não abre e a nova abre (Anna continua sem sair sozinha); PIN novo persiste após recarregar. Testes do B2 e do B3-01/02 repetidos e passando
- Nota: as senhas padrão continuam no código e no README (valem só no primeiro uso); o README agora orienta trocar logo no primeiro uso

### B3-02 · Criar, editar e excluir tarefas avulsas
- Bloco: B3 · Área do responsável
- Prioridade: Alta
- Pronto quando: dá para criar uma tarefa avulsa com data de início e fim, editar e excluir; ela some ao fim da janela se concluída e fica como atrasada se não (RF08, RF09)
- Depende de: B3-01 (reaproveita o mesmo formulário)
- Nota: 25/12/2026 — mesmo formulário do B3-01, com Tipo "📅 Avulsa (com prazo)" e datas de início e fim (se o início passa do fim, o fim acompanha; fim antes do início é recusado). A lista da área parental marca cada avulsa como Agendada, Atrasada ou Concluída
- Nota: trocar o tipo ou a filha de uma tarefa já existente apaga as marcações antigas dela (deixariam de fazer sentido); só mudar nome, ícone, dias ou datas mantém
- Nota: testado no Chrome headless: editar uma fixa para avulsa da Laura com prazo vencido faz ela aparecer como atrasada na lista e no cartão "Tarefas atrasadas"
- Nota: 30/12/2026 — substituído pelo B3-05: avulsas agora se criam no `data/tarefas.json` com `inicio` e `fim`

### B3-01 · Criar, editar e excluir tarefas fixas
- Bloco: B3 · Área do responsável
- Prioridade: Alta
- Pronto quando: na área do responsável dá para criar uma tarefa fixa para a Anna ou a Laura com título, ícone e dias da semana, editar e excluir; a criança vê a mudança na lista do dia (RF06, RF07)
- Nota: 25/12/2026 — cartão "Tarefas" na área parental com abas Anna/Laura, "+ Nova tarefa" e ✏️/🗑️ em cada linha; formulário em tela própria (`view-editor`) com para quem, nome (até 60 letras), ícone (grade de 30), tipo e dias da semana (com atalhos Todos os dias / Seg a Sex / Fim de semana). Regras em `Tasks.validate/save/describe` (`js/tasks.js`)
- Nota: testado no Chrome headless (tela de celular): salvar sem nome avisa e não sai; tarefa nova aparece na lista da Anna, que não vê nenhum botão de editar; voltar do Android no formulário volta à área parental sem salvar; excluir pede confirmação e persiste após recarregar. Regras também testadas por script em Node
- Nota: excluir usa o `confirm()` do navegador por enquanto; se ficar feio no Android, vira cartão de ajuste visual
- Nota: 30/12/2026 — substituído pelo B3-05: o formulário saiu do app e as tarefas passaram a ser editadas no `data/tarefas.json`

### B6-01 · Aviso de tarefa atrasada fala em "papai ou mamãe"
- Bloco: B6 · Ajustes visuais
- Prioridade: Média
- Pronto quando: ao tocar numa tarefa atrasada, a criança vê "Essa tarefa está atrasada. Procure o papai ou a mamãe." no lugar de "Fale com o responsável"
- Nota: texto atual em `onToggle()` (`js/app.js`); outros textos que a criança vê ainda falam "responsável" (dica de saída da Anna "Chame Laura ou o responsável…", link "Sou o responsável", "Digite a senha do responsável") — decidir com o Pedro se entram neste cartão ou num próximo
- Nota: 25/12/2026 — só o aviso da tarefa atrasada foi trocado; os outros textos com "responsável" que a criança vê ficaram como estão por decisão do Pedro (pode virar outro cartão)

### B2-04 · Tela amigável de erro com "Recomeçar"
- Bloco: B2 · PWA no Android
- Prioridade: Média
- Pronto quando: qualquer erro de JS não previsto mostra uma tela "Ops! Algo deu errado" com botão de recomeçar, com estilo inline (funciona mesmo se o CSS falhar), e ela não aparece no uso normal
- Nota: mesmo padrão do F2-43 do MouseGame
- Nota: 24/12/2026 — script inline no `<head>` do `index.html` (escuta `error` e `unhandledrejection`); Recomeçar recarrega o app, que abre na tela inicial pedindo senha. Testado no Chrome headless: aparece com um erro forçado e não aparece no uso normal

### B2-03 · Botão "Instalar app"
- Bloco: B2 · PWA no Android
- Prioridade: Média
- Pronto quando: um botão discreto na tela inicial aparece só quando o Chrome permite instalar (`beforeinstallprompt`), abre o pedido de instalação e some depois de instalado
- Nota: 24/12/2026 — `js/pwa.js` (registro do service worker + botão); no Chrome headless em localhost o botão já apareceu, sinal de que o manifest foi aceito como instalável

### B2-02 · Service worker com cache primeiro e checagem diária de atualização
- Bloco: B2 · PWA no Android
- Prioridade: Alta
- Pronto quando: o app abre direto do cache sem buscar a rede, verifica atualização no máximo uma vez por dia em segundo plano, e o `sw.js` documenta quando subir `VERSION`
- Nota: hoje o `sw.js` baixa todos os arquivos de novo a cada abertura; trazer a estratégia do F2-06 do MouseGame
- Nota: 24/12/2026 — `sw.js` reescrito com `VERSION` (v2), `PRECACHE` e checagem diária, no mesmo modelo do MouseGame; o cache novo é montado com `cache: no-store`. Testado no Chrome headless: cache `tarefinhas-v2` com todos os arquivos e o app abrindo com o servidor desligado

### B2-01 · Botão voltar do Android navega dentro do app
- Bloco: B2 · PWA no Android
- Prioridade: Alta
- Pronto quando: o voltar do Android repete a ação do botão visível de cada tela (na tarefa da Anna pede a senha da Laura ou o PIN; na senha volta para a tela anterior; na tela inicial fecha o app normalmente, com um toque)
- Nota: mesmo esquema do F2-41 do MouseGame (`history.pushState` + `popstate` reaproveitando a ação de cada tela); hoje o voltar fecha o app, o que é seguro (reabre pedindo senha) mas estranho
- Nota: 24/12/2026 — uma única entrada de "guarda" no histórico fora da tela inicial; o `popstate` repete a ação do botão visível (`BACK_ACTION` em `js/app.js`). Voltando ao início por outro caminho (Sair, inatividade, app em segundo plano), a guarda sai com `history.back()`, então o voltar na tela inicial fecha o app com um toque e o histórico não cresce
- Nota: testado no Chrome headless: Laura volta para o início; Anna volta para "Hora de sair?" e a senha dela não a tira de lá (a da Laura tira); área parental volta para o início; 3 ciclos seguidos não acumulam histórico
- Nota: aproveitado para corrigir um caso raro — desistir da senha durante os 180 ms de conferência podia abrir o perfil mesmo assim; agora `cancelUnlock()` zera o pedido antes

### B1-02 · Nomes das filhas nos perfis
- Bloco: B1 · Fundação
- Prioridade: Média
- Pronto quando: os perfis aparecem como Anna (5 anos) e Laura (8 anos)
- Nota: trocado em `defaultProfiles()` (`js/store.js`) e no README; quem já tinha aberto o app antes precisa apagar a chave `tarefinhas:v1` do localStorage para ver os nomes novos

### B1-01 · Primeira versão do PWA
- Bloco: B1 · Fundação
- Prioridade: Alta
- Pronto quando: tela de perfis, senha de figuras com hierarquia de três chaves, lista de tarefas marcável, estado no localStorage e bloqueio por 2 min de inatividade funcionando
- Nota: commit `c4122e2`. Regras de tarefa fixa, avulsa e atrasada testadas por script em Node; telas ainda não testadas em navegador (ver B1-03)
- Nota: a área do responsável já abre perfis e conclui/remove tarefas atrasadas (RF10); criar e editar tarefas ficou para o B3
