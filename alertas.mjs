// Alertas de Telegram del Laboratorio de estrategias BTC (simulación, no opera dinero real).
// Usa exactamente las mismas estrategias que index.html. Corre en GitHub Actions cada hora.
import fs from 'node:fs';
import { CO, orden, decidir, resultado, MEDIDO } from './coincidencia.mjs';
const TOKEN = process.env.TELEGRAM_TOKEN;
if (!TOKEN) { console.log('Falta el secreto TELEGRAM_TOKEN'); process.exit(1); }
// Desde el 15/12 (tablero 9, 100 estrategias): sólo avisan las que tienen 75% de acierto o más, con al menos 8 operaciones
// y ganancia positiva en el historial. La lista se recalcula una vez por día (hora de Argentina).
// Si cambian estos ajustes, actualizar el botón «Igual que Telegram» del tablero.
const CFG = { tf: '1h', iv: '1h', okx: '1H', ms: 36e5, sl: 4, tp: 1, mx: 48, mt: 8, dir: 'both', tf200: false, minWr: 75, needPnl: true };
// Desde el 17/12 (pedido de Marce): todas las señales con x5 fijo. Sobre US$100: stop −US$10 (2% del precio) y objetivo +US$20 (4%).
// La entrada es el precio del momento del aviso. Si no toca ninguno de los dos, se cierra a las 48 h.
const OP = { lev: 5, slPct: 2, tpPct: 4, horas: 48 };
const CONS = { sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf: false }; // el consenso de 15 min sigue con los ajustes con que se probó

// 1) Cargar el motor de estrategias desde index.html
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const a = html.indexOf('// ---------- indicadores'), b = html.indexOf('// ---------- datos');
const { S, indicators, run } = new Function(html.slice(a, b) + '\nreturn {S,indicators,run};')();
// Las estrategias nuevas para Libertex (15/12) se marcan con 🅻 en los mensajes
for (const s of S) if (s.lib) s.name = '🅻 ' + s.name;

// 2) Datos de mercado (Binance bloquea servidores de EE. UU.; se usa su espejo y OKX de respaldo)
async function getJ(u) { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.json(); }
async function candles() {
  try {
    const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${CFG.iv}&limit=1000${e ? '&endTime=' + e : ''}`;
    const x = (await getJ(u())).map(k => k.slice(0, 6).map(Number)); const y = (await getJ(u(x[0][0] - 1))).map(k => k.slice(0, 6).map(Number));
    return { rows: y.concat(x), src: 'Binance' };
  } catch (e) {
    console.log('Binance falló, uso OKX:', e.message); let out = [], after = '';
    for (let p = 0; p < 4; p++) { const j = await getJ(`https://www.okx.com/api/v5/market/candles?instId=BTC-USDT&bar=${CFG.okx}&limit=300${after ? '&after=' + after : ''}`); const r = j.data.map(k => k.slice(0, 6).map(Number)); if (!r.length) break; out = out.concat(r); after = r.at(-1)[0]; }
    return { rows: out.reverse(), src: 'OKX' };
  }
}

