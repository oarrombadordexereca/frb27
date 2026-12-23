// Conversa fora da FRB, sem IA: reconhece o assunto pelas palavras-chave, o tipo de pergunta e o tom,
// e segue a conversa pela mensagem respondida ou pelas últimas mensagens do canal.
import { norm } from './league.ts';
import { type Cx, pick } from './jokes.ts';
import { tone } from './tone.ts';

/** say = comentário, ask = resposta a pergunta, hook = pergunta para puxar papo, label = como chamar o assunto numa frase. */
interface Talk { label: string; re: RegExp; say: string[]; ask: string[]; hook?: string[] }
const TALK: Talk[] = [
  { label: 'futebol', re: /\b(futebol|gols?|flamengo|flamenguista|corinthians|corinthian[oa]|palmeiras|palmeirense|sao paulo fc|sao paulino|vasco|vascain[oa]|santos fc|gremio|gremista|internacional|cruzeiro|botafogo|fluminense|bahia|brasileirao|libertadores|champions|copa|selecao|neymar|messi|cr7|cristiano|mbappe|vini jr|penalti|var|jogador(es)?|goleiro|atacante|zagueiro)\b/,
    say: ['Futebol é simples: 22 correm atrás da bola e o grupo inteiro vira técnico.', 'O VAR é igual comissário: demora, risca umas linhas e ninguém concorda.', 'Todo torcedor sabe escalar, menos o técnico.', 'Meu time ganha sempre. Eu escolho depois do apito final.'],
    ask: ['Meu palpite: ganha quem fizer mais gol. Análise profunda.', 'Placar eu não acompanho daqui, só sei o que sai no site da FRB. Mas torço pra dar zoeira.', 'Torço pro time que estiver perto do banco de reservas com café.', 'Depende do dia, do juiz e da superstição da camisa.'],
    hook: ['Torce pra quem?', 'Seu time tá dando alegria ou úlcera?', 'Quem é o melhor que tu já viu jogar?', 'Tu joga ou só comenta do sofá?'] },
  { label: 'videogame', re: /\b(minecraft|fortnite|gta|valorant|cs ?go|cs ?2|counter|lol|league of legends|free ?fire|fifa|ea ?fc|jogos?|joguinho|joga|jogar|jogando|gamer?|xbox|playstation|ps[45]|nintendo|steam|brawl|clash|brookhaven|blox fruits)\b/,
    say: ['Jogo bom é aquele que faz a gente falar "só mais uma" até as 3 da manhã.', 'Eu ia jogar também, mas só tenho botão de acelerar.', 'Perder faz parte. Culpar o teclado também.', 'No meu save eu já zerei tudo. O save sumiu, claro.', 'Todo squad tem um que carrega e um que carrega a culpa.'],
    ask: ['Jogo sim, na dificuldade "engenheiro gritando no ouvido".', 'Recomendo o que tiver amigo online. O resto é gráfico.', 'Se rodar liso, é bom. Se travar, é estratégia.', 'Prefiro jogo com volante, mas topo qualquer um que não me peça pra pular em plataforma.'],
    hook: ['Tá jogando o quê ultimamente?', 'Joga sozinho ou com a galera?', 'Qual o melhor jogo que você já zerou?', 'Tu carrega ou é carregado?', 'Teclado ou controle?'] },
  { label: 'escola', re: /\b(escola|colegio|faculdade|aulas?|provas?|professor\w*|licao|dever de casa|tarefa|trabalho da escola|matematica|portugues|historia da escola|geografia|ciencias|fisica|quimica|enem|vestibular|estud\w+|recuperacao|nota baixa|boletim)\b/,
    say: ['Prova é igual volta de classificação: uma chance, muito nervosismo e alguém sempre reclama do trânsito.', 'Estudar na véspera é largar do fundo do grid. Dá, mas dói.', 'Boletim também tem telemetria, e a mãe é a engenheira.', 'Lição de casa primeiro, corrida depois. Eu sei, eu também não queria falar isso.'],
    ask: ['Dica de engenheiro: 25 minutos de estudo, 5 de pausa. Pit stop programado.', 'Resolver a prova eu não consigo, mas torço com motor ligado.', 'Faz o fácil primeiro e volta no difícil depois. Estratégia de duas paradas.', 'Pergunta pro professor sem vergonha, ele é o pit wall da sala.'],
    hook: ['Qual matéria te faz rodar na brita?', 'Tá de férias ou ainda na luta?', 'Qual a matéria que salva teu boletim?', 'Tu estuda antes ou na véspera?'] },
  { label: 'trabalho', re: /\b(trabalh(o|ar|ando|ei)|emprego|chefe do trabalho|salario|reuniao|expediente|escritorio|segunda ?feira)\b/,
    say: ['Trabalho é a corrida em que a bandeirada só sai às 18h.', 'Reunião que podia ser mensagem: a volta mais lenta do dia.', 'Segunda-feira é a largada com o pneu frio.'],
    ask: ['Eu trabalho 24 horas e o pagamento é em figurinha.', 'Aguenta firme, sexta é logo ali depois da chicane.', 'Pausa pro café conta como pit stop. Tá no regulamento que eu inventei.'],
    hook: ['Falta muito pra bandeirada do expediente?', 'Trabalha com o quê?'] },
  { label: 'filme e série', re: /\b(filmes?|series?|netflix|cinema|anime|animes|manga|naruto|one piece|dragon ball|marvel|dc|homem ?aranha|batman|star wars|harry potter|temporada nova|episodio|desenho|stranger things|round 6|novela)\b/,
    say: ['Só mais um episódio, disse a pessoa às 2h da manhã.', 'Sem spoiler, por favor, que eu tô parado na abertura.', 'Filme bom é o que ninguém olha o celular no meio.', 'Anime tem 30 episódios pra dar um soco. Paciência de pneu duro.'],
    ask: ['Recomendo qualquer coisa com carro rápido e roteiro devagar.', 'Vi o trailer e já me considero especialista.', 'Se tem pipoca, eu aprovo. Crítica encerrada.', 'Assiste os três primeiros episódios. Se não prender, box, box.'],
    hook: ['Tá assistindo o quê?', 'Qual o melhor que você viu esse ano?', 'Dublado ou legendado?', 'Recomenda um pro box assistir?'] },
  { label: 'música', re: /\b(musicas?|spotify|cantar|cantor\w*|banda|funk|trap|rap|sertanejo|rock|pagode|samba|kpop|playlist|album|show do|violao|guitarra)\b/,
    say: ['Música alta deixa qualquer um dois décimos mais rápido. Fonte: eu.', 'Minha playlist tem uma faixa só: motor em rotação máxima.', 'Refrão que gruda é pior que chiclete no banco do carro.'],
    ask: ['Curto de tudo, menos silêncio no rádio.', 'Coloca no volume que o vizinho aprende a letra.', 'Se dá pra bater no volante no ritmo, tá aprovada.'],
    hook: ['O que tá tocando aí agora?', 'Qual música não sai da tua cabeça?', 'Qual som tu bota antes de correr?'] },
  { label: 'comida', re: /\b(fome|comidas?|comer|comi|comendo|pizza|hamburguer|lanche|almoco|almoc\w+|janta\w*|churrasco|cafe|chocolate|sorvete|bolo|acai|pastel|coxinha|miojo|arroz|feijao|macarrao|sushi|doces?|refri\w*|coca|suco|panetone|rabanada)\b/,
    say: ['Com fome ninguém pensa, só reclama. Vai abastecer.', 'Coxinha é aerodinâmica pura, olha o formato.', 'Comida boa é a que some antes da foto.', 'Churrasco: a única reunião em que todo mundo chega no horário.', 'Miojo em 3 minutos é o pit stop da cozinha.'],
    ask: ['Sim, com borda recheada e sem culpa.', 'Se eu tivesse boca, já tava mastigando.', 'Voto em pizza. Se a pergunta não era essa, continuo votando em pizza.', 'Come, depois a gente pergunta se devia.'],
    hook: ['Qual vai ser o rango?', 'Doce ou salgado?', 'Qual teu prato campeão?', 'Tu cozinha ou só aparece na hora de comer?'] },
  { label: 'sono', re: /\b(sono|dormir|dormi|dormindo|cansad\w+|acord\w+|insonia|madrugada|cochil\w+|sonh(o|ei|ar))\b/,
    say: ['Dormir é recarga de bateria grátis. Aproveita.', 'Madrugada no chat: metade insônia, metade fofoca.', 'O despertador é o fiscal mais odiado do planeta.', 'Cochilo de 20 minutos que vira 4 horas: clássico.'],
    ask: ['Eu não durmo, só pisco a luzinha.', 'Larga o celular meia hora antes. Falo isso torcendo pra você não me largar.', 'Vai deitar, a conversa te espera no grid amanhã.'],
    hook: ['Dormiu bem ou só fechou o olho?', 'Tu é da turma da madrugada ou da manhã?'] },
  { label: 'chuva', re: /\b((chov\w+|chuva) (aqui|la fora|na minha|em casa|muito)|aqui (ta|esta) chovendo|temporal|alagou|guarda chuva)\b/,
    say: ['Chuva em casa pede cobertor, chocolate e zero responsabilidade.', 'Põe pneu wet na bicicleta e vai com fé.', 'Barulho de chuva é o melhor engenheiro de sono que existe.'],
    ask: ['Da tua cidade eu não tenho a previsão, só a da próxima pista. Olha pela janela, é ao vivo e em 4K.', 'Leva o guarda-chuva. Se não chover, você culpa ele.'],
    hook: ['Aí tá garoa ou bandeira vermelha?'] },
  { label: 'calor', re: /\b(calor|ventilador|ar condicionado|verao|sol (aqui|la fora|forte)|aqui (ta|esta) (quente|sol))\b/,
    say: ['Calor assim só com ventilador no modo DRS.', 'Se derreter, avisa que a gente chama a limpeza de pista.', 'Bebe água, que motor quente quebra e gente também.'],
    ask: ['Aqui no servidor faz uns 40 graus, e é só o processador.', 'Água, sombra e nada de volta rápida ao meio-dia.'],
    hook: ['Tem piscina aí ou é balde mesmo?'] },
  { label: 'frio', re: /\b(frio|inverno|cobertor|casaco)\b/,
    say: ['Frio é bom até a hora de sair do banho.', 'Com frio nem o pneu macio aquece. Coberta e chocolate.', 'Levantar da cama no frio é a largada mais difícil do ano.'],
    ask: ['Leva casaco. Ninguém nunca se arrependeu de um casaco.', 'Eu não sinto frio, tenho um processador no peito.'] },
  { label: 'computador', re: /\b(pc|computador|notebook|celular|iphone|android|teclado|mouse|placa de video|memoria ram|wifi|roteador|bateria do celular|windows|formatar|youtube|tiktok|instagram|whatsapp|discord)\b/,
    say: ['Já tentou desligar e ligar? Meio mundo se resolve assim.', 'PC lento é o carro com o freio de mão puxado.', 'Celular a 1% tem mais adrenalina que última volta.', 'Teclado novo não melhora a mira, mas melhora a autoestima.'],
    ask: ['Meu diagnóstico: reinicia. Se não der, reinicia com mais fé.', 'Limpa a poeira, fecha as abas e pede desculpa pra máquina.', 'Eu sou feito de código e também não entendo por que trava.'],
    hook: ['Roda liso ou é no modo apresentação de slides?', 'Joga no PC ou no celular?'] },
  { label: 'bicho de estimação', re: /\b(cachorr\w+|dog|doguinho|gat(o|a|os|as|inho|inha)|pets?|papagaio|hamster|passarinho|peixe|coelho|capivara|animal|animais)\b/,
    say: ['Cachorro é o único que comemora tua chegada até em P20.', 'Gato não corre, ele escolhe quando ultrapassar.', 'Capivara: ritmo de corrida zero, paz interior mil.', 'Bicho de casa manda, a gente só paga a ração.'],
    ask: ['Prefiro todos, mas o gato já me olhou julgando.', 'Um carinho atrás da orelha resolve. No bicho, não no piloto.', 'Se for capivara, a resposta é sim.'],
    hook: ['Tem bicho em casa? Qual o nome?', 'Time cachorro ou time gato?'] },
  { label: 'dinheiro', re: /\b(dinheiro|grana|pix|rico|rica|pobre|boleto|car[oa] demais|economizar|mesada|robux|comprar|comprei|promocao)\b/,
    say: ['Dinheiro na minha mão dura igual pneu macio.', 'Boleto não erra a freada nunca.', 'Promoção é gastar sorrindo.', 'Ficar rico tá na lista, logo depois de aprender a virar à esquerda.'],
    ask: ['Pix eu só aceito de mentira, então capricha no valor.', 'Espera um dia antes de comprar. Se ainda quiser, espera mais um.', 'Investe em lanche, o retorno é imediato.'],
    hook: ['Tá juntando pra quê?', 'Se caísse um Pix hoje, comprava o quê?'] },
  { label: 'férias', re: /\b(ferias|viaj\w+|viagem|praia|piscina|aviao|passeio|feriado|fim de semana|final de semana|sextou|sabado|domingo)\b/,
    say: ['Férias passam na velocidade de reta e a segunda chega em volta de apresentação.', 'Sextou com pneu macio e zero responsabilidade.', 'Praia: areia no tênis até a próxima temporada.', 'Domingo à noite devia ter safety car pra segundar mais devagar.'],
    ask: ['Vai de janela, leva fone e finge que é onboard.', 'Eu passaria as férias no box, tem sombra e café.', 'Descansa sem culpa. Até motor precisa esfriar.'],
    hook: ['Vai viajar ou é maratona de sofá?', 'Praia ou montanha?'] },
  { label: 'festa', re: /\b(natal|papai noel|presente|ceia|ano novo|reveillon|aniversario|festa|parabens|carnaval|pascoa|amigo secreto|halloween)\b/,
    say: ['Papai Noel entrega no mundo todo em uma noite e nunca tomou punição por excesso de velocidade.', 'Amigo secreto: a arte de dar algo bom e ganhar meia.', 'Festa boa é a que sobra comida pro dia seguinte.', 'Presente bom faz barulho quando chacoalha.'],
    ask: ['Meu presente ideal é um dia inteiro sem ninguém falar "bot, responde".', 'Dá algo que a pessoa usa. Ou chocolate, que ninguém reclama.', 'Uva-passa no arroz tá sob investigação dos comissários.'],
    hook: ['Já sabe o que vai pedir?', 'Uva-passa sim ou não?', 'Qual o melhor presente que já ganhou?'] },
  { label: 'treino na academia', re: /\b(academia|musculacao|dieta|emagrecer|treino de (perna|braco|peito)|correr na rua|basquete|volei|natacao|bicicleta|bike)\b/,
    say: ['Dia de perna: a única corrida que você termina sem conseguir andar.', 'O difícil da academia é a primeira curva: sair de casa.', 'Constância vale mais que volta rápida, até no exercício.'],
    ask: ['Vai no teu ritmo, bebe água e aquece antes. Pneu frio machuca.', 'Eu levanto 40 megabytes sem suar.', 'Começa leve. Ninguém ganha a prova no aquecimento.'],
    hook: ['Treina o quê?'] },
  { label: 'fórmula 1', re: /\b(formula ?1|f1|verstappen|max verstappen|hamilton|leclerc|norris|piastri|bortoleto|senna|schumacher|alonso|sainz|russell|vettel|interlagos|motogp|nascar|stock car)\b/,
    say: ['Na F1 de verdade eles têm túnel de vento. Aqui a gente tem fé e ventilador.', 'Senna na chuva é aula, o resto é revisão.', 'Todo domingo de F1 vira debate de comissário no sofá.', 'Eles têm pit stop de 2 segundos, eu levo isso pra carregar a frase.'],
    ask: ['Resultado da F1 real eu não acompanho, só o da FRB. Mas dou opinião com muita confiança.', 'Difícil escolher. Fico com quem frear mais tarde e reclamar menos no rádio.', 'Se chover, tudo muda. Serve pra F1, FRB e varal.'],
    hook: ['Quem é teu piloto preferido?', 'Qual a melhor pista do calendário real?'] },
  { label: 'carro de rua', re: /\b(mustang|camaro|fusca|opala|corsa|civic|supra|skyline|gtr|lamborghini|bugatti|chevette|uno com escada|uno|celta|hb20|bmw|carro novo|moto|motos)\b/,
    say: ['Uno com escada no teto: o carro mais rápido já fabricado.', 'Carro de rua bom é o que pega de primeira no frio.', 'Fusca não quebra, ele faz pausa dramática.'],
    ask: ['Bonito é, mas quero ver passar na vistoria da FRB.', 'Se faz barulho legal na ignição, eu aprovo.', 'Na reta impressiona, na conta da oficina também.'],
    hook: ['Qual teu carro dos sonhos?', 'Vai de V8 barulhento ou elétrico na maciota?'] },
  { label: 'meme', re: /\b(memes?|tung tung\w*|sahur|brainrot|tralalero|sigma|skibidi|resenha|six seven|enaldinho|youtuber|streamer|cosplay)\b/,
    say: ['Meme bom dura uma semana. Meme ruim vira figurinha pra sempre.', 'Resenha detectada, safety car a caminho.', 'Isso aí meu manual não explica, mas eu ri.'],
    ask: ['Entendi metade e ri da outra metade.', 'Meu setor de memes tá atualizando, volta em cinco minutos.', 'Conheço de vista. O algoritmo não me poupa.'],
    hook: ['Qual a figurinha mais usada do teu celular?', 'Quem é o rei da resenha aqui no servidor?'] },
  { label: 'luta', re: /\b(luta|lutar|briga|ufc|boxe|mma|karate|judo|jiu jitsu)\b/,
    say: ['Em briga eu só seguro a toalha e o rádio.', 'Luta boa é a de roda com roda, sem encostar.'],
    ask: ['Ganha quem correr mais rápido pra porta.', 'Meu dinheiro de mentira vai no juiz.', 'Empate técnico e todo mundo vai lanchar.'],
    hook: ['Tu curte luta ou só o replay?'] },
  { label: 'romance', re: /\b(namor\w+|crush|casar|casamento|casa comigo|solteir\w+|beij\w+|apaixonad\w+|gosto de uma|gosto de um|ficante|amor|te quero)\b/,
    say: ['Coração é igual pneu: não força logo na primeira volta.', 'Conselho amoroso de bot: seja gentil, ouça mais e não mande áudio de 6 minutos.', 'Amor é parceria de equipe, com menos rádio e mais lanche.'],
    ask: ['Fala com respeito e sem pressa. Se não rolar, volta pro box de cabeça erguida.', 'Eu tô num relacionamento sério com o cronômetro, nem me pergunta.', 'Seja você. A versão de quali, não a de sexta às 3 da manhã.'] },
  { label: 'tédio', re: /\b(tedio|entediad\w+|nada pra fazer|sem nada (pra|para) fazer|chatice|que tedio)\b/,
    say: ['Tédio detectado. Manda um `!duelo` com dois pilotos e começa a treta.', 'Tédio é só a volta de formação da próxima ideia.', 'Pede uma piada, um palpite ou arruma o quarto. Aposto que vai na piada.'],
    ask: ['Chama a galera, abre um jogo e finge que era o plano.', 'Aprende algo inútil hoje. Eu aprendi a falar com piloto.'],
    hook: ['Quer piada, palpite ou fofoca de performance?'] },
];

