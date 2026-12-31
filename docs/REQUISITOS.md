# Tarefinhas — Requisitos

_Atualizado em: 2026-12-24_

App de rotina (celular/tablet, PWA) onde cada filha tem seu próprio perfil e marca as próprias tarefas, com perfis isolados por senha para que uma não interfira na outra. A primeira versão foca em organização e controle; recompensas ficam para depois.

## Perfis e controle de acesso

São três chaves em escada: cada nível abre o que está abaixo dele, nunca o que está acima. Toda ação destrutiva (criar, editar, excluir tarefa) fica só na área parental.

| Quem está com o aparelho | Com a senha dele, consegue entrar em | Nunca consegue entrar em |
| --- | --- | --- |
| Filha de 5 anos | Só o perfil dela | Perfil da de 8 e área parental |
| Filha de 8 anos | O perfil dela e o perfil da de 5 | Área parental |
| Pai/responsável | Qualquer perfil e a área parental | — |

A filha de 5 fica "no cercadinho": dentro do perfil dela ela marca as tarefas, mas não sai sozinha. Quem a tira de lá é a de 8 (com a senha da própria de 8) ou o responsável. A filha de 3 anos não tem perfil próprio nesta versão; as tarefas dela, se houver, são conduzidas pela de 8.

A senha pode ser de figuras (sequência de bichinhos na ordem certa) para as crianças, o que funciona mesmo para quem ainda não lê. A área parental usa uma senha sua, separada.

## Regras das tarefas

Existem dois tipos de tarefa:

- **Fixa (rotina):** marcada para certos dias da semana e aparece sozinha nesses dias. Zera todo dia — amanhã ela volta desmarcada.
- **Avulsa:** vale por uma janela com início e fim (ex.: de segunda a sexta desta semana) e some quando a janela acaba.

A criança só marca e desmarca. Ela não cria, não edita e não exclui nada. Toda a montagem das tarefas (criar, editar, excluir, definir dias e prazos) acontece na área parental.

Tarefa avulsa que passou do prazo sem ser feita **não some**: fica visível como atrasada, com aviso. A remoção ou a conclusão forçada de uma tarefa atrasada é só do responsável, pela área parental — assim o controle não se perde e serve até de assunto para conversar com a filha sobre o que ficou para trás.

## Requisitos funcionais

| ID | Requisito |
| --- | --- |
| RF01 | Tela inicial de seleção de perfil, no estilo Netflix, uma opção por filha |
| RF02 | Entrar em um perfil exige a senha do nível correspondente (figuras para as crianças, senha separada para a área parental) |
| RF03 | Cada perfil tem sua própria lista de tarefas, isolada das demais |
| RF04 | A criança pode marcar uma tarefa como feita e desmarcar se errou |
| RF05 | A criança não pode criar, editar nem excluir tarefas |
| RF06 | Área parental protegida por senha para criar, editar e excluir tarefas de qualquer filha |
| RF07 | Suporte a tarefa fixa, vinculada a dias da semana, que reaparece desmarcada a cada dia |
| RF08 | Suporte a tarefa avulsa, com janela de início e fim, que some ao fim da janela se concluída |
| RF09 | Tarefa avulsa não concluída até o prazo é mantida e exibida como atrasada |
| RF10 | Remover ou concluir à força uma tarefa atrasada é exclusivo da área parental |
| RF11 | A partir do perfil da de 8, é possível desbloquear o perfil da de 5 usando a senha da própria de 8 |
| RF12 | O perfil da de 5 não permite sair sozinho para outro perfil — **revisto em 31/12/2026 (B6-07):** Anna e Isabela saem sozinhas para a tela inicial, que já é protegida pelas senhas dos outros perfis |

## Requisitos não funcionais

| ID | Requisito |
| --- | --- |
| RNF01 | Isolamento entre perfis: nenhuma filha acessa ou altera o perfil de outra fora da hierarquia definida |
| RNF02 | Nenhuma ação destrutiva acontece sem a senha do nível adequado |
| RNF03 | Ao fechar o app ou bloquear a tela, ele volta à tela inicial e pede a senha de novo |
| RNF04 | Bloqueio automático por inatividade após alguns minutos, voltando à tela inicial |
| RNF05 | Acessibilidade por idade: ícones grandes e cores para quem ainda não lê, texto para a de 8 |
| RNF06 | Usabilidade: a criança consegue marcar as tarefas sozinha, sem ajuda |
| RNF07 | Funciona bem em celular e tablet (PWA responsivo) |
| RNF08 | Escalável: nasce com os perfis das três filhas em mente, mesmo que a de 3 entre depois |
| RNF09 | Persistência confiável: o que foi marcado não se perde entre sessões |

## Fora do escopo desta versão

O foco da primeira versão é organização e controle. Ficam para uma segunda versão:

- Recompensas visuais (estrelinhas, pontos, bônus) quando a tarefa é concluída
- Uma animação curta ou confete ao marcar uma tarefa — gostinho de recompensa, sem pontuação
- Perfil próprio para a filha de 3 anos
