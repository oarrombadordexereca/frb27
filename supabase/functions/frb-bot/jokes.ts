// Piadas e respostas prontas do bot. Para criar mais, é só acrescentar frases nas listas.
// Regras: brincar com corrida, carro, equipe e número do site. Nada de aparência, vida pessoal ou ofensa.
import type { League } from './league.ts';

export type Pil = League['pilotos'][number];
export type Eq = League['equipes'][number];
/** recent = o que o bot já falou há pouco no canal, para não repetir frase; reply = mensagem que a pessoa respondeu;
 *  history = conversa recente, da mais nova para a mais antiga; me = piloto que está falando. */
export interface Cx { rnd: () => number; recent: string; reply?: string; history?: string[]; me?: Pil | null; now?: Date; hide?: (s: string) => string }

export function pick(list: string[], cx: Cx): string {
  // cx.hide troca os nomes do grid por "#": a mesma piada com outro nome também conta como repetida.
  const h = cx.hide || ((x: string) => x), seen = h(cx.recent), fresh = list.filter(x => !seen.includes(h(x))), a = fresh.length ? fresh : list;
  return a[Math.floor(cx.rnd() * a.length)];
}
const any = <T>(a: T[], cx: Cx) => a[Math.floor(cx.rnd() * a.length)];

export function pilotJoke(p: Pil, L: League, cx: Cx): string {
  const n = p.name, t = p.team, pista = L.pista || 'essa pista';
  const j = [
    `${n}? Freia tão cedo que ${pista} já mandou a conta das placas de 100 metros.`,
    `O rádio da ${t} pra ${n}: "push, push". Resposta: "tô empurrando, o carro que não quer ir".`,
    `${n} pediu mais asa. A ${t} mandou um energético.`,
    `${n} conhece cada zebra de ${pista} pelo nome. De tanto passar por cima.`,
    `A telemetria de ${n} parece batimento cardíaco: sobe, desce e assusta o engenheiro.`,
    `${n} fez a volta perfeita ontem. No banho.`,
    `Perguntei pra ${n} qual o segredo da curva 1. Resposta: "torcer".`,
    `${n} não erra a freada, só escolhe uma curva diferente da que a pista oferece.`,
    `O engenheiro disse "box, box" e ${n} entendeu "vai, vai". Clássico.`,
    `${n} economiza tanto pneu que a Pirelli pediu ele de volta com etiqueta e tudo.`,
    `Track limits é só uma opinião, segundo ${n}.`,
    `${n} tem duas velocidades: volta de classificação e "tô só aquecendo o pneu".`,
    `Se desculpa desse ponto, ${n} já era líder do campeonato.`,
    `${n} jura que era lag. Os comissários estão ouvindo o depoimento do roteador.`,
    `O capacete de ${n} tem mais patrocínio que ritmo hoje. Amanhã muda, confia.`,
    `${n} no simulador: lenda. ${n} na largada: "quem colocou essa barreira aqui?"`,
    `A ${t} pediu calma, ${n} pediu motor. Ninguém ganhou nada.`,
    `${n} ultrapassa por fora, por dentro e às vezes pela área de escape.`,
    `Retrovisor de ${n} é item decorativo, vem até com adesivo.`,
    `${n} chamou o carro de "inguiável" e melhorou três décimos na volta seguinte. Ator demais.`,
  ];
  if (p.reserva) j.push(
    `${n} é reserva da ${t}: melhor vista do box, zero multa por track limits.`,
    `${n} tá com tanta vontade de correr que já decorou até a cor da cadeira do pit wall.`,
    `${n} manda "melhoras" pros titulares da ${t} antes de alguém ficar doente. Só por precaução.`,
    `Reserva da ${t} tem função importante: ${n} segura o guarda-sol com muita aerodinâmica.`,
    `${n} esquenta tanto o banco da ${t} que virou manta térmica oficial.`,
    `Cuidado, titulares da ${t}: ${n} já ajustou o banco pra própria altura.`);
  else j.push(
    `${n} é titular da ${t}, e o reserva não para de perguntar se tá tudo bem.`,
    `Titular da ${t}, ${n} tem vaga garantida até a próxima reunião.`);
  if (p.ovr) {
    if (p.ovr >= 88) j.push(`Overall ${p.ovr}? ${n} pagou o cara do Fantasy, só pode.`, `${n} com ${p.ovr} de overall. Até a carta tá mais rápida que muito carro do grid.`, `Overall ${p.ovr}: ${n} não entra no Fantasy, o Fantasy que pede licença.`, `${p.ovr} de overall e ainda reclama do carro. ${n}, deixa um pouco pros outros.`);
    else if (p.ovr >= 78) j.push(`${n} com ${p.ovr} de overall: bom demais pra zoar muito, ruim demais pra eu ficar quieto.`, `Overall ${p.ovr}: ${n} tá a um café de virar problema pra galera da frente.`, `${n}, ${p.ovr} no Fantasy. Nota de quem estuda na véspera e passa.`);
    else j.push(`${n}, overall ${p.ovr} no Fantasy. Calma que a temporada é longa e o safety car ajuda.`, `Overall ${p.ovr}: ${n} tá guardando o ritmo pra surpreender. Tá guardando bem.`, `${n} tem ${p.ovr} no Fantasy. É o famoso "bom e barato" do seu time.`);
  }
  if (p.pos) {
    if (p.pos === 1) j.push(`${n} foi P1 na última sessão. Aproveita e tira print, vai que não repete.`, `${n} P1 na última sessão. O resto do grid só viu a luz traseira.`, `P1 pra ${n}. Já pode reclamar do trânsito com propriedade.`);
    else if (p.pos <= 5) j.push(`P${p.pos} na última sessão, hein ${n}? Já dá pra pedir aumento pra ${t}.`, `${n} P${p.pos} na última: rápido o bastante pra sonhar, longe o bastante pra reclamar do setup.`);
    else if (p.pos > p.de * .7) j.push(`${n} foi P${p.pos} de ${p.de} na última sessão. Diz que tava testando a aerodinâmica do fundo do grid.`, `P${p.pos} de ${p.de}: ${n} largou, passeou, viu a paisagem e voltou.`, `${n} P${p.pos} na última. A visão panorâmica do grid é toda sua.`);
    else j.push(`${n} P${p.pos} de ${p.de}: bem no meio do pelotão, onde moram os retrovisores quebrados.`, `P${p.pos} na última sessão. ${n} tá no meio da tabela igual time que só quer paz.`);
  }
  if (L.chuva >= 40) j.push(`Com ${L.chuva}% de chance de chuva, ${n} já tá procurando onde liga o limpador de viseira.`, `Se chover em ${pista}, ${n} vira piloto de jet ski.`, `Chuva de até ${L.chuva}%: ${n} pediu pneu wet, boia e um coach.`);
  return pick(j, cx);
}