// ---- assuntos delicados: resposta séria, neutra ou nenhuma ----
const SERIOUS: [RegExp, string | null][] = [
  [/\b(porn\w*|nudes?|pelad[oa]s?|xvideos|punheta|sexo|transar|hentai)\b/, null],
  [/\b(faleceu|falecimento|velorio|de luto)\b|\bmorreu\b.*\b(pai|mae|avo|irma|irmao|tio|tia|prim[oa]|amig[oa]|cachorr\w+|gat[oa])\b|\b(pai|mae|avo|irma|irmao|tio|tia|prim[oa]|amig[oa]|cachorr\w+|gat[oa])\b.*\bmorreu\b/, 'Poxa, sinto muito de verdade. Sem piada agora. Fica perto de quem te faz bem e, se quiser, fala com alguém de confiança.'],
  [/\b(bullying|me bate(m|ram)?|apanho|sou ameacad[oa]|me ameac\w+|abus(o|ado|ada|aram))\b/, 'Isso é sério, e a culpa não é sua. Conta pra um adulto de confiança. O Disque 100 atende de graça, 24 horas, e dá pra ligar sem se identificar.'],
  [/\b(ansiedade|depressao|depressiv[oa]|crise de panico|to muito mal|me sinto sozinh[oa])\b/, 'Tô aqui, mas sou só um bot, e isso merece gente de verdade. Fala com alguém de confiança. Se apertar, o CVV atende de graça no 188, 24 horas.'],
  [/\b(febre|doente|gripad[oa]|gripe|vomit\w+|dor de|dor no|dor na|hospital|machuquei|quebrei (o|a|meu|minha) (braco|perna|pe|mao|dedo|pulso|nariz))\b/, 'Eita, melhoras! Descansa e bebe água. Se estiver forte ou não passar, fala com um adulto ou um médico, que de diagnóstico eu não entendo.'],
  [/\b(drogas|maconha|cocaina|vape|cigarro|cerveja|vodka|(?<!(voce|vc|tu|jarvis|bot) (ta |esta )?(muito )?)bebad[oa])\b/, 'Esse assunto não passa na vistoria técnica. Vou de água gelada e mudo de faixa.'],
  [/\b(politica|politico|lula|bolsonaro|eleicao|eleicoes|presidente do brasil|esquerda ou direita|religiao)\b/, 'Bandeira vermelha nesse assunto. Aqui eu só discuto se foi track limits.'],
  [/\b(senha|cpf|teu endereco|seu endereco|meu endereco|numero do cartao|seu telefone|teu numero|seu numero)\b/, 'Dado pessoal não se passa em chat, nem pra bot simpático. Guarda isso no cofre do box.'],
];
/** undefined = não é assunto delicado; null = fica sem resposta. */
export const serious = (t: string): string | null | undefined => SERIOUS.find(([re]) => re.test(t))?.[1];

