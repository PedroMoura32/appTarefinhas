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
| Filha de 5 | 🐶 🐱 🐰 | Só o próprio perfil |
| Filha de 8 | 🦁 🐸 🐼 | O próprio e o da de 5 |
| Responsável | PIN `1234` | Tudo, inclusive a área parental |

Nomes, cores, avatares e senhas ficam em `defaultProfiles()` em `js/store.js` (a edição pela área parental vem na próxima versão). Os padrões só valem na primeira execução; depois disso vale o que está no `localStorage`.

## Estrutura

```
index.html            telas (seções trocadas via JS)
css/style.css         estilos, mobile first
js/util.js            datas locais e helper de DOM
js/store.js           estado, dados padrão e localStorage
js/tasks.js           regras: fixa, avulsa e atrasada
js/app.js             telas, senha, bloqueio por inatividade
sw.js                 cache offline (suba o número de CACHE a cada versão)
manifest.webmanifest  instalação como app
```

## Comportamentos de segurança

- Volta para a tela inicial após 2 minutos sem toque, ou quando o app sai da tela (trocou de app, bloqueou o celular).
- O perfil da de 5 não sai sozinho: o "Sair" pede a senha da de 8 ou do responsável.
- 5 erros seguidos de senha travam a digitação por 30 segundos.
