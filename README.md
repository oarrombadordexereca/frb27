# Globant FRB 2027 · FPro Series

Site oficial da liga FIA Formula PRO FRB® (temporada 2027): calendário, resultados, classificação, equipes, pilotos, Team/Engine Performance, notícias, regulamento, links oficiais e FRB Fantasy.

## Estrutura

- `index.html`: o site inteiro (HTML, CSS e JavaScript, sem build).
- `copia.json` e `assets/sb/`: a cópia dos dados e fotos do site do Claude (gerada por `tools/copia.py`).
- `data.js`: os dados padrão da liga (equipes, pilotos, motores, calendário, resultados, ratings, Track Info, notícias, links e regulamento).
- `assets/`: logos, banners, imagens das notícias, logos dos motores e o regulamento em PDF.

## Onde ficam os dados

O site do Claude (artefato `655c6afc-9f42-4b03-8dc2-63294a1a7241`) é o **principal**: o painel (`#painel`) só abre nele, para o dono e para quem tem permissão de editor no artefato, e grava na coleção `league` do banco dele. As fotos enviadas pelo painel ficam guardadas no próprio artefato.

O site da Vercel é uma **cópia visual**, que se atualiza sozinha quando algo muda no Claude:

1. O admin salva no painel. A página do Claude (`envManda`, em `index.html`) manda os dados, o `mercado.json` calculado na hora e as fotos novas pelo conector `Jogo FRB`, em segundos. Sem mudança, nada é enviado.
2. O servidor do Cloudflare (`cloudflare/site.js`) compara com o que a Vercel mostra. Se sumir equipe, resultado ou nota, se uma parte encolher muito ou se uma nota voltar a um valor antigo, ele recusa e o painel pergunta (aba **Cópia para a Vercel**). Ele guarda as últimas 40 versões.
3. `/copia.json` e `/mercado.json` da Vercel passam por `api/site.js` (regras em `vercel.json`), que mostra a versão do servidor. Se ele não responder, ou se os arquivos do repositório forem mais novos, mostra os arquivos.

Só quem tem o conector ligado envia (veja "Ligação com o jogo no Roblox"). O que for gravado no banco sem o painel, ou por um admin sem o conector, vai quando um admin com o conector abrir o site do Claude.

O `copia.json`, o `mercado.json` e `assets/sb/*.webp` do repositório são a **reserva**, e também a base com que o servidor compara. Uma tarefa diária os atualiza com `tools/copia.py`:

1. Salvar a coleção `league` do artefato em um arquivo (`db_list` com `as_file`).
2. Rodar `python3 -I tools/copia.py ARQUIVO`. Se ele listar imagens em `faltam`, baixar os originais do artefato para uma pasta e rodar de novo com ela no fim do comando (precisa do Pillow).
3. Publicar `copia.json` e as imagens novas na `main`.
4. Publicar no artefato o `copia.json` próprio dele, que o script grava no caminho dado como terceiro argumento. É o que vê quem abre o site sem entrar no Claude. Ele usa as imagens originais que já estão lá, porque o artefato aceita no máximo 512 arquivos: não publique lá o `copia.json` nem todos os `.webp` do repositório.

O endereço `https://frb27-gilt.vercel.app/copia.json` pode ser lido por outros programas, como o jogo: `league.teams` tem as equipes.

### Fotos dos jogadores

Em **Equipes e pilotos**, o botão **Atualizar todas as fotos** busca no Roblox o avatar de todos os pilotos, CEOs e chefes e já publica. O painel pede cada foto pela ferramenta `roblox_foto` do conector `Jogo FRB` (`cloudflare/site.js`), que usa o `api/roblox.js` da Vercel. Só troca a foto de quem mudou de skin (`photoSig`, a assinatura da imagem do Roblox). Foto enviada à mão não tem `photoAuto` e só é trocada com a opção marcada. A ferramenta precisa estar na lista `mcp` das permissões do artefato.

### O que dependia do Supabase

