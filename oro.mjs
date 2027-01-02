// Avisos de ORO en SIMULACIÓN por Telegram (pedido de Marce, 2/1/2027). No toca los avisos de Bitcoin: usa su propio estado (oro.json).
// Tres estrategias en velas de 1 h, una operación a la vez por estrategia, hasta juntar META operaciones cerradas.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { indicadores, ESTRATEGIAS, abierto, sumarHoras, H1 } from './oro-motor.mjs';

// Misma regla que los avisos de Bitcoin: x5, stop 2% (−US$10 sobre US$100), objetivo 4% (+US$20), máximo 48 h de mercado.
// costo: comisión y diferencial estimados, en % de la posición.
export const OP = { lev: 5, sl: 2, tp: 4, horas: 48, costo: 0.03 }, META = 50;
const M5 = 3e5, TARDE = 90 * 6e4; // una señal con más de 90 min ya no se avisa
export const pl = (p, x) => Math.max(-100, OP.lev * (p.dir * (x - p.e) / p.e * 100 - OP.costo));
export const abrir = (dir, e, t) => ({ dir, e, t, sl: e * (1 - dir * OP.sl / 100), tp: e * (1 + dir * OP.tp / 100), fin: sumarHoras(t, OP.horas) });

// Recorre las velas de 5 min posteriores al aviso. Si una vela toca los dos niveles cuenta como stop; si abre ya pasada del stop, sale a ese precio.
export function salida(p, velas5, now) {
  for (const k of velas5) {
    if (k[0] < p.t || !abierto(k[0])) continue;
    if (k[0] >= p.fin) return { x: k[1], t: k[0], por: `se cumplieron las ${OP.horas} h de mercado` };
    const s = p.dir === 1 ? k[3] <= p.sl : k[2] >= p.sl, o = p.dir === 1 ? k[2] >= p.tp : k[3] <= p.tp;
    if (s) return { x: p.dir === 1 ? Math.min(p.sl, k[1]) : Math.max(p.sl, k[1]), t: Math.min(k[0] + M5, now), por: 'tocó el stop' };
    if (o) return { x: p.tp, t: Math.min(k[0] + M5, now), por: 'llegó al objetivo' };
  }
  return null;
}

// Última señal de las velas cerradas después de «ult» que todavía sirve
export function senal(s, I, ult, now) {
  for (let i = I.n - 1; i > 0 && I.t[i] > ult && now - (I.t[i] + H1) <= TARDE; i--) { const d = s.fn(I, i); if (d) return d; }
  return 0;
}

const num = (v, d = 2) => Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const us = v => (v >= 0 ? '+' : '−') + 'US$' + num(v), px = v => '$' + num(v, 1);
const hora = t => new Date(t).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const CAB = '🧪🥇 <b>SIMULACIÓN · ORO</b> 🥇🧪', lado = d => d === 1 ? '🟢 COMPRA' : '🔴 VENTA';
const suma = a => a.reduce((x, o) => x + o.r, 0);
export const cuenta = ops => { const g = ops.filter(o => o.r > 0).length; return `📊 Cuenta: ${ops.length} de ${META} operaciones · ${g} ganaron · ${ops.length - g} perdieron · total <b>${us(suma(ops))}</b> poniendo US$100 en cada una`; };
export const msgAbre = (s, p) => [CAB, '', `<b>${s.n}</b> · ${s.au}`, `<b>${lado(p.dir)} · ⚡ x${OP.lev} ⚡</b>`, `Entrada: ${px(p.e)} (precio de ahora)`,
  `Stop loss: ${px(p.sl)} (−US$10 con US$100)`, `Objetivo: ${px(p.tp)} (+US$20 con US$100)`, `Inicio: ${hora(p.t)} · Fin a más tardar: ${hora(p.fin)}`, '', 'Es una prueba: no pongas plata real con este aviso.'].join('\n');
export const msgCierra = (s, o, ops) => [CAB, '', `🏁 <b>RESULTADO · ${s.n}</b> · ${s.au}`, `${lado(o.dir)} desde ${px(o.e)} con x${OP.lev} · ${o.por} (${px(o.x)})`,
  `Con US$100: ${o.r > 0 ? '✅ ganó' : '❌ perdió'} <b>${us(o.r)}</b>`, '', cuenta(ops)].join('\n');
