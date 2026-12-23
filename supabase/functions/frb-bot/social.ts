// O que o bot aprendeu lendo as conversas que já teve: gírias, reações, pedidos comuns, pegadinhas,
// e as perguntas que ele devolve (e entende a resposta). Sem IA e sem guardar mensagem de ninguém.
import { type League, norm } from './league.ts';
import { type Cx, type Eq, pick, type Pil, pilotJoke, randomJoke, teamJoke } from './jokes.ts';

// ---- gírias e abreviações ----
const SLANG: Record<string, string> = { qm: 'quem', q: 'que', n: 'nao', nn: 'nao', mt: 'muito', mto: 'muito', mta: 'muita', blz: 'beleza', pfv: 'por favor', pf: 'por favor', porfavor: 'por favor', hj: 'hoje', dnv: 'de novo', msm: 'mesmo', ngm: 'ninguem', ctz: 'certeza', vdd: 'verdade', pprt: 'verdade', slk: 'seloko', slc: 'seloko', obg: 'obrigado', tlgd: 'ta ligado', bglh: 'bagulho', dps: 'depois', tbm: 'tambem', tb: 'tambem', cmg: 'comigo', krl: 'caralho', carai: 'caralho', karai: 'caralho', fds: 'fim de semana', vlw: 'valeu' };
export const plain = (s: string) => norm(s).replace(/[a-z]+/g, w => Object.hasOwn(SLANG, w) ? SLANG[w] : w);

// ---- conteúdo sexual e ofensa pesada: fica sem resposta ----
const NSFW = /\b(pintao|(meu|teu|seu|minha|tua|sua) (pinto|pau|rola|pica)|piroca|xota|xereca|bucet\w*|bunda|cu|cuzinho|rabud[oa]s?|rabao|raba|peitud[oa]s?|peitao|peitoes|tetas?|empinad\w+|boca aveludada|tesao|tran[sz](ar|ou|ando)|goz(ar|ou|ando|ada)|bat(er|endo) uma|punhet\w*|siririca|molest\w+|estupr\w+|porn\w*|putaria|putinha|only ?fans|camisinha|orgasmo|fetiche|nudes?|pelad[oa]s?|xvideos|sexo|hentai|sweetie fox|hayley davies|diana rhoades|mia khalifa)\b/;
const OFFENSE = /\btoma(r)? no (seu|teu|meio|cu|c|olho|rabo)\b|\bta com down\b|\b(retardad\w+|mongol\w*|autista do|gayzao|bicha|viad\w+|boiola|sapatao)\b|🖕/;
export const unsafe = (t: string) => NSFW.test(t) || OFFENSE.test(t);

const PEOPLE = /\b(loir\w+|moren\w+|ruiv[oa]s?|gotic[oa]s?|mulher(es)?|homens?|menin[oa]s?|garot[oa]s?|novinh[oa]s?|moc[oa]s?)\b/;
const LGBT = /\b(gay|gays|lesbica|bi(?! campe)|bissexual|hetero|trans)\b/;

/** Coisas de gente: orientação, comparação de pessoas, corpo. Resposta curta e respeitosa. */
export function respect(t: string, cx: Cx): string | null {
  if (LGBT.test(t)) return pick(['Isso é de cada um, e no grid todo mundo larga igual.', 'Vida pessoal é parque fechado. Aqui só entra telemetria.', 'Essa ninguém precisa responder pra bot. Bora falar de pista?'], cx);
  if (/\bcantadas?\b/.test(t)) return pick(['"Você é a bandeira verde do meu dia." Se rolar risada, já ganhou. Se não, volta pro box com educação.', '"Meu GPS só recalcula pra perto de você." Usa com moderação e respeito.', '"Você não é pit stop, mas eu parava." Pronto, gastei meu talento.', 'A melhor cantada ainda é "oi, tudo bem?" e ouvir a resposta.'], cx);
  if (PEOPLE.test(t) && (/\?|\bou\b/.test(t) || /\b(voce|vc|tu|jarvis|prefere|gosta|quer)\b/.test(t))) return pick(['Gente não é composto de pneu pra eu comparar. Macio ou duro eu respondo.', 'Passo essa. Meu tipo é cronômetro com três casas decimais.', 'Meu coração tá em parque fechado. Manda uma de corrida.'], cx);
  return null;
}

