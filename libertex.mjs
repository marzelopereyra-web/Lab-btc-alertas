// Prueba de 20 estrategias nuevas con costos de Libertex (diferencial ~0,04%, multiplicador hasta x300)
// contra las 52 actuales. Lo corre la tarea "Consulta de estrategia" con estrategia = libertex.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const FEE = process.env.FEE || '.05';
const code = html.slice(a, b).replace('FEE=.1', 'FEE=' + FEE).replace('150,200]', '150,200,300]');
const E = new Function(code + '\nreturn {S,indicators,run,ema,sma,rma,hi,lo,shift,up,dn,cr,turn,rsiF,std};')();
const { S, indicators, run, ema, sma, rma, hi, lo, shift, up, dn, cr, rsiF } = E;
const T = 'Tendencia', M = 'Momentum', R = 'Reversión', B = 'Ruptura', C = 'Velas', X = 'Combinada';

function ext(I) {
  const { o, h, l, c, t, n } = I;
  I.e10 = ema(c, 10); I.e30 = ema(c, 30); I.e100 = ema(c, 100);
  // día UTC: máximo/mínimo del día anterior, rango asiático (00-08 UTC), VWAP diario
  I.pdh = new Array(n).fill(NaN); I.pdl = new Array(n).fill(NaN); I.asH = new Array(n).fill(NaN); I.asL = new Array(n).fill(NaN); I.vwd = new Array(n).fill(NaN); I.hr = new Array(n).fill(0);
  let day = -1, dh = -Infinity, dl = Infinity, ph = NaN, pl = NaN, ah = -Infinity, al = Infinity, pv = 0, vv = 0;
  for (let i = 0; i < n; i++) {
    const d = new Date(t[i]), dd = Math.floor(t[i] / 864e5), hr = d.getUTCHours(); I.hr[i] = hr;
    if (dd !== day) { if (day >= 0) { ph = dh; pl = dl; } day = dd; dh = -Infinity; dl = Infinity; ah = -Infinity; al = Infinity; pv = 0; vv = 0; }
    I.pdh[i] = ph; I.pdl[i] = pl;
    if (hr < 8) { ah = Math.max(ah, h[i]); al = Math.min(al, l[i]); } else if (isFinite(ah)) { I.asH[i] = ah; I.asL[i] = al; }
    dh = Math.max(dh, h[i]); dl = Math.min(dl, l[i]);
    const tp = (h[i] + l[i] + c[i]) / 3; pv += tp * I.v[i]; vv += I.v[i]; I.vwd[i] = vv ? pv / vv : NaN;
  }
  I.atr100 = sma(I.atr, 100); I.dh10 = shift(hi(h, 10), 1); I.dl10 = shift(lo(l, 10), 1); I.dh50 = shift(hi(h, 50), 1); I.dl50 = shift(lo(l, 50), 1);
  I.rsiS = ema(I.rsi, 9);
  // Alligator (SMMA de la mediana 13/8/5 desplazadas)
  const md = h.map((x, i) => (x + l[i]) / 2); I.jaw = shift(rma(md, 13), 8); I.teeth = shift(rma(md, 8), 5); I.lips = shift(rma(md, 5), 3);
  // Coppock (ROC 14 + ROC 11, WMA 10 aprox con EMA 10)
  const roc = p => c.map((x, i) => i >= p ? 100 * (x - c[i - p]) / c[i - p] : NaN); const r14 = roc(14), r11 = roc(11); I.copp = ema(r14.map((x, i) => x + r11[i]), 10);
  // Chandelier exit (22, 3 ATR)
  { const H = hi(h, 22), L = lo(l, 22); I.chDir = new Array(n).fill(0); let d = 0; for (let i = 0; i < n; i++) { if (isNaN(I.atr[i]) || isNaN(H[i])) continue; const ls = H[i] - 3 * I.atr[i], ss = L[i] + 3 * I.atr[i]; if (c[i] > ss && d <= 0) d = 1; else if (c[i] < ls && d >= 0) d = -1; I.chDir[i] = d; } }
  I.ibs = c.map((x, i) => h[i] > l[i] ? (x - l[i]) / (h[i] - l[i]) : .5);
  I.sbb = I.s20; // media de Bollinger
  // Fibonacci: último tramo de 50 velas
  I.fibB = new Array(n).fill(NaN); I.fibS = new Array(n).fill(NaN);
  for (let i = 60; i < n; i++) { let jh = i - 50, jl = i - 50; for (let j = i - 50; j < i; j++) { if (h[j] > h[jh]) jh = j; if (l[j] < l[jl]) jl = j; } const rg = h[jh] - l[jl]; if (rg < 3 * I.atr[i]) continue; if (jl < jh) I.fibB[i] = h[jh] - .618 * rg; else I.fibS[i] = l[jl] + .618 * rg; }
}