export function teamJoke(e: Eq, L: League, cx: Cx): string {
  const n = e.name;
  const j = [
    `A ${n} chamou pro box e o pneu ainda tava no frete.`,
    `Estratégia da ${n}: plano A, plano B e reza.`,
    `Reunião da ${n}: duas horas pra decidir a cor do macaco.`,
    `A ${n} trouxe atualização pro carro. Era um adesivo novo, mas ficou lindo.`,
    `Pit stop da ${n} é igual delivery: "saiu pra entrega" e ninguém sabe onde tá.`,
    `Engenheiro da ${n} abriu a planilha, a planilha pediu pra fechar.`,
    `A ${n} calculou tudo pra corrida, menos a corrida.`,
    `No box da ${n} tem café, sofá e uma leve sensação de desespero.`,
    `A ${n} disse que tá escondendo ritmo. Escondeu tão bem que nem a equipe acha.`,
    `Rádio da ${n}: "estamos verificando". Tradução: ninguém faz ideia.`,
    `A ${n} pediu investigação do carro da frente. O motivo: tava na frente.`,
    `A ${n} tem o plano perfeito pra ${L.pista || 'próxima etapa'}. Só falta combinar com os outros carros.`,
  ];
  if (e.pos === 1) j.push(`A ${n} é a referência na performance. Os comissários já tão medindo a prancha.`, `${n} em P1 na performance. O túnel de vento deles tem ar-condicionado, só pode.`, `Todo mundo quer copiar o carro da ${n}. O fotógrafo da rival já tá no box.`);
  else if (e.pos) j.push(`${n}: P${e.pos} de ${e.de} na performance, a ${e.gap}s da ponta. No papel é pouco, na reta é outro CEP.`, `Dizem que a ${n} achou ${e.gap}s no simulador. Falta achar na pista.`, `${e.gap}s pra referência: a ${n} jura que é só trocar o ar do pneu.`, `A ${n} tá em P${e.pos} na performance. O carro é bom, quem não colabora é o vento.`);
  if (L.chuva >= 40) j.push(`Previsão com até ${L.chuva}% de chuva: a ${n} já separou o pneu de pista seca, só pra garantir a emoção.`, `Se chover, a ${n} vai chamar pro box três voltas depois de todo mundo. Tradição é tradição.`);
  return pick(j, cx);
}