// ---- quem não é piloto: CEO, chefe, engenheiro ----
export type Staff = League['gente'][number];
export const findStaff = (text: string, L: League): Staff | undefined => {
  const t = ' ' + norm(text).replace(/[^a-z0-9]+/g, ' ') + ' ';
  return L.gente.find(g => [g.name, g.nick].some(n => { const k = norm(n).replace(/[^a-z0-9]+/g, ' ').trim(); return k.length >= 4 && t.includes(` ${k} `); }));
};
export const staffInfo = (g: Staff) => `**${g.name}** é ${g.role} da ${g.team}.`;
export function staffJoke(g: Staff, cx: Cx): string {
  const n = g.name, t = g.team;
  const all = [`${n} olha pro pit wall da ${t} com cara de quem entendeu o gráfico.`, `${n} disse "confia na estratégia". A estratégia pediu pra não ser citada.`, `Na ${t}, quando ${n} fica em silêncio no rádio, todo mundo confere o retrovisor.`, `${n} tem três planos pra corrida. O melhor deles ficou em casa.`, `${n} comanda a ${t} com firmeza, planilha e três cafés.`];
  if (/CEO/.test(g.role)) all.push(`${n} assina os cheques da ${t}. A caneta já pediu férias.`, `${n} perguntou quanto custa um bico novo e precisou sentar.`, `Reunião com ${n}: cinco minutos de pauta e quarenta de "e o orçamento?".`);
  if (/chefe/.test(g.role)) all.push(`${n} falou pros pilotos da ${t}: "podem disputar". Meia volta depois tava de mão na cabeça.`, `${n} chamou "box" e os dois carros entraram juntos. Liderança é isso.`);
  if (/engenh/.test(g.role)) all.push(`${n} respondeu "estamos verificando" até quando perguntaram as horas.`, `${n} achou dois décimos na telemetria. Eram do carro da frente.`);
  return pick(all, cx);
}

// ---- fofoca de performance, com número do site ----
export function gossip(L: League, cx: Cx): string {
  const e = L.equipes.filter(x => x.pos).sort((a, b) => a.pos! - b.pos!), out: string[] = [];
  if (e.length > 2) out.push(`Fofoca quente: a ${e[0].name} lidera a performance e a ${e[1].name} jura que ${e[1].gap}s é "erro de medição".`, `Ouvi no box: a ${e[e.length - 1].name} tá a ${e[e.length - 1].gap}s da ponta e o engenheiro disse que é a pintura.`, `Dizem por aí que a ${e[2].name} espiou o carro da ${e[0].name}. Eu não disse nada, foi a chave de roda.`);
  for (const t of L.equipes) {
    const [a, b] = L.pilotos.filter(p => p.teamId === t.id && !p.reserva && p.ovr);
    if (a && b && a.ovr !== b.ovr) out.push(`Clima na ${t.name}: ${a.name} tem ${a.ovr} no Fantasy, ${b.name} tem ${b.ovr}, e ninguém divide o café.`);
    const r = L.pilotos.find(p => p.teamId === t.id && p.reserva && p.ovr), low = [a, b].filter(Boolean).find(p => r && r.ovr! > p.ovr!);
    if (r && low) out.push(`Na ${t.name}, ${r.name} é reserva com ${r.ovr} de overall, e ${low.name} é titular com ${low.ovr}. Eu só li a tabela.`);
  }
  return out.length ? pick(out, cx) : 'Hoje o paddock tá quieto demais. Suspeito.';
}

