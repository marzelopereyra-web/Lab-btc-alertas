// Historial largo de las coincidencias con datos reales (velas de 15 min). Se corre con «consulta» → diagnostico
import fs from 'node:fs';
import { CO, historial, resumen, orden, decidir } from './coincidencia.mjs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
let rows = [], e = '';
for (let p = 0; p < 18; p++) { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=1000${e}`); const j = (await r.json()).map(k => k.slice(0, 6).map(Number)); if (!j.length) break; rows = j.concat(rows); e = '&endTime=' + (j[0][0] - 1); }
rows = rows.filter(k => k[0] + CO.ms <= Date.now());
const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of rows) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
const I = indicators(d); I.t = d.t; I.ms = CO.ms;
const res = S.map(s => run(s, I, { ...CO, tf: false }, null)), ev = historial(res, I, 2000), OP = { lev: 5, slPct: 2, tpPct: 4, horas: 48 };
const dias = (I.n - 2000) / 96; console.log('HIST', I.n, 'velas,', dias.toFixed(0), 'días evaluados; ATR medio %', (I.atr.slice(100).reduce((s, x, i) => s + x / I.c[i + 100], 0) / (I.n - 100) * 100).toFixed(3));
const s = r => `${r.n} casos ${r.w}W/${r.f}L ${(100 * r.w / r.n).toFixed(0)}% total US$${r.total.toFixed(0)} prom ${(r.total / r.n).toFixed(2)}`;
for (const n of [3, 2, 1]) for (const dm of [0, 1, 2, 3]) console.log('HIST nivel exacto', n, 'demora', dm * 15, 'min | ATR x5:', s(resumen(ev.filter(x => x.nivel === n), I, OP, n, false, dm)), '| 2%/4%:', s(resumen(ev.filter(x => x.nivel === n), I, OP, n, true, dm)), `| ${(ev.filter(x => x.nivel === n).length / dias).toFixed(2)} por día`);
const az = []; for (let i = 2000; i < I.n; i += 7) for (const dir of [1, -1]) az.push({ i, dir, nivel: 1 });
console.log('HIST al azar | ATR:', s(resumen(az, I, OP, 1, false)), '| 2/4:', s(resumen(az, I, OP, 1, true)));

// Cuántos mensajes llegarían por día con la regla anti-repetición, si el robot mira cada 45 min
{ let vistos = []; const cont = { 1: 0, 2: 0, 3: 0 }, porDia = {}; const cur = res.map(r => ({ r, j: 0, a: 0, w: 0, p: 0 }));
  for (let i = 2000; i < I.n; i += 3) { const T = I.t[i] + I.ms, T0 = T - 2000 * I.ms, top = cur.map(x => { const tr = x.r.trades; while (x.j < tr.length && tr[x.j].xt <= T) { x.p += tr[x.j].p; if (tr[x.j].p > 0) x.w++; x.j++; } while (x.a < x.j && tr[x.a].et < T0) { x.p -= tr[x.a].p; if (tr[x.a].p > 0) x.w--; x.a++; }
      const n = x.j - x.a, y = tr[x.j] || x.r.pos, ab = y && y.et <= T; return { id: x.r.st.name, n, wr: n ? 100 * x.w / n : 0, pnl: x.p, dir: ab ? y.dir : 0, et: ab ? y.et : 0 }; }).sort(orden(CO.mt)).slice(0, 5);
    vistos = vistos.filter(v => T - v.t < 3 * 864e5); for (const v of decidir(vistos, top, T)) { vistos.push(v); cont[v.nivel]++; const k = Math.floor(T / 864e5); porDia[k] = (porDia[k] || 0) + 1; } }
  console.log('HIST mensajes por día: nivel 3', (cont[3] / dias).toFixed(2), '· nivel 2', (cont[2] / dias).toFixed(2), '· nivel 1', (cont[1] / dias).toFixed(2), '· día más cargado', Math.max(...Object.values(porDia))); }
