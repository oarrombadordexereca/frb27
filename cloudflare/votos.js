/* Votação "Piloto do Dia". Fica numa instância só dela ('votos'), com banco separado das contas do Fantasy.
   POST /voto { acao: 'ver', dv }              todas as votações; abre a da última corrida com resultado, se ainda não abriu
   POST /voto { acao: 'votar', race, d, dv, t } registra o voto
   Vale 1 voto por rede (IP) e por aparelho em cada corrida. Só o resumo dos dois é guardado, e some quando a votação fecha.
   t = senha que a página recebe ao ver a votação (vale 30 min, para a mesma rede): quem só manda votos, sem abrir a página, não vota. */
const HORAS = 24, DV = /^[a-z0-9]{16,64}$/;

// os 5 candidatos: os três primeiros e os dois que mais ganharam posições (largada = ordem da classificação).
// Se faltar quem ganhou posições, entram o 4º, o 5º...
export function candidatos(ses) {
  const race = ses?.race || [], grid = (ses?.quali || []).map(x => x.d), out = [];
  const add = (d, why, gain) => { if (out.length < 5 && !out.some(o => o.d === d)) out.push(gain ? { d, why, gain } : { d, why }); };
  const ok = race.map((x, i) => ({ d: x.d, x: x.x, gain: grid.includes(x.d) ? grid.indexOf(x.d) - i : 0 })).filter(x => !x.x); // x.x = abandonou, não largou ou foi desclassificado
  if (ok.length < 2) return null;
  ok.slice(0, 3).forEach((x, i) => add(x.d, ['win', 'p2', 'p3'][i]));
  ok.filter(x => x.gain > 0).sort((a, b) => b.gain - a.gain).forEach(x => add(x.d, 'gain', x.gain));
  ok.forEach(x => add(x.d, 'pos'));
  return out;
}

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const resumo = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

// roda dentro do Durable Object. D = mercado.json (calendário e resultados). Devolve [situação, resposta]
export async function votos(sql, D, b, ip, agora) {
  sql.exec(`CREATE TABLE IF NOT EXISTS votacao (race TEXT PRIMARY KEY, cands TEXT NOT NULL, fecha INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS voto (race TEXT NOT NULL, d TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (race, d));
    CREATE TABLE IF NOT EXISTS marca (race TEXT NOT NULL, m TEXT NOT NULL, PRIMARY KEY (race, m));
    CREATE TABLE IF NOT EXISTS segredo (id INTEGER PRIMARY KEY CHECK (id = 1), v TEXT NOT NULL);`);
  sql.exec('INSERT OR IGNORE INTO segredo (id, v) VALUES (1, ?)', hex(crypto.getRandomValues(new Uint8Array(32))));
  const seg = sql.exec('SELECT v FROM segredo').one().v, dv = DV.test(b.dv || '') ? b.dv : '';
  const marcas = await Promise.all([resumo(`${seg}|ip|${ip}`), ...(dv ? [resumo(`${seg}|dv|${dv}`)] : [])]);
  const senha = ts => resumo(`${seg}|t|${ip}|${ts}|${seg}`), [ts, sig] = String(b.t || '').split('.');
  const senhaOk = !!sig && sig === await senha(ts) && agora - ts >= 1000 && agora - ts < 30 * 6e4, t = `${agora}.${await senha(agora)}`;

  // daqui para baixo não há await: dois votos ao mesmo tempo não passam juntos
  const corridas = D.eventos.filter(e => e.tipo === 'race'), fez = corridas.filter(e => D.res?.[e.k]?.race?.length);
  // resultado retirado do site (um teste, por exemplo): a votação dele sai junto
  sql.exec('SELECT race FROM votacao').toArray().forEach(({ race }) => { if (!fez.some(e => e.k === race)) ['votacao', 'voto', 'marca'].forEach(x => sql.exec(`DELETE FROM ${x} WHERE race = ?`, race)); });
  const ult = fez.at(-1)?.k || '', c = ult && candidatos(D.res[ult]);
  if (c) sql.exec('INSERT OR IGNORE INTO votacao (race, cands, fecha) VALUES (?, ?, ?)', ult, JSON.stringify(c), agora + HORAS * 36e5);
  sql.exec('DELETE FROM marca WHERE race IN (SELECT race FROM votacao WHERE fecha <= ?)', agora);

  const votou = race => marcas.some(m => sql.exec('SELECT 1 FROM marca WHERE race = ? AND m = ?', race, m).toArray().length);
  if (b.acao === 'votar') {
    const v = sql.exec('SELECT cands, fecha FROM votacao WHERE race = ?', String(b.race || '')).toArray()[0];
    if (!v || v.fecha <= agora) return [400, { erro: 'A votação desta corrida já terminou.' }];
    if (!dv || !JSON.parse(v.cands).some(x => x.d === b.d)) return [400, { erro: 'Voto inválido.' }];
    if (!senhaOk) return [400, { erro: 'A página ficou aberta muito tempo. Tente de novo.', renovar: true }];
    if (votou(b.race)) return [409, { erro: 'Já existe um voto desta conexão ou deste aparelho nesta corrida.', repetido: true }];
    marcas.forEach(m => sql.exec('INSERT INTO marca (race, m) VALUES (?, ?)', b.race, m));
    sql.exec('INSERT INTO voto (race, d, n) VALUES (?, ?, 1) ON CONFLICT (race, d) DO UPDATE SET n = n + 1', b.race, b.d);
  }
  const polls = sql.exec('SELECT race, cands, fecha FROM votacao').toArray().map(v => ({
    race: v.race, candidates: JSON.parse(v.cands), closes: v.fecha, open: v.fecha > agora, voted: votou(v.race),
    votes: Object.fromEntries(sql.exec('SELECT d, n FROM voto WHERE race = ?', v.race).toArray().map(x => [x.d, x.n]))
  }));
  return [200, { now: agora, t, latest: ult, polls }];
}