/** Compara duas equipes pela performance do site. */
export function teamDuel(a: Eq, b: Eq, cx: Cx): string {
  if (!a.pos || !b.pos) return `${a.name} ou ${b.name}? Ainda falta tempo de pista pra comparar as duas. ${pick(['Por enquanto, empate no café.', 'Fico com a que me der carona.'], cx)}`;
  const [w, l] = a.pos < b.pos ? [a, b] : [b, a];
  return pick([`Pela performance, ${w.name}: P${w.pos} contra P${l.pos} da ${l.name}.`, `${w.name} tá na frente (P${w.pos}), e a ${l.name} (P${l.pos}) já pediu recontagem.`, `Meu coração é neutro, a tabela não: ${w.name} P${w.pos}, ${l.name} P${l.pos}.`], cx);
}
/** "Qual a pior equipe?", "a melhor equipe". */
export function teamRank(t: string, L: League): string | null {
  if (!/\b(equipes?|time|carro|escuderia)\b/.test(t) || !/\b(melhor|pior|mais (rapid[oa]|lent[oa]|forte|frac[oa])|ultim[oa])\b/.test(t) || /\b(futebol|brasil|mundo)\b/.test(t)) return null;
  const e = L.equipes.filter(x => x.pos).sort((a, b) => a.pos! - b.pos!); if (e.length < 2) return null;
  return /pior|lent|frac|ultim/.test(t) ? `Só lendo a tabela: a ${e[e.length - 1].name} tá em P${e[e.length - 1].pos} na performance, a ${e[e.length - 1].gap}s da ${e[0].name}. Pré-temporada engana, então sem enterro antes da hora.` : `Na performance é a ${e[0].name}. A ${e[1].name} vem logo atrás, a ${e[1].gap}s.`;
}

const draw = (L: League, cx: Cx, n: number) => {
  const left = L.pilotos.filter(p => !p.reserva && p.ovr), out: Pil[] = [];
  while (out.length < n && left.length) {
    const w = left.map(p => Math.pow(1.12, p.ovr! - 70)); let r = cx.rnd() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < left.length - 1 && (r -= w[i]) > 0) i++;
    out.push(left.splice(i, 1)[0]);
  }
  return out;
};
/** Palpite da temporada ou do grid inteiro. */
export function bigGuess(t: string, L: League, cx: Cx): string | null {
  if (/\b(grid inteiro|grid todo|grid completo|todos os pilotos|todo mundo)\b/.test(t)) return `Meu grid inteiro${L.pista ? ' em ' + L.pista : ''}:\n${draw(L, cx, 40).map((p, i) => `${i + 1}. ${p.name}`).join('\n')}\nÉ palpite meu, não vale como resultado.`;
  if (/\b(temporada|campea\w*|titulo|campeonato|esse ano|desse ano|deste ano|20\d\d)\b/.test(t) && (/palpite/i.test(cx.reply || '') || /\b(quem|palpite|aposta|favorit\w+|vai)\b/.test(t)) && !/\b(brasileir\w+|futebol|copa)\b/.test(t)) {
    const [a, b] = draw(L, cx, 2); if (!a || !b) return null;
    return pick([`Pra temporada eu vou de ${a.name}, da ${a.team}, com ${b.name} enchendo o retrovisor até a última etapa. É palpite, não é resultado.`, `Campeão da FRB? Meu guardanapo diz ${a.name}. A mancha de café diz ${b.name}.`, `Se a temporada acabasse na minha cabeça, dava ${a.name}. Vice: ${b.name}, reclamando do safety car.`], cx);
  }
  return null;
}

