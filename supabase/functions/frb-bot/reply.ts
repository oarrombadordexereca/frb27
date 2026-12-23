// Decide se e como o bot responde. Sem rede e sem IA: comandos, perguntas por palavra-chave e piadas com dados do site.
import { type League, norm, SITE } from './league.ts';

export interface User { id: string; username?: string; global_name?: string | null; bot?: boolean }
export interface Msg { id: string; content: string; author: User; mentions?: User[] }
type Pil = League['pilotos'][number];
type Eq = League['equipes'][number];

export const HELP = 'Me marca e pergunta do clima, calendário, performance, resultado, ou fala o nome de um piloto ou equipe que eu zoo. Comandos:\n`!clima` `!calendario` `!performance` `!classificacao` `!resultado` `!equipe <nome>` `!piloto <nome>` `!piada`\nTudo sai do site: ' + SITE;
export const cleanText = (m: Msg, bot: string) => m.content.replace(new RegExp(`<@!?${bot}>`, 'g'), ' ').trim();
export const isMention = (m: Msg, bot: string) => new RegExp(`<@!?${bot}>`).test(m.content) || !!m.mentions?.some(u => u.id === bot);
export const clip = (s: string) => s.length > 1900 ? s.slice(0, 1899) + '…' : s;

const pick = <T>(a: T[], rnd: () => number) => a[Math.floor(rnd() * a.length)];

export function command(text: string, L: League, rnd = Math.random): string | null {
  const m = text.trim().match(/^!(\S+)\s*([\s\S]*)$/);
  if (!m) return null;
  const arg = m[2].trim().slice(0, 60);
  switch (norm(m[1])) {
    case 'ajuda': case 'help': case 'comandos': return HELP;
    case 'clima': case 'tempo': return L.clima();
    case 'calendario': case 'proxima': return L.calendario();
    case 'performance': case 'desempenho': return L.performance();
    case 'classificacao': case 'tabela': return L.classificacao();
    case 'resultado': case 'resultados': return L.resultado();
    case 'equipe': return arg ? L.equipe(arg) : 'Fala a equipe: `!equipe audi`';
    case 'piloto': return arg ? L.piloto(arg) : 'Fala o piloto: `!piloto neto`';
    case 'piada': return arg ? joke(arg, L, rnd) : randomJoke(L, rnd);
    default: return null;
  }
}

// ---- quem foi citado ----
const words = (s: string) => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const has = (t: string, name: string) => { const n = words(name); return n.trim().length > 2 && t.includes(n); };
const findPilots = (text: string, L: League) => { const t = words(text); return L.pilotos.filter(p => has(t, p.name) || has(t, p.nick)); };
const findTeams = (text: string, L: League) => { const t = words(text); return L.equipes.filter(e => has(t, e.name) || has(t, e.id)); };

