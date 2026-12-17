// Compara cada aviso de Telegram: entrando al precio de la señal (cierre de vela) vs. al precio de cuando llegó el mensaje.
// Mismo stop y objetivo del aviso; velas de 1 minuto reales de Binance.
import fs from 'node:fs';
const A = JSON.parse(fs.readFileSync(new URL('./avisos.json', import.meta.url), 'utf8')), FEE = 0.05;
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const desde = Math.min(...A.map(a => a.et)) - 6e4; let m = [], t = desde;
while (t < Date.now()) { const k = await getJ(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=1000&startTime=${t}`); if (!k.length) break; m = m.concat(k.map(x => x.slice(0, 5).map(Number))); t = k.at(-1)[0] + 6e4; }
const now = m.at(-1)[4], out = [];
for (const a of A) {
  const i0 = m.findIndex(k => k[0] >= Math.floor(a.sent / 6e4) * 6e4); const e2 = m[i0][1];
  let res = null, mae = 0;
  const fin = a.xt ? a.xt : a.et + 49 * 36e5;
  // si al llegar el mensaje el precio ya pasó el stop o el objetivo, igual se entra (se cuenta lo que pasa desde ahí)
  for (let i = i0; i < m.length; i++) {
    const [ts, o, h, l, c] = m[i];
    mae = Math.max(mae, a.dir === 1 ? (e2 - l) / e2 * 100 : (h - e2) / e2 * 100);
    if (a.xt && a.why !== 'Take-profit' && a.why !== 'Stop-loss' && ts + 6e4 >= a.xt) { res = [a.why, a.x, ts]; break; }
    const hs = a.dir === 1 ? l <= a.sl : h >= a.sl, ht = a.dir === 1 ? h >= a.tp : l <= a.tp;
    if (hs) { res = ['Stop-loss', a.sl, ts]; break; } if (ht) { res = ['Take-profit', a.tp, ts]; break; }
    if (!a.xt && ts >= fin) { res = ['Tiempo máximo', c, ts]; break; }
  }
  const p2 = res ? a.dir * (res[1] - e2) / e2 * 100 - FEE : null;
  out.push({ ...a, e2, why2: res ? res[0] : 'abierta', x2: res ? res[1] : null, p2, now, mae });
}
console.log('ENVIO_JSON ' + JSON.stringify(out));
// Variante: stop y objetivo fijos en ±FIJO% del precio de entrada (hora del mensaje), sin cierre por señal contraria ni tiempo.
if (process.env.FIJO) {
  const F = parseFloat(process.env.FIJO), SEN = process.env.FIJO.endsWith('s'), o2 = [];
  for (const a of A) {
    const i0 = m.findIndex(k => k[0] >= Math.floor((SEN ? a.et : a.sent) / 6e4) * 6e4), e2 = SEN ? a.e : m[i0][1], tp = e2 * (1 + a.dir * F / 100), sl = e2 * (1 - a.dir * F / 100);
    let r = null;
    for (let i = i0; i < m.length; i++) { const [ts, , h, l] = m[i]; const hs = a.dir === 1 ? l <= sl : h >= sl, ht = a.dir === 1 ? h >= tp : l <= tp; if (hs) { r = ['Stop', ts]; break; } if (ht) { r = ['Objetivo', ts]; break; } }
    o2.push({ n: a.n, et: a.et, sent: a.sent, dir: a.dir, e2, r: r ? r[0] : 'abierta', xt: r ? r[1] : null, now, pnow: a.dir * (now - e2) / e2 * 100 });
  }
  console.log('FIJO_JSON ' + JSON.stringify(o2));
}