// ---- pedidos e reações que apareceram nas conversas ----
const HOW: [RegExp, string[]][] = [
  [/\bestrategia\b/, ['Básico da estratégia: conta quantas voltas teu pneu aguenta, para antes de ele cair e volta pra pista sem trânsito na frente.', 'Decide antes da largada: plano A com o ritmo que você tem, plano B se chover ou sair safety car. O resto é gritar no rádio.']],
  [/\bultrapass\w+\b/, ['Pega o vácuo na reta, freia por dentro e sai antes que a pessoa perceba. Se não der, espera a próxima curva: décimo perdido é melhor que bico perdido.', 'Pressiona duas voltas, vê onde a pessoa freia cedo e ataca ali.']],
  [/\blargar?\b|\blargada\b/, ['Na largada: olho na luz, mão leve no volante e curva 1 sobrevivida. Posição se recupera, bico não.']],
  [/\bchuva\b|\bmolhad\w+\b/, ['Na chuva: freia antes, acelera com calma e foge da zebra, que molhada vira sabão.']],
  [/\b(rapido|rapida|ritmo|melhorar|tempo)\b/, ['Pra ganhar tempo: freia reto, solta o freio aos poucos e acelera cedo na saída. Curva lenta na entrada, rápida na saída.', 'Dá dez voltas só tentando ser constante. Quando o tempo parar de variar, aí você aperta.']],
];
const WOW = ['Pois é, eu também fiquei assim no rádio.', 'Calma que a temporada nem começou.', 'Reação de quem viu o replay em câmera lenta.', 'Segura no cinto que tem mais.', 'Se assustou? Imagina o engenheiro.'];
const MORE_REQ = /\b((fala|conta|zoa|manda|quero|coisas?) mais|mais (coisas?|dele|dela|disso|piadas?|zoeira)|muda (ai|isso)|(a|de novo a) mesma|mudou hein?|repetid[oa]|repetiu|outra vez)\b|\b(mais )+mais\b/;
export const wantsMore = (t: string) => MORE_REQ.test(t) && !/\bmais (facil|claro|devagar|serio|direito)\b/.test(t);

