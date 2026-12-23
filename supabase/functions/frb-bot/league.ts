// Lê os dados públicos da liga (os mesmos do site) e monta os textos que o bot usa.
// As contas de classificação e de Performance seguem as funções standings() e perfIndex() de index.html.
// deno-lint-ignore-file no-explicit-any
export const SITE = 'https://frb27-gilt.vercel.app';
const WX: Record<string, string> = { sun: '☀️ sol', psun: '🌤️ sol entre nuvens', cloud: '☁️ nublado', rain: '🌧️ chuva', storm: '⛈️ tempestade' };
const TY: Record<string, string> = { soft: 'macio', medium: 'médio', hard: 'duro', inter: 'intermediário', wet: 'chuva' };
const SESS: Record<string, string> = { test: 'Teste', fp1: 'TL1', fp2: 'TL2', fp3: 'TL3', quali: 'Classificação', sprint: 'Sprint', race: 'Corrida' };
const KEYS = ['results', 'fantasy', 'track', 'teams', 'dates'];

export const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const parseTime = (s: unknown) => {
  const t = String(s ?? '').trim().replace(',', '.');
  if (!/^\+?\d+(:\d+)*(\.\d+)?$/.test(t)) return null;
  const rel = t[0] === '+';
  return { rel, v: t.replace('+', '').split(':').map(Number).reduce((a, c) => a * 60 + c, 0) };
};
const evKey = (e: any) => e.kind === 'race' ? 'r' + e.round : 't' + String(e.round).replace(/\D/g, '');
const br = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('/') : '';

