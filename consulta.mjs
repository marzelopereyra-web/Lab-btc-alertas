// Consulta puntual: una estrategia con distintos stops, con datos reales. Uso: node consulta.mjs "Nombre" 15m
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const [name, tf] = [process.argv[2], process.argv[3] || '1h'], ms = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5 }[tf];
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
const I = indicators(d); I.t = d.t; I.ms = ms; const st = S.find(s => s.name === name);
const out = { velas: I.n, desde: new Date(I.t[0]).toISOString(), atrPct: 100 * I.atr[I.n - 1] / I.c[I.n - 1] };
for (const [lab, extra] of [['atr1', { sl: 1, slp: 0 }], ['p2', { slp: 2 }], ['p10', { slp: 10 }], ['sinSenal_p2', { slp: 2, noRev: true }], ['sinSenal_p10', { slp: 10, noRev: true }]]) for (const tp of [3, 6]) {
  const r = run(st, I, { sl: 1.5, tp, mx: 48, mt: 8, dir: 'both', tf: false, ...extra }, null);
  const why = {}; for (const t of r.trades) why[t.why] = (why[t.why] || 0) + 1;
  out[lab + '_tp' + tp] = { n: r.trades.length, w: r.w, f: r.f, wr: +r.wr.toFixed(1), pnl: +r.pnl.toFixed(2), worst: +Math.min(...r.trades.map(t => t.p)).toFixed(2), best: +Math.max(...r.trades.map(t => t.p)).toFixed(2), dd: +r.dd.toFixed(1), why, x5: +r.trades.reduce((a, t) => a + Math.max(-100, t.p * 5), 0).toFixed(2), liq5: r.trades.filter(t => t.p * 5 <= -100).length, tpPct: +(tp * out.atrPct).toFixed(2) };
}
console.log('CONSULTA_JSON ' + JSON.stringify(out));
