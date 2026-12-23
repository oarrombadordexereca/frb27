// Entende o contexto sem IA: de quem se fala, o assunto, o tom, quem pergunta e a conversa recente,
// e monta a frase juntando reação + número do site + assunto.
import { type League, norm } from './league.ts';
import { type Cx, type Eq, pick, type Pil, pilotJoke, teamJoke } from './jokes.ts';
import { isGeneral } from './talk.ts';
import { wantsMore } from './social.ts';
import { type Tone, tone } from './tone.ts';

const squeeze = (s: string) => s.replace(/(.)\1+/g, '$1');
const words = (s: string) => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const oneTypo = (a: string, b: string) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
// Palavras comuns que não podem virar nome por erro de digitação.
const COMMON = new Set('calma carro carros corrida corridas equipe piloto pilotos quando porque sobre melhor volta voltas ganha ganhar tempo pontos teste hoje ainda gente nossa nosso muito minha chuva pista largada motor nomes games ronda serra skate night block'.split(' '));
function found<T>(text: string, list: T[], names: (x: T) => string[]): T[] {
  const t = words(text), exact = list.map(x => ({ x, at: Math.min(...names(x).map(n => { const w = words(n), i = w.trim().length > 2 ? t.indexOf(w) : -1; return i < 0 ? Infinity : i; })) })).filter(r => r.at < Infinity).sort((a, b) => a.at - b.at).map(r => r.x);
  if (exact.length) return exact;
  const ws = t.trim().split(' ').filter(w => w.length >= 5 && !COMMON.has(w));
  return list.filter(x => names(x).some(n => { const k = words(n).trim(); return !k.includes(' ') && (k.length >= 5 && ws.some(w => oneTypo(w, k)) || k.length >= 4 && ws.some(w => squeeze(w) === squeeze(k))); }));
}
/** Apelido sem número ("Pudim3114" -> "Pudim") e primeiro nome quando só um piloto tem ("Breno"). */
const SKIP = new Set(['user', 'clock', 'light', 'joseph', 'alternativo']);
const AFTER = new Set('esta estao corre pega bate bateu roda rodou anda ganha ganhou perde vence joga freia merece precisa hoje agora aqui jarvis mano melhor quando porque'.split(' '));
function shortNames(text: string, L: League): Pil[] {
  const ws = words(text).trim().split(' ');
  return L.pilotos.filter(p => {
    const nick = norm(p.nick).replace(/[\d_]+$/, ''), first = norm(p.name).split(' ')[0];
    if (/\d$/.test(p.nick) && /^[a-z]{5,}$/.test(nick) && ws.includes(nick)) return true;
    if (first.length < 4 || SKIP.has(first) || !p.name.includes(' ') || L.pilotos.some(x => x.id !== p.id && norm(x.name).split(' ')[0] === first)) return false;
    const i = ws.indexOf(first); return i >= 0 && (!ws[i + 1] || ws[i + 1].length <= 3 || AFTER.has(ws[i + 1]));
  });
}
/** "do Bruno Tulio, não do Fold": quem vem depois do "não" sai da conversa. */
export function findPilots(text: string, L: League): Pil[] {
  const all = found(text, L.pilotos, p => [p.name, p.nick]), ps = all.length ? all : shortNames(text, L);
  if (ps.length < 2) return ps;
  const t = words(text), keep = ps.filter(p => !new RegExp(` nao (d?[oa] )?(${words(p.name).trim()}) `).test(t));
  return keep.length ? keep : ps;
}
export const findTeams = (text: string, L: League) => found(text.replace(/michael (jackson|jordan|schumacher)/gi, ' '), L.equipes, e => [e.name, e.id]);

