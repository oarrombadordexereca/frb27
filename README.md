# Globant FRB 2027 · FPro Series

Site oficial da liga FIA Formula PRO FRB® (temporada 2027): calendário, resultados, classificação, equipes, pilotos, Team/Engine Performance, notícias, regulamento, links oficiais e FRB Fantasy.

## Estrutura

- `index.html`: o site inteiro (HTML, CSS e JavaScript, sem build).
- `data.js`: os dados da liga (equipes, pilotos, motores, calendário, resultados, ratings, Track Info, notícias, links e regulamento).
- `assets/`: logos, banners, imagens das notícias, logos dos motores e o regulamento em PDF.

## Como atualizar

Os dados ficam em `data.js`. O Painel da liga (dentro do site hospedado no Claude) gera um `data.js` novo na aba **Exportar**: substitua o arquivo aqui e publique.

## Rodar localmente

Abra `index.html` no navegador, ou sirva a pasta com qualquer servidor estático (por exemplo `npx serve .`).

> Fora do Claude, o painel de edição fica desativado (ele usa o banco de dados do Claude). O site público funciona normalmente com os dados do `data.js`.