/** Reações curtas e pedidos sobre o jeito de o bot falar. */
export function react(raw: string, t: string, L: League, cx: Cx): string | null {
  const bare = t.replace(/https?:\S+/g, '').trim();
  if (!bare && raw.trim()) return pick(['Bot não enxerga gif, mas pela energia eu ri junto.', 'Não consigo abrir isso daqui. Me conta em palavras?', 'Recebi um link e um mistério. O que tem aí?'], cx);
  if (!raw.trim() && cx.reply) return pick(['Se era figurinha ou foto, meu visor não mostra. O que era?', 'Chegou em branco aqui. Rádio cortando ou imagem?'], cx);
  if (!/[a-z0-9]/.test(bare)) return pick(['Emoji recebido, comissários analisando.', 'Falou tudo sem falar nada.', 'Esse emoji vale quantos décimos?'], cx);
  if (/\b(me (chama|chame|chamar|chamando|responda?) .*(de )?(senhor|chefe|patrao|mestre|rei|lenda|campeao))\b/.test(t)) { const w = t.match(/senhor|chefe|patrao|mestre|rei|lenda|campeao/)![0].replace('patrao', 'patrão').replace('campeao', 'campeão'); return pick([`Sim, ${w}! Mais alguma ordem, ${w}?`, `Copiado, ${w}. O box tá em posição de sentido.`, `Às ordens, ${w}. Só não me pede pra empurrar o carro.`], cx); }
  if (/\b(entendi nao|nao entendi|entendi nada|como assim|fala (direito|claro|serio|que nem gente|mais (facil|claro|devagar))|seja (mais )?claro|mais claro|responde? (a )?minha pergunta|responda?a* direito|quero que (voce|vc) respond\w+|se faca? de bobo)\b/.test(t)) return pick(['Foi mal, meu rádio chiou. Me pergunta de um piloto, equipe, clima, resultado ou calendário que eu respondo direto.', 'Justo, viajei. Eu pesco palavra-chave: fala o nome e o que quer saber, tipo "qual a nota do Neto?".', 'Traduzindo: eu não peguei a pergunta. Manda de outro jeito, com o nome de quem ou do assunto.'], cx);
  if (/\bfofo[cq]\w*\b/.test(t)) return gossip(L, cx);
  if (/\b(deus|sao pedro|reza|rezar)\b/.test(t) && /\bchuva|chover|sol\b/.test(t)) return pick(['Já mandei no rádio pra São Pedro. Ele respondeu "estamos verificando".', 'Pedi sol. O céu disse que a decisão tá com os comissários.', 'Eu tento, mas da última vez pedi sol e veio granizo.'], cx);
  if (/\b(redes? socia\w+|instagram da frb|site da frb)\b/.test(t)) return 'Tudo da liga, com os links oficiais, tá no site: https://frb27-gilt.vercel.app';
  if (/\b(como|dicas?|me ensina|ensina)\b/.test(t)) { const h = HOW.find(([re]) => re.test(t)); if (h) return pick(h[1], cx); }
  if (/^(jarvis )?(ixi+|oloco|o loco|eita|caraca|caramba|nossa( senhora)?|meu deus( do ceu)?|seloko|vish|oxe|uau|slk|caralho|porra|mano|cara|que isso|rapaz|gente|misericordia)( (jarvis|mano|cara|bot|kk+))?[!?. ]*$/.test(t)) return pick(WOW, cx);
  if (/\b(voce|vc|tu|jarvis|bot) (ta |esta )?(muito )?bebad[oa]\b/.test(t)) return pick(['Bêbado não, só com o GPS recalculando.', 'É só água de radiador, juro.', 'Tô sóbrio, quem tá torto é o chassi.'], cx);
  if (/\b(anti ?resenha|bobinho|bobo|tu e o erro|preguica)\b/.test(t)) return pick(['Reclamação anotada no guardanapo oficial.', 'Tô aquecendo os pneus, já já eu entro na resenha.', 'Me dá um tema que eu melhoro. Piloto, equipe, jogo, comida...'], cx);
  if (/\b(meu (irmao|parca|parceiro|amigo|brother|mano))\b/.test(t)) return pick(['Tamo junto na mesma volta.', 'Irmão de box! Divide o lanche?', 'Aqui é parceria, com rádio aberto e tudo.'], cx);
  if (/\b(aprend\w+ (isso|onde|aonde)|(onde|aonde) .*aprend\w+)\b/.test(t)) return pick(['Aprendi com vocês. O box inteiro tá preocupado.', 'Convivência. Fui lendo o chat e deu nisso.'], cx);
  return null;
}
/** Pediu mais, ou reclamou que repetiu: outra piada do mesmo assunto. */
export function another(t: string, p: Pil | undefined, e: Eq | undefined, L: League, cx: Cx): string {
  const j = p ? pilotJoke(p, L, cx) : e ? teamJoke(e, L, cx) : randomJoke(L, cx);
  return /mesma|repet|muda|mudou/.test(t) ? pick(['Pego no flagra. ', 'Tá, essa era reprise. ', 'Justo, trocando o pneu da piada. '], cx) + j : j;
}