// ---- piadas ----
export function pilotJoke(p: Pil, L: League, rnd = Math.random): string {
  const j = [
    `${p.name}? Freia tão cedo que o ${L.pista || 'circuito'} já mandou a conta das placas de 100 metros.`,
    `O rádio da ${p.team} pra ${p.name}: "push, push". Resposta: "tô empurrando, o carro que não quer ir".`,
    `${p.name} pediu mais asa. A ${p.team} mandou um energético.`,
  ];
  if (p.reserva) j.push(`${p.name} é reserva da ${p.team}: melhor vista do box, zero multa por track limits.`, `${p.name} tá com tanta vontade de correr que já decorou até a cor da cadeira do pit wall.`);
  if (p.ovr) j.push(p.ovr >= 88 ? `Overall ${p.ovr}? ${p.name} pagou o cara do Fantasy, só pode.` : p.ovr >= 78 ? `${p.name} com ${p.ovr} de overall: bom demais pra zoar muito, ruim demais pra eu ficar quieto.` : `${p.name}, overall ${p.ovr} no Fantasy. Calma que a temporada é longa e o safety car ajuda.`);
  if (p.pos) j.push(p.pos === 1 ? `${p.name} foi P1 na última sessão. Aproveita e tira print, vai que não repete.` : p.pos <= 5 ? `P${p.pos} na última sessão, hein ${p.name}? Já dá pra pedir aumento pra ${p.team}.` : `${p.name} foi P${p.pos} de ${p.de} na última sessão. Diz que tava testando a aerodinâmica do fundo do grid.`);
  if (L.chuva >= 40) j.push(`Com ${L.chuva}% de chance de chuva, ${p.name} já tá procurando onde liga o limpador de viseira.`);
  return pick(j, rnd);
}
export function teamJoke(e: Eq, L: League, rnd = Math.random): string {
  const j = [`A ${e.name} chamou pro box e o pneu ainda tava no frete.`, `Estratégia da ${e.name}: plano A, plano B e reza.`];
  if (e.pos === 1) j.push(`A ${e.name} é a referência na performance. Os comissários já tão medindo a prancha.`);
  else if (e.pos) j.push(`${e.name}: P${e.pos} de ${e.de} na performance, a ${e.gap}s da ponta. No papel é pouco, na reta é outro CEP.`, `Dizem que a ${e.name} achou ${e.gap}s no simulador. Falta achar na pista.`);
  if (L.chuva >= 40) j.push(`Previsão com até ${L.chuva}% de chuva: a ${e.name} já separou o pneu de pista seca, só pra garantir a emoção.`);
  return pick(j, rnd);
}
const joke = (text: string, L: League, rnd: () => number) => {
  const p = findPilots(text, L)[0], e = findTeams(text, L)[0];
  return p ? pilotJoke(p, L, rnd) : e ? teamJoke(e, L, rnd) : 'Não achei esse nome no grid. Tenta o nome que tá no site.';
};
const randomJoke = (L: League, rnd: () => number) => rnd() < .7 && L.pilotos.length ? pilotJoke(pick(L.pilotos, rnd), L, rnd) : teamJoke(pick(L.equipes, rnd), L, rnd);

const CHAT = [
  'Tô no box trocando pneu, fala mais devagar que o rádio tá chiando.',
  'Anotei aqui no pit wall. Mentira, usei o papel pra calçar o macaco.',
  'Essa resposta tá sob investigação dos comissários.',
  'Copiado. Box, box! Ops, rádio errado.',
  'Meu engenheiro mandou eu economizar bateria e não responder isso.',
  'Entendi foi nada, mas concordo contigo até a primeira curva.',
  'Pergunta de P1, resposta de P20: sei não kkkk. Manda um `!ajuda` que eu mostro o que eu sei.',
];
const HELLO = ['Fala, piloto! Tô na escuta. Quer clima, calendário ou fofoca de performance?', 'Salve! Pneu aquecido e rádio ligado. Manda.', 'Opa, cheguei. Quem a gente zoa hoje?'];
const LAUGH = ['kkkkkk para, que eu derrubo a chave de roda', 'Ri não que o próximo é você kkkk', 'kkkkk os comissários tão anotando'];
const THANKS = ['Tmj! Fatura vai pro teu CEO.', 'Nada, é nós. Agora acelera.', 'De nada. Aceito pagamento em pneu macio.'];
const LOVE = ['Eu sei. Nunca bati na largada, diferente de uns e outros.', 'Valeu! Vou contar pro meu engenheiro que alguém gosta de mim.'];
const WHO = 'Sou o jarvis da FRB: metade engenheiro de pista, metade corneteiro. Manda `!ajuda` pra ver o que eu faço.';
const CARE = 'Ei, sem piada agora: se você tá mal de verdade, conta pra alguém de confiança. O CVV atende de graça, 24 horas, no 188 ou em cvv.org.br. Você não precisa passar por isso sem ajuda.';

// ---- xingamento ----
const HARD = /\b(vsf\w*|vtnc|vtmnc|tnc|se fod\w+|se fud\w+|tomar no \w+|cala a boca|chupa|mama aqui)\b/;
const SOFT = /\b(fdp|filh[oa] da put\w+|cuz\w+|arrombad\w+|lixo|inutil|otari\w+|babaca|idiota|imbecil|retardad\w+|burr[oa]|corno|desgracad\w+|merda|bosta|pnc|viad\w+)\b/;
/** Xingamento dirigido ao bot. Palavrão leve sobre um piloto, equipe ou outra pessoa citada não conta. */
export const insultsBot = (text: string, others: boolean) => { const t = norm(text); return HARD.test(t) || (SOFT.test(t) && !others); };

