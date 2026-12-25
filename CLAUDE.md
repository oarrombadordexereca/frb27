# Regras para quem mexe neste repositório

O site está em dois lugares: Claude (artefato 655c6afc-9f42-4b03-8dc2-63294a1a7241, o principal, onde ficam o painel e os dados) e Vercel (cópia visual, publica sozinha a `main`). Várias conversas mexem nele ao mesmo tempo, então uma versão antiga pode apagar trabalho novo.

- Antes de editar e de novo antes de abrir o PR: `git fetch origin main` e junte a `main` na sua branch.
- No site do Claude, publique só `index.html`/`data.js` da `main` já com o seu PR dentro, nunca da branch ou de uma cópia em `/mnt/project-files/site-frb`. Use `base_version` da versão que você acabou de ler, modo patch, e não remova arquivos `assets/sb/`.
- Os dados (fotos, resultados, equipes, notícias...) ficam na coleção `league` do banco do artefato, não em `data.js` nem em `copia.json`. O `copia.json` e `assets/sb/*.webp` são gerados por `tools/copia.py`: não edite à mão. O artefato tem um `copia.json` próprio (terceiro argumento do script) e aceita no máximo 512 arquivos: não publique lá o do repositório nem todos os `.webp`. Não troque um bloco inteiro por uma cópia antiga: leia o documento, mude só o campo necessário e grave com `ifVersion`, `src: "claude"` e `at` = agora em ms.
- A Vercel recebe do painel, pelo conector `Jogo FRB` (`cloudflare/site.js`, `api/site.js`), o que for salvo no Claude. Se você gravou no banco sem o painel, isso só vai para a Vercel quando um admin abrir o site do Claude, ou na cópia diária: avise. Nunca ponha chave na página.
- FRB Fantasy e Apostas: contas e cristais ficam no Cloudflare (`cloudflare/`), nunca no Supabase. Quando `copia.json` mudar, rode `node tools/mercado.mjs` e publique `mercado.json` junto.
- No painel, grave sempre por `save()`/`doSave()`, que juntam as mudanças. Não grave no banco direto.
- Ao gravar um resultado sem usar o painel, grave junto `results[etapa].ini[sessão]` = começo real da sessão em Brasília (`AAAA-MM-DDTHH:MM`), a não ser que seja a primeira da etapa e a data dela já esteja certa. Sem isso o mercado do jogo não reabre. Se não souber a hora, pergunte.
