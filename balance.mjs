// Balance de los avisos de Telegram: rehace hora por hora lo que avisó el robot desde DESDE y mira cómo terminó cada aviso.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const load = async tf => { const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000${e ? '&endTime=' + e : ''}`; const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)); return y.concat(x).map(k => k.slice(0, 6).map(Number)); };
const ds = (rows, ms) => { const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); } const I = indicators(d); I.t = d.t; I.ms = ms; return I; };
async function balance(tf, ms, cfg, pick, desde) {
  const rows = await load(tf), now = Date.now(), closed = rows.filter(k => k[0] + ms <= now), full = ds(closed, ms);
  const fin = S.map(s => run(s, full, cfg, null)), avisos = []; let prev = null;
  for (let T = Math.ceil(desde / ms) * ms; T <= now; T += ms) {
    const I = ds(closed.filter(k => k[0] + ms <= T), ms), res = S.map(s => run(s, I, cfg, null)), sel = pick(res), cur = {};
    for (const [r, top] of sel) { const key = r.pos ? r.pos.et : 0; cur[r.st.name] = key; if (top && prev && r.pos && prev[r.st.name] !== key) avisos.push({ n: r.st.name, et: r.pos.et, dir: r.pos.dir, lev: r.lev }); }
    prev = { ...prev, ...cur };
  }
  const out = avisos.map(v => { const t = fin.find(r => r.st.name === v.n).trades.find(x => x.et === v.et); return { ...v, cerrada: !!t, p: t ? t.p : null, why: t ? t.why : 'abierta' }; });
  const c = out.filter(x => x.cerrada), w = c.filter(x => x.p > 0);
  return { avisos: out.length, cerradas: c.length, abiertas: out.length - c.length, aciertos: w.length, fallos: c.length - w.length, x1: +c.reduce((s, x) => s + x.p, 0).toFixed(2), xlev: +c.reduce((s, x) => s + Math.max(-100, x.p * x.lev), 0).toFixed(2), detalle: out.map(x => `${x.n} ${x.dir === 1 ? 'C' : 'V'} x${x.lev} ${x.why} ${x.p == null ? '' : x.p.toFixed(2)}`) };
}
const desde1 = Date.parse(process.env.DESDE || '2026-12-12T21:30:00Z'), desdeHA = Date.parse(process.env.DESDE_HA || '2026-12-15T02:20:00Z');
const n1 = await balance('1h', 36e5, { sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf: false }, res => { const s = [...res].sort((x, y) => { const qa = x.trades.length >= 8, qb = y.trades.length >= 8; if (qa !== qb) return qb - qa; return y.wr - x.wr || y.pnl - x.pnl; }); return s.map((r, i) => [r, i < 10]); }, desde1);
const ha = await balance('4h', 144e5, { sl: 4, tp: 1, mx: 48, mt: 15, dir: 'both', tf: false }, res => res.filter(r => r.trades.length >= 15 && r.wr >= 80).map(r => [r, true]), desdeHA);
console.log('BALANCE_JSON ' + JSON.stringify({ normales: n1, altoAcierto: ha }));