O Supabase foi desligado do site em dezembro de 2026. Sem ele, não funcionam as notícias automáticas no Discord. O código continua no repositório (`supabase/`, `api/`), e as seções abaixo sobre essas partes valem só se o `config.js` voltar a ter um projeto do Supabase.

## Como atualizar

Edite pelo painel do site do Claude. O `data.js` guarda só os dados padrão (calendário, pontos, motores e o que ainda não foi salvo no painel).

## FRB Fantasy e Apostas

O jogo dos visitantes: comprar cartas (2 pilotos, 1 equipe, 1 motor, 1 chefe), marcar o 2X, apostar no top 10 da próxima sessão e subir no ranking, tudo com cristais, que não valem dinheiro.

- `fantasy-regras.js`: preços, pontos, cotações, piso, teto e ações. Roda igual no site e no servidor. Os números ajustáveis ficam em `CFG`, no topo.
- **Pacotinhos e coleção:** `PACOTES` e `RARIDADES`, em `fantasy-regras.js`, definem o que vem em cada pacote e as chances de cada raridade. O preço é calculado (valor médio do que sai ÷ `CFG.margemPac`), então nunca edite à mão. O sorteio é feito no Cloudflare. Cartas repetidas ficam em `U.col`.
- **Contas:** nick e senha. O servidor guarda só o resumo da senha (PBKDF2 com sal) e do código de sessão, limita as tentativas, trata nicks parecidos como iguais e derruba os outros aparelhos quando a senha muda. Não há recuperação por e-mail: se alguém perder a senha, a organização só pode trocar o nick ou apagar a conta.
- **Presente:** `PRESENTE`, em `fantasy-regras.js`, é um valor que cada conta resgata uma vez em **Meu time**. Só para contas criadas até a data `ate`, mais as liberadas uma a uma em `mais`.
- `fantasy.js` e `fantasy.css`: as telas.
- `cloudflare/`: o servidor, no plano grátis do Cloudflare. Contas, times e apostas ficam num banco SQLite de um Durable Object. Nada disso usa o Supabase.
- `mercado.json`: calendário, resultados e ratings que o servidor lê da Vercel. O painel manda um novo a cada mudança. O arquivo do repositório é a reserva, gerado por `node tools/mercado.mjs` depois do `tools/copia.py`; os dois arquivos precisam ir juntos no mesmo PR. Sem isso, um resultado novo não paga pontos nem apostas.

O site do Claude não consegue acessar outros endereços, então lá as abas só mostram preços e cotações. Quem joga, joga pela Vercel.

**Servidor:** fica em `https://frb27.tvsaaron16.workers.dev` (`fantasyApi`, no `config.js`). No painel do Cloudflare, o projeto `frb27` é ligado a este repositório: branch `main`, pasta raiz `/` (a configuração é o `wrangler.toml`), sem comando de build, comando de deploy `npx wrangler deploy`. Com isso, cada merge na `main` publica o servidor sozinho. A chave da organização é o segredo `CHAVE_ORG` (12 letras ou mais), em **Settings > Variables and Secrets**. Sem o painel, dá no mesmo rodar na raiz do repositório: `npx wrangler login`, `npx wrangler secret put CHAVE_ORG` e `npx wrangler deploy`.

**Prazos:** o mercado e as apostas abrem quando sai o resultado de uma sessão e fecham no começo da próxima. O time é guardado a cada sessão. Sem motor ou sem equipe ele não corre e não pontua; piloto e chefe podem faltar. O começo da primeira sessão da etapa é a data e hora do painel **Datas** (só a data: à meia-noite). Nas corridas, o painel Datas tem um dia para o treino livre (`r1`, um por fim de semana), a classificação (`r1_q`), a sprint (`r1_s`) e a corrida (`r1_r`), cada um com `_h` para o horário; só o do treino livre fecha o mercado. O horário dos outros dias só entra como sugestão no campo abaixo. O das outras é o campo **Começo da sessão**, no painel **Resultados**, que pode ser salvo antes da sessão, com a lista vazia (`results[etapa].ini[sessão]`, como `2027-01-10T20:30`, de Brasília).