export const randomJoke = (L: League, cx: Cx): string => {
  const r = cx.rnd();
  if (r < .5 && L.pilotos.length) return pilotJoke(any(L.pilotos, cx), L, cx);
  if (r < .75 && L.equipes.length) return teamJoke(any(L.equipes, cx), L, cx);
  return pick(PUNS, cx);
};

const PUNS = [
  'Por que o piloto levou uma escada pra corrida? Pra subir no pódio de algum jeito.',
  'Qual o cúmulo da velocidade? Fazer o pit stop e o pneu chegar depois.',
  'O que o pneu macio falou pro duro? "Você dura mais, mas eu aproveito a vida."',
  'Por que o safety car não tem amigos? Todo mundo só anda atrás dele por obrigação.',
  'O que é um pontinho laranja na pista? Um cone que era pra ser zebra.',
  'Meu engenheiro terminou comigo: disse que eu precisava de mais espaço e abriu a asa.',
  'O piloto foi ao médico e disse que via tudo passando rápido. O médico falou: "então você tá parado".',
  'Qual o prato favorito do comissário? Punição ao molho de 5 segundos.',
  'Por que a barreira é a melhor ouvinte do grid? Todo mundo acaba indo falar com ela.',
  'Sabe o que é mais curto que a reta? A paciência do engenheiro na volta 3.',
  'O motor pediu férias. A equipe respondeu: "só na volta de desaceleração".',
  'Dois pneus conversando: "tô acabado". "Relaxa, ainda faltam 20 voltas".',
];