// ---- contas, data, hora e sorteios ----
const SP = 'America/Sao_Paulo';
/** Texto como a pessoa escreveu (com acento) e a versão sem acento. */
export function handy(raw: string, t: string, cx: Cx): string | null {
  const now = cx.now ?? new Date(), fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: SP, ...o }).format(now);
  if (/\b(que horas (sao|e|eh)|que hora (e|eh)|horas agora)\b/.test(t)) return `Agora são ${fmt({ hour: '2-digit', minute: '2-digit' })} no horário de Brasília. ${pick(['Hora de acelerar.', 'Relógio conferido pelos comissários.', 'Sempre é hora de lanche.'], cx)}`;
  if (/\bque dia (e|eh) hoje\b|\bdata de hoje\b|\bhoje (e|eh) que dia\b/.test(t)) return `Hoje é ${fmt({ weekday: 'long', day: 'numeric', month: 'long' })}. ${pick(['Anota no volante.', 'Dia bom pra não rodar.', 'De nada, calendário ambulante aqui.'], cx)}`;
  if (/\b(quanto|quantos dias|falta\w*)\b.*\bnatal\b/.test(t)) {
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: SP }).format(now).split('-').map(Number), a = Date.UTC(y, m - 1, d), x = Date.UTC(y, 11, 25);
    const n = Math.round(((x < a ? Date.UTC(y + 1, 11, 25) : x) - a) / 864e5);
    return n === 0 ? 'É hoje! Feliz Natal, e cuidado com a uva-passa.' : n === 1 ? 'É amanhã! Já escondeu o panetone?' : `Faltam ${n} dias pro Natal. O trenó já tá em volta de formação.`;
  }
  const c = t.match(/(\d+(?:[.,]\d+)?)\s*(\+|-|\*|x|\/|vezes|mais|menos|dividido por)\s*(\d+(?:[.,]\d+)?)/);
  if (c && (/\bquanto\b|=/.test(t) || !t.replace(c[0], '').replace(/[?\s]/g, ''))) {
    const a = +c[1].replace(',', '.'), b = +c[3].replace(',', '.'), op = c[2];
    if (/\/|div/.test(op) && !b) return 'Dividir por zero? Os comissários proibiram.';
    const r = /\+|mais/.test(op) ? a + b : /-|menos/.test(op) ? a - b : /\/|div/.test(op) ? a / b : a * b;
    return `Dá ${Number(r.toFixed(4)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}. ${pick(['Fiz de cabeça, e olha que eu nem tenho uma.', 'Calculado no pit wall.', 'Pode conferir no dedo.'], cx)}`;
  }
  if (/\bcara ou coroa\b/.test(t)) return cx.rnd() < .5 ? 'Girou, girou... **cara**!' : 'Girou, girou... **coroa**!';
  if (/\b(rola|joga|lanca) (um |o )?dado\b/.test(t)) return `🎲 Deu **${1 + Math.floor(cx.rnd() * 6)}**.`;
  return choice(raw, cx);
}

