// Cuántas de las 100 estrategias (tablero9.html) llegan a 75% de acierto con al menos 8 operaciones, con datos reales.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./tablero9.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const CF = { robot: { sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf: false }, alto: { sl: 4, tp: 1, mx: 48, mt: 8, dir: 'both', tf: false }, medio: { sl: 2, tp: 1.5, mx: 48, mt: 8, dir: 'both', tf: false } };
const out = {};
for (const [tf, ms] of [['15m', 9e5], ['1h', 36e5], ['4h', 144e5]]) {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
  const I = indicators(d); I.t = d.t; I.ms = ms; const split = Math.floor(I.n * .7);
  for (const [k, cfg] of Object.entries(CF)) {
    const q = [];
    for (const s of S) { const r = run(s, I, cfg, null); if (r.trades.length >= 8 && r.wr >= 75) { const o = run(s, I, cfg, null, split, I.n); q.push([s.name, s.au, +r.wr.toFixed(1), r.trades.length, +r.pnl.toFixed(1), r.ls, +o.wr.toFixed(0), o.trades.length, r.pos ? r.pos.dir : 0]); } }
    q.sort((x, y) => y[2] - x[2]); out[tf + '_' + k] = q;
  }
}
console.log('CALIFICAR_JSON ' + JSON.stringify(out));