// ---- assuntos: [o que a pessoa falou, respostas] ----
const TOPICS: [RegExp, string[]][] = [
  [/\b(pneus?|pirelli|macio|composto|degradacao)\b/, ['Pneu macio é igual feriado: maravilhoso e acaba rápido.', 'Pneu duro: demora pra esquentar, mas quando esquenta a corrida já acabou.', 'Se o pneu tá bom, culpa do piloto. Se tá ruim, culpa do pneu. Regra número 1.', 'Cuida do pneu que ele cuida de você. Até a volta 8.', 'Meu conselho técnico: redondo pra baixo, asa pra cima.']],
  [/\b(motor\w*|bateria|potencia|cavalos|energia)\b/, ['O motor tá ótimo, o problema é que ele sabe disso.', 'Bateria acaba na reta e discussão acaba na DM. Economiza as duas.', 'Mais potência resolve tudo, menos a curva.', 'Barulho estranho no motor? Aumenta o rádio que some.', 'Tira o pé na reta pra recarregar, dizem. Tenta explicar isso pro coração.']],
  [/\b(pit ?stop|box|boxes|mecanic\w+|macaco)\b/, ['Pit stop perfeito: 2 segundos. Pit stop real: "cadê a pistola?"', 'Box, box! Não, ainda não. Agora. Agora não. Fica fora. Box!', 'Meu recorde de pit stop é 1,9s. Esqueci um pneu, mas foi 1,9s.', 'Para na marca certinha que a equipe até bate palma.', 'O macaco do box trabalha mais que muito engenheiro.']],
  [/\b(larga\w*|curva 1|primeira volta)\b/, ['Largada é simples: 26 carros, uma curva e muita fé.', 'Curva 1 não ganha corrida, mas fornece ótimos vídeos.', 'Reagiu rápido na largada? Ótimo. Agora falta frear rápido também.', 'Quem larga atrás tem a vantagem de assistir o replay ao vivo.']],
  [/\b(bat(eu|i|er|ida|idas)|acidente|crash|muro|barreira|rodou|rodei)\b/, ['A barreira tava parada, eu vi. Ela é inocente.', 'Não foi batida, foi um teste de resistência não programado.', 'Traz a vassoura e avisa o safety car.', 'Rodou? Chama de volta panorâmica que fica chique.', 'O muro mandou lembranças e a nota do conserto.']],
  [/\b(puni\w+|penalidade|comissari\w+|fia|investigacao|protesto|track limits?|regulamento)\b/, ['5 segundos pra quem perguntou. Brincadeira, eu não puno ninguém, só fofoco.', 'Os comissários vão analisar. Volta em três a cinco dias úteis.', 'Track limits: a linha branca é um convite, não um desafio.', 'Regra é clara, o replay que é escuro.', 'Protesto anotado num guardanapo oficial.', 'Pra reclamar de verdade, fala com a administração. Comigo é só choro e piada.']],
  [/\b(safety ?car|bandeira\w*|vsc)\b/, ['Safety car: o único que lidera e ninguém comemora.', 'Bandeira amarela é pra diminuir, não pra acenar de volta.', 'Pediu safety car? Alguém tá com pneu velho, tô sentindo.', 'Bandeira azul não é elogio, viu.']],
  [/\b(ultrapass\w+|drs|vacuo|reta)\b/, ['Ultrapassagem limpa é linda. Rara, mas linda.', 'Pega o vácuo, abre a asa e finge que foi talento.', 'Passou por fora? Respeito. Passou pela grama? Também conta como coragem.', 'Na reta todo mundo é piloto, na freada a gente descobre quem é.']],
  [/\b(quali\w*|pole|q1|q2|q3|volta rapida)\b/, ['Pole é 50% talento, 50% não pegar trânsito e 50% matemática ruim.', 'Volta de quali: prende a respiração e só solta na linha.', 'Q1 é o lugar onde sonhos encontram trânsito.', 'Melhorou dois setores e errou o terceiro? Bem-vindo ao clube.']],
  [/\b(setup|acerto|asa|suspensao|downforce)\b/, ['Setup ideal: rápido na reta, grudado na curva e imaginário.', 'Mexe um clique na asa e culpa o outro clique.', 'Tá saindo de frente? Vira antes. Tá saindo de traseira? Boa sorte.', 'O melhor setup é o do colega que não quer te passar.']],
  [/\b(lag\w*|ping|fps|internet|wifi|travand\w+|travou)\b/, ['Ping alto é o verdadeiro lastro.', 'Lag: o único adversário que ultrapassa parado.', 'Fecha as 40 abas do navegador e ganha dois décimos.', 'O roteador também precisa de pit stop.']],
  [/\b(roblox|robux)\b/, ['Roblox: onde o carro tem 4 rodas e o piloto tem 6 blocos.', 'No Roblox a física é negociável, a punição não.', 'Avatar bonito não dá downforce, mas ajuda na foto do pódio.']],
  [/\b(contrat\w+|transferencia\w*|mercado|assin(ou|ar)|vaga|line ?up)\b/, ['Mercado de pilotos: 10% contrato, 90% "ouvi dizer".', 'Anúncio oficial só no canal de contratos. Aqui eu só espalho clima de mistério.', 'Quer vaga? Leva tempo de volta e bolo pro chefe de equipe.', 'Cláusula mais importante de todo contrato: aparecer na corrida.']],
  [/\b(engenheir\w+|estrategi\w+|pit ?wall)\b/, ['Engenheiro bom fala pouco. Engenheiro ótimo fala "box" na hora certa.', 'Estratégia é a arte de explicar depois por que deu errado antes.', 'O pit wall tem 12 telas e todo mundo olha a mesma.', 'Plano A: atacar. Plano B: atacar mais tarde. Plano C: culpar o plano B.']],
  [/\b(ceo|chefe|diretor)\b/, ['Chefe de equipe não erra, ele "assume a responsabilidade coletiva".', 'CEO bom é o que paga o café do box.', 'O chefe disse que confia no time. Falou olhando pro reserva.']],
  [/\b(fantasy|overall|carta|cartas)\b/, ['Seu time do Fantasy tá lindo. No papel. O papel tá molhado.', 'Dica de Fantasy: escala quem termina a corrida.', 'Overall não faz curva, mas faz inimigo.']],
  [/\b(treino|testes?|pre temporada)\b/, ['Teste não vale ponto, mas vale print pra provocar.', 'Todo mundo é campeão na pré-temporada.', 'Líder de teste é igual previsão do tempo: a gente comenta e depois muda.']],
  [/\b(podio|champanhe|trofeu|vitoria|campea\w*|titulo)\b/, ['No pódio cabem três. O resto tira foto do lado e corta.', 'Troféu pesa pouco, difícil é a poeira de quem não tem.', 'Campeão se faz com constância. E com os outros quebrando.']],
  [/\b(live|transmissao|narrador|alfa'?s? ?tv|youtube)\b/, ['Na transmissão, toda ultrapassagem é histórica e toda rodada é "que isso!"', 'Aparecer na live é fácil: roda na curva 1.', 'O narrador perdeu a voz e o piloto perdeu o ponto de freada.']],
  [/\b(natal|papai noel|presente|ceia|ano novo|reveillon)\b/, ['Papai Noel faz o mundo em uma noite e sem track limits. Contratem.', 'Pedi downforce de Natal. Veio meia.', 'O trenó tem 9 renas de potência e zero punição. Suspeito.', 'Meta de ano novo: frear no lugar certo.']],
  [/\b(fome|comida|pizza|lanche|almoco|janta|churrasco|cafe)\b/, ['Fome de vitória eu tenho, de pizza também.', 'Churrasco no box: o escapamento já faz metade do serviço.', 'Café é o combustível oficial do pit wall.']],
  [/\b(sono|dormir|cansad\w+|acord\w+)\b/, ['Vai dormir, piloto. Reflexo com sono vira passeio na brita.', 'Dormir cedo dá mais tempo que asa nova.', 'Eu não durmo, só entro em modo safety car.']],
  [/\b(musica|spotify|cantar)\b/, ['Minha playlist é só motor girando a 12 mil.', 'Canto igual pneu travado: alto e preocupante.', 'Música boa no rádio, só não vale perder o "box, box".']],
  [/\b(futebol|gol|flamengo|corinthians|palmeiras|sao paulo|vasco)\b/, ['De futebol eu só entendo a volta de apresentação.', 'Meu time é o que tiver pneu novo.', 'Aqui o impedimento é passar com bandeira amarela.']],
  [/\b(loritta|outro bot|chatgpt|robo|inteligencia artificial)\b/, ['A Loritta cuida dos sonhos, eu cuido dos pesadelos na curva 1.', 'Sou bot raiz: frase pronta e coração quente.', 'Robô é o carro que obedece o piloto. Eu tenho opinião.']],
  [/\b(namor\w+|casa comigo|crush|solteir\w+)\b/, ['Meu relacionamento sério é com o cronômetro.', 'Só me comprometo com contrato de uma temporada e cláusula de rescisão.', 'Coração tá em regime de parque fechado.']],
  [/\b(triste|chatead\w+|perdi|desanimad\w+)\b/, ['Bora levantar essa cabeça: até campeão já ficou preso na brita. Quer uma piada?', 'Corrida ruim passa, a próxima largada zera tudo. Tamo junto.', 'Fica assim não. Respira, pneu novo e bora de novo.']],
];
export function topic(t: string, cx: Cx): string | null {
  const hit = TOPICS.filter(([re]) => re.test(t));
  return hit.length ? pick(hit.flatMap(([, a]) => a), cx) : null;
}

// ---- brincadeiras com sorteio ----
const TAG = ['Fonte: arial 12.', 'Cálculo feito num guardanapo.', 'Margem de erro: toda.', 'Dado científico da minha cabeça.', 'É palpite meu, não vale como resultado.', 'Se errar, a culpa é do vento.'];
export function palpite(L: League, cx: Cx): string {
  const pool = L.pilotos.filter(p => !p.reserva && p.ovr), left = [...pool], top: Pil[] = [];
  while (top.length < 3 && left.length) {
    // Quem tem overall maior sai mais vezes, mas qualquer um pode aparecer.
    const w = left.map(p => Math.pow(1.12, p.ovr! - 70)); let r = cx.rnd() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < left.length - 1 && (r -= w[i]) > 0) i++;
    top.push(left.splice(i, 1)[0]);
  }
  if (!top.length) return 'Hoje a bola de cristal tá em regime de parque fechado.';
  return `Meu palpite de pódio${L.pista ? ' em ' + L.pista : ''}: 🥇 ${top.map((p, i) => ['', '🥈 ', '🥉 '][i] + p.name).join(', ')}. ${pick(TAG, cx)}`;
}
export const chance = (cx: Cx): string => {
  const n = Math.floor(cx.rnd() * 101);
  return `${n}% de chance. ${n > 80 ? 'Pode soltar o foguete.' : n > 50 ? 'Dá pra sonhar com pneu macio.' : n > 20 ? 'Precisa de um safety car no meio.' : 'Só com milagre e bandeira vermelha.'} ${pick(TAG, cx)}`;
};
export const simNao = (cx: Cx): string => pick([
  'Sim, mas o engenheiro mandou eu negar.', 'Não, e tenho telemetria pra provar. Mentira, não tenho.', 'Talvez. Depende do pneu.', 'Com certeza. Até a primeira curva.',
  'Nem com DRS aberto.', 'Sim, sim, sim! Ou não.', 'Os sinais apontam que sim. Os comissários apontam que não.', 'Pergunta de novo depois do pit stop.', 'Só se chover.', 'Confia. Ou não confia, também funciona.',
  'Claro que sim, tá até no regulamento. Na página que ninguém leu.', 'Negativo, câmbio.',
], cx);

export const CHAT = [
  'Tô no box trocando pneu, fala mais devagar que o rádio tá chiando.', 'Anotei aqui no pit wall. Mentira, usei o papel pra calçar o macaco.', 'Essa resposta tá sob investigação dos comissários.',
  'Copiado. Box, box! Ops, rádio errado.', 'Meu engenheiro mandou eu economizar bateria e não responder isso.', 'Entendi foi nada, mas concordo contigo até a primeira curva.',
  'Pergunta de P1, resposta de P20: sei não kkkk. Manda um `!ajuda` que eu mostro o que eu sei.', 'Essa passou por fora de mim e nem deu seta.', 'Deixa eu ver com a equipe. A equipe também não sabe.',
  'Repete, por favor, tinha um motor passando.', 'Meu cérebro tá em modo safety car, vai devagar.', 'Interessante. Vou fingir que entendi e balançar o capacete.', 'Isso tá fora dos meus track limits.',
  'Tô processando. Setor 1 verde, setor 2 amarelo, setor 3 deu ruim.', 'Se eu responder isso perco a superlicença.', 'Falou bonito. Já pode dar entrevista no pódio.', 'Guarda essa pro rádio da equipe que lá ninguém escuta também.',
  'Estratégia minha agora: mudar de assunto. Quer clima ou fofoca de performance?', 'Recebido e ignorado com carinho pelo setor de engenharia.', 'Tá, mas e o pneu?',
];
export const HELLO = ['Fala, piloto! Tô na escuta. Quer clima, calendário ou fofoca de performance?', 'Salve! Pneu aquecido e rádio ligado. Manda.', 'Opa, cheguei. Quem a gente zoa hoje?', 'Presente no grid! Qual a boa?', 'E aí! Motor ligado, piada no banco do carona.', 'Chegou quem faltava. O safety car já pode sair.', 'Alô, alô, teste de rádio. Te escuto alto e claro.', 'Opa! Só parei pro pit stop, mas falo contigo.'];
export const LAUGH = ['kkkkkk para, que eu derrubo a chave de roda', 'Ri não que você é a próxima vítima kkkk', 'kkkkk os comissários tão anotando', 'kkkkkkk até o safety car acelerou', 'Ri alto que o microfone da live pega kkkk', 'kkkk chorei óleo aqui', 'kkkkk tá, essa foi volta mais rápida'];
export const THANKS = ['Tmj! Fatura vai pro teu CEO.', 'Nada, é nós. Agora acelera.', 'De nada. Aceito pagamento em pneu macio.', 'Disponha! Primeira ajuda grátis, a segunda custa um pit stop.', 'Tamo junto. Me cita no pódio.', 'Por nada! Conta pro meu chefe, por favor.'];
export const LOVE = ['Eu sei. Nunca bati na largada, diferente de uns e outros.', 'Valeu! Vou contar pro meu engenheiro que alguém gosta de mim.', 'Assim eu superaqueço.', 'Guardei esse elogio no porta-luvas. O carro não tem, mas guardei.', 'Para que eu fico com o radiador vermelho.'];
export const BYE = ['Falou! Volta de desaceleração com cuidado.', 'Até! Deixa o carro no parque fechado.', 'Tchau, vai pela sombra e longe da brita.', 'Boa noite! Sonha com pole.'];
export const WHO = ['Sou o jarvis da FRB: metade engenheiro de pista, metade corneteiro. Manda `!ajuda` pra ver o que eu faço.', 'Jarvis da FRB, bot de pista. Sei clima, calendário, performance e a vida de todo o grid. Manda `!ajuda`.', 'Um bot com rádio, planilha e zero filtro pra carro lento. `!ajuda` mostra o resto.'];
