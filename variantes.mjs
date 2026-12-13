// Prueba variantes de "RSI cruce de 50" con datos reales en 15m, 1h y 4h.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const up = (x, y, i) => x[i] > y && x[i - 1] <= y, dn = (x, y, i) => x[i] < y && x[i - 1] >= y;
const V = {
  base: (I, i) => up(I.rsi, 50, i) ? 1 : dn(I.rsi, 50, i) ? -1 : 0,
  ema200: (I, i) => { const s = V.base(I, i); return s === 1 && I.c[i] > I.e200[i] ? 1 : s === -1 && I.c[i] < I.e200[i] ? -1 : 0; },
  umbral55_45: (I, i) => up(I.rsi, 55, i) ? 1 : dn(I.rsi, 45, i) ? -1 : 0,
  dosVelas: (I, i) => I.rsi[i] > 50 && I.rsi[i - 1] > 50 && I.rsi[i - 2] <= 50 ? 1 : I.rsi[i] < 50 && I.rsi[i - 1] < 50 && I.rsi[i - 2] >= 50 ? -1 : 0,
  adx25: (I, i) => I.adx[i] > 25 ? V.base(I, i) : 0,
  macdHist: (I, i) => { const s = V.base(I, i); return s === 1 && I.mh[i] > 0 ? 1 : s === -1 && I.mh[i] < 0 ? -1 : 0; },
  ema200_umbral: (I, i) => { const s = V.umbral55_45(I, i); return s === 1 && I.c[i] > I.e200[i] ? 1 : s === -1 && I.c[i] < I.e200[i] ? -1 : 0; },
  ema200_umbral_adx: (I, i) => I.adx[i] > 20 ? V.ema200_umbral(I, i) : 0,
};
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const out = {};
for (const [tf, ms] of [['15m', 9e5], ['1h', 36e5], ['4h', 144e5]]) {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
  const I = indicators(d); I.t = d.t; I.ms = ms; const split = Math.floor(I.n * .7);
  for (const [k, fn] of Object.entries(V)) for (const tp of [3, 6]) {
    const st = { fn }, cfg = { sl: 1.5, tp, mx: 48, mt: 8, dir: 'both', tf: false };
    const r = run(st, I, cfg, null), o = run(st, I, cfg, null, split, I.n);
    out[`${tf}|${k}|tp${tp}`] = [r.trades.length, r.w, r.f, +r.wr.toFixed(1), +r.pnl.toFixed(1), +r.trades.reduce((a, t) => a + Math.max(-100, t.p * 5), 0).toFixed(0), +o.pnl.toFixed(1), o.trades.length, +r.pf.toFixed(2), new Date(I.t[0]).toISOString().slice(0, 10)];
  }
}
console.log('VARIANTES_JSON ' + JSON.stringify(out));
