// Busca combinaciones (estrategia, temporalidad, stop/objetivo, filtro) con acierto alto y ganancia, validadas en el último 30%.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const res = [];
for (const [tf, ms] of [['15m', 9e5], ['1h', 36e5], ['4h', 144e5]]) {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
  const I = indicators(d); I.t = d.t; I.ms = ms; const split = Math.floor(I.n * .7);
  for (const s of S) for (const [sl, tp] of [[1.5, 3], [2, 2], [2, 1], [3, 1.5], [3, 1], [4, 1]]) for (const trf of [false, true]) {
    const cfg = { sl, tp, mx: 48, mt: 8, dir: 'both', tf: trf }, A = run(s, I, cfg, null, 60, split), B = run(s, I, cfg, null, split, I.n);
    res.push({ tf, s: s.name, sl, tp, trf, aN: A.trades.length, aW: +A.wr.toFixed(0), aP: +A.pnl.toFixed(1), bN: B.trades.length, bW: +B.wr.toFixed(0), bF: B.f, bP: +B.pnl.toFixed(1) });
  }
}
const ok = res.filter(r => r.aN >= 15 && r.bN >= 8 && r.aW >= 55 && r.bW >= 55 && r.aP > 0 && r.bP > 0).sort((p, q) => q.bW - p.bW || q.bP - p.bP);
console.log('BUSQUEDA_JSON ' + JSON.stringify({ total: res.length, ok: ok.slice(0, 25), mejoresAcierto: res.filter(r => r.aN >= 15 && r.bN >= 8).sort((p, q) => (q.aW + q.bW) - (p.aW + p.bW)).slice(0, 10) }));
