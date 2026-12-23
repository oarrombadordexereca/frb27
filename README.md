# Globant FRB 2027 · FPro Series

Site oficial da liga FIA Formula PRO FRB® (temporada 2027): calendário, resultados, classificação, equipes, pilotos, Team/Engine Performance, notícias, regulamento, links oficiais e FRB Fantasy.

## Estrutura

- `index.html`: o site inteiro (HTML, CSS e JavaScript, sem build).
- `data.js`: os dados da liga (equipes, pilotos, motores, calendário, resultados, ratings, Track Info, notícias, links e regulamento).
- `assets/`: logos, banners, imagens das notícias, logos dos motores e o regulamento em PDF.

## Painel da liga com login (Vercel)

Fora do Claude, o painel usa o **Supabase** (plano gratuito) como banco de dados e login. Os visitantes leem os dados direto do banco, então o que um admin salva aparece para todo mundo na hora. Só e-mails da lista de administradores conseguem gravar, e essa regra é aplicada pelo próprio banco, não pela página.

1. Crie uma conta em supabase.com e um projeto novo (região São Paulo, se aparecer).
2. Vá em **SQL Editor > New query**, cole o conteúdo de `supabase/setup.sql`, troque `SEU-EMAIL@exemplo.com` pelo seu e-mail e clique em **Run**.
3. Vá em **Authentication > Users > Add user > Create new user**. Use o mesmo e-mail, crie uma senha forte e marque **Auto Confirm User**. Repita para cada admin (e adicione o e-mail dele na tabela `admins`, com a mesma linha `insert` do fim do SQL).
4. Em **Authentication > Sign In / Providers**, desligue **Allow new users to sign up**. Assim ninguém cria conta sozinho.
5. Em **Project Settings > API**, copie a **Project URL** e a **anon public key** para o arquivo `config.js`. Nunca use a chave `service_role`.
6. Faça o commit. A Vercel publica sozinha.

O painel fica em `seusite.vercel.app/#painel`. Não existe link para ele no site. Entre com o e-mail e a senha criados no passo 3. O login fica salvo no navegador até você clicar em **Sair**.

Para tirar um admin, apague o e-mail dele da tabela `admins` (Table Editor) e o usuário em Authentication.

## Editar pelo site do Claude

O painel também abre no site hospedado no Claude (`#painel`), só para o dono do artefato. O que é salvo lá aparece na hora no site do Claude. Para levar ao site da Vercel: no Claude, aba **Enviar para a Vercel** > **Gerar código** > **Copiar código**; na Vercel, aba **Importar do Claude** > colar > **Conferir** > **Aplicar na Vercel**. As imagens enviadas no Claude vão junto e são enviadas ao Supabase. A cópia diária Vercel → Claude não apaga um bloco editado no Claude enquanto essa edição não tiver sido importada na Vercel (bloco `claudeSeen`).

## Como atualizar

Os dados ficam em `data.js`. O Painel da liga (dentro do site hospedado no Claude) gera um `data.js` novo na aba **Exportar**: substitua o arquivo aqui e publique.

## Rodar localmente

Abra `index.html` no navegador, ou sirva a pasta com qualquer servidor estático (por exemplo `npx serve .`).

> Sem o `config.js` preenchido, o site funciona só com os dados do `data.js` e o painel não abre.

## Site do Claude (cópia)

O site oficial é o da Vercel, e os dados são editados só no painel dele. O site hospedado no Claude é uma cópia: o painel de lá manda para a Vercel, e uma tarefa agendada copia os dados do Supabase para o banco do Claude uma vez por dia, com `tools/sync-claude.py`.

## Piloto do Dia (votação)

Depois que o resultado da corrida é lançado, abre sozinha uma votação de 24 horas na home (ao vivo, com contagem regressiva) e na página de resultados da etapa. Entram 5 pilotos: o vencedor, o 2º, o 3º e os dois que mais ganharam posições (largada = ordem da classificação). Se ninguém ganhou posições, entram o 4º e o 5º.

Cada corrida aceita só 1 voto por internet (IP) e por aparelho. Quem confere é o servidor (`api/piloto-do-dia.js`) e o banco, não a página.

Para ligar (uma vez só):

1. No Supabase, **SQL Editor > New query**, cole `supabase/piloto-do-dia.sql` e clique em **Run**. No fim aparece uma linha com a chave `VOTE_KEY`: copie.
2. Na Vercel, **Settings > Environment Variables**, crie `VOTE_KEY` com essa chave (Production) e faça **Redeploy**.

No site do Claude a votação não funciona (ele não acessa a Vercel); lá aparece um botão para votar no site oficial.

## Notícias no Discord

O site posta as notícias novas (automáticas e manuais) no canal da liga por um webhook do Discord.

1. No Discord, abra as configurações do canal: **Integrações > Webhooks > Novo webhook**. Dê o nome "Formula Pro News" e clique em **Copiar URL do webhook**.
2. Na Vercel, abra o projeto **frb27 > Settings > Environment Variables**, crie `DISCORD_WEBHOOK_URL` com essa URL (ambiente Production) e salve. Depois, em **Deployments**, use **Redeploy** no último deploy.
3. Entre no painel do site da Vercel. As 6 notícias mais recentes vão para o canal e, daí em diante, cada notícia nova é postada assim que aparece no site para um admin logado (por exemplo, logo depois de salvar um resultado).

