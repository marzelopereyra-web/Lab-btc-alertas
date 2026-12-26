// Resultado real de los avisos de Telegram desde el 17/12 (x5, stop −2%, objetivo +4%, cierre a 48 h), con velas de 1 minuto.
// avisos-enviados.json sale de juntar st.seg y st.co de todas las versiones de estado.json.
import fs from 'node:fs';
const { avisos, coincidencias } = JSON.parse(fs.readFileSync(new URL('./avisos-enviados.json', import.meta.url), 'utf8'));
const LEV = 5, FEE = 0.05, H48 = 48 * 36e5, now = Date.now();
const get = async (iv, ms, desde) => { const ini = []; for (let t = desde; t < now; t += 1000 * ms) ini.push(t);
  const p = await Promise.all(ini.map(async t => { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=1000&startTime=${t}&endTime=${t + 1000 * ms - 1}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }));
  return p.flat().map(k => k.slice(0, 5).map(Number)); };
const d0 = Math.floor(Math.min(...avisos.map(x => x.sent)) / 36e5) * 36e5;
const [m1, h1] = await Promise.all([get('1m', 6e4, d0), get('1h', 36e5, d0)]);
const huecos = m1.filter((k, i) => i && k[0] - m1[i - 1][0] !== 6e4).length;
const pl = (dir, e, px) => (dir * (px - e) / e * 100 - FEE) * LEV;
function res(velas, ms, dir, e, t) { const sl = e * (1 - dir * .02), tp = e * (1 + dir * .04), v = velas.filter(k => k[0] > t);
  for (const k of v) {
    if (k[0] >= t + H48) return ['48h', pl(dir, e, k[1]), k[0]];
    const s = dir === 1 ? k[3] <= sl : k[2] >= sl, o = dir === 1 ? k[2] >= tp : k[3] <= tp;
    if (s) return ['stop', pl(dir, e, sl), k[0]]; if (o) return ['objetivo', pl(dir, e, tp), k[0]]; }
  return ['abierto', pl(dir, e, velas.at(-1)[4]), null]; }
const out = avisos.map(a => { const [q, v, x] = res(m1, 6e4, a.dir, a.e, a.sent), r = res(h1, 36e5, a.dir, a.e, a.sent); return { ...a, q, v: +v.toFixed(2), x, q1h: r[0], v1h: +r[1].toFixed(2) }; });
const co = coincidencias.map(c => { const k = m1.findLast(k => k[0] <= c.t), [q, v, x] = res(m1, 6e4, c.dir, k[4], c.t); return { ...c, e: k[4], q, v: +v.toFixed(2), x }; });
console.log('RESULT ' + JSON.stringify({ now, precio: m1.at(-1)[4], velas: m1.length, huecos, out, co }));
