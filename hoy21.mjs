// Diagnóstico 21/12: qué estrategias decían VENTA a media mañana y qué hizo el precio después.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
for (const s of S) if (s.lib) s.name = '🅻 ' + s.name;
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); };
const kl = async (iv, n2 = true, extra = '') => { const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=1000${extra}${e ? '&endTime=' + e : ''}`;
  const x = (await getJ(u())).map(k => k.slice(0, 6).map(Number)); if (!n2) return x; const y = (await getJ(u(x[0][0] - 1))).map(k => k.slice(0, 6).map(Number)); return y.concat(x); };
const MS = { '15m': 9e5, '1h': 36e5 };
const D0 = Date.parse('2026-12-21T09:00:00Z');
const out = {};
// precio minuto a minuto desde las 6 h AR
const m1 = (await kl('1m', true)).filter(k => k[0] >= D0);
out.precio = m1.filter((k, i) => i % 5 === 0 || k[0] >= Date.parse('2026-12-21T14:00:00Z')).map(k => [new Date(k[0]).toISOString().slice(11, 16), k[1], k[2], k[3], k[4]]);
const datos = {}; for (const tf of ['15m', '1h']) datos[tf] = await kl(tf);
const mk = (rows, ms) => { const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); } const I = indicators(d); I.t = d.t; I.ms = ms; return I; };
const CFGS = { '1h_sl4_tp1': ['1h', { sl: 4, tp: 1 }], '1h_sl1.5_tp3': ['1h', { sl: 1.5, tp: 3 }], '15m_sl4_tp1': ['15m', { sl: 4, tp: 1 }], '15m_sl1.5_tp3': ['15m', { sl: 1.5, tp: 3 }] };
out.fotos = {};
for (const [lab, [tf, x]] of Object.entries(CFGS)) {
  const cfg = { mx: 48, mt: 8, dir: 'both', tf: false, ...x }, ms = MS[tf], foto = [];
  for (let T = Date.parse('2026-12-21T12:00:00Z'); T <= Math.min(Date.now(), Date.parse('2026-12-21T16:30:00Z')); T += 15 * 6e4) {
    const rows = datos[tf].filter(k => k[0] + ms <= T); if (rows.length < 500) continue; const I = mk(rows, ms);
    const res = S.map(s => run(s, I, cfg, null));
    [...res].sort((p, q) => { const qa = p.trades.length >= 8, qb = q.trades.length >= 8; if (qa !== qb) return qb - qa; return q.wr - p.wr || q.pnl - p.pnl; }).forEach((r, i) => r.rk = i + 1);
    const ven = res.filter(r => r.pos?.dir === -1).sort((p, q) => p.rk - q.rk), com = res.filter(r => r.pos?.dir === 1).sort((p, q) => p.rk - q.rk);
    foto.push({ T: new Date(T).toISOString().slice(11, 16), ventas: ven.length, compras: com.length, precio: rows.at(-1)[4],
      v: ven.map(r => [r.rk, r.st.name, +r.wr.toFixed(0), new Date(r.pos.et).toISOString().slice(5, 16), +r.pos.e.toFixed(0)]), c: com.map(r => [r.rk, r.st.name, +r.wr.toFixed(0)]) });
  }
  out.fotos[lab] = foto;
}
// Historia: momentos con muchas ventas abiertas a la vez (15m, sl1.5 tp3 y sl4 tp1), resultado x5 −2%/+4% 48h entrando al cierre de esa vela
const I15 = mk(datos['15m'].filter(k => k[0] + 9e5 <= Date.now()), 9e5), n = I15.n;
const sim = (i, dir) => { const e = I15.c[i], sl = e * (1 - dir * 0.02), tp = e * (1 + dir * 0.04); for (let j = i + 1; j < Math.min(n, i + 1 + 192); j++) { if (dir === 1 ? I15.l[j] <= sl : I15.h[j] >= sl) return -10; if (dir === 1 ? I15.h[j] >= tp : I15.l[j] <= tp) return 20; } return i + 192 < n ? Math.max(-100, (dir * (I15.c[Math.min(n - 1, i + 192)] - e) / e * 100 - 0.05) * 5) : null; };
out.historia = {};
for (const [lab, x] of [['sl1.5_tp3', { sl: 1.5, tp: 3 }], ['sl4_tp1', { sl: 4, tp: 1 }]]) {
  const res = S.map(s => run(s, I15, { mx: 48, mt: 8, dir: 'both', tf: false, ...x }, null)), cnt = Array.from({ length: n }, () => [0, 0]);
  for (const r of res) { for (const t of [...r.trades, ...(r.pos ? [{ ...r.pos, xt: Infinity }] : [])]) for (let i = t.i; i < n && I15.t[i] + 9e5 < t.xt; i++) cnt[i][t.dir === 1 ? 0 : 1]++; }
  const tab = {};
  for (const umbral of [10, 15, 18, 21]) for (const dir of [-1, 1]) {
    const k = dir === -1 ? 1 : 0, ev = [];
    for (let i = 300; i < n; i++) if (cnt[i][k] >= umbral && cnt[i - 1][k] < umbral) { const v = sim(i, dir); if (v === null) continue;
      const caida8h = (I15.c[i] - I15.c[i - 32]) / I15.c[i - 32] * 100, aFavorEMA = dir === -1 ? I15.c[i] < I15.e200[i] : I15.c[i] > I15.e200[i];
      ev.push({ v, caida8h, aFavorEMA }); }
    const s = arr => ({ n: arr.length, gan: arr.filter(e => e.v > 0).length, total: arr.reduce((p, e) => p + e.v, 0) });
    tab[(dir === -1 ? 'venta' : 'compra') + '_' + umbral] = { todas: s(ev), conEMA200: s(ev.filter(e => e.aFavorEMA)), contraEMA200: s(ev.filter(e => !e.aFavorEMA)),
      movidaHecha: s(ev.filter(e => dir * e.caida8h >= 2)), sinMovidaHecha: s(ev.filter(e => dir * e.caida8h < 2)) };
  }
  out.historia[lab] = { desde: new Date(I15.t[0]).toISOString().slice(0, 10), tab, ahora: cnt.slice(-30).map((c, j) => [new Date(I15.t[n - 30 + j]).toISOString().slice(11, 16), c[0], c[1]]) };
}
out.e200_15m = I15.e200[n - 1]; out.e200_1h = (() => { const I = mk(datos['1h'].filter(k => k[0] + 36e5 <= Date.now()), 36e5); return [I.e200[I.n - 1], I.c[I.n - 1]]; })();
console.log('HOY21_JSON ' + JSON.stringify(out));