type Say = (p: Pil) => string;
// Assunto citado junto com um piloto
const WITH: [string, RegExp, Say[]][] = [
  ['chuva', /\b(chuva|chove\w*|chover|molhad[oa]|wet)\b/, [p => `na chuva ${p.name} vai de pneu wet e fé`, p => `${p.name} no molhado é patinação artística com motor`, p => `com pista molhada ${p.name} descobre linhas que nem existem`]],
  ['pneu', /\b(pneus?|macio|degradacao)\b/, [p => `o pneu de ${p.name} pede socorro na volta 3`, p => `${p.name} gasta pneu como se fosse de graça`, p => `${p.name} faz carinho no pneu e o pneu abandona do mesmo jeito`]],
  ['motor', /\b(motor|potencia|bateria|energia)\b/, [p => `${p.name} culpa o motor, e o motor pediu direito de resposta`, p => `a bateria de ${p.name} acaba antes da desculpa`]],
  ['batida', /\b(bat(eu|er|e|ida|idas)|acidente|crash|muro|barreira|rod(ou|a|ar))\b/, [p => `${p.name} e a barreira já têm até apelido carinhoso`, p => `o muro viu ${p.name} chegando e pediu transferência`, p => `a ${p.team} já compra bico no atacado por causa de ${p.name}`]],
  ['punição', /\b(puni\w+|comissari\w+|fia|track limits?|penalidade)\b/, [p => `${p.name} tem cartão fidelidade na sala dos comissários`, p => `${p.name} jura inocência, e a linha branca tá de prova`]],
  ['ultrapassagem', /\b(ultrapass\w+|passou|passar|drs|vacuo)\b/, [p => `${p.name} passa bonito, só falta o carro da frente concordar`, p => `quando ${p.name} abre a asa, o grid abre o olho`]],
  ['quali', /\b(quali\w*|pole|q[123]|volta rapida)\b/, [p => `volta rápida de ${p.name} tem três setores: ótimo, bom e "peguei trânsito"`, p => `${p.name} na quali prende a respiração e solta só no box`]],
  ['largada', /\b(larga\w*|curva 1)\b/, [p => `${p.name} na largada é coragem com freio opcional`, p => `na curva 1 ${p.name} escolhe a linha que sobrar`]],
  ['box', /\b(pit ?stop|box|parada)\b/, [p => `${p.name} para no box e pede café`, p => `a ${p.team} ensaiou o pit stop, só esqueceu de avisar ${p.name}`]],
  ['lag', /\b(lag\w*|ping|fps|internet|travou)\b/, [p => `o ping de ${p.name} larga em P1 toda vez`, p => `${p.name} não errou, o roteador que abriu demais a curva`]],
  ['mercado', /\b(contrat\w+|transferencia|mercado|vaga|troc(a|ar|ou) de equipe)\b/, [p => `o telefone de ${p.name} tocou, mas era a ${p.team} pedindo o capacete de volta`, p => `contrato de ${p.name} tem cláusula de não encostar no muro`]],
  ['pódio', /\b(podio|vitoria|campea\w*|titulo|trofeu|ganha\w*|vencer?)\b/, [p => `${p.name} já ensaiou o champanhe no espelho`, p => `o pódio cabe três, e ${p.name} já tá levando a cadeira`]],
];

const ATTR: Record<string, string> = { rit: 'ritmo', cla: 'classificação', ult: 'ultrapassagem', def: 'defesa', con: 'consistência', ger: 'gerenciamento' };
const sorted = (p: Pil) => Object.entries(p.attrs).sort((a, b) => b[1] - a[1]);
const mate = (p: Pil, L: League) => L.pilotos.find(x => x.teamId === p.teamId && x.id !== p.id && !x.reserva && x.ovr);