const NEW = [
  ['Ruptura del rango asiático', B, 'Marca el máximo y mínimo de 0 a 8 h UTC (sesión asiática) y opera la primera ruptura del resto del día.', (I, i) => { if (I.hr[i] < 8 || isNaN(I.asH[i])) return 0; if (I.c[i] > I.asH[i] && I.c[i - 1] <= I.asH[i]) return 1; if (I.c[i] < I.asL[i] && I.c[i - 1] >= I.asL[i]) return -1; return 0; }],
  ['Ruptura del máximo/mínimo de ayer', B, 'El precio supera el máximo del día anterior (compra) o pierde el mínimo (venta).', (I, i) => up(I.c, I.pdh, i) ? 1 : dn(I.c, I.pdl, i) ? -1 : 0],
  ['Retroceso de Fibonacci 61,8%', R, 'Tras un tramo fuerte de 50 velas, entra cuando el precio corrige hasta el 61,8% y rebota a favor del tramo.', (I, i) => { const { c, o, l, h } = I; return !isNaN(I.fibB[i]) && l[i] <= I.fibB[i] && c[i] > I.fibB[i] && c[i] > o[i] ? 1 : !isNaN(I.fibS[i]) && h[i] >= I.fibS[i] && c[i] < I.fibS[i] && c[i] < o[i] ? -1 : 0; }],
  ['Compresión de volatilidad + ruptura', B, 'Cuando el ATR está muy bajo (menos del 75% de su media de 100) se opera la ruptura de las últimas 10 velas.', (I, i) => I.atr[i - 1] < .75 * I.atr100[i - 1] ? (I.c[i] > I.dh10[i] ? 1 : I.c[i] < I.dl10[i] ? -1 : 0) : 0],
  ['Retroceso de RSI en tendencia', X, 'Con el precio sobre la EMA 200, compra cuando el RSI baja de 40 y vuelve a subir (al revés con 60 para vender).', (I, i) => I.c[i] > I.e200[i] && up(I.rsi, 40, i) ? 1 : I.c[i] < I.e200[i] && dn(I.rsi, 60, i) ? -1 : 0],
  ['MACD + EMA 200', X, 'Cruce del MACD con su señal sólo a favor de la tendencia mayor y del lado correcto del cero.', (I, i) => up(I.macd, I.msig, i) && I.macd[i] < 0 && I.c[i] > I.e200[i] ? 1 : dn(I.macd, I.msig, i) && I.macd[i] > 0 && I.c[i] < I.e200[i] ? -1 : 0],
  ['Estocástico + EMA 50', X, 'Cruce del estocástico en zona extrema sólo a favor de la EMA 50 que sube o baja.', (I, i) => { const t = I.e50[i] > I.e50[i - 5]; return t && up(I.sk, I.sd, i) && I.sk[i] < 25 ? 1 : !t && dn(I.sk, I.sd, i) && I.sk[i] > 75 ? -1 : 0; }],
  ['Retroceso a la media de Bollinger', T, 'En tendencia (SMA 20 sobre SMA 50), entra cuando el precio toca la media de Bollinger y cierra a favor.', (I, i) => { const { c, o, h, l } = I; return I.s20[i] > I.s50[i] && l[i] <= I.s20[i] && c[i] > I.s20[i] && c[i] > o[i] && c[i - 1] > I.s20[i - 1] ? 1 : I.s20[i] < I.s50[i] && h[i] >= I.s20[i] && c[i] < I.s20[i] && c[i] < o[i] && c[i - 1] < I.s20[i - 1] ? -1 : 0; }],
  ['Retroceso a Keltner con ADX', X, 'Con ADX mayor a 25, compra cuando el precio vuelve a la EMA 20 en tendencia alcista (y al revés).', (I, i) => { if (I.adx[i] < 25) return 0; const { c, l, h } = I; return I.pdi[i] > I.mdi[i] && l[i] <= I.e20[i] && c[i] > I.e20[i] ? 1 : I.mdi[i] > I.pdi[i] && h[i] >= I.e20[i] && c[i] < I.e20[i] ? -1 : 0; }],
  ['Ichimoku completo', X, 'Cruce Tenkan/Kijun sólo con el precio del lado correcto de la nube.', (I, i) => { const s = cr(I.tk, I.kj, i); return s === 1 && I.c[i] > I.cTop[i] ? 1 : s === -1 && I.c[i] < I.cBot[i] ? -1 : 0; }],
  ['Alligator de Bill Williams', T, 'Las tres medias (labios, dientes, mandíbula) se ordenan en un sentido: el "cocodrilo" se despierta.', (I, i) => { const a = j => I.lips[j] > I.teeth[j] && I.teeth[j] > I.jaw[j], b = j => I.lips[j] < I.teeth[j] && I.teeth[j] < I.jaw[j]; return a(i) && !a(i - 1) ? 1 : b(i) && !b(i - 1) ? -1 : 0; }],
  ['Curva de Coppock', M, 'El oscilador de Coppock cruza la línea cero.', (I, i) => cr(I.copp, 0, i)],
  ['Chandelier Exit', T, 'Cambio de dirección del Chandelier (máximo de 22 velas menos 3 ATR).', (I, i) => I.chDir[i] !== I.chDir[i - 1] && I.chDir[i - 1] ? I.chDir[i] : 0],
  ['Ruptura de 50 velas con ADX', B, 'Rompe el máximo o mínimo de 50 velas con el ADX subiendo y mayor a 20.', (I, i) => I.adx[i] > 20 && I.adx[i] > I.adx[i - 1] ? (up(I.c, I.dh50, i) ? 1 : dn(I.c, I.dl50, i) ? -1 : 0) : 0],
  ['VWAP diario en tendencia', X, 'Con el precio sobre la EMA 200, compra cuando recupera el VWAP del día (al revés para vender).', (I, i) => I.hr[i] >= 2 ? (up(I.c, I.vwd, i) && I.c[i] > I.e200[i] ? 1 : dn(I.c, I.vwd, i) && I.c[i] < I.e200[i] ? -1 : 0) : 0],
  ['RSI sobre su media', M, 'El RSI cruza su propia media de 9 del lado de 50 que acompaña.', (I, i) => up(I.rsi, I.rsiS, i) && I.rsi[i] > 50 ? 1 : dn(I.rsi, I.rsiS, i) && I.rsi[i] < 50 ? -1 : 0],
  ['Inside bar a favor de tendencia', B, 'Ruptura de una vela interna sólo en la dirección de la EMA 50.', (I, i) => { const { h, l, c } = I; if (!(h[i - 1] < h[i - 2] && l[i - 1] > l[i - 2])) return 0; return c[i] > h[i - 2] && c[i] > I.e50[i] ? 1 : c[i] < l[i - 2] && c[i] < I.e50[i] ? -1 : 0; }],
  ['IBS con SMA 200', R, 'Cierre cerca del mínimo de la vela (IBS < 0,15) en tendencia alcista o cerca del máximo (> 0,85) en bajista.', (I, i) => I.c[i] > I.s200[i] && I.ibs[i] < .15 ? 1 : I.c[i] < I.s200[i] && I.ibs[i] > .85 ? -1 : 0],
  ['Tres velas en contra en tendencia', R, 'Tres cierres seguidos en contra de la tendencia de la EMA 100: apuesta a que retoma.', (I, i) => { const { c } = I; return c[i] > I.e100[i] && c[i] < c[i - 1] && c[i - 1] < c[i - 2] && c[i - 2] < c[i - 3] ? 1 : c[i] < I.e100[i] && c[i] > c[i - 1] && c[i - 1] > c[i - 2] && c[i - 2] > c[i - 3] ? -1 : 0; }],
  ['Rebote en la SMA 200', R, 'El precio toca la media de 200 desde arriba y cierra por encima (compra), o al revés.', (I, i) => { const { c, o, h, l } = I; return c[i - 5] > I.s200[i - 5] && l[i] <= I.s200[i] && c[i] > I.s200[i] && c[i] > o[i] ? 1 : c[i - 5] < I.s200[i - 5] && h[i] >= I.s200[i] && c[i] < I.s200[i] && c[i] < o[i] ? -1 : 0; }],
].map(([name, cat, desc, fn], k) => ({ id: 100 + k, name, cat, desc, fn, nueva: true }));

const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const CFGS = { normal: { sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf: false }, alto: { sl: 4, tp: 1, mx: 48, mt: 15, dir: 'both', tf: false } };
const out = {};
for (const [tf, ms] of [['15m', 9e5], ['1h', 36e5], ['4h', 144e5]]) {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), rows = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + ms <= Date.now());
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
  const I = indicators(d); I.t = d.t; I.ms = ms; ext(I); const split = Math.floor(I.n * .7);
  for (const s of [...S, ...NEW]) for (const [k, cfg] of Object.entries(CFGS)) {
    const r = run(s, I, cfg, null), o = run(s, I, cfg, null, split, I.n);
    ((out[s.name] ||= { nueva: !!s.nueva })[tf + '_' + k] = [r.trades.length, +r.wr.toFixed(1), +r.pnl.toFixed(1), +o.pnl.toFixed(1)]);
  }
}
console.log('LIBERTEX_JSON ' + JSON.stringify(out));