Sem horário marcado, o mercado fica aberto e a proteção vem depois: o resultado só vale com a hora em que a sessão começou, e o servidor desfaz o que cada conta fez depois dela (tabela `antes`). Um resultado gravado sem essa hora deixa o mercado fechado até ela ser preenchida. Lance os resultados na ordem: uma sessão lançada depois de outra mais à frente já valer não conta no jogo. Em **FRB Fantasy > Como funciona > Organização da liga** dá para fechar antes da hora ou marcar uma etapa como cancelada, que devolve as apostas.

**Prévia:** com `previa: true` no `config.js`, tudo roda só no navegador, com botão para simular sessões.

## Rodar localmente

Abra `index.html` no navegador, ou sirva a pasta com qualquer servidor estático (por exemplo `npx serve .`).

> Aberto direto do arquivo, sem servidor, o site mostra só os dados do `data.js`.

## Piloto do Dia (votação)

Depois que o resultado da corrida é lançado, abre sozinha uma votação de 24 horas na home (ao vivo, com contagem regressiva) e na página de resultados da etapa. Entram 5 pilotos: o vencedor, o 2º, o 3º e os dois que mais ganharam posições (largada = ordem da classificação). Se ninguém ganhou posições, entram o 4º e o 5º.

Cada corrida aceita só 1 voto por internet (IP) e por aparelho. Quem confere é o servidor do Cloudflare (`cloudflare/votos.js`, endereço `/voto`), não a página. Os votos ficam num banco separado das contas do Fantasy (instância `votos`), e o que identifica quem votou é apagado quando a votação fecha.

Quando a votação fecha, o vencedor aparece no fim da notícia da corrida, tanto na automática quanto no resumo aprovado (`dotdNoticia`, em `index.html`). Com empate, aparecem todos os empatados. Isso é montado na hora de mostrar: o texto guardado no banco não muda.

Se o resultado da corrida for retirado do site, a votação dela é apagada e abre de novo quando o resultado voltar.

Só funciona no site da Vercel: a página do Claude não acessa outros endereços, então lá não há votação nem o vencedor na notícia.

## Notícias no Discord

O site posta as notícias novas (automáticas e manuais) no canal da liga por um webhook do Discord.

1. No Discord, abra as configurações do canal: **Integrações > Webhooks > Novo webhook**. Dê o nome "Formula Pro News" e clique em **Copiar URL do webhook**.
2. Na Vercel, abra o projeto **frb27 > Settings > Environment Variables**, crie `DISCORD_WEBHOOK_URL` com essa URL (ambiente Production) e salve. Depois, em **Deployments**, use **Redeploy** no último deploy.
3. Entre no painel do site da Vercel. As 6 notícias mais recentes vão para o canal e, daí em diante, cada notícia nova é postada assim que aparece no site para um admin logado (por exemplo, logo depois de salvar um resultado).

O envio passa por `api/discord-news.js`, que só aceita pedidos de contas administradoras. As notícias já enviadas ficam marcadas no bloco `newsSent` do banco, então nada é postado duas vezes.

## Bot do Discord

O bot da liga responde no chat geral e no canal de comandos quando alguém o marca ou usa um comando (`!ajuda`, `!clima`, `!calendario`, `!performance`, `!classificacao`, `!resultado`, `!equipe`, `!piloto`, `!piada`). Ele não usa IA: as piadas e respostas ficam em `supabase/functions/frb-bot/reply.ts` e os dados vêm do banco do site. Xingamento dirigido ao bot fica sem resposta.

Ele roda no Supabase: a função `frb-bot`, acordada a cada 10 segundos pelo `supabase/bot-discord.sql`. O token do bot fica só em **Edge Functions > Secrets**, com o nome `DISCORD_BOT_TOKEN`. A Vercel não publica essa função: depois de mudar o código, publique-a de novo no Supabase. Para desligar o bot, rode `select cron.unschedule('frb-bot');` no SQL Editor.

## Vídeos e transmissões do YouTube