/** Frases com número do site que combinam com o tom. */
export function facts(p: Pil, L: League, tn: Tone): string[] {
  const out: string[] = [], a = sorted(p), top = a[0], low = a[a.length - 1], m = mate(p, L);
  const strong = (p.ovr || 0) >= 82;
  if (top && tn !== 'ruim') out.push(`${top[1]} de ${ATTR[top[0]]} no Fantasy`);
  if (low && tn !== 'bom') out.push(`${low[1]} de ${ATTR[low[0]]} no Fantasy`);
  if (p.ovr && (tn === '' || (tn === 'bom') === strong)) out.push(`overall ${p.ovr}`);
  if (p.pos && (tn === '' || (tn === 'bom') === (p.pos <= p.de / 2))) out.push(`P${p.pos} de ${p.de} na última sessão`);
  if (m && p.ovr && m.ovr !== p.ovr && (tn === '' || (tn === 'bom') === (p.ovr > m.ovr!))) out.push(p.ovr > m.ovr! ? `nota maior que a de ${m.name} na própria ${p.team}` : `nota menor que a de ${m.name} na própria ${p.team}`);
  return out.length ? out : p.ovr ? [`overall ${p.ovr}`] : [];
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Monta a frase: reação ao tom + dado + assunto. */
export function compose(p: Pil, t: string, L: League, cx: Cx): string | null {
  const tn = tone(t), hit = WITH.find(([, re]) => re.test(t)), n = p.name, self = cx.me?.id === p.id;
  const tail = hit ? pick(hit[2].map(f => cap(f(p)) + '.'), cx) : '';
  if (!tn) return tail || null;
  const strong = (p.ovr || 0) >= 82, f = facts(p, L, tn), d = f.length ? pick(f, cx) : '';
  const list = tn === 'bom'
    ? strong || !p.ovr
      ? [`Concordo.${d ? ` ${n} tem ${d}.` : ''}`, `${n} tá em outro patamar mesmo.${d ? ` Olha isso: ${d}.` : ''}`, `Não dá pra negar${d ? `: ${d}` : ''}. Só não conta pra ${n} que sobe pro capacete.`]
      : [`Calma na emoção: ${n} tem ${d}. Mas eu gosto da confiança.`, `Isso é torcida ou telemetria? Aqui no site tá ${d}.`, `${n}? Hoje é ${d}. Amanhã pode ser lenda, vai saber.`]
    : strong
      ? [`Pega leve, ${n} tem overall ${p.ovr}. O carro que lute.`, `Falar mal de ${n} com overall ${p.ovr}? Coragem de quem não larga do lado.`, `Os números discordam: ${n} tem overall ${p.ovr}. Mas a zoeira tá liberada.`]
      : [`Rapaz, o site também não ajuda: ${d || 'nem nota tem ainda'}.`, `Não vou mentir pra defender ${n}: ${d || 'ainda sem nota no Fantasy'}. Mas evolui.`, `${n} tá em fase de testes${d ? ` (${d})` : ''}. A fase só tá meio comprida.`];
  const base = pick(list, cx);
  if (self) return tn === 'bom' ? `Se elogiando na cara dura, ${n}? ${d ? cap(d) + ', então' : 'Então'} ${strong ? 'até deixo passar' : 'vamos com calma'}.` : `Fala assim não, ${n}. ${d ? cap(d) + ', dá pra trabalhar. ' : ''}Próxima sessão zera tudo.`;
  return tail ? `${base} ${tail}` : base;
}

/** Perguntas diretas sobre um piloto. */
export function answer(p: Pil, t: string, L: League): string | null {
  const n = p.name, m = mate(p, L), a = sorted(p);
  if (/\b(que|qual|em que|por qual) (e a |a )?equipe\b|\bcorre (por|pra) (quem|onde|qual)\b|\bonde (corre|ta)\b/.test(t)) return `${n} corre pela ${p.team}, como ${p.reserva ? 'reserva' : 'titular'}.`;
  if (/\b(overall|nota|rating)\b/.test(t)) return p.ovr ? `${n} tem overall ${p.ovr}. Mais forte em ${ATTR[a[0][0]]} (${a[0][1]}), e o ponto a melhorar é ${ATTR[a[a.length - 1][0]]} (${a[a.length - 1][1]}).` : `${n} ainda não tem nota no Fantasy. Mistério total.`;
  if (/\b(posicao|que lugar|qual lugar|qual (foi )?o tempo|que tempo|tempo d[aeo]|como foi|foi bem|foi mal)\b/.test(t)) return p.pos ? `${n} ficou em P${p.pos} de ${p.de} na última sessão${p.time ? `, com ${p.time}` : ''}. ${p.pos <= 3 ? 'Voou.' : p.pos <= p.de / 2 ? 'Nada mal.' : 'O importante é ter ligado o carro.'}` : `${n} não aparece no último resultado do site. Ou tava no box, ou era invisível.`;
  if (/\b(companheir\w+|parceir\w+|dupla)\b/.test(t)) return m ? `Do outro lado da garagem de ${n} tá ${m.name}${m.ovr ? ` (overall ${m.ovr})` : ''}. Clima ótimo, até a curva 1.` : `Não achei outro titular na ${p.team} agora.`;
  if (/\b(ponto fraco|pior (atributo|em)|precisa melhorar|onde (erra|perde))\b/.test(t) && a.length) return `Pelo Fantasy, o ponto a melhorar de ${n} é ${ATTR[a[a.length - 1][0]]}: ${a[a.length - 1][1]}. O resto é conversa de engenheiro.`;
  if (/\b(ponto forte|melhor (atributo|em)|bom em que)\b/.test(t) && a.length) return `O forte de ${n} é ${ATTR[a[0][0]]}: ${a[0][1]} no Fantasy.`;
  if (/\bpor ?que\b/.test(t)) { const tn = tone(t), f = facts(p, L, tn)[0]; return f ? `Pergunta técnica. ${n} tem ${f}${tn === 'ruim' ? ', e o resto é culpa do vento' : ', aí fica fácil de explicar'}.` : null; }
  return null;
}

/** Quem é o melhor, o pior, o mais rápido: responde com os dados. */
export function ranking(t: string, L: League): string | null {
  const m = t.match(/\b(melhor|pior|mais (?:rapid[oa]|lent[oa]|brab[oa]|consistente))\b.*\b(pilot[oa]s?|grid|liga|frb|reserva)\b|\bquem (?:e|eh) (?:o |a )?(melhor|pior|mais (?:rapid[oa]|lent[oa]|brab[oa]))\b/);
  if (!m || /\b(equipe|carro|jogador\w*|mundo|time|filme|serie|musica|jogo)\b/.test(t)) return null;
  const bad = /pior|lent/.test(m[0]), fast = /rapid|lent/.test(m[0]), res = /reserva/.test(t);
  const pool = L.pilotos.filter(p => (!res || p.reserva) && (fast && !res ? p.pos : p.ovr));
  if (!pool.length) return null;
  const s = [...pool].sort((a, b) => fast && !res ? a.pos! - b.pos! : b.ovr! - a.ovr!), p = bad ? s[s.length - 1] : s[0];
  const why = fast && !res ? `P${p.pos} na última sessão${p.time ? ` (${p.time})` : ''}` : `overall ${p.ovr} no Fantasy`;
  return bad ? `Sem maldade, só lendo a tabela: ${p.name}, com ${why}. Todo mundo começa de algum lugar, e tem muita corrida pela frente.` : `Hoje é ${p.name}, com ${why}. ${s[1] ? `${s[1].name} vem logo atrás esperando um errinho.` : ''}`;
}

const MORE = /\b(mais (uma|um)|outra|outro|continua|manda mais|faz mais|(zoa|faz|manda|conta) de novo)\b/;
const PRON = /\b(ele|ela|dele|dela|nele|nela|esse|essa|ess[ea] (cara|piloto|equipe|ai)|o cara|deles|disso)\b/;
const FOLLOW = /^\s*(e (o|a|ele|ela|eu)\b|por ?que|serio|concorda|verdade|mentira|sera|oq (acha|acham)|o que (voce |vc |tu )?ach\w+|que acha|zoa|defende|fala (ai|dele|dela|sobre))/;
const ME = /\b(sou (um |uma |o |a |muito |mt |tao |mais )*(bo[ma]|ruim|lent[oa]|rapid[oa]|brab[oa]|melhor|pior|lenda|mito|fera|pilot[oa])|eu (bati|rodei|ganh\w+|corro|mereco|consigo)|fui (bem|mal|rapid[oa]|lent[oa]|o|a)|me (zoa|cornet\w+)|zoa eu|e eu|(de|sobre) mim|minha (nota|posicao|volta|pilotagem|carta)|meu (overall|tempo|ritmo|companheiro|ponto|resultado))\b/;
const MYTEAM = /\b(minha|nossa) (equipe|escuderia|garagem)\b|\bmeu time\b/;

export interface Subject { ps: Pil[]; es: Eq[]; from: 'texto' | 'eu' | 'resposta' | 'conversa' | '' }
/** De quem a mensagem fala: o que está escrito, quem escreveu, a mensagem respondida ou a conversa recente. */
export function subject(text: string, L: League, cx: Cx): Subject {
  const t = norm(text), ps = findPilots(text, L), es = findTeams(text, L);
  if (ps.length || es.length) return { ps, es, from: 'texto' };
  if (cx.me) {
    if (MYTEAM.test(t)) return { ps: [], es: L.equipes.filter(e => e.id === cx.me!.teamId), from: 'eu' };
    if (ME.test(t) && !isGeneral(t)) return { ps: [cx.me], es: [], from: 'eu' };
  }
  // "esse bot" é o próprio bot, não o último piloto citado.
  if (isGeneral(t) || /\b(esse|o) bot\b|\b(voce|vc|tu) (e|eh)\b/.test(t) || !MORE.test(t) && !wantsMore(t) && !PRON.test(t) && !FOLLOW.test(t)) return { ps: [], es: [], from: '' };
  if (cx.reply) { const a = findPilots(cx.reply, L).slice(0, 1), b = findTeams(cx.reply, L).slice(0, 1); if (a.length || b.length) return { ps: a, es: a.length ? [] : b, from: 'resposta' }; }
  for (const h of cx.history || []) { const a = findPilots(h, L).slice(0, 1), b = findTeams(h, L).slice(0, 1); if (a.length || b.length) return { ps: a, es: a.length ? [] : b, from: 'conversa' }; }
  return { ps: [], es: [], from: '' };
}

/** Continuação da conversa com o próprio bot. */
export function followUp(t: string, s: Subject, L: League, cx: Cx): string | null {
  if (MORE.test(t)) return s.ps[0] ? pilotJoke(s.ps[0], L, cx) : s.es[0] ? teamJoke(s.es[0], L, cx) : null;
  if (!cx.reply || t.trim().split(/\s+/).length > 5) return null;
  const n = s.ps[0]?.name || s.es[0]?.name || findPilots(cx.reply, L)[0]?.name || findTeams(cx.reply, L)[0]?.name || '';
  if (/\b(mentira|nada a ver|discordo|errado|errou|nao e verdade|fake|cao)\b/.test(t)) return pick(['Eu só leio a telemetria, quem escreve é o piloto.', 'Protesto recebido. Custa uma taxa e um pedido de desculpas ao engenheiro.', `Tá defendendo${n ? ' ' + n : ''} demais. Tem contrato de patrocínio aí?`, 'Pode discordar, mas entrega na sala dos comissários em três vias.', 'Errar é humano, culpar o bot é estratégia.'], cx);
  if (/\b(verdade|concordo|real|exato|isso ai|certissimo|fato|sim)\b/.test(t)) return pick(['Finalmente alguém que lê a telemetria.', 'Viu? Falo pouco e falo bonito.', `Anota aí e manda pra${n ? ' ' + n : ' equipe'}.`, 'Dois votos contra zero. Decisão dos comissários mantida.', 'Tamo alinhado igual grid de largada.'], cx);
  if (/k{3,}|(ha){2,}|(rs){2,}/.test(t) && n) return pick([`kkkkk ${n} vai mandar o advogado`, `kkkk calma que ${n} pode estar lendo`, `Ri baixo, ${n} tá no rádio da equipe kkkk`, `kkkkk se ${n} perguntar, foi você`], cx);
  if (/^\s*(por ?que|como assim|serio|oxe|ue|que)\b/.test(t)) return pick(['Porque o cronômetro não mente, só humilha.', 'Longa história. Resumo: faltou pneu e sobrou confiança.', 'Fontes seguras: eu e o rapaz do macaco.', `Porque sim, e o engenheiro${n ? ' de ' + n : ''} confirmou com a cabeça.`], cx);
  return null;
}
