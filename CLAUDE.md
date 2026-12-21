# Regras para quem mexe neste repositório

O site está em dois lugares: Vercel (oficial, publica sozinho a `main`) e uma cópia no Claude (artefato 655c6afc-9f42-4b03-8dc2-63294a1a7241). Várias conversas mexem nele ao mesmo tempo, então uma versão antiga pode apagar trabalho novo.

- Antes de editar e de novo antes de abrir o PR: `git fetch origin main` e junte a `main` na sua branch.
- No site do Claude, publique só `index.html`/`data.js` da `main` já com o seu PR dentro, nunca da branch ou de uma cópia em `/mnt/project-files/site-frb`. Use `base_version` da versão que você acabou de ler, modo patch, e não remova arquivos `assets/sb/`.
- Os dados (fotos, resultados, equipes, notícias...) ficam na tabela `league` do Supabase, não em `data.js`. Não troque um bloco inteiro por uma cópia antiga: em SQL, mude só o campo necessário e atualize `at = now()`.
- No painel, grave sempre por `save()`/`doSave()`, que juntam as mudanças. Não chame `upsert` direto.