// ---- perguntas que o bot devolve ----
const Q = {
  pil: (p: Pil, m: Pil | undefined, L: League) => [`E aí, ${p.name} pega pódio${L.pista ? ' em ' + L.pista : ''}?`, `Tu contratava ${p.name} pra tua equipe?`, `Qual foi a melhor corrida de ${p.name} que tu lembra?`, `${p.name} combina mais com pista seca ou molhada?`, ...(m ? [`Dentro da ${p.team}, tu vai de ${p.name} ou ${m.name}?`] : [])],
  eq: (e: Eq) => [`A ${e.name} briga na frente esse ano?`, `Se tu fosse chefe da ${e.name}, mudava o quê primeiro?`, `Tu torce pra ${e.name} ou só veio ver o circo?`],
  clima: ['Tu arrisca pneu de pista seca ou vai no seguro?', 'Prefere corrida no sol ou no caos da chuva?'],
  cal: ['Qual etapa tu tá mais esperando?', 'Já marcou na agenda ou vai chegar atrasado na largada?'],
  perf: ['Qual equipe te surpreendeu?', 'Essa ordem se mantém na primeira corrida?'],
  res: ['Quem te surpreendeu nesse resultado?', 'Tu esperava esse P1?'],
  duel: ['Concorda ou vai abrir protesto?', 'E tu, vai de quem?'],
  joke: ['Quem é o próximo da fila?', 'Agora é tua vez: zoa alguém do grid?', 'Quer outra ou já deu por hoje?'],
  chat: ['E teu dia, tá mais pra volta rápida ou pra safety car?', 'Me conta: o que tá rolando por aí?', 'Tá torcendo pra quem nessa temporada?', 'Se tu corresse na FRB, qual equipe escolhia?'],
};
export type Kind = keyof typeof Q;
/** Junta uma pergunta à resposta, às vezes. Não emenda pergunta em pergunta. */
export function askBack(out: string, kind: Kind, L: League, cx: Cx, p?: Pil, e?: Eq): string {
  if (/\?\s*$/.test(out) || cx.rnd() > (/\?\s*$/.test(cx.reply || '') ? .15 : .45)) return out;
  const m = p && L.pilotos.find(x => x.teamId === p.teamId && x.id !== p.id && !x.reserva);
  const list = kind === 'pil' ? (p ? Q.pil(p, m, L) : Q.joke) : kind === 'eq' ? (e ? Q.eq(e) : Q.joke) : Q[kind];
  return out + (out.includes('\n') ? '\n' : ' ') + pick(list as string[], cx);
}

/** A pessoa respondeu a uma pergunta do bot. */
export function answerBack(t: string, p: Pil | undefined, e: Eq | undefined, L: League, cx: Cx): string | null {
  const r = (cx.reply || '').trim(), q = r.match(/([^.!?\n]+)\?\s*$/)?.[1].trim() || '';
  if (!q || /\?/.test(t) || t.split(/\s+/).length > 8) return null;
  const yes = /^(sim|s|claro|com certeza|certeza|acho que sim|bora|quero|pode|obvio|aham|isso|vai|manda|sempre|pega|demais)\b/.test(t), no = /^(nao|nunca|nem|jamais|nada|acho que nao|nop|negativo|ja deu)\b/.test(t), idk = /^(sei la|talvez|depende|nao sei|tanto faz)\b/.test(t);
  if (/piada|quer outra/i.test(q) && (yes || no)) return yes ? randomJoke(L, cx) : pick(['Beleza, guardei no porta-luvas.', 'Fechou, piada no box até segunda ordem.'], cx);
  if (/fofoca/i.test(q) && yes) return gossip(L, cx);
  if (idk) return pick(['Resposta de quem tá escondendo a estratégia.', 'Em cima do muro, e o muro tá avisado.', 'Justo, decide depois do primeiro treino.'], cx);
  if (p && /\b(quem|qual|ou|vai de|torcendo|fila|surpreendeu|zoa)\b/i.test(q)) return /fila|zoa/i.test(q) ? pilotJoke(p, L, cx) : pick([`Voto em ${p.name} registrado${p.ovr ? `, com ${p.ovr} de overall pra defender` : ''}.`, `${p.name}? Escolha corajosa, gostei.`, `Anotado: ${p.name}. Se der errado eu mostro o print.`], cx);
  if (e && /\b(quem|qual|equipe|torcendo|ou)\b/i.test(q)) return pick([`${e.name}! Já pode pedir a camisa.`, `${e.name} anotada no pit wall. Sem devolução.`, `Boa, ${e.name}. O café de lá é bom, dizem.`], cx);
  if (yes) return pick(['Aí sim, confiança de quem já viu a telemetria.', 'Anotado. Vou cobrar depois da bandeirada.', 'Gostei da certeza. O engenheiro queria ter metade.'], cx);
  if (no) return pick(['Sincero. Vou fingir que não ouvi pra não dar briga no box.', 'Curto e grosso, igual pit stop bom.', 'Então tá, protesto aceito.'], cx);
  return null;
}