A home e a aba Mídia mostram o vídeo mais recente de cada canal do YouTube que está nos Links oficiais (endereços `youtube.com/@canal`), com a thumbnail. Se algum desses canais estiver ao vivo, aparece um aviso "AO VIVO" no topo da home, na aba Mídia e um ponto vermelho no menu. Quem lê o YouTube é `api/youtube.js` (sem chave de API, atualiza a cada 2 minutos). Só funciona no site da Vercel.

## Chefes de equipe no FRB Fantasy

A aba **Chefes** do FRB Fantasy tem uma carta para cada chefe de equipe, com overall e 6 atributos calculados sozinhos com os dados da equipe (Liderança, Estratégia, Desenvolvimento, Gestão de pilotos, Mercado e Resultados). No painel, aba FRB Fantasy, a tabela "Chefes de equipe" deixa digitar notas por cima do automático.

## Ligação com o jogo no Roblox

**Equipes:** o jogo lê os chefes, CEOs e pilotos (usuário do Roblox) em `league.teams` do `copia.json`, a cada 10 minutos (`ServerScriptService.FRB_SiteTeams`). O que muda no painel chega ao jogo em até 10 minutos, junto com a Vercel. Engenheiros não têm usuário do Roblox no site: ficam em `Extras`, no `ReplicatedStorage.FRBTeams`.

**Resultados:** quando qualquer sessão termina (treino, teste, Q1, Q2, Q3, sprint ou corrida), o jogo manda o resultado para o servidor do Cloudflare (`ServerScriptService.FRB_SiteResults` → `cloudflare/rascunhos.js`). Ele aparece no painel do site do Claude, aba **Resultados > Rascunhos do jogo**. Nada é publicado sozinho: abra, confira a ordem e o começo da sessão, salve e confirme a prévia. Q1, Q2 e Q3 viram uma classificação só. O rascunho traz todos que fizeram tempo. Para quem não está no site, o cartão pergunta quem é: a outra conta de um piloto do site (o resultado vai para ele, e se as duas contas correram fica a melhor colocada), um piloto novo (entra como reserva na equipe escolhida, já sugerida a do jogo, só quando o resultado é salvo) ou fora do resultado. A escolha fica no navegador do admin (`DRAFT.who`) e vale para os próximos rascunhos; `GM_OFF` lista as contas que já começam fora. Os rascunhos ficam separados das contas do Fantasy e não entram no `mercado.json`.

A página do Claude não acessa outros endereços, então o painel lê os rascunhos por um **conector** da conta Claude de quem o abre. Para ligar, uma vez por conta que edita resultados:

