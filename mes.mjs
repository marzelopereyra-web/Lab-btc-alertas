// Diciembre: señales de las 100 estrategias (velas 1 h), entrando 12 min después del cierre de la vela,
// x5 fijo con US$100, stop −US$10 (2% del precio) y objetivo +US$10/15/20 (2/3/4%). Sin cierre por señal contraria.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run, LEVS } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run,LEVS};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const DESDE = Date.UTC(2026, 11, 1, 3), MS = 36e5, LAG = 12 * 6e4, LEV = 5, FEE = 0.05;
const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=1000${e ? '&endTime=' + e : ''}`;
const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + MS <= Date.now());
const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
const I = indicators(d); I.t = d.t; I.ms = MS;
let m = [], t = DESDE;
while (t < Date.now()) { const k = await getJ(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=1000&startTime=${t}`); if (!k.length) break; m = m.concat(k.map(q => q.slice(0, 5).map(Number))); t = k.at(-1)[0] + 6e4; }
const mi = ts => { let lo = 0, hi = m.length - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (m[md][0] < ts) lo = md + 1; else hi = md; } return lo; };
const now = m.at(-1)[4], V = { '10/10': [2, 2], '10/15': [2, 3], '10/20': [2, 4] }, out = { desde: DESDE, ahora: m.at(-1)[0], precio: now, v: {} };
for (const [vn, [SL, TP]] of Object.entries(V)) {
  const res = [];
  for (const s of S) {
    let busy = 0, w = 0, f = 0, o = 0, pnl = 0, abierta = 0;
    for (let i = 1; i < I.n; i++) {
      const close = I.t[i] + MS; if (close < DESDE) continue;
      let sig = 0; try { sig = s.fn(I, i) || 0 } catch (e) { sig = 0 }
      if (!sig || close + LAG < busy) continue;
      const j0 = mi(close + LAG); if (j0 >= m.length || m[j0][0] < close + LAG) continue;
      const e = m[j0][1], tp = e * (1 + sig * TP / 100), sl = e * (1 - sig * SL / 100); let r = null;
      for (let j = j0; j < m.length; j++) { const [ts, , h, l] = m[j]; if (sig === 1 ? l <= sl : h >= sl) { r = [-SL, ts]; break; } if (sig === 1 ? h >= tp : l <= tp) { r = [TP, ts]; break; } }
      if (r) { const p = (r[0] - FEE) * LEV; pnl += p; r[0] > 0 ? w++ : f++; busy = r[1] + 6e4; }
      else { o++; abierta += (sig * (now - e) / e * 100 - FEE) * LEV; busy = Infinity; }
    }
    res.push([s.name, w, f, o, +pnl.toFixed(2), +abierta.toFixed(2)]);
  }
  out.v[vn] = res;
}
// Regla anterior del robot: stop 4 ATR, objetivo 1 ATR, máx 48 velas, apalancamiento sugerido
{ const res = [];
  for (const s of S) {
    const rr = run(s, I, { sl: 4, tp: 1, mx: 48, mt: 8, dir: 'both', tf: false }, null), bad = rr.pnl <= 0 || rr.pf < 1.2 || rr.trades.length < 8;
    let busy = 0, w = 0, f = 0, o = 0, pnl = 0, abierta = 0;
    for (let i = 1; i < I.n; i++) {
      const close = I.t[i] + MS; if (close < DESDE) continue;
      let sig = 0; try { sig = s.fn(I, i) || 0 } catch (e) { sig = 0 }
      if (!sig || close + LAG < busy || isNaN(I.atr[i])) continue;
      const j0 = mi(close + LAG); if (j0 >= m.length || m[j0][0] < close + LAG) continue;
      const e = m[j0][1], A_ = I.atr[i], tp = e + sig * A_, sl = e - sig * 4 * A_, fin = close + 48 * MS;
      const lev = bad ? 5 : (LEVS.filter(L => 1 / L >= 2 * 4 * A_ / e).pop() || 5); let r = null;
      for (let j = j0; j < m.length; j++) { const [ts, , h, l, c] = m[j]; if (sig === 1 ? l <= sl : h >= sl) { r = [sl, ts]; break; } if (sig === 1 ? h >= tp : l <= tp) { r = [tp, ts]; break; } if (ts >= fin) { r = [c, ts]; break; } }
      if (r) { const p = Math.max(-100, (sig * (r[0] - e) / e * 100 - FEE) * lev); pnl += p; p > 0 ? w++ : f++; busy = r[1] + 6e4; }
      else { o++; abierta += Math.max(-100, (sig * (now - e) / e * 100 - FEE) * lev); busy = Infinity; }
    }
    res.push([s.name, w, f, o, +pnl.toFixed(2), +abierta.toFixed(2)]);
  }
  out.v.robot = res; }
console.log('MES_JSON ' + JSON.stringify(out));
