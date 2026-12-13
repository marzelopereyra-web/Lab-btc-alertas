// ¿Mejora el acierto cuando varias estrategias coinciden? Datos reales, 15m y 1h.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const cfg = { sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf: false }, out = {};
for (const [tf, ms] of [['15m', 9e5], ['1h', 36e5]]) {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
  const I = indicators(d); I.t = d.t; I.ms = ms; const n = I.n, split = Math.floor(n * .7), idx = new Map(I.t.map((t, i) => [t + ms, i]));
  // posición de cada estrategia en cada vela
  const pos = S.map(s => { const p = new Int8Array(n); for (const t of run(s, I, cfg, null).trades) { const e = idx.get(t.xt) ?? n - 1; for (let j = t.i; j < e; j++) p[j] = t.dir; } return p; });
  const sel = { todas: S.map((_, k) => k), mejores10: S.map((s, k) => [k, run(s, I, cfg, null, 60, split).pnl]).sort((p, q) => q[1] - p[1]).slice(0, 10).map(p => p[0]) };
  for (const [setName, ks] of Object.entries(sel)) {
    const L = new Array(n).fill(0), Sh = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (const k of ks) { if (pos[k][i] === 1) L[i]++; else if (pos[k][i] === -1) Sh[i]++; }
    const N = L.map((x, i) => x - Sh[i]);
    for (const k of setName === 'todas' ? [1, 3, 5, 10, 15, 20] : [1, 2, 3, 5, 7]) {
      const fn = (I, i) => N[i] >= k && N[i - 1] < k ? 1 : N[i] <= -k && N[i - 1] > -k ? -1 : 0;
      const full = run({ fn }, I, cfg, null), oos = run({ fn }, I, cfg, null, split, n);
      const f = r => [r.trades.length, r.w, r.f, +r.wr.toFixed(1), +r.pnl.toFixed(1)];
      out[`${tf}|${setName}|${k}`] = { todo: f(full), ult30: f(oos) };
    }
  }
}
console.log('CONSENSO_JSON ' + JSON.stringify(out));
