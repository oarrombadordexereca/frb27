// Decide se e como o bot responde. Sem rede e sem IA: comandos, perguntas por palavra-chave e piadas (jokes.ts) com dados do site.
import { type League, norm, SITE } from './league.ts';
import { answer, compose, findPilots, findTeams, followUp, ranking, subject } from './context.ts';
import { handy, isGeneral, serious, talk, talkReply, withPilot } from './talk.ts';
import { another, answerBack, askBack, bigGuess, findStaff, plain, react, respect, staffInfo, staffJoke, teamDuel, teamRank, unsafe, wantsMore } from './social.ts';
import { BYE, chance, CHAT, type Cx, HELLO, LAUGH, LOVE, palpite, pick, pilotJoke, randomJoke, simNao, teamJoke, THANKS, topic, WHO } from './jokes.ts';

export interface User { id: string; username?: string; global_name?: string | null; bot?: boolean }
export interface Msg { id: string; content: string; author: User; mentions?: User[]; referenced_message?: { content: string; author: User } | null }

export const HELP = 'Me marca e pergunta do clima, calendário, performance, resultado, ou fala o nome de um piloto ou equipe que eu zoo. Comandos:\n`!clima` `!calendario` `!performance` `!classificacao` `!resultado` `!equipe <nome>` `!piloto <nome>` `!piada <nome>` `!palpite` `!duelo <a> x <b>`\nTudo sai do site: ' + SITE;
export const cleanText = (m: Msg, bot: string) => m.content.replace(new RegExp(`<@!?${bot}>`, 'g'), ' ').trim();
export const isMention = (m: Msg, bot: string) => new RegExp(`<@!?${bot}>`).test(m.content) || !!m.mentions?.some(u => u.id === bot);
export const clip = (s: string) => s.length > 1900 ? s.slice(0, 1899) + '…' : s;

const CX: Cx = { rnd: Math.random, recent: '' };
const hider = (L: League) => { const ns = [...L.pilotos, ...L.equipes, ...L.gente].map(x => x.name).filter(n => n.length > 2).sort((a, b) => b.length - a.length); return (s: string) => ns.reduce((r, n) => r.split(n).join('#'), s); };

export function command(text: string, L: League, cx0 = CX): string | null {
  const cx: Cx = { ...cx0, hide: hider(L) };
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
    case 'piada': return arg ? joke(arg, L, cx) : randomJoke(L, cx);
    case 'palpite': case 'previsao': return bigGuess(norm(arg), L, cx) ?? palpite(L, cx);
    case 'duelo': return duel(findPilots(arg, L)) ?? 'Fala dois pilotos do grid: `!duelo neto x fold`';
    default: return null;
  }
}

const duel = (ps: League['pilotos']): string | null => {
  if (ps.length < 2 || !ps[0].ovr || !ps[1].ovr) return null;
  const [a, b] = ps[0].ovr >= ps[1].ovr ? ps : [ps[1], ps[0]];
  return a.ovr === b.ovr ? `${a.name} e ${b.name} empatados em ${a.ovr} no Fantasy. Resolve no par ou ímpar.` : `No Fantasy dá ${a.name} (${a.ovr}) contra ${b.name} (${b.ovr}). ${b.name}, qualquer coisa culpa o motor.`;
};
const joke = (text: string, L: League, cx: Cx) => {
  const p = findPilots(text, L)[0], e = findTeams(text, L)[0];
  return p ? pilotJoke(p, L, cx) : e ? teamJoke(e, L, cx) : 'Não achei esse nome no grid. Tenta o nome que tá no site.';
};

const CARE = 'Ei, sem piada agora: se você tá mal de verdade, conta pra alguém de confiança. O CVV atende de graça, 24 horas, no 188 ou em cvv.org.br. Você não precisa passar por isso sem ajuda.';