O envio passa por `api/discord-news.js`, que só aceita pedidos de contas administradoras. As notícias já enviadas ficam marcadas no bloco `newsSent` do banco, então nada é postado duas vezes.

## Bot do Discord

O bot da liga responde no chat geral e no canal de comandos quando alguém o marca ou usa um comando (`!ajuda`, `!clima`, `!calendario`, `!performance`, `!classificacao`, `!resultado`, `!equipe`, `!piloto`, `!piada`). Ele não usa IA: as piadas e respostas ficam em `supabase/functions/frb-bot/jokes.ts`, a leitura do contexto (de quem se fala, tom, assunto, mensagem respondida e conversa dos últimos 10 minutos) em `context.ts`, a conversa sobre assuntos de fora da FRB em `talk.ts`, as gírias, os filtros e as perguntas que ele devolve em `social.ts` e os dados vêm do banco do site. Para ele saber qual piloto está falando, a tabela `bot_people` liga o usuário do Discord ao do Roblox: mudou o line-up, atualize lá. Xingamento dirigido ao bot e conteúdo sexual ficam sem resposta.

Ele roda no Supabase: a função `frb-bot`, acordada a cada 10 segundos pelo `supabase/bot-discord.sql`. O token do bot fica só em **Edge Functions > Secrets**, com o nome `DISCORD_BOT_TOKEN`. A Vercel não publica essa função: depois de mudar o código, publique-a de novo no Supabase. Para desligar o bot, rode `select cron.unschedule('frb-bot');` no SQL Editor.

## Vídeos e transmissões do YouTube

A home e a aba Mídia mostram o vídeo mais recente de cada canal do YouTube que está nos Links oficiais (endereços `youtube.com/@canal`), com a thumbnail. Se algum desses canais estiver ao vivo, aparece um aviso "AO VIVO" no topo da home, na aba Mídia e um ponto vermelho no menu. Quem lê o YouTube é `api/youtube.js` (sem chave de API, atualiza a cada 2 minutos). Só funciona no site da Vercel.

## Chefes de equipe no FRB Fantasy

A aba **Chefes** do FRB Fantasy tem uma carta para cada chefe de equipe, com overall e 6 atributos calculados sozinhos com os dados da equipe (Liderança, Estratégia, Desenvolvimento, Gestão de pilotos, Mercado e Resultados). No painel, aba FRB Fantasy, a tabela "Chefes de equipe" deixa digitar notas por cima do automático.

## Ligação com o jogo no Roblox

**Equipes:** o jogo lê os chefes, CEOs e pilotos (usuário do Roblox) do bloco `teams` do banco, a cada minuto (`ServerScriptService.FRB_SiteTeams`). Mudou no painel, muda no jogo. Engenheiros não têm usuário do Roblox no site, então ficam em `Extras`, no `FRBTeams` do jogo.

**Resultados:** quando qualquer sessão termina (treino, teste, Q1, Q2, Q3, sprint ou corrida), o jogo manda o resultado para a tabela `game_results` (`ServerScriptService.FRB_SiteResults`). Ele aparece no painel, aba **Resultados > Rascunhos do jogo**, e nada vai para o site até um admin abrir, conferir, salvar e confirmar a prévia. Q1, Q2 e Q3 viram uma classificação só.

Para ligar (uma vez só):

1. No Supabase, **SQL Editor > New query**, cole `supabase/resultados-do-jogo.sql` e clique em **Run**.
2. No painel, **Resultados > Rascunhos do jogo > Copiar chave do jogo**. No Studio, cole em **ServerStorage > FRB_SiteKey > Value** e publique o jogo. A chave só deixa criar rascunhos.
3. O jogo precisa de **Game Settings > Security > Allow HTTP Requests** ligado.

## Uma versão antiga nunca grava por cima da nova

Ao salvar, o painel lê de novo o que está no banco e junta as mudanças (`merge3` em `index.html`): só entra o que foi editado ali, e o que mudou em outra aba, aparelho ou pelo código do Claude continua. A gravação só vale se ninguém salvou entre a leitura e a escrita. Se os dois lados mudaram o mesmo ponto, nada é gravado e o painel avisa; salvar de novo fica com a versão de quem está salvando. Os rascunhos guardam de qual versão partiram, e um rascunho sem edição é trocado pelo que está no site.

## Prévia antes de publicar

No painel, ao salvar resultados, equipes e pilotos, FRB Fantasy, Track Info ou datas, abre antes uma prévia com tudo o que vai mudar no site: sessões de resultado novas ou alteradas, classificação de pilotos e construtores (posição, pontos, diferença para o líder), estatísticas de pilotos e equipes, médias de largada e chegada, duelos entre companheiros, gráficos, Team Performance e Engine Performance (índice, posição e diferença para o 1º), overall, atributos e ranking do Fantasy (pilotos, chefes e rating das equipes), cartas especiais, notícias automáticas (e Discord), Piloto do Dia, calendário, próximo evento e mudanças de line-up. Nada é gravado até clicar em **Publicar no site**; **Voltar e editar** mantém o rascunho.
