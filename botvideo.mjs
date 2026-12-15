// Prueba las reglas del video "El Mito del Bot Millonario" con datos reales de Binance.
// Entrada: pico de volumen (volumen de la hora >= K x promedio de las 24 h previas) con vela verde.
// Salida del video: stop -8%; al subir +15% se activa un "trailing" que vende si cae 10% desde el máximo.
// Costos: 0,1% comisión por lado + 0,1% de deslizamiento por lado. US$100 por operación, una a la vez por moneda.
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); };
async function velas(sym, tf, lotes) {
  let out = [], end = '';
  for (let i = 0; i < lotes; i++) {
    const x = await getJ(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${tf}&limit=1000${end}`);
    if (!x.length) break; out = x.concat(out); end = '&endTime=' + (x[0][0] - 1);
  }
  return out.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[7] }));
}
const COSTO = 0.004; // ida y vuelta: comisiones + deslizamiento
function simular(d, from, to, p) {
  const tr = [];
  for (let i = Math.max(from, 25); i < to - 1; i++) {
    let avg = 0; for (let j = i - 24; j < i; j++) avg += d[j].v; avg /= 24;
    if (!(d[i].v >= p.k * avg && d[i].c > d[i].o)) continue;
    const e = d[i + 1].o, sl = e * (1 - p.sl), act = e * (1 + p.act); let max = e, on = false, sal = null, j = i + 1;
    for (; j < to && j <= i + p.maxH; j++) {
      const b = d[j];
      if (b.l <= sl && !on) { sal = sl; break; }
      if (on && b.l <= max * (1 - p.tr)) { sal = max * (1 - p.tr); break; }
      if (b.h > max) max = b.h; if (max >= act) on = true;
      if (on && b.l <= max * (1 - p.tr)) { sal = Math.max(max * (1 - p.tr), sl); break; }
    }
    if (sal === null) sal = d[Math.min(j, to - 1)].c; // cierre por tiempo
    const r = sal / e - 1 - COSTO; tr.push({ r, h: j - i });
    i = j; // una operación a la vez
  }
  const n = tr.length, w = tr.filter(x => x.r > 0).length, pnl = tr.reduce((s, x) => s + 100 * x.r, 0);
  return { n, wr: n ? +(100 * w / n).toFixed(1) : 0, pnl: +pnl.toFixed(1), porOp: n ? +(pnl / n).toFixed(2) : 0, horas: n ? +(tr.reduce((s, x) => s + x.h, 0) / n).toFixed(0) : 0 };
}
const video = { k: 3, sl: 0.08, act: 0.15, tr: 0.10, maxH: 24 * 14 };
const monedas = ['BTCUSDT', 'SOLUSDT', 'DOGEUSDT', 'PEPEUSDT', 'WIFUSDT', 'BONKUSDT', 'FLOKIUSDT', 'SHIBUSDT'];
const out = { video: {}, optim: {} };
const grid = []; for (const k of [2, 3, 5]) for (const sl of [0.03, 0.05, 0.08, 0.12]) for (const act of [0.03, 0.06, 0.1, 0.15]) for (const tr of [0.02, 0.05, 0.1]) grid.push({ k, sl, act, tr, maxH: 24 * 7 });
for (const m of monedas) {
  let d; try { d = await velas(m, '1h', 9); } catch (e) { out.video[m] = 'error ' + e.message; continue; }
  const n = d.length, split = Math.floor(n * 0.7);
  out.video[m] = { velas: n, desde: new Date(d[0].t).toISOString().slice(0, 10), todo: simular(d, 0, n, video), cambioPrecio: +(100 * (d[n - 1].c / d[25].c - 1)).toFixed(0) };
  // "Optimizar": elegir la mejor combinación en el 70% y comprobarla en el 30% final
  let best = null; for (const p of grid) { const a = simular(d, 0, split, p); if (a.n >= 15 && (!best || a.pnl > best.a.pnl)) best = { p, a }; }
  let bestW = null; for (const p of grid) { const a = simular(d, 0, split, p); if (a.n >= 15 && a.pnl > 0 && (!bestW || a.wr > bestW.a.wr)) bestW = { p, a }; }
  out.optim[m] = {
    mejorGanancia: best && { p: best.p, entreno: best.a, prueba: simular(d, split, n, best.p) },
    mejorAcierto: bestW && { p: bestW.p, entreno: bestW.a, prueba: simular(d, split, n, bestW.p) },
  };
}
console.log('BOTVIDEO_JSON ' + JSON.stringify(out));