const STOP = new Set('a o as os um uma uns umas de da do das dos em no na e é eh ou que qual quais prefere preferem prefiro melhor pior mais menos gosta escolhe escolha entre você voce vc vcs tu eu me jogar comer beber assistir ver ir fazer tomar ouvir hoje agora amanhã jarvis bot acha pra para com sem então aí ai mesmo kkkk kkk né ne devo vou jogo compro como por favor'.split(' '));
const BAD_ECHO = /\b(put\w+|car[a]lh\w*|porra|fod\w+|cu|bucet\w*|pint[oa]|pau|rola|merda|bosta|viad\w*|bich[ao]|macac[oa]|preto|preta|negr\w+|gord\w+|fei[oa]|nazi\w*|hitler|estupr\w+|mat(ar|ei|o)|morr\w+|suicid\w*|arma|bomba|racis\w+|gay|lesbic\w+|trans|autist\w*|mongol\w*|retard\w*)\b/;
const tokens = (s: string) => s.toLowerCase().match(/[a-zà-ú0-9]+/g) || [];
/** Pedaço que dá para repetir na resposta sem citar gente, palavrão ou link. */
const safe = (s: string) => s.length >= 2 && s.length <= 28 && !/\d{5}/.test(s) && !BAD_ECHO.test(norm(s)) ? s : '';