1. No Studio, copie o endereço em **ServerStorage > FRB_PainelURL > Value**. Ele contém a chave do jogo: não publique em lugar nenhum.
2. Em [claude.ai > Configurações > Conectores](https://claude.ai/customize/connectors), adicione um conector personalizado com o nome exato `Jogo FRB` e esse endereço.
3. No painel, **Resultados > Rascunhos do jogo > Atualizar**, e permita o uso do conector.

O jogo precisa de **Game Settings > Security > Allow HTTP Requests** ligado, e a chave fica em **ServerStorage > FRB_SiteKey**. O repositório guarda só o resumo dela (`CHAVE_SHA256`, em `cloudflare/rascunhos.js`), que não serve para descobrir a chave. Para trocar, mude os três: a chave no Studio, o resumo no código e o endereço do conector.

## Resumo da corrida

Quando o resultado de uma corrida ou sprint é salvo, o painel mostra embaixo dele (**Resultados**) uma notícia pronta com pódio, volta mais rápida, melhor parada, estratégia e punições (`rsmTexto`, em `index.html`). Ela só entra no site com **Aprovar e publicar**: vira uma notícia comum do bloco `news`, com id `resumo-<etapa>-<sessão>`, toma o lugar da notícia automática da mesma corrida e fica em destaque no início até a etapa seguinte ter resultado. Os resumos esperando aprovação também aparecem em **Notícias**. O que o jogo não mediu fica fora do texto e o painel avisa. Se o resultado mudar depois da aprovação (`h`, o resumo do texto gerado), o painel oferece a versão nova e o site mantém a antiga até alguém aprovar. Os quadros do destaque são lidos do resultado, não do texto.

## Designs no painel

A aba **Designs** do painel monta as artes da FRB com os dados do site (88 modelos em 4 categorias, 285 versões) e exporta em PNG de 2160 × 2700. O site público usa os mesmos modelos, sempre na versão original e sem os ajustes do admin (`dgCard`, `dgLista` e `dgPinta` em `index.html`): no início, os da última sessão lançada, abaixo de uma capa com a bandeira e o traçado da etapa (`dgCapa`; pista sem traçado mostra só a bandeira); em Awards e em Resultados, o de quem liderou a sessão. Eles são desenhados no navegador do visitante e os arquivos só são baixados quando um design chega perto da tela. A bandeira ao lado do piloto é a nacionalidade dele (`drivers[].cc` no bloco `teams`, campo País em Equipes e pilotos); sem esse campo, vale Brasil (`CC_PADRAO`).

O jogo pode mandar dados extras com o resultado, todos opcionais: em cada linha, `x` = `vm` (km/h), `vb` (km/h máximo na melhor volta), `ers` (na melhor volta, em %: `[potência média do elétrico, bateria média, bateria gasta]`), `s` (melhores setores), `st` (pneus e voltas), `rit` (ritmo médio), `inv` (voltas anuladas), `bv` (nº da melhor volta), `pit`, `pt` (tempo parado, com as punições pagas no box), `pts` (cada parada: `[[volta, segundos sem a punição], ...]`), `g` (largada), `pos` (posição a cada volta), `lid` (voltas na liderança), `ot` (usos do Overtake) e `pen` (total de punições); na sessão, `data.x` = `ar`, `pista`, `chuva`, `sc` e `vsc`. Tempos em segundos. O painel confere o formato (`gmExtra`, `gmCond`) e guarda em `results[etapa].sessions[sessão][i].x` e `results[etapa].cond[sessão]`. Speed trap, Team speed trap, ERS on the fastest lap, Race pace, Best sectors, Tyre strategy, Driver strategy, Lap chart e os de pit stop só aparecem quando esses dados existem. Os rankings de parada mais rápida usam `pts`; sem ele, só o `pt` de quem parou uma vez e não foi punido. O prêmio de pit stop dá os pontos da corrida (`points`) à melhor parada de cada piloto, somados por equipe.

**Comparar pilotos** (`#comparar-piloto1,piloto2,etapa.sessão`; `ano` no lugar da sessão = temporada): `comparar()` em `index.html` faz a conta de tempos, speed trap, ERS e paradas, e o design Driver comparison (`versus`) usa a mesma. Ela também lê `x.vb` (km/h na melhor volta) e `x.ers` (`[potência média, bateria média, bateria gasta]`, em %), quando existirem. O ano só soma sessões em que os dois correram, porque tempo e velocidade dependem da pista. O que falta aparece como traço.

- `designs.js`: motor de desenho em canvas, PNG e ZIP. `designs-modelos.js`: um `mod(...)` por modelo, com os candidatos (`cands`), os textos editáveis (`campos`) e o desenho (`draw`). `designs-painel.js` e `designs.css`: a tela.
- Em Ajustar, o admin troca a cor do fundo e a cor e o tamanho dos logos das equipes. Vale por design e versão, em todas as etapas, e fica no navegador dele (`frb-designs`, chave `_p`). O fundo é tudo que o modelo desenha antes do primeiro texto, foto ou logo (`g.frente()` no motor): texto que faz parte do fundo leva `fundo: 1`.
- O admin aprova de quem é cada design antes de ele ser feito. A sugestão evita repetir piloto na mesma etapa, e trocar o piloto pede nova aprovação. As aprovações e os ajustes ficam no navegador do admin, não no banco.
- Cada modelo tem versões (`vars`): a original, a de fundo roxo e texto branco, e as que ele tiver a mais em `vars` (Formula 2, Las Vegas, 2021...). A escolhida chega em `c.var`. As cores que mudam ficam em `TEMAS`, e um layout diferente vai em `outras`. Trocar a versão não pede nova aprovação.
- O que o site não guarda nunca é inventado, vira campo para preencher: porcentagens do Piloto do Dia, pontos da temporada anterior, temperaturas, vento e velocidade máxima.
- Os dados chegam por `FRB_SITE.designs` (`index.html`). Os textos usam a Plus Jakarta Sans, a mesma do site; a outra fonte de `assets/fonts/` é a assinatura do primeiro nome. As duas são livres (licença OFL).
- Ao publicar no site do Claude, envie junto os quatro arquivos e `assets/fonts/`.

## Traçado, zonas e previsão do tempo

O desenho de cada pista fica em `TRK_REAL` (`index.html`): começa na linha de chegada, no sentido da corrida, e `t` marca as curvas. O resto é editado em **Track Info** e fica em `track[etapa]`: `zones` = `{ sm: [[início, fim], ...], det, act }` (Straight Mode, detecção e ativação do Overtake, em % da volta), `prev` = previsão por dia (`fp`, `quali`, `sprint`, `race`: `w`, `min`, `max`, `ch`, `ve`), `prevSrc` = fonte dela e `mapUse` = usar a imagem enviada no lugar do desenho. A previsão é digitada: a página do Claude não consegue buscar.

## Recordes por pista

`#recordes` (`trackRecords` e `renderRecords` em `index.html`) mostra a melhor volta, o maior speed trap e a parada mais rápida de cada circuito. Nada é salvo à parte: sai de `results` toda vez que os dados mudam, somando as etapas com o mesmo `circuit` do calendário, testes e treinos também. Linhas `DSQ` não contam, e as paradas são só de corrida e sprint, sem a punição. Speed trap de sessão anterior a 01/01/2027 (`RC_VM_OK`) pode estar inflado, porque um carro caindo no void contava: aparece como "medição antiga" e perde para qualquer medição mais nova na mesma pista. `#recordes-<etapa>` abre na pista dela.

## Uma versão antiga nunca grava por cima da nova

Ao salvar, o painel lê de novo o que está no banco e junta as mudanças (`merge3` em `index.html`): só entra o que foi editado ali, e o que mudou em outra aba, aparelho ou pelo código do Claude continua. A gravação só vale se ninguém salvou entre a leitura e a escrita. Se os dois lados mudaram o mesmo ponto, nada é gravado e o painel avisa; salvar de novo fica com a versão de quem está salvando. Os rascunhos guardam de qual versão partiram, e um rascunho sem edição é trocado pelo que está no site.

## Prévia antes de publicar

**Visual de fim de semana:** nos dias de uma etapa, pelas datas do painel **Datas** (horário de Brasília), o topo do início vira a etapa, com contagem, traçado, programação com a previsão do Track Info e o último resultado. Nas outras páginas aparecem só um aviso na barra de cima e a marca no card do calendário. Em **Datas** dá para deixar no automático, ligar já para a próxima etapa ou desligar (`dates.fds`: vazio, `on` ou `off`). Para ver antes, sem mudar nada para os outros, abra `#previa-r1` (ou `#previa-r1-2` para o segundo dia).

No painel, ao salvar resultados, equipes e pilotos, FRB Fantasy, Track Info ou datas, abre antes uma prévia com tudo o que vai mudar no site: sessões de resultado novas ou alteradas, classificação de pilotos e construtores (posição, pontos, diferença para o líder), estatísticas de pilotos e equipes, médias de largada e chegada, duelos entre companheiros, gráficos, Team Performance e Engine Performance (índice, posição e diferença para o 1º), overall, atributos e ranking do Fantasy (pilotos, chefes e rating das equipes), cartas especiais, notícias automáticas (e Discord), Piloto do Dia, calendário, próximo evento e mudanças de line-up. Nada é gravado até clicar em **Publicar no site**; **Voltar e editar** mantém o rascunho.
