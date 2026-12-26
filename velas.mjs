// Baja velas de Binance y las deja en el log comprimidas (gzip + base64) para analizarlas fuera de GitHub.
import zlib from 'node:zlib';
const now = Date.now();
async function baja(iv, ms, desde) {
  const ini = [], out = []; for (let t = desde; t < now; t += 1000 * ms) ini.push(t);
  for (let i = 0; i < ini.length; i += 10) out.push(...await Promise.all(ini.slice(i, i + 10).map(async t => { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=1000&startTime=${t}&endTime=${t + 1000 * ms - 1}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })));
  return out.flat().map(k => k.slice(0, 6).map(Number));
}
const [m15, m1] = await Promise.all([baja('15m', 9e5, Date.UTC(2025, 8, 1)), baja('1m', 6e4, Date.UTC(2026, 11, 17))]);
const b = zlib.gzipSync(JSON.stringify({ now, m15, m1 }), { level: 9 }).toString('base64');
for (let i = 0; i < b.length; i += 8000) console.log('VELAS ' + b.slice(i, i + 8000));