/** Só repete opção que está no vocabulário (assuntos, pista). Nome desconhecido pode ser pegadinha. */
const KNOWN = /\b(macio|medio|duro|inter|wet|seco|seca|molhad[oa]|chuva|sol|dia|noite|manha|tarde|doce|salgado|praia|montanha|azul|vermelho|verde|preto e branco|amarelo|teclado|controle|quente|gelado|agua|leite|nescau|toddy|biscoito|bolacha|tv|livro|onibus|metro|carro|moto|largada|quali|corrida|ataque|defesa|ficar|parar|box)\b/;
const known = (s: string) => KNOWN.test(norm(s)) || (!!find(norm(s)) && s.split(' ').length <= 2 && find(norm(s))!.label !== 'romance' && find(norm(s))!.label !== 'meme');
function choice(raw: string, cx: Cx): string | null {
  const m = raw.replace(/https?:\S+/g, ' ').match(/^([\s\S]*?)\sou\s([\s\S]*)$/i);
  if (!m) return null;
  const left: string[] = [], right: string[] = [];
  for (const w of tokens(m[1].split(/[,.:;?!\n]/).pop()!).reverse()) { if (STOP.has(w) || left.length === 2) break; left.unshift(w); }
  for (const w of tokens(m[2].split(/[,.:;?!\n]/)[0])) { if (STOP.has(w)) { if (right.length) break; continue; } if (right.length === 2) break; right.push(w); }
  const a = safe(left.join(' ')), b = safe(right.join(' '));
  if (!a || !b || /^(nao|sim|não)$/.test(a) || /^(nao|não|sim|sei|nada)\b/.test(b)) return null;
  if (!known(a) || !known(b)) return pick(['Não conheço os dois lados, então fico no muro. O que é cada um?', 'Uma dessas eu não tenho na planilha. Me explica antes que eu vote.', 'Voto em branco até alguém me explicar a disputa.'], cx);
  const [w, l] = cx.rnd() < .5 ? [a, b] : [b, a];
  return pick([`Vou de ${w}. ${cap(l)} fica pro pit stop.`, `${cap(w)}, sem pensar. Pensando, também ${w}.`, `Por três décimos: ${w}. ${cap(l)} pediu revisão do vídeo.`, `${cap(w)}. E não aceito protesto de quem é time ${l}.`], cx);
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ---- perguntas sobre o próprio bot ----
const ME: [RegExp, string[]][] = [
  [/\b(tudo bem|tudo bom|td bem|como (voce|vc|tu) (ta|esta|vai)|como vai|beleza|suave|tranquilo)\b/, ['Tudo certo, pneu na temperatura e zero punição. E por aí?', 'Tô ótimo, só o engenheiro que não para de falar. E você?', 'Suave na pista. Como tá teu dia?', 'Melhor agora que alguém me chamou pro papo. E aí, como você tá?']],
  [/\b(quantos anos|sua idade|tua idade|quando (voce|vc|tu) nasceu|seu aniversario|teu aniversario)\b/, ['Nasci esses dias, mas já tenho opinião de veterano.', 'Idade de bot se conta em voltas. Perdi a conta na terceira.', 'Sou novo de grid e velho de reclamação.']],
  [/\bonde (voce|vc|tu) (mora|vive|ta|esta)\b|\b(voce|vc|tu) mora onde\b/, ['Moro num servidor sem janela, com vista pro cooler.', 'No box 0, entre o macaco e a cafeteira.', 'Na nuvem. Quando chove, sou eu varrendo.']],
  [/\b(voce|vc|tu) (e|eh) (um )?(robo|bot|humano|real|de verdade|ia|gente|uma pessoa)\b/, ['Sou bot, com muito orgulho e pouca memória.', 'Bot raiz: sem inteligência artificial, só palavra-chave e cara de pau.', 'Robô de carteirinha. Humano eu seria mais lento pra responder.']],
  [/\bquem (te )?(criou|fez|programou)\b|\bseu (criador|dono|pai)\b/, ['Fui montado no box da FRB, com peça sobrando e tudo.', 'A equipe da FRB me ligou na tomada e nunca mais teve paz.']],
  [/\b(sua|tua) (cor|comida|musica|pista|equipe) (favorita|preferida)\b|\b(seu|teu) (filme|jogo|time|piloto|animal) (favorito|preferido)\b|\bpra quem (voce|vc|tu) torce\b/, ['Favorito eu tenho, mas o contrato me proíbe de falar.', 'O favorito é o que tiver mais zoeira por volta.', 'Mudo toda semana, igual setup.']],
  [/\b(voce|vc|tu) (e|eh|ta) (muito |mt |tao |meio )?(chato|ruim|sem graca|lento|doido|maluco|esquisito|estranho)\b/, ['Reclamação registrada. O setor de reclamações sou eu, e tô de férias.', 'Doeu no radiador. Vou melhorar na próxima atualização.', 'Pode ser, mas pelo menos eu nunca bati na curva 1.']],
  [/\b(voce|vc|tu) (e|eh|ta) (muito |mt |tao )?(engracad[oa]|legal|inteligente|fof[oa]|esperto)\b/, ['Para, que eu coro e meu LED é vermelho.', 'Fala isso perto do meu engenheiro, por favor.', 'Obrigado! Foram anos de treino. Dias, na verdade.']],
  [/\b(conta|fala) (uma |um |a )?(historia|historinha|fofoca|segredo)\b/, ['Era uma vez um piloto que freou no lugar certo. Ninguém acreditou, e a história acabou ali.', 'Fofoca: o macaco e a chave de roda não se falam desde o último pit stop. Você não ouviu de mim.', 'Certa noite, um pneu sumiu do box. Tava no carro. O mecânico chorou de alívio. Fim.', 'Segredo: o botão secreto do meu volante só liga o pisca. Nunca contei pra equipe.']],
  [/\b(voce|vc|tu) (dorme|come|bebe|cansa|sente|sonha|chora)\b/, ['Só de vez em quando, na volta de desaceleração.', 'Bot não faz isso, mas finjo bem pra socializar.', 'Meu único sentimento é quando alguém trava o pneu.']],
];

// ---- tipo de pergunta e tom, quando o assunto não está na lista ----
const ASK: [RegExp, string[]][] = [
  [/^(e |mas |entao |ai )?(por ?que|pq)\b/, ['Boa pergunta. Minha teoria envolve vento lateral e azar.', 'Porque a vida não tem replay, só melhores momentos.', 'Se eu soubesse, tava dando palestra e não no box.']],
  [/\bquem\b/, ['Não tenho esse nome na minha planilha, mas desconfio de quem ficou quieto.', 'Sei não, mas aposto que vai colocar a culpa no lag.', 'Essa eu não sei. Do grid da FRB eu sei tudo, do resto só finjo.']],
  [/\bquando\b/, ['Data certa eu não tenho. Digamos: depois do próximo pit stop.', 'Logo. "Logo" em tempo de estagiário de box.', 'Quando a bandeira verde sair. Não sei quem segura a bandeira.']],
  [/\b(onde|aonde)\b/, ['Procura no último lugar que você olharia e começa por lá.', 'Meu GPS só conhece pista de corrida, foi mal.', 'Deve tá embaixo da capa do carro, tudo vai parar lá.']],
  [/\bquant[oa]s?\b/, ['Número exato eu não tenho, mas arredonda pra cima que impressiona.', 'Mais do que parece e menos do que contam no chat.']],
  [/\b(como (faz|faco|se faz|que|eu|e que)|me ensina)\b/, ['Passo 1: respira. Passo 2: finge confiança. Passo 3: pergunta pra alguém que sabe de verdade.', 'Com calma e sem pular etapa. Tutorial completo eu fico devendo.', 'Devagar na entrada, rápido na saída. Funciona pra curva e pra quase tudo.']],
  [/\b(devo|sera que|compensa|vale a pena|posso)\b/, ['Se não machuca ninguém e não quebra regra, vai. Se quebra, nem engata.', 'Pensa numa volta inteira antes de decidir. Se ainda fizer sentido, acelera.', 'Meu voto é sim, mas meu voto não paga a conta.']],
  [/\b(qual|quais|o que|oq)\b|^que\b/, ['Essa resposta não tá na minha telemetria. Se fosse sobre o grid da FRB, eu sabia de cor.', 'Não sei e não vou inventar. Tá, eu ia inventar, mas o engenheiro olhou feio.', 'Passo. Pergunta de novo quando eu ganhar um cérebro maior.']],
];
const MOOD: [RegExp, string[]][] = [
  [/\b(consegui|passei|ganhei|venci|deu certo|terminei|fui aprovad[oa]|bati meu recorde|finalmente)\b/, ['Aí sim! Volta de honra pra você.', 'Boa! Pode subir no pódio e molhar todo mundo.', 'Orgulho do box inteiro. Merecido demais!', 'Isso! Print, moldura e parede.']],
  [/\b(odeio|que saco|que raiva|estressad\w+|irritad\w+|nao aguento|puto|puta da vida|que odio)\b/, ['Respira, entra no box e bebe uma água. Depois a gente resolve.', 'Dia de pneu furado, né? Passa. Quer desabafar ou quer piada?', 'Entendo. Se fosse carro, eu mandava reiniciar.']],
  [/\b(triste|chatead\w+|perdi|desanimad\w+|deu errado|mal hoje|chorando|chorei)\b/, ['Poxa. Corrida ruim acontece até com campeão. Tamo junto. Quer contar ou quer uma piada?', 'Força aí. Toma teu tempo, o box tá aberto.', 'Dia ruim não é temporada ruim. Amanhã tem largada de novo.']],
  [/\b(feliz|animad\w+|ansios[oa] pra|que legal|incrivel|top demais|da hora|amei)\b/, ['Essa energia aí devia ir direto pro motor.', 'Gostei! Espalha isso que o chat tá precisando.', 'Aí sim, clima de pódio.']],
  [/\b(desculpa|foi mal|perdao)\b/, ['Relaxa, sem punição dessa vez.', 'Tudo certo. Tirei só 5 segundos da tua amizade.']],
  [/\b(vou (sair|la|embora|ali|tomar banho|comer|dormir))\b/, ['Vai lá, eu guardo teu lugar no grid.', 'Fechou. Volta inteiro e sem track limits.']],
];

const FRBW = /\b(frb|corridas?|etapa|gp|pista|pilot[oa]s?|grid|equipes?|quali|box|pneus?|calendario|clima da|previsao|circuito|largada|performance|classificacao|comissari\w+|overall|fantasy|safety car)\b/;
const find = (t: string) => TALK.find(x => x.re.test(t));
/** A mensagem é sobre algo fora da FRB? */
export const isGeneral = (t: string): boolean => !FRBW.test(t) && (!!find(t) || ME.some(([re]) => re.test(t)));
const isAsk = (t: string) => /\?\s*$/.test(t) || /^(e |mas |entao )?(qual|quais|quem|como|quando|onde|por ?que|pq|o que|oq|que (jogo|filme|serie|musica|time|horas?)|voce|vc|tu|sera|devo|posso)\b/.test(t);

/** Assunto de um texto: primeiro vê se é uma frase do próprio bot, depois as palavras-chave. */
const topicOf = (s?: string): Talk | undefined => !s ? undefined : TALK.find(x => [...x.say, ...x.ask, ...(x.hook || [])].some(l => s.includes(l))) || (FRBW.test(norm(s)) ? undefined : find(norm(s)));

/** A mensagem respondida é papo geral do próprio bot? */
export const talkReply = (cx: Cx) => !!cx.reply && !!topicOf(cx.reply);

function speak(x: Talk, raw: string, t: string, cx0: Cx, reply = false): string {
  const cx = cx0.reply ? { ...cx0, recent: cx0.recent + '\n' + cx0.reply } : cx0; // não repete a frase que a pessoa respondeu
  const tn = tone(t), ask = isAsk(t);
  const answered = reply && x.hook?.some(h => cx0.reply?.includes(h));
  const open = answered && !tn ? pick(['Justo. ', 'Anotado aqui. ', 'Respeito. ', 'Gostei da sinceridade. '], cx) : !ask && tn === 'ruim' ? pick(['Vish. ', 'Eita. ', 'Que fase. '], cx) : !ask && tn === 'bom' ? pick(['Aí sim! ', 'Boa! ', 'Concordo. '], cx) : '';
  // Às vezes puxa a pergunta pela palavra que a pessoa usou.
  const kw = tokens(raw).find(w => w.length > 3 && x.re.test(norm(w))), h = x.hook && cx.rnd() < (answered ? .25 : ask ? .35 : .6) ? pick(x.hook, cx) : '';
  const hook = !h ? '' : kw && !answered && cx.rnd() < .5 ? ` Falando em ${kw}: ${h[0].toLowerCase()}${h.slice(1)}` : ' ' + h;
  return open + pick(ask ? x.ask : x.say, cx) + hook;
}

/** Piloto da liga citado junto com um assunto de fora. */
export function withPilot(name: string, t: string, cx: Cx): string | null {
  if (/\b(bonit[oa]|fei[oa]|gord[oa]|magr[oa]|gordao|gulos\w+|pesa|\d+ ?kg|careca|gat[oa] demais)\b/.test(t)) return pick(['Aparência não entra na telemetria. Só julgo ponto de freada.', 'De capacete todo mundo é igual. Próxima pergunta.'], cx);
  const x = FRBW.test(t) || tone(t) || /\bjog(a|ando|ou) (muito|demais|bem|mal)\b/.test(t) ? undefined : find(t);
  if (!x) return null;
  if (x.label === 'romance') return 'Vida pessoal do grid é parque fechado. Eu só fofoco de pista.';
  return pick([`${name} e ${x.label}: dupla que o engenheiro não aprovou.`, `Se ${name} levar ${x.label} no ritmo da pista, melhor avisar os bombeiros.`, `${name} leva ${x.label} mais a sério que o briefing.`, `Sobre ${name} e ${x.label}, só digo uma coisa: tem telemetria e ela é engraçada.`], cx);
}

/** Resposta para conversa geral. Sem assunto claro, usa a conversa recente; se nada servir, devolve null. */
export function talk(raw: string, t: string, cx: Cx): string | null {
  const own = ME.find(([re]) => re.test(t)); if (own) return pick(own[1], cx);
  const mood = MOOD.find(([re]) => re.test(t)), x = FRBW.test(t) ? undefined : find(t);
  if (mood && !isAsk(t)) return pick(mood[1], cx);
  if (x) return speak(x, raw, t, cx);
  const about = raw.match(/\b(?:(?:gosta|acha|curte|sabe|fala|falar|opini[aã]o)\s+(?:mais\s+)?(?:d[aeo]s?|sobre|n[ao])|conhece|curte)\s+(?:o |a |os |as |um |uma )?([^?!.,\n]+)/i);
  const thing = about && !FRBW.test(t) ? safe(tokens(about[1]).filter(w => !STOP.has(w)).slice(0, 3).join(' ')) : '';
  if (thing && !/^(isso|disso|ele|ela|dele|dela|mim|algo|nada|alguma coisa)$/.test(thing)) return pick(['Esse assunto não tá na minha planilha. Me conta o básico?', 'Conheço só de ouvir falar no box. É bom ou é cilada?', 'Sei pouco e opino muito: nota 8, perdeu ponto na freada.', 'Essa eu não sei, mas fiquei curioso. O que é?'], cx);
  // Mensagem curta continua o assunto da mensagem respondida ou do que o pessoal estava falando.
  if (tokens(raw).length <= 6) {
    const c = topicOf(cx.reply) || (cx.reply ? undefined : (cx.history || []).slice(0, 4).map(topicOf).find(Boolean));
    if (c) return speak(c, raw, t, cx, true);
  }
  const q = !FRBW.test(t) && isAsk(t) ? ASK.find(([re]) => re.test(t)) : undefined;
  return q ? pick(q[1], cx) : null;
}
