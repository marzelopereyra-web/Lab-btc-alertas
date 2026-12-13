// Ranking de las estrategias con datos reales (1 h y 4 h). Lo corre a mano la tarea "Ranking".
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const out = {};
for (const [tf, ms] of [['1h', 36e5], ['4h', 144e5]]) {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
  const I = indicators(d); I.t = d.t; I.ms = ms; const split = Math.floor(I.n * .7);
  const cfg = { sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf: false };
  for (const s of S) { const r = run(s, I, cfg, null), o = run(s, I, cfg, null, split, I.n);
    (out[s.name] ||= {})[tf] = { n: r.trades.length, wr: +r.wr.toFixed(1), pnl: +r.pnl.toFixed(1), pf: +r.pf.toFixed(2), oos: +o.pnl.toFixed(1) }; }
}
console.log('RANKING_JSON ' + JSON.stringify(out));