// 3) Telegram: el chat se detecta solo (la persona que le escribió al bot)
const DRY = process.env.DRY === 'si';
// Telegram a veces no responde desde GitHub: se reintenta 3 veces antes de fallar
const tg = async (m, body) => { if (DRY) return { result: [] };
  for (let k = 1; ; k++) { try { return await fetch(`https://api.telegram.org/bot${TOKEN}/${m}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000) }).then(r => r.json()).then(j => { if (j && j.ok === false) console.log('Telegram rechazó', m, j.error_code, j.description); else if (m === 'sendMessage') console.log('Telegram OK: mensaje enviado'); return j; }); }
    catch (e) { if (k >= 3) throw e; console.log('Telegram no respondió, reintento', k, e.message); await new Promise(r => setTimeout(r, 5000 * k)); } } };
const STATE = new URL('./estado.json', import.meta.url);
const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
if (!st.chats) st.chats = [];
const nuevos = [];
const up = await tg('getUpdates', { offset: st.offset || 0 });
for (const u of up.result || []) { st.offset = u.update_id + 1; const id = u.message?.chat?.id; if (id && !st.chats.includes(id)) { st.chats.push(id); nuevos.push(id); await tg('sendMessage', { chat_id: id, text: `✅ Listo. Vas a recibir acá las señales de las estrategias con ${CFG.minWr}% de acierto o más del Laboratorio de estrategias BTC (simulación).` }); } }
if (!st.chats.length && !DRY) { console.log('Nadie le escribió al bot todavía.'); fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); process.exit(0); }

// 4) Calcular igual que el tablero (orden por % de acierto)
const { rows, src } = await candles(), now = Date.now();
const closed = rows.filter(k => k[0] + CFG.ms <= now), live = rows.find(k => k[0] + CFG.ms > now) || closed.at(-1);
const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of closed) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
const I = indicators(d); I.t = d.t; I.ms = CFG.ms;
const res = S.map(s => run(s, I, { ...CFG, tf: CFG.tf200 }, { h: live[2], l: live[3], c: live[4] }));
const FEE_ = 0.05, d100 = v => (v >= 0 ? '+' : '−') + 'US$' + Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = x => '$' + Math.round(x).toLocaleString('es-AR');
const hora = ms => new Date(ms).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const hoy = new Date().toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
// Puesto por % de acierto entre las 100 (igual que el cuadradito del tablero con «Igual que Telegram»)
[...res].sort((x, y) => { const qa = x.trades.length >= CFG.mt, qb = y.trades.length >= CFG.mt; if (qa !== qb) return qb - qa; return y.wr - x.wr || y.pnl - x.pnl; }).forEach((r, i) => r.rk = i + 1);
const califica = r => r.trades.length >= CFG.mt && r.wr >= CFG.minWr && (!CFG.needPnl || r.pnl > 0);
// Lista del día: se arma con la primera corrida de cada día y queda fija hasta el día siguiente
const clave = `${CFG.tf}|${CFG.sl}|${CFG.tp}|${CFG.minWr}|${CFG.needPnl}|${S.length}`;
let nuevaLista = false;
if (!st.cal || st.cal.dia !== hoy || st.cal.clave !== clave) {
  const ant = st.cal?.n || [], n = res.filter(califica).map(r => r.st.name);
  st.cal = { dia: hoy, clave, n, entran: n.filter(x => !ant.includes(x)), salen: ant.filter(x => !n.includes(x)) }; nuevaLista = true;
}
const lista = res.filter(r => st.cal.n.includes(r.st.name)).sort((x, y) => y.wr - x.wr || y.pnl - x.pnl);
const prev = st.pos || {}, cur = {}, msgs = [], haMsgs = [], resHA = [];
const e = t => String(t).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
const niveles = (dir, ent) => ({ sl: ent * (1 - dir * OP.slPct / 100), tp: ent * (1 + dir * OP.tpPct / 100), liq: ent * (1 - dir / OP.lev) });
// Acierto real del historial con el stop y el objetivo que se proponen en el aviso (no los de la estrategia)
const conOP = r => { const v = r.trades.map(t => resultado(I, t.i, t.dir, OP, true)).filter(x => x !== null), w = v.filter(x => x > 0).length; return { n: v.length, w, total: v.reduce((a, x) => a + x, 0) }; };
const fmt = r => { const q = conOP(r); const p = r.pos, ent = live[4], n = niveles(p.dir, ent);
  const top = r.rk <= 10 ? '🏆⭐⭐⭐ <b>TOP 10</b> ⭐⭐⭐🏆' : r.rk <= 20 ? '⭐ <b>TOP 20</b> ⭐' : '';
  return [...(top ? [top] : []), `<b>Puesto ${r.rk} · ${e(r.st.name)}</b>`,
    `<b>${p.dir === 1 ? '🟢 COMPRA' : '🔴 VENTA'} · ⚡ x${OP.lev} ⚡</b>`,
    `Autor: ${e(r.st.au || 'sin autor conocido')}`,
    `<b>Acierto: ${r.wr.toFixed(0)}%</b> (${r.w} aciertos · ${r.f} fallos) con el stop y objetivo propios de la estrategia`,
    ...(q.n ? [`<b>Con el stop y objetivo de este aviso: ${(100 * q.w / q.n).toFixed(0)}%</b> (${q.w} de ${q.n}) · resultado con US$100: ${d100(q.total)}`] : []),
    `Peor racha: ${r.ls} ${r.ls === 1 ? 'fallo seguido' : 'fallos seguidos'}`,
    `Entrada: ${usd(ent)} (precio de ahora)`,
    `<b>Stop loss: ${usd(n.sl)}</b> (−US$10 con US$100)`,
    `<b>Objetivo: ${usd(n.tp)}</b> (+US$20 con US$100)`,
    `Liquidación aprox.: ${usd(n.liq)}`,
    `Inicio: ${hora(Date.now())} · Fin (a más tardar): ${hora(Date.now() + OP.horas * 36e5)}`].join('\n'); };
for (const r of res) {
  const key = r.pos ? r.pos.dir + ':' + r.pos.et : '0'; cur[r.st.name] = key;
  if (!st.cal.n.includes(r.st.name) || prev[r.st.name] === undefined || prev[r.st.name] === key || !r.pos) continue;
  haMsgs.push(fmt(r)); const n = niveles(r.pos.dir, live[4]);
  (st.seg ||= []).push({ n: r.st.name, m: 'fx', et: r.pos.et, dir: r.pos.dir, e: live[4], sl: n.sl, tp: n.tp, lev: OP.lev, sent: Date.now(), upd: false });
}
if (nuevaLista && st.pos) {
  const linea = r => `• Puesto ${r.rk} · ${e(r.st.name)} (${r.wr.toFixed(0)}%)${r.st.au ? ' · ' + e(r.st.au) : ''}`;
  haMsgs.unshift([`📋 <b>Estrategias que avisan hoy (${hoy})</b>: ${lista.length} de ${S.length}`,
    `Con ${CFG.minWr}% de acierto o más, al menos ${CFG.mt} operaciones y ganancia en el historial (velas de ${CFG.tf}, stop ${CFG.sl} ATR, objetivo ${CFG.tp} ATR). Cada aviso se opera con x${OP.lev}, stop −US$10 y objetivo +US$20 sobre US$100.`,
    st.cal.entran.length ? `Entran: ${st.cal.entran.map(e).join(', ')}` : '', st.cal.salen.length ? `Salen: ${st.cal.salen.map(e).join(', ')}` : ''].filter(Boolean).join('\n'));
}
if (nuevos.length) { const resumen = lista.map(r => `• Puesto ${r.rk} · ${r.st.name} (${r.wr.toFixed(0)}%): ${r.pos ? (r.pos.dir === 1 ? '🟢 COMPRAR x' : '🔴 VENDER x') + OP.lev + ' desde ' + usd(r.pos.e) : '⚪ en espera'}`).join('\n');
  for (const id of nuevos) await tg('sendMessage', { chat_id: id, text: `Estrategias que avisan hoy (${lista.length}) · BTC ${usd(live[4])}\n\n${resumen}\n\nDesde ahora te aviso cada vez que alguna abra una operación. Simulación, no es consejo financiero.` }); }
// Seguimiento de las señales avisadas: a los ~30 min y el resultado final (las viejas, de antes del 17/12, siguen con la regla anterior)
for (const g of st.seg || []) {
  if (g.done) continue;
  if (g.m === 'fx') { // x5 fijo: termina al tocar el stop (−2%) o el objetivo (+4%), o a las 48 h
    const pl = px => Math.max(-100, (g.dir * (px - g.e) / g.e * 100 - FEE_) * g.lev), cab = `${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} con x${g.lev}`;
    let fin = null;
    for (const k of rows.filter(k => k[0] > g.sent)) { const hs = g.dir === 1 ? k[3] <= g.sl : k[2] >= g.sl, ht = g.dir === 1 ? k[2] >= g.tp : k[3] <= g.tp;
      if (hs) { fin = ['tocó el stop', g.sl]; break; } if (ht) { fin = ['llegó al objetivo', g.tp]; break; } }
    if (!fin) { const hs = g.dir === 1 ? live[4] <= g.sl : live[4] >= g.sl, ht = g.dir === 1 ? live[4] >= g.tp : live[4] <= g.tp;
      if (hs) fin = ['tocó el stop', g.sl]; else if (ht) fin = ['llegó al objetivo', g.tp]; else if (Date.now() - g.sent >= OP.horas * 36e5) fin = ['se cumplieron las 48 h', live[4]]; }
    if (fin) { const v = pl(fin[1]); msgs.push(`🏁 RESULTADO FINAL · ${g.n}\n${cab} · ${fin[0]} (${usd(fin[1])})\nCon US$100: ${v >= 0 ? '✅ ganó' : '❌ perdió'} ${d100(v)}`); g.done = true; continue; }
    if (!g.upd && Date.now() - g.sent >= 25 * 60e3) { g.upd = true; const m = Math.round((Date.now() - g.sent) / 60e3);
      msgs.push(`⏱ SEGUIMIENTO (${m} min después del aviso) · ${g.n}\n${cab} · ahora ${usd(live[4])}\nCon US$100 va ${d100(pl(live[4]))} (stop ${usd(g.sl)} · objetivo ${usd(g.tp)})`); }
    continue;
  }
  const r = res.find(x => x.st.name === g.n), lev = g.lev, pl = px => Math.max(-100, (g.dir * (px - g.e) / g.e * 100 - FEE_) * lev);
  if (!r || !r.pos || r.pos.et !== g.et) { const t = r && r.trades.find(x => x.et === g.et);
    if (t) msgs.push(`🏁 RESULTADO FINAL · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} · cerró por ${t.why.toLowerCase()}\nCon US$100: ${d100(t.p)} sin apalancar · ${d100(Math.max(-100, t.p * lev))} con x${lev}`);
    g.done = true; continue; }
  // ¿tocó ±US$10 desde la entrada? (recorre las velas en orden)
  if (!g.hit) for (const k of rows.filter(k => k[0] + CFG.ms > g.et)) { const lo = pl(g.dir === 1 ? k[3] : k[2]), hi = pl(g.dir === 1 ? k[2] : k[3]);
    if (lo <= -10) { g.hit = true; msgs.push(`⚠️ TOCÓ −US$10 · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} con x${lev}: con US$100 llegó a estar perdiendo unos $10.\nAhora: ${usd(live[4])} → ${d100(pl(live[4]))} con x${lev}`); break; }
    if (hi >= 10) { g.hit = true; msgs.push(`🎯 TOCÓ +US$10 · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} con x${lev}: con US$100 llegó a estar ganando unos $10.\nAhora: ${usd(live[4])} → ${d100(pl(live[4]))} con x${lev}`); break; } }
  if (!g.upd && Date.now() - g.sent >= 25 * 60e3) { g.upd = true; const m = Math.round((Date.now() - g.sent) / 60e3);
    msgs.push(`⏱ SEGUIMIENTO (${m} min después del aviso) · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} · ahora ${usd(live[4])}\nCon US$100: ${d100(g.dir * (live[4] - g.e) / g.e * 100 - FEE_)} sin apalancar · ${d100(pl(live[4]))} con x${lev}`); }
}
st.seg = (st.seg || []).filter(g => !g.done && Date.now() - g.sent < 4 * 864e5);
const coMsgs = [];
// 5) Consenso en velas de 15 min: diferencia entre estrategias comprando y vendiendo
try {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), m15 = 9e5, r15 = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + m15 <= Date.now());
  const q = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of r15) { q.t.push(k[0]); q.o.push(k[1]); q.h.push(k[2]); q.l.push(k[3]); q.c.push(k[4]); q.v.push(k[5]); }
  const J = indicators(q); J.t = q.t; J.ms = m15;
  let nb = 0, ns = 0; for (const s of S) { const r = run(s, J, CONS, null); if (r.pos?.dir === 1) nb++; else if (r.pos?.dir === -1) ns++; }
  const df = nb - ns, est = df >= 5 ? 1 : df <= -5 ? -1 : 0;
  if (st.cons !== undefined && est !== 0 && est !== st.cons)
    msgs.unshift(`${est === 1 ? '🟢🟢 CONSENSO DE COMPRA' : '🔴🔴 CONSENSO DE VENTA'} (velas de 15 min)\n${nb} estrategias comprando y ${ns} vendiendo: diferencia ${df > 0 ? '+' : ''}${df}.\nEn la prueba con datos reales, entrar con diferencia de 5 o más acertó 37,5%. Señal extra, no garantía.`);
  st.cons = est; st.consDf = df;
  // 6) Coincidencia de las mejores (velas de 15 min, stop 4 ATR, objetivo 1 ATR)
  const vv = x.at(-1).slice(0, 6).map(Number), vivo = vv[0] + m15 > Date.now() ? { h: vv[2], l: vv[3], c: vv[4] } : null;
  const top = S.map(s => { const r = run(s, J, { ...CO, tf: CO.tf200 }, vivo); return { id: s.name, au: s.au, n: r.trades.length, w: r.w, wr: r.wr, pnl: r.pnl, dir: r.pos ? r.pos.dir : 0, et: r.pos ? r.pos.et : 0 }; }).sort(orden(CO.mt)).slice(0, 5);
  const primera = !st.co; st.co = (st.co || []).filter(v => Date.now() - v.t < 3 * 864e5);
  const aviso = v => { const px = live[4], n = niveles(v.dir, px), que = v.dir === 1 ? '🟢 COMPRA' : '🔴 VENTA', m = MEDIDO[v.nivel], contra = top.map((t, i) => t.dir === -v.dir ? i + 1 : 0).filter(Boolean);
    const lst = v.puestos.map(k => String(k)).join(', ').replace(/, (\d)$/, ' y $1');
    return [...(v.nivel === 3 ? ['🚨🚨🚨🚨🚨🚨🚨🚨', '🏆 <b>¡LAS 3 MEJORES COINCIDEN!</b> 🏆', `<b>${que} · ${que} · ${que}</b>`, '🚨🚨🚨🚨🚨🚨🚨🚨']
      : v.nivel === 2 ? [`⚡⚡ <b>COINCIDEN 2 DE LAS 3 MEJORES (la ${lst.replace(/(\d)( y )(\d)$/, '$1$2la $3')})</b>`, `<b>${que}</b>`]
      : [`🔔 <b>COINCIDEN ${v.puestos.length} DE LAS 5 MEJORES (${lst})</b>`, `<b>${que}</b>`]), '',
      ...v.puestos.map(k => { const t = top[k - 1], min = Math.round((Date.now() - t.et) / 6e4); return `<b>${k}.</b> ${e(t.id)} · ${t.wr.toFixed(0)}% (${t.w} de ${t.n}) · abrió ${hora(t.et)}, hace ${min < 120 ? min + ' min' : Math.round(min / 60) + ' h'}`; }),
      ...(contra.length ? [`⚠️ En contra: ${contra.map(k => `la ${k} (${e(top[k - 1].id)})`).join(', ')}`] : []), '',
      `Entrada: ${usd(px)} (precio de ahora) · x${OP.lev}`, `Stop loss: ${usd(n.sl)} (−US$10 con US$100) · Objetivo: ${usd(n.tp)} (+US$20)`, '',
      `📊 En ${MEDIDO.dias} días de historial, este tipo de coincidencia se dio ${m.n} veces: ${m.w} ganaron y ${m.n - m.w} perdieron. Total ${d100(m.total)} poniendo US$100 en cada una.`,
      'Velas de 15 min · simulación, no es consejo financiero'].join('\n'); };
  for (const v of decidir(st.co, top, Date.now())) { st.co.push({ dir: v.dir, nivel: v.nivel, keys: v.keys, t: v.t }); if (!primera) coMsgs.push([v.nivel, aviso(v)]); }
  coMsgs.sort((p, q) => q[0] - p[0]);
  console.log('Las 5 mejores (15 min):', top.map((t, i) => `${i + 1} ${t.id} ${t.wr.toFixed(0)}% ${t.dir === 1 ? 'COMPRA' : t.dir === -1 ? 'VENTA' : 'espera'}`).join(' | '), '· avisos de coincidencia:', coMsgs.length);
  if (DRY) { const real = top.map(t => t.dir + ':' + t.et); for (const [nv, ps] of [[3, [1, 2, 3]], [2, [1, 3]], [1, [2, 4, 5]]]) { top.forEach((t, i) => { t.dir = ps.includes(i + 1) ? 1 : 0; t.et = Date.now() - 9e5; }); console.log('--- EJEMPLO nivel ' + nv + '\n' + aviso({ nivel: nv, puestos: ps, dir: 1 })); } top.forEach((t, i) => { [t.dir, t.et] = real[i].split(':').map(Number); }); }
} catch (e) { console.log('Consenso o coincidencia no disponible:', e.message); }
st.pos = cur; st.src = src; delete st.last; // sin fecha: así sólo se guarda (commit) cuando cambia algo de verdad
if (process.env.PRUEBA === 'si') { const r = lista.find(r => r.pos) || res.find(r => r.pos); if (r) haMsgs.push('🧪 MENSAJE DE PRUEBA (formato nuevo)\n\n' + fmt(r)); }
for (const [, t] of coMsgs) for (const id of st.chats) await tg('sendMessage', { chat_id: id, text: t, parse_mode: 'HTML' });
for (const t of haMsgs) for (const id of st.chats) await tg('sendMessage', { chat_id: id, text: `BTC ${usd(live[4])} · simulación, no es consejo financiero\n\n` + t, parse_mode: 'HTML' });
if (msgs.length) for (const id of st.chats) await tg('sendMessage', { chat_id: id, text: `BTC ${usd(live[4])} · seguimiento (simulación, no es consejo financiero)\n\n` + msgs.join('\n\n') });
console.log(src, closed.length, 'velas;', haMsgs.length, 'señales;', msgs.length, 'seguimientos;', lista.length, 'estrategias calificadas:', lista.map(r => r.st.name + ' ' + r.wr.toFixed(0) + '%' + (r.pos ? (r.pos.dir === 1 ? ' COMPRA' : ' VENTA') : '')).join(' | '));
if (DRY) { const ej = res.find(r => r.pos && lista.includes(r)); if (ej) console.log('--- EJEMPLO señal\n' + fmt(ej)); for (const t of haMsgs) console.log('---\n' + t); for (const t of msgs) console.log('---\n' + t); console.log(`Total ${CFG.tf}: ${res.filter(r => r.pos?.dir === 1).length} comprando, ${res.filter(r => r.pos?.dir === -1).length} vendiendo · consenso 15m ${st.consDf}`); process.exit(0); }
fs.writeFileSync(STATE, JSON.stringify(st, null, 1));
