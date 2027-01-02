// Motor de los avisos de oro: las tres estrategias, copiadas del tablero btc14 (30/12/2026), y el horario del mercado.
const nan = n => new Array(n).fill(NaN);
const sma = (a, p) => { const o = nan(a.length); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= p) s -= a[i - p]; if (i >= p - 1) o[i] = s / p; } return o; };
const rma = (a, p) => { const o = nan(a.length); let prev = NaN, c = 0, s = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (isNaN(v)) continue; if (isNaN(prev)) { s += v; if (++c === p) o[i] = prev = s / p; } else o[i] = prev = (v + prev * (p - 1)) / p; } return o; };
const up = (a, b, i) => a[i] > b[i] && a[i - 1] <= b[i - 1], dn = (a, b, i) => a[i] < b[i] && a[i - 1] >= b[i - 1];

export const H1 = 36e5;
// Velas [t,o,h,l,c,v] de 1 h ya cerradas y sólo del horario del mercado
export function indicadores(rows) {
  const [t, o, h, l, c] = [0, 1, 2, 3, 4].map(k => rows.map(r => r[k])), n = rows.length;
  const atr = rma(c.map((_, i) => i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i]), 14);
  const g = rma(c.map((v, i) => i ? Math.max(v - c[i - 1], 0) : NaN), 14), p = rma(c.map((v, i) => i ? Math.max(c[i - 1] - v, 0) : NaN), 14);
  const rsi = g.map((v, i) => isNaN(v) ? NaN : p[i] === 0 ? 100 : 100 - 100 / (1 + v / p[i]));
  const m = sma(c.map((x, i) => (h[i] + l[i] + x) / 3), 10), r = sma(h.map((x, i) => x - l[i]), 10);
  // máximo, mínimo y cuerpo/rango del día anterior (días UTC, igual que el tablero)
  const pdh = nan(n), pdl = nan(n), pdb = nan(n); let dia = null, O, H, L, C, ph = NaN, pl = NaN, pb = NaN;
  for (let i = 0; i < n; i++) { const d = Math.floor(t[i] / 864e5);
    if (d !== dia) { if (dia !== null) { ph = H; pl = L; pb = H > L ? Math.abs(C - O) / (H - L) : 0; } dia = d; O = o[i]; H = h[i]; L = l[i]; }
    H = Math.max(H, h[i]); L = Math.min(L, l[i]); C = c[i]; pdh[i] = ph; pdl[i] = pl; pdb[i] = pb; }
  return { n, t, o, h, l, c, atr, rsi, pdh, pdl, pdb, kU: m.map((x, i) => x + r[i]), kL: m.map((x, i) => x - r[i]) };
}

// Cada función devuelve 1 (compra), −1 (venta) o 0 en la vela i
export const ESTRATEGIAS = [
  { id: 'unger', n: 'Ruptura tras indecisión', au: 'Andrea Unger', fn: (I, i) => I.pdb[i] < .5 ? (up(I.c, I.pdh, i) ? 1 : dn(I.c, I.pdl, i) ? -1 : 0) : 0 },
  { id: 'keltner', n: 'Canal de Keltner original (1960)', au: 'Chester Keltner', fn: (I, i) => up(I.c, I.kU, i) ? 1 : dn(I.c, I.kL, i) ? -1 : 0 },
  { id: 'perdices', n: 'Fibonacci 38-50%', au: 'Pau Perdices Bellet', fn: (I, i) => {
    if (i < 70) return 0; const { h, l, c, o, rsi, atr } = I; let jh = i - 50, jl = i - 50;
    for (let j = i - 50; j < i; j++) { if (h[j] > h[jh]) jh = j; if (l[j] < l[jl]) jl = j; }
    const R = h[jh] - l[jl]; if (R < 3 * atr[i]) return 0;
    if (jl < jh) { if (i - jh < 5) return 0; let a = jh + 1; for (let j = jh + 1; j <= i - 3; j++) if (l[j] < l[a]) a = j; let b = i; for (let j = i - 2; j <= i; j++) if (l[j] < l[b]) b = j;
      const z = (h[jh] - l[b]) / R; return z >= .38 && z <= .5 && l[b] < l[a] && rsi[b] > rsi[a] && c[i] > o[i] ? 1 : 0; }
    if (i - jl < 5) return 0; let a = jl + 1; for (let j = jl + 1; j <= i - 3; j++) if (h[j] > h[a]) a = j; let b = i; for (let j = i - 2; j <= i; j++) if (h[j] > h[b]) b = j;
    const z = (h[b] - l[jl]) / R; return z >= .38 && z <= .5 && h[b] > h[a] && rsi[b] < rsi[a] && c[i] < o[i] ? -1 : 0; } },
];

// Horario del oro: cerrado del viernes 17 h al domingo 18 h de Nueva York, y de 17 a 18 h todos los días (no descuenta feriados)
const verano = t => { const y = new Date(t).getUTCFullYear(), dom = (m, n) => { const d = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + (7 - d) % 7 + 7 * (n - 1)); }; return t >= dom(2, 2) + 7 * H1 && t < dom(10, 1) + 6 * H1; };
export const abierto = t => { const e = new Date(t - (verano(t) ? 4 : 5) * H1), d = e.getUTCDay(), h = e.getUTCHours(); return !(d === 6 || (d === 5 && h >= 17) || (d === 0 && h < 18) || h === 17); };
// Momento en que se cumplen k horas de mercado abierto desde t
export const sumarHoras = (t, k) => { let q = 0; for (let g = 0; g < 5000; g++) { if (abierto(t) && ++q >= k) return t + H1; t += H1; } return t; };
