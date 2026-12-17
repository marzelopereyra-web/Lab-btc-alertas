// Resultados de diciembre 2026 (desde el 1/12 00:00 hora Argentina) de todas las estrategias del tablero,
// con los mismos ajustes que el robot de Telegram (1 h, stop 4 ATR, objetivo 1 ATR, máx 48 velas). Datos reales de Binance.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const DESDE = process.env.DESDE === 'hoy' ? (() => { const a = new Date(Date.now() - 3 * 36e5); return Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate(), 3); })() : Date.UTC(2026, 11, 1, 3), out = { desde: DESDE, ahora: Date.now(), n: S.length, cfg: {}, st: [] };
const tf = process.env.T && process.env.T !== '1h' ? process.env.T : '1h', MS = { '15m': 9e5, '1h': 36e5, '4h': 144e5 }[tf];
const cfg = { sl: 4, tp: 1, mx: 48, mt: 8, dir: 'both', tf: false }; out.cfg = { tf, ...cfg };
const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`;
const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), all = y.concat(x).map(k => k.slice(0, 6).map(Number));
const rows = all.filter(k => k[0] + MS <= Date.now()), lv = all.find(k => k[0] + MS > Date.now());
const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
const I = indicators(d); I.t = d.t; I.ms = MS; out.precio = d.c.at(-1);
for (const s of S) {
  const r = run(s, I, cfg, lv ? { h: lv[2], l: lv[3], c: lv[4] } : null);
  const tr = r.trades.filter(t => t.et >= DESDE).map(t => [t.et, t.dir, +t.e.toFixed(1), +t.sl.toFixed(1), +t.tp.toFixed(1), t.xt, +t.x.toFixed(1), t.why, +t.p.toFixed(3)]);
  const p = r.pos && r.pos.et >= DESDE ? [r.pos.et, r.pos.dir, +r.pos.e.toFixed(1), +r.pos.sl.toFixed(1), +r.pos.tp.toFixed(1)] : null;
  out.st.push({ nm: s.name, au: s.au || '', lib: !!s.lib, hist: [r.trades.length, +r.wr.toFixed(1)], tr, p });
}
console.log('DICIEMBRE_JSON ' + JSON.stringify(out));
