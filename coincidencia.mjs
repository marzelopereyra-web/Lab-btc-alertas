// Coincidencia de las mejores: cuándo varias de las 5 primeras del ranking (por % de acierto) tienen abierta la misma dirección.
// Niveles: 3 = la 1, la 2 y la 3 juntas · 2 = dos de las 3 mejores · 1 = dos o más de las 5 mejores.
export const CO = { tf: '15m', ms: 9e5, sl: 4, tp: 1, mx: 48, mt: 8, dir: 'both', tf200: false, ventana: 2000 };
export const orden = mt => (p, q) => (q.n >= mt) - (p.n >= mt) || q.wr - p.wr || q.pnl - p.pnl;
export function nivel(top, dir) { // top: las 5 primeras, en orden, con .dir (0 = en espera)
  const k = top.map((x, i) => x.dir === dir ? i + 1 : 0).filter(Boolean), de3 = k.filter(x => x <= 3).length;
  return { nivel: de3 === 3 ? 3 : de3 === 2 ? 2 : k.length >= 2 ? 1 : 0, puestos: k };
}
// Historial vela por vela: el ranking de cada momento usa sólo operaciones ya cerradas, sin mirar el futuro
export function historial(res, I, desde = 1000) {
  const ev = [], prev = { 1: 0, '-1': 0 }, cur = res.map(r => ({ r, j: 0, a: 0, w: 0, p: 0 }));
  for (let i = 60; i < I.n; i++) {
    const T = I.t[i] + I.ms, T0 = T - CO.ventana * I.ms, rk = [];
    for (const x of cur) {
      const tr = x.r.trades;
      while (x.j < tr.length && tr[x.j].xt <= T) { x.p += tr[x.j].p; if (tr[x.j].p > 0) x.w++; x.j++; }
      while (x.a < x.j && tr[x.a].et < T0) { x.p -= tr[x.a].p; if (tr[x.a].p > 0) x.w--; x.a++; }
      const n = x.j - x.a, y = tr[x.j] || x.r.pos; rk.push({ n, wr: n ? 100 * x.w / n : 0, pnl: x.p, dir: y && y.et <= T ? y.dir : 0 });
    }
    if (i < desde) continue;
    const top = rk.sort(orden(CO.mt)).slice(0, 5); if (top[4].n < CO.mt) continue;
    for (const dir of [1, -1]) { const v = nivel(top, dir).nivel; if (v > prev[dir]) ev.push({ i, dir, nivel: v }); prev[dir] = v; }
  }
  return ev;
}
// Resultado con US$100 de entrar en la vela i: fijo = x5, stop 2% y objetivo 4%, hasta 48 h; si no, 4 ATR / 1 ATR con x5
export function resultado(I, i, dir, op, fijo, demora = 0) {
  const e0 = I.c[i], j = i + demora; if (j >= I.n - 1) return null;
  const e = I.c[j], sl = fijo ? e * (1 - dir * op.slPct / 100) : e0 - dir * CO.sl * I.atr[i], tp = fijo ? e * (1 + dir * op.tpPct / 100) : e0 + dir * CO.tp * I.atr[i], max = fijo ? op.horas * 36e5 / I.ms : CO.mx;
  const pl = px => Math.max(-100, (dir * (px - e) / e * 100 - .05) * op.lev);
  for (let b = j + 1; b < I.n; b++) {
    if (dir === 1 ? I.l[b] <= sl : I.h[b] >= sl) return pl(sl); if (dir === 1 ? I.h[b] >= tp : I.l[b] <= tp) return pl(tp);
    if (b - j >= max) return pl(I.c[b]);
  }
  return null;
}
export function resumen(ev, I, op, min, fijo, demora = 0) {
  const v = ev.filter(x => x.nivel >= min).map(x => resultado(I, x.i, x.dir, op, fijo, demora)).filter(x => x !== null), w = v.filter(x => x > 0).length;
  return { n: v.length, w, f: v.length - w, total: v.reduce((a, x) => a + x, 0) };
}
// ¿Corresponde avisar? Una vez por grupo: no repite si ya avisó de esas mismas operaciones con igual o mayor nivel,
// y no avisa si la señal más nueva del grupo tiene más de 2 horas (sería llegar tarde).
export function decidir(vistos, top, ahora) {
  const out = [];
  for (const dir of [1, -1]) {
    const v = nivel(top, dir); if (!v.nivel) continue;
    const g = top.filter(x => x.dir === dir), keys = g.map(x => x.id + '|' + x.et), nueva = Math.max(...g.map(x => x.et));
    if (ahora - nueva > 72e5 || vistos.some(x => x.dir === dir && x.nivel >= v.nivel && keys.every(k => x.keys.includes(k)))) continue;
    out.push({ ...v, dir, keys, t: ahora });
  }
  return out;
}
// Medido el 18/12/2026 con 167 días de velas reales de 15 min: entrar 30 min después (demora habitual del robot),
// US$100 con x5, stop 2% y objetivo 4%. Para recalcular: Actions → Consulta de estrategia → diagnostico
export const MEDIDO = { dias: 167, 3: { n: 22, w: 7, total: -69 }, 2: { n: 136, w: 51, total: -209 }, 1: { n: 279, w: 127, total: 24 } };