export const msgInforme = ops => [CAB, '', `🏆 <b>YA HAY ${ops.length} OPERACIONES</b>`, '', ...ESTRATEGIAS.map(s => { const a = ops.filter(o => o.s === s.id), g = a.filter(o => o.r > 0).length; return `• ${s.au}: ${a.length ? `${g} de ${a.length} ganaron (${Math.round(100 * g / a.length)}%) · ${us(suma(a))}` : 'sin operaciones'}`; }),
  '', cuenta(ops), '', 'Para empatar hace falta acertar cerca del 34%. Es hora de decidir qué estrategias siguen.'].join('\n');
const msgInicio = [CAB, '', '<b>Empieza la prueba en oro.</b>', ...ESTRATEGIAS.map(s => `• ${s.n} (${s.au})`), '',
  `Velas de 1 h · x${OP.lev} · stop −US$10 y objetivo +US$20 con US$100 · hasta juntar ${META} operaciones.`, 'Los avisos de Bitcoin siguen igual. Esto es una prueba: no pongas plata real.'].join('\n');

async function getJ(u, o = {}) { const r = await fetch(u, { signal: AbortSignal.timeout(20000), ...o }); if (!r.ok) throw new Error(new URL(u).host + ' HTTP ' + r.status); return r.json(); }
const FUENTES = {
  Hyperliquid: async (iv, n) => { const now = Date.now(), ms = iv === '1h' ? H1 : M5; return (await getJ('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval: iv, startTime: now - n * ms, endTime: now } }) })).map(k => [k.t, +k.o, +k.h, +k.l, +k.c, +k.v]); },
  OKX: async (iv, n) => { let out = [], after = ''; while (out.length < n) { const j = await getJ(`https://www.okx.com/api/v5/market/history-candles?instId=XAU-USDT-SWAP&bar=${iv === '1h' ? '1H' : '5m'}&limit=100${after}`); if (j.code !== '0') throw new Error('OKX ' + j.msg); if (!j.data.length) break; out = out.concat(j.data.map(k => k.slice(0, 6).map(Number))); after = '&after=' + out.at(-1)[0]; }
    const r = await getJ(`https://www.okx.com/api/v5/market/candles?instId=XAU-USDT-SWAP&bar=${iv === '1h' ? '1H' : '5m'}&limit=100`); const M = new Map([...out, ...r.data.map(k => k.slice(0, 6).map(Number))].map(k => [k[0], k])); return [...M.values()].sort((a, b) => a[0] - b[0]); },
};
async function bajar(f, iv, n) { for (let k = 1; ; k++) { try { const r = await FUENTES[f](iv, n); if (!r.length) throw new Error('sin datos'); return r; } catch (e) { if (k >= 3) throw e; await new Promise(r => setTimeout(r, 2000 * k)); } } }

async function main() {
  const DRY = process.env.DRY === 'si', TOKEN = process.env.TELEGRAM_TOKEN, leer = f => { const u = new URL(f, import.meta.url); return fs.existsSync(u) ? JSON.parse(fs.readFileSync(u, 'utf8')) : {}; };
  if (!DRY && !TOKEN) throw new Error('Falta el secreto TELEGRAM_TOKEN');
  const chats = leer('./estado.json').chats || [], st = { ops: [], pos: {}, ...leer('./oro.json') };
  const guardar = () => { if (!DRY) fs.writeFileSync(new URL('./oro.json', import.meta.url), JSON.stringify(st, null, 1) + '\n'); };
  // Devuelve true sólo si llegó a algún chat: lo que no se pudo avisar no se anota y se reintenta en la próxima corrida
  const enviar = async text => { if (DRY) { console.log('---\n' + text); return true; } let ok = false;
    for (const id of chats) for (let k = 1; k <= 3; k++) { try { const j = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: id, text, parse_mode: 'HTML' }), signal: AbortSignal.timeout(20000) }).then(r => r.json()); if (j.ok) ok = true; else console.log('Telegram rechazó:', j.error_code, j.description); break; } catch (e) { console.log('Telegram no respondió', k, e.message); await new Promise(r => setTimeout(r, 5000 * k)); } }
    return ok; };
  if (!chats.length && !DRY) { console.log('No hay chats registrados.'); return; }
  const now = Date.now(), fallas = [];

  // 1) Cerrar lo que tocó stop, objetivo o tiempo. Cada operación se sigue con la misma fuente con que se abrió.
  const cerrar = async (s, x) => { const p = st.pos[s.id], o = { s: s.id, dir: p.dir, e: p.e, t: p.t, x: x.x, xt: x.t, por: x.por, r: +pl(p, x.x).toFixed(2) }, ops = [...st.ops, o];
    if (!await enviar(msgCierra(s, o, ops))) return false; st.ops = ops; delete st.pos[s.id]; guardar(); return true; };
  const v5 = {};
  for (const s of ESTRATEGIAS) { const p = st.pos[s.id]; if (!p) continue;
    try { const n = Math.min(4900, Math.ceil((now - Math.min(...Object.values(st.pos).filter(q => q.f === p.f).map(q => q.t))) / M5) + 12); v5[p.f] ||= await bajar(p.f, '5m', n); const x = salida(p, v5[p.f], now); if (x) await cerrar(s, x); } catch (e) { fallas.push(e.message); } }

  // 2) Señales nuevas
  let f, rows; for (const k of Object.keys(FUENTES)) { try { rows = await bajar(k, '1h', k === 'OKX' ? 600 : 3000); f = k; break; } catch (e) { fallas.push(e.message); } }
  if (!rows) throw new Error('Sin precios del oro: ' + fallas.join(' | '));
  const I = indicadores(rows.filter(k => k[0] + H1 <= now && abierto(k[0]))), ultima = I.t.at(-1);
  if (st.ult === undefined) { if (await enviar(msgInicio)) { st.ult = ultima; st.desde = now; guardar(); } }
  else if (ultima > st.ult && abierto(now)) {
    let todo = true; const hay = ESTRATEGIAS.map(s => [s, senal(s, I, st.ult, now)]).filter(([, d]) => d);
    if (hay.length) {
      const r5 = await bajar(f, '5m', 12), viva = r5.at(-1); if (now - viva[0] > 3 * M5) throw new Error('Precio del oro atrasado en ' + f);
      for (const [s, d] of hay) { const p = st.pos[s.id]; if (p && p.dir === d) continue;
        if (p) { if (p.f !== f) { todo = false; continue; } if (!await cerrar(s, { x: viva[4], t: now, por: 'apareció la señal contraria' })) { todo = false; continue; } }
        const q = { ...abrir(d, viva[4], now), f }; if (await enviar(msgAbre(s, q))) { st.pos[s.id] = q; guardar(); } else todo = false; }
    }
    if (todo) { st.ult = ultima; guardar(); }
  }
  // 3) Informe al llegar a la meta (una sola vez; los avisos siguen hasta que Marce decida)
  if (st.ops.length >= META && !st.informe && await enviar(msgInforme(st.ops))) { st.informe = now; guardar(); }
  console.log(`Oro (${f}): ${I.n} velas, última ${new Date(ultima).toISOString()} a ${I.c.at(-1)} · mercado ${abierto(now) ? 'abierto' : 'cerrado'} · ${Object.keys(st.pos).length} abiertas · ${st.ops.length} cerradas${fallas.length ? ' · fallas: ' + fallas.join(' | ') : ''}`);
  if (DRY) { const viva = rows.at(-1); console.log('5 min:', JSON.stringify((await bajar(f, '5m', 3)).at(-1))); for (const s of ESTRATEGIAS) { let i = I.n - 1; while (i > 70 && !s.fn(I, i)) i--; console.log(`\nÚltima señal de ${s.au}: ${new Date(I.t[i] + H1).toISOString()}`); console.log(msgAbre(s, abrir(s.fn(I, i) || 1, viva[4], now))); } 
    for (const k of Object.keys(FUENTES)) console.log(k, await bajar(k, '1h', 300).then(r => r.length + ' velas, último ' + r.at(-1)[4], e => 'falla ' + e.message)); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