export function build(base: any, rows: { key: string; data: any }[], today: string) {
  const st = structuredClone(base);
  let dates: any = {};
  for (const r of rows) {
    if (!KEYS.includes(r.key) || !r.data) continue;
    if (r.key === 'dates') dates = r.data; else st[r.key] = r.data;
  }
  const teams: any[] = st.teams || [], R = st.results || {}, track = st.track || {};
  const events: any[] = (st.calendar || []).filter((e: any) => e.kind !== 'note').map((e: any) => {
    const key = evKey(e);
    return { ...e, key, date: dates[key] ?? e.date ?? '', time: dates[key + '_h'] ?? e.time ?? '' };
  });
  const people: any[] = teams.flatMap(t => (t.drivers || []).map((d: any) => ({ ...d, team: t.id })));
  const byId = new Map(people.map(d => [d.id, d]));
  const tName = (id: string) => { const t = teams.find(x => x.id === id); return t ? t.short || t.name : id || '?'; };
  const sess = (e: any): [string, any[]][] => Object.entries(R[e.key]?.sessions || {}).filter(([, a]: any) => a?.length) as any;
  const nameOf = (x: any) => x.snap?.n || byId.get(x.d)?.name || x.d;
  const teamOf = (x: any) => x.snap?.t || byId.get(x.d)?.team || '';
  const done = (e: any) => e.kind === 'race' ? !!R[e.key]?.sessions?.race?.length : sess(e).length > 0 || (!!e.date && e.date < today);
  const next = events.find(e => !done(e) && (!e.date || e.date >= today));
  const infoOf = (e: any) => track[e.key] || track[(events.find(x => x !== e && x.circuit === e.circuit && track[x.key]) || {}).key];

  // Classificação
  const dp: Record<string, any> = {}, tp: Record<string, number> = {};
  for (const e of events.filter(e => e.kind === 'race')) {
    const s = R[e.key]?.sessions || {};
    ([['race', st.points || []], ['sprint', st.sprintPoints || []]] as [string, number[]][]).forEach(([k, P]) => (s[k] || []).forEach((x: any, i: number) => {
      if (!x.d) return;
      const pt = x.st ? 0 : P[i] || 0, d = dp[x.d] ||= { name: nameOf(x), team: teamOf(x), pts: 0, wins: 0 };
      d.pts += pt; if (k === 'race' && !i && !x.st) d.wins++;
      tp[teamOf(x)] = (tp[teamOf(x)] || 0) + pt;
    }));
  }
  const raced = events.some(e => e.kind === 'race' && done(e));
  const dl = Object.values(dp).sort((a: any, b: any) => b.pts - a.pts || b.wins - a.wins);
  const tl = Object.entries(tp).sort((a, b) => b[1] - a[1]);

  // Team Performance: gap médio para a equipe mais rápida de cada sessão
  const acc: Record<string, number[]> = {};
  const doneRaces = events.some(e => e.kind === 'race' && done(e));
  for (const e of events.filter(e => doneRaces ? e.kind === 'race' && done(e) : e.kind === 'test')) for (const [k, list] of sess(e)) {
    const best: Record<string, number> = {}, lead = parseTime(list[0]?.time);
    list.forEach((x: any, i: number) => {
      const p = parseTime(k === 'race' || k === 'sprint' ? x.best : x.st ? '' : x.time);
      if (!p) return;
      const v = p.rel ? (k === 'race' || k === 'sprint' || !lead || lead.rel || !i ? 0 : lead.v + p.v) : p.v, t = teamOf(x);
      if (v > 0 && t && (best[t] == null || v < best[t])) best[t] = v;
    });
    if (Object.keys(best).length < 2) continue;
    const top = Math.min(...Object.values(best));
    for (const [t, v] of Object.entries(best)) (acc[t] ||= []).push(v - top);
  }
  const perf = Object.entries(acc).filter(([t]) => teams.some(x => x.id === t)).map(([t, a]) => ({ t, ix: a.reduce((x, y) => x + y, 0) / a.length })).sort((a, b) => a.ix - b.ix);

  const fan = st.fantasy?.['0'] || {};
  const ovr = (id: string) => {
    const v = ['rit', 'cla', 'ult', 'def', 'con', 'ger'].map(k => +fan[id]?.[k]).filter(n => n > 0);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };

  const evName = (e: any) => `${e.kind === 'test' ? 'Teste ' + e.round : 'Etapa ' + e.round}: ${e.country}, ${e.circuit}`;
  const when = (e: any) => e.date ? br(e.date) + (e.time ? ' às ' + e.time : '') : 'data a definir';
  const evLine = (e: any) => `${done(e) ? '✅ ' : ''}${evName(e)}${e.sprint ? ' (sprint)' : ''}, ${e.laps ? e.laps + ' voltas, ' : ''}${when(e)}`;

  const clima = () => {
    if (!next) return 'Não tem próxima etapa no calendário agora.';
    const i = infoOf(next);
    if (!i) return `**${evName(next)}** (${when(next)})\nA previsão dessa pista ainda não saiu no site.`;
    return [`**${evName(next)}** (${when(next)})`,
      i.weather?.length ? 'Clima dos últimos 5 dias: ' + i.weather.map((w: string) => WX[w] || w).join(' → ') : '',
      i.rain ? `Chance de chuva: ${i.rain}` : '', i.humidity ? `Umidade: ${i.humidity}` : '',
      i.tyres?.length ? 'Pneus: ' + i.tyres.map((t: string) => TY[t] || t).join(', ') : '',
      i.batteryLabel ? `Bateria: ${i.batteryLabel}. ${i.batteryNote || ''}` : ''].filter(Boolean).join('\n');
  };
  const calendario = () => '**Calendário FRB 2027**\n' + events.map(evLine).join('\n');
  const performance = () => perf.length
    ? `**Team Performance** (${doneRaces ? 'temporada' : 'pré-temporada'}, gap para a melhor)\n` + perf.map((p, i) => `${i + 1}. ${tName(p.t)} ${i ? '+' + (p.ix - perf[0].ix).toFixed(3) + 's' : 'referência'}`).join('\n')
    : 'Ainda não tem sessão suficiente para calcular a performance.';
  const classificacao = () => raced
    ? '**Pilotos**\n' + dl.slice(0, 10).map((d: any, i) => `${i + 1}. ${d.name} (${tName(d.team)}) ${d.pts} pts`).join('\n') + '\n**Construtores**\n' + tl.slice(0, 13).map(([t, p], i) => `${i + 1}. ${tName(t)} ${p} pts`).join('\n')
    : 'Ninguém pontuou ainda: a temporada não começou, só teve teste.';
  const resultado = (n = 10) => {
    const e = [...events].reverse().find(e => sess(e).length);
    if (!e) return 'Ainda não tem resultado no site.';
    return `**${evName(e)}**\n` + sess(e).map(([k, l]) => `${SESS[k] || k}: ` + l.slice(0, n).map((x, i) => `${i + 1}. ${nameOf(x)} (${tName(teamOf(x))}) ${x.st || x.time || ''}`.trim()).join(' | ')).join('\n');
  };
  const equipe = (q: string) => {
    const t = teams.find(t => [t.id, t.short, t.name].some(v => norm(v).includes(norm(q)))) || teams.find(t => [t.ceo, t.chief].some(v => v && norm(v) === norm(q)));
    if (!t) return 'Não achei essa equipe. Tem: ' + teams.map(t => t.short || t.name).join(', ') + '.';
    const role = (r: string) => (t.drivers || []).filter((d: any) => (d.role === 'R') === (r === 'R')).map((d: any) => d.name + (ovr(d.id) ? ` (${ovr(d.id)})` : '')).join(', ');
    return [`**${t.name}**`, t.ceo ? 'CEO: ' + t.ceo : '', t.chief ? 'Chefe: ' + t.chief : '', 'Titulares: ' + (role('T') || 'vaga aberta'), role('R') ? 'Reservas: ' + role('R') : '', 'Motor: ' + (t.engine || '?')].filter(Boolean).join('\n');
  };
  const piloto = (q: string) => {
    const d = people.find(d => [d.name, d.nick, d.id].some(v => norm(v) === norm(q))) || people.find(d => [d.name, d.nick].some(v => norm(v).includes(norm(q))));
    if (!d) { const g = gente.find(g => norm(g.name) === norm(q)); return g ? `${g.name} não corre: é ${g.role} da ${g.team}.` : 'Não achei esse piloto no grid.'; }
    const f = fan[d.id] || {}, a = ['rit', 'cla', 'ult', 'def', 'con', 'ger'].filter(k => f[k]).map(k => k.toUpperCase() + ' ' + f[k]).join(' · ');
    return `**${d.name}** (${d.nick || 'sem nick'}), ${d.role === 'R' ? 'reserva' : 'titular'} da ${tName(d.team)}` + (ovr(d.id) ? `\nOverall ${ovr(d.id)} · ${a}` : '');
  };
  // Números de cada piloto e equipe para as piadas
  const lastTest = [...events].reverse().find(e => sess(e).length);
  const lastRows = lastTest ? sess(lastTest).at(-1)![1] : [];
  const pilotos = people.map(d => { const i = lastRows.findIndex(x => x.d === d.id); return { id: d.id, name: d.name, nick: d.nick || '', team: tName(d.team), teamId: d.team, reserva: d.role === 'R', ovr: ovr(d.id), attrs: Object.fromEntries(['rit', 'cla', 'ult', 'def', 'con', 'ger'].filter(k => +fan[d.id]?.[k] > 0).map(k => [k, +fan[d.id][k]])) as Record<string, number>, pos: i < 0 ? null : i + 1, de: lastRows.length, time: i < 0 ? '' : String(lastRows[i].time || '') }; });
  const equipes = teams.map(t => { const i = perf.findIndex(p => p.t === t.id); return { id: t.id, name: t.short || t.name, full: t.name, pos: i < 0 ? null : i + 1, de: perf.length, gap: i < 0 ? null : (perf[i].ix - perf[0].ix).toFixed(3) }; });
  // CEO, chefes e engenheiros (quem já é piloto fica só como piloto)
  const nicks = new Set(people.flatMap(d => [norm(d.nick), norm(d.name)]));
  const gente: { name: string; nick: string; role: string; team: string }[] = teams.flatMap(t => [
    ...[['CEO', t.ceo], ['chefe de equipe', t.chief]].filter(x => x[1]).map(([role, name]) => ({ name, nick: (t.staff || []).find((s: any) => s.name === name)?.nick || '', role: t.ceo === t.chief ? 'CEO e chefe de equipe' : role, team: tName(t.id) })),
    ...(t.engineers || []).map((x: any) => { const m = String(x).replace(/^.*?:\s*/, '').match(/^([^(]+?)\s*(?:\(([^)]+)\))?$/); return { name: m?.[1] || String(x), nick: m?.[2] || '', role: 'engenharia', team: tName(t.id) }; }),
  ]).filter(g => !nicks.has(norm(g.name)) && !(g.nick && nicks.has(norm(g.nick))));
  const chuva = Math.max(0, ...String((next && infoOf(next)?.rain) || '').match(/\d+/g)?.map(Number) || []);
  return { clima, calendario, performance, classificacao, resultado, equipe, piloto, pilotos, equipes, gente, chuva, pista: next ? next.circuit.replace(/\s*(International )?Circuit$/, '') : '' };
}
export type League = ReturnType<typeof build>;
