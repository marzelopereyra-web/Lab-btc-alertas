// Qué mostraba el tablero con distintos ajustes en un momento dado. Uso: MOMENTOS="ISO,ISO" node diagnostico.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const H = ms => new Date(ms - 108e5).toISOString().slice(5, 16);
for (const T of (process.env.MOMENTOS || '2026-12-18T22:07:00Z,2026-12-18T22:50:00Z').split(',').map(Date.parse))
  for (const [tf, ms] of [['15m', 9e5], ['1h', 36e5], ['4h', 144e5]]) {
    const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000&endTime=${e}`;
    const x = await getJ(u(T)), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= T);
    const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
    const I = indicators(d); I.t = d.t; I.ms = ms;
    for (const [sl, tp, slp] of [[1.5, 3, 0], [4, 1, 0], [1.5, 3, 2], [4, 1, 2]]) for (const mt of [8]) {
      const R = S.map(s => run(s, I, { sl, tp, slp, mx: 48, mt, dir: 'both', tf: false }, null)).sort((p, q) => (q.trades.length >= mt) - (p.trades.length >= mt) || q.wr - p.wr || q.pnl - p.pnl);
      const ult = Math.max(...R.map(r => r.pos?.et || 0));
      console.log(`${H(T)} ${tf} sl${sl} tp${tp} slp${slp} | abiertas ${R.filter(r => r.pos).length}, arrancaron ${H(ult)}: ${R.filter(r => r.pos?.et === ult).length} | ` + R.slice(0, 5).map((r, i) => `${i + 1}:${r.st.name} ${r.wr.toFixed(0)}%/${r.trades.length} ${r.pos ? (r.pos.dir > 0 ? 'C' : 'V') + H(r.pos.et) : '-'}`).join(' ; '));
    }
  }