// ---- xingamento ----
const HARD = /\b(vsf\w*|vtnc|vtmnc|tnc|se fod\w+|se fud\w+|toma(r)? no (seu|teu|meio|cu|c|olho|rabo)|cala a boca|chupa|mama aqui)\b/;
const SOFT = /\b(fdp|filh[oa] da put\w+|cuz\w+|arrombad\w+|lixo|inutil|otari\w+|babaca|idiota|imbecil|retardad\w+|burr[oa]|corno|desgracad\w+|merda|bosta|pnc|viad\w+)\b/;
/** Xingamento dirigido ao bot. Palavrão leve sobre um piloto, equipe ou outra pessoa citada não conta. */
export const insultsBot = (text: string, others: boolean) => { const t = norm(text); return HARD.test(t) || (SOFT.test(t) && !others); };

export function chat(m: Msg, bot: string, L: League, cx0 = CX, nickOf: (u: User) => string = () => ''): string | null {
  const cx: Cx = { ...cx0, hide: hider(L) };
  const raw = cleanText(m, bot), people = (m.mentions || []).filter(u => u.id !== bot && m.content.includes(u.id));
  const text = raw.replace(/<@!?(\d+)>/g, (_, id) => { const u = people.find(x => x.id === id); return u ? ` ${nickOf(u) || `${u.global_name || ''} ${u.username || ''}`} ` : ' '; });
  const t = plain(text), g = findStaff(text, L), s = subject(text, L, cx), { ps, es } = s, named = findPilots(text, L).length + findTeams(text, L).length + people.length > 0 || !!g;
  if (/\b(me matar|suicid\w+|me cortar|quero morrer|tirar minha vida)\b/.test(t)) return CARE;
  if (insultsBot(text, named || isGeneral(t) && !/\b(voce|vc|tu|bot|teu|seu)\b/.test(t))) return null;
  if (unsafe(t) || !!cx.reply && unsafe(plain(cx.reply)) && !named) return null;
  const resp = respect(t, cx); if (resp) return resp;
  const grave = serious(t); if (grave !== undefined) return grave;
  const p0 = ps[0], e0 = es[0], short = !t.replace(/https?:\S+/g, '').trim() || !ps.length && !es.length;
  // Resposta a uma pergunta que o bot fez, pedido de mais uma, reação curta.
  const ab = answerBack(t, s.from === 'texto' ? p0 : undefined, s.from === 'texto' ? e0 : undefined, L, cx); if (ab) return ab;
  if (wantsMore(t) && (p0 || e0 || cx.reply && !talkReply(cx))) return another(t, p0, e0, L, cx);
  if (g && !ps.length && !es.length) return /\b(quem|o que|qual|funcao|cargo)\b/.test(t) ? staffInfo(g) + ' ' + staffJoke(g, cx) : staffJoke(g, cx);
  if (short || !named) { const x = react(raw, t, L, cx); if (x) return x; }
  const tr = ps.length ? null : teamRank(t, L); if (tr) return askBack(tr, 'perf', L, cx);
  if (es.length === 2 && !ps.length) return askBack(teamDuel(es[0], es[1], cx), 'duel', L, cx);
  if (ps.length < 2) { const h = handy(raw, t, cx); if (h) return h; }
  if (s.from === 'texto' && ps.length === 1) { const w = withPilot(ps[0].name, t, cx); if (w) return w; }
  // Assunto de fora da FRB: conversa antes de procurar clima da pista, calendário e afins.
  if (!named && isGeneral(t)) { const g = talk(raw, t, cx); if (g) return g; }
  if (/\b(clima|previsao|umidade|vai chover)\b/.test(t) || !ps.length && /\b(clima|chuva|chove\w*|chover|previsao|umidade|molhad[oa])\b/.test(t)) return askBack((/\bchov\w+|chuva\b/.test(t) && L.chuva ? `Pode chover, sim: até ${L.chuva}% de chance.\n` : '') + L.clima() + (L.chuva >= 40 ? '\nLeva o guarda-chuva pro pit wall.' : ''), 'clima', L, cx);
  if (/\b(calendario|que dia|que horas|tem (corrida|etapa|teste)|proxim[oa] (corrida|etapa|teste|gp)|quando (e|eh|vai ser|tem|sera|comeca) (a |o )?(frb|corrida|etapa|teste|gp|proxim[oa]|temporada|pista))\b/.test(t)) return askBack(L.calendario(), 'cal', L, cx);
  const bg = ps.length ? null : bigGuess(t, L, cx); if (bg) return bg;
  if (/\b(palpite|quem (vai )?(ganha|ganhar|vence|vencer|leva)|favorit\w+|aposta\w*)\b/.test(t) && !/ganhou|venceu/.test(t) && !ps.length) return askBack(palpite(L, cx), 'duel', L, cx);
  const rank = ps.length ? null : ranking(t, L); if (rank) return askBack(rank, 'duel', L, cx);
  if (/\b(chances?|probabilidade)\b/.test(t)) return chance(cx);
  if (!ps.length && /\b(classificacao|tabela|lider|campeonato|pontos)\b/.test(t)) return L.classificacao();
  if (!ps.length && /\b(resultado\w*|quem (ganhou|venceu|liderou|foi (o )?(primeiro|p1))|ultima (corrida|sessao)|ultimo teste)\b/.test(t)) return askBack(L.resultado(), 'res', L, cx);
  if (/\b(performance|desempenho|ritmo|(equipe|carro) mais (rapid[oa]|lent[oa]))\b/.test(t) && !ps.length) return askBack(L.performance(), 'perf', L, cx);
  const d = duel(ps); if (d) return askBack(d, 'duel', L, cx);
  const fu = !named && talkReply(cx) ? null : followUp(t, s, L, cx); if (fu) return fu;
  const cp = ps.length ? answer(ps[0], t, L) ?? compose(ps[0], t, L, cx) : null; if (cp) return askBack(cp, 'pil', L, cx, p0);
  const info = /\b(quem e|quem sao|info\w*|dados|overall|nota|equipe d[oae]|line ?up|pilotos d[ao]|motor)\b/.test(t);
  if (ps.length) return info ? L.piloto(ps[0].nick || ps[0].name) + '\n' + pilotJoke(ps[0], L, cx) : askBack(pilotJoke(ps[0], L, cx), 'pil', L, cx, p0);
  if (es.length) return info ? L.equipe(es[0].full) + '\n' + teamJoke(es[0], L, cx) : askBack(teamJoke(es[0], L, cx), 'eq', L, cx, undefined, e0);
  if (/\b(piada|zoa\w*|zoeira|me faz rir|cornet\w+|brinca)\b/.test(t)) return askBack(randomJoke(L, cx), 'joke', L, cx);
  if (/\b(ajuda|help|comandos?|o que (voce|vc|tu) (faz|sabe))\b/.test(t)) return HELP;
  if (/\bquem (e|eh) (voce|vc|tu)\b/.test(t)) return pick(WHO, cx);
  if (/\b(obrigad[oa]|valeu|vlw|tmj|brigad[oa])\b/.test(t)) return pick(THANKS, cx);
  if (/\b(te amo|bom bot|gostei|brabo|melhor bot|(bot|voce|vc) (e|eh|ta) (muito |mt )?(bom|top|demais|foda))\b/.test(t)) return pick(LOVE, cx);
  if (/\b(tchau|falou|flw|ate mais|boa noite|fui)\b/.test(t)) return pick(BYE, cx);
  const tp = topic(t, cx); if (tp) return tp;
  if (t.trim() && !/k{3,}|(ha){2,}|(rs){2,}/.test(t) && !/^\s*(oi+|ola|opa|salve|eae|eai|e ai|bom dia|boa tarde|coe|hello|hi)\b/.test(t)) { const g = talk(raw, t, cx); if (g) return g; }
  if (/k{3,}|(ha){2,}|(rs){2,}/.test(t)) return pick(LAUGH, cx);
  if (!t.trim() || /\b(oi+|ola|opa|salve|eae|eai|e ai|fala|bom dia|boa tarde|coe|hello|hi)\b/.test(t)) return pick(HELLO, cx);
  if (/\?\s*$/.test(text)) return askBack(simNao(cx), 'chat', L, cx);
  return askBack(pick(CHAT, cx), 'chat', L, cx);
}