export function chat(m: Msg, bot: string, L: League, rnd = Math.random): string | null {
  const raw = cleanText(m, bot), people = (m.mentions || []).filter(u => u.id !== bot && m.content.includes(u.id));
  const text = raw.replace(/<@!?(\d+)>/g, (_, id) => { const u = people.find(x => x.id === id); return u ? ` ${u.global_name || ''} ${u.username || ''} ` : ' '; });
  const t = norm(text), ps = findPilots(text, L), es = findTeams(text, L);
  if (/\b(me matar|suicid\w+|me cortar|quero morrer|tirar minha vida)\b/.test(t)) return CARE;
  if (insultsBot(text, ps.length + es.length + people.length > 0)) return null;
  if (/\b(clima|chuva|chove\w*|chover|previsao|umidade|molhad[oa])\b/.test(t)) return L.clima() + (L.chuva >= 40 ? '\nLeva o guarda-chuva pro pit wall.' : '');
  if (/\b(calendario|que dia|que horas|proxim[oa] (corrida|etapa|teste|gp)|quando (e|eh|vai|tem|sera|comeca))\b/.test(t)) return L.calendario();
  if (/\b(classificacao|tabela|lider|campeonato|pontos)\b/.test(t)) return L.classificacao();
  if (/\b(resultado\w*|quem (ganhou|venceu)|ultima (corrida|sessao)|ultimo teste)\b/.test(t)) return L.resultado();
  if (/\b(performance|desempenho|ritmo|(equipe|carro) mais (rapid[oa]|lent[oa]))\b/.test(t) && !ps.length) return L.performance();
  if (ps.length >= 2 && ps[0].ovr && ps[1].ovr) {
    const [a, b] = ps[0].ovr >= ps[1].ovr ? ps : [ps[1], ps[0]];
    return a.ovr === b.ovr ? `${a.name} e ${b.name} empatados em ${a.ovr} no Fantasy. Resolve no par ou ímpar.` : `No Fantasy dá ${a.name} (${a.ovr}) contra ${b.name} (${b.ovr}). ${b.name}, qualquer coisa culpa o motor.`;
  }
  const info = /\b(quem e|quem sao|info\w*|dados|overall|nota|equipe d[oae]|line ?up|pilotos d[ao]|motor)\b/.test(t);
  if (ps.length) return info ? L.piloto(ps[0].nick || ps[0].name) + '\n' + pilotJoke(ps[0], L, rnd) : pilotJoke(ps[0], L, rnd);
  if (es.length) return info ? L.equipe(es[0].full) + '\n' + teamJoke(es[0], L, rnd) : teamJoke(es[0], L, rnd);
  if (/\b(piada|zoa\w*|zoeira|me faz rir|cornet\w+)\b/.test(t)) return randomJoke(L, rnd);
  if (/\b(ajuda|help|comandos?|o que (voce|vc|tu) (faz|sabe))\b/.test(t)) return HELP;
  if (/\bquem (e|eh) (voce|vc|tu)\b/.test(t)) return WHO;
  if (/\b(obrigad[oa]|valeu|vlw|tmj|brigad[oa])\b/.test(t)) return pick(THANKS, rnd);
  if (/\b(te amo|bom bot|gostei|brabo|melhor bot)\b/.test(t)) return pick(LOVE, rnd);
  if (/k{3,}|(ha){2,}|(rs){2,}/.test(t)) return pick(LAUGH, rnd);
  if (!t.trim() || /\b(oi+|ola|opa|salve|eae|eai|e ai|fala|bom dia|boa tarde|boa noite|coe|hello|hi)\b/.test(t)) return pick(HELLO, rnd);
  return rnd() < .35 ? randomJoke(L, rnd) : pick(CHAT, rnd);
}
