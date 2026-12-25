# Tarefinhas

PWA de rotina para as filhas: cada uma tem seu perfil, protegido por senha de figuras, e marca as próprias tarefas. HTML, CSS e JS puros, sem build. Requisitos completos em [docs/REQUISITOS.md](docs/REQUISITOS.md).

## Rodar localmente

O service worker só funciona em `https` ou `localhost`:

```bash
npx serve .
# ou
python -m http.server 8080
```

Para instalar no Android, publique em HTTPS (ex.: GitHub Pages), abra no Chrome e use "Adicionar à tela inicial".

## Senhas padrão

| Perfil | Senha | Abre |
| --- | --- | --- |
| Anna (5) | 🐶 🐱 🐰 | Só o próprio perfil |
| Laura (8) | 🦁 🐸 🐼 | O próprio, o da Anna e o da Isabela |
| Isabela (3) | sem senha própria | Abre com a senha da Laura ou do responsável; não sai sozinha |
| Responsável | PIN `1234` | Tudo, inclusive a área parental |

Troque as senhas logo no primeiro uso, pela **Área do responsável → Senhas**. Nome, avatar e cor de cada filha também se editam por lá (**Perfis → ✏️**). Os padrões só valem na primeira execução; depois disso vale o que está salvo no aparelho (`localStorage`).

## Estrutura

```
index.html            telas (seções trocadas via JS)
css/style.css         estilos, mobile first
js/util.js            datas locais e helper de DOM
js/store.js           estado, dados padrão e localStorage
js/tasks.js           regras: fixa, avulsa e atrasada
js/app.js             telas, senha, bloqueio por inatividade, botão voltar
js/pwa.js             service worker e botão "Instalar app"
sw.js                 cache offline + checagem diária de atualização
manifest.webmanifest  instalação como app
tests/                testes automatizados (ver tests/README.md)
```

## Comportamentos de segurança

- Volta para a tela inicial após 2 minutos sem toque, ou quando o app sai da tela (trocou de app, bloqueou o celular).
- O perfil da de 5 não sai sozinho: o "Sair" pede a senha da de 8 ou do responsável.
- 5 erros seguidos de senha travam a digitação por 30 segundos.

## Publicar uma atualização

1. Rode `node tests/run-all.mjs` e confira que tudo passa.
2. Suba `VERSION` em `sw.js` (ex.: `v2` → `v3`). Se criou um arquivo novo, coloque-o também em `PRECACHE`.
3. Faça o commit e o push. O app instalado pega a versão nova na próxima vez que for aberto (ou em até 1 dia, pela checagem automática).
