// Alertas de Telegram del Laboratorio de estrategias BTC (simulación, no opera dinero real).
// Usa exactamente las mismas estrategias que index.html. Corre en GitHub Actions cada hora.
import fs from 'node:fs';
const TOKEN = process.env.TELEGRAM_TOKEN;
if (!TOKEN) { console.log('Falta el secreto TELEGRAM_TOKEN'); process.exit(1); }
const CFG = { tf: '1h', ms: 36e5, sl: 1.5, tp: 3, mx: 48, mt: 8, dir: 'both', tf200: false, top: 10 };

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
    const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=1000${e ? '&endTime=' + e : ''}`;
    const x = (await getJ(u())).map(k => k.slice(0, 6).map(Number)); const y = (await getJ(u(x[0][0] - 1))).map(k => k.slice(0, 6).map(Number));
    return { rows: y.concat(x), src: 'Binance' };
  } catch (e) {
    console.log('Binance falló, uso OKX:', e.message); let out = [], after = '';
    for (let p = 0; p < 4; p++) { const j = await getJ(`https://www.okx.com/api/v5/market/candles?instId=BTC-USDT&bar=1H&limit=300${after ? '&after=' + after : ''}`); const r = j.data.map(k => k.slice(0, 6).map(Number)); if (!r.length) break; out = out.concat(r); after = r.at(-1)[0]; }
    return { rows: out.reverse(), src: 'OKX' };
  }
}

// 3) Telegram: el chat se detecta solo (la persona que le escribió al bot)
const DRY = process.env.DRY === 'si';
const tg = (m, body) => DRY ? Promise.resolve({ result: [] }) : fetch(`https://api.telegram.org/bot${TOKEN}/${m}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json());
const STATE = new URL('./estado.json', import.meta.url);
const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
if (!st.chats) st.chats = [];
const nuevos = [];
const up = await tg('getUpdates', { offset: st.offset || 0 });
for (const u of up.result || []) { st.offset = u.update_id + 1; const id = u.message?.chat?.id; if (id && !st.chats.includes(id)) { st.chats.push(id); nuevos.push(id); await tg('sendMessage', { chat_id: id, text: '✅ Listo. Vas a recibir acá las señales del top 10 del Laboratorio de estrategias BTC (velas de 1 hora, simulación).' }); } }
if (!st.chats.length && !DRY) { console.log('Nadie le escribió al bot todavía.'); fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); process.exit(0); }

// 4) Calcular igual que el tablero (orden por % de acierto)
const { rows, src } = await candles(), now = Date.now();
const closed = rows.filter(k => k[0] + CFG.ms <= now), live = rows.find(k => k[0] + CFG.ms > now) || closed.at(-1);
const d = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of closed) { d.t.push(k[0]); d.o.push(k[1]); d.h.push(k[2]); d.l.push(k[3]); d.c.push(k[4]); d.v.push(k[5]); }
const I = indicators(d); I.t = d.t; I.ms = CFG.ms;
const res = S.map(s => run(s, I, { ...CFG, tf: CFG.tf200 }, { h: live[2], l: live[3], c: live[4] }));
res.sort((x, y) => { const qa = x.trades.length >= CFG.mt, qb = y.trades.length >= CFG.mt; if (qa !== qb) return qb - qa; return y.wr - x.wr || y.pnl - x.pnl; });
const FEE_ = 0.05, d100 = v => (v >= 0 ? '+' : '−') + 'US$' + Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = x => '$' + Math.round(x).toLocaleString('es-AR');
const prev = st.pos || {}, cur = {}, msgs = [];
const hora = ms => new Date(ms).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const fmt = (r, i) => { const p = r.pos, liq = p.e * (1 - p.dir / r.lev);
  return [p.dir === 1 ? '🟢 COMPRA' : '🔴 VENTA',
    `Estrategia: #${i + 1} ${r.st.name}`,
    `Acierto: ${r.wr.toFixed(0)}%`,
    `Apalancamiento recomendado: x${r.lev}`,
    `Inicio: ${hora(p.et)}`,
    `Fin (a más tardar): ${hora(p.until)}`,
    `Aciertos: ${r.w} · Fallos: ${r.f}`,
    `Stop loss: ${usd(p.sl)} · Take profit: ${usd(p.tp)}`,
    `(Entrada ${usd(p.e)} · liquidación aprox. ${usd(liq)})`].join('\n'); };
res.forEach((r, i) => {
  const key = r.pos ? r.pos.dir + ':' + r.pos.et : '0'; cur[r.st.name] = key;
  if (i >= CFG.top || prev[r.st.name] === undefined || prev[r.st.name] === key) return;
  if (r.pos) { msgs.push(fmt(r, i)); (st.seg ||= []).push({ n: r.st.name, et: r.pos.et, dir: r.pos.dir, e: r.pos.e, lev: r.lev, sent: Date.now(), upd: false, hit: false }); }
  else { const t = r.trades.at(-1), sg = (st.seg || []).find(x => x.n === r.st.name && t && x.et === t.et); msgs.push(`⚪ EN ESPERA\nEstrategia: #${i + 1} ${r.st.name}\nCerró por ${t ? t.why.toLowerCase() : '—'}${t ? `\nResultado con US$100: ${d100(t.p)} sin apalancar · ${d100(Math.max(-100, t.p * (sg ? sg.lev : r.lev)))} con x${sg ? sg.lev : r.lev}` : ''}`); if (sg) sg.done = true; }
});
if (nuevos.length) { const resumen = res.slice(0, CFG.top).map((r, i) => `#${i + 1} ${r.st.name} (${r.wr.toFixed(0)}%): ${r.pos ? (r.pos.dir === 1 ? '🟢 COMPRAR x' : '🔴 VENDER x') + r.lev + ' desde ' + usd(r.pos.e) : '⚪ en espera'}`).join('\n');
  for (const id of nuevos) await tg('sendMessage', { chat_id: id, text: `Estado actual del top 10 · BTC ${usd(live[4])}\n\n${resumen}\n\nDesde ahora te aviso cada vez que alguna cambie de señal. Simulación, no es consejo financiero.` }); }
// 4b) Seguimiento de las señales avisadas: a los ~30 min y al llegar a ±US$10 (con el apalancamiento sugerido)
// 4a) Modo alto acierto: velas de 4 h, stop 4 ATR, objetivo 1 ATR. Sólo estrategias con 80% o más de acierto y 15+ operaciones.
const HA = { ms: 144e5, sl: 4, tp: 1, mx: 48, mt: 15, dir: 'both', tf: false, minWr: 80 }, haMsgs = [];
let resHA = [];
try {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=4h&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), r4 = y.concat(x).map(k => k.slice(0, 6).map(Number)), c4 = r4.filter(k => k[0] + HA.ms <= Date.now()), l4 = r4.find(k => k[0] + HA.ms > Date.now()) || c4.at(-1);
  const q = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of c4) { q.t.push(k[0]); q.o.push(k[1]); q.h.push(k[2]); q.l.push(k[3]); q.c.push(k[4]); q.v.push(k[5]); }
  const J = indicators(q); J.t = q.t; J.ms = HA.ms;
  resHA = S.map(s => run(s, J, HA, { h: l4[2], l: l4[3], c: l4[4] })).filter(r => r.trades.length >= HA.mt && r.wr >= HA.minWr).sort((p, q) => q.wr - p.wr);
  const hp = st.hpos || {}, hc = {};
  for (const r of resHA) {
    const key = r.pos ? r.pos.dir + ':' + r.pos.et : '0'; hc[r.st.name] = key;
    if (hp[r.st.name] === undefined || hp[r.st.name] === key || !r.pos) continue;
    const p = r.pos, e = t => t.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
    haMsgs.push(['⭐⭐⭐ <b>ALTA PROBABILIDAD DE ACIERTO</b> ⭐⭐⭐', '',
      `<b>${p.dir === 1 ? '🟢🟢 COMPRA' : '🔴🔴 VENTA'}</b>`,
      `<b>Estrategia: ${e(r.st.name)}</b> (velas de 4 h)`,
      `<b>Acierto: ${r.wr.toFixed(0)}%</b>`,
      `Apalancamiento recomendado: x${r.lev}`,
      `Inicio: ${hora(p.et)}`, `Fin (a más tardar): ${hora(p.until)}`,
      `Aciertos: ${r.w} · Fallos: ${r.f}`,
      `Stop loss: ${usd(p.sl)} · Take profit: ${usd(p.tp)}`,
      `(Entrada ${usd(p.e)}. Objetivo cerca y stop lejos: acierta seguido, pero un fallo cuesta como 4 aciertos.)`].join('\n'));
    (st.seg ||= []).push({ n: r.st.name, m: 'ha', et: p.et, dir: p.dir, e: p.e, lev: r.lev, sent: Date.now(), upd: false, hit: false });
  }
  st.hpos = hc;
} catch (e) { console.log('Alto acierto no disponible:', e.message); }
for (const g of st.seg || []) {
  if (g.done) continue;
  const r = (g.m === 'ha' ? resHA : res).find(x => x.st.name === g.n), lev = g.lev, pl = px => Math.max(-100, (g.dir * (px - g.e) / g.e * 100 - FEE_) * lev);
  if (!r || !r.pos || r.pos.et !== g.et) { const t = r && r.trades.find(x => x.et === g.et);
    if (t) msgs.push(`🏁 RESULTADO FINAL · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} · cerró por ${t.why.toLowerCase()}\nCon US$100: ${d100(t.p)} sin apalancar · ${d100(Math.max(-100, t.p * lev))} con x${lev}`);
    g.done = true; continue; }
  // ¿tocó ±US$10 desde la entrada? (recorre las velas en orden)
  if (!g.hit) for (const k of rows.filter(k => k[0] + CFG.ms > g.et)) { const lo = pl(g.dir === 1 ? k[3] : k[2]), hi = pl(g.dir === 1 ? k[2] : k[3]);
    if (lo <= -10) { g.hit = true; msgs.push(`⚠️ LLEGÓ A −US$10 · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} con x${lev}: con US$100 ya perdería unos $10.\nAhora: ${usd(live[4])} → ${d100(pl(live[4]))} con x${lev}`); break; }
    if (hi >= 10) { g.hit = true; msgs.push(`🎯 LLEGÓ A +US$10 · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} con x${lev}: con US$100 ya ganaría unos $10.\nAhora: ${usd(live[4])} → ${d100(pl(live[4]))} con x${lev}`); break; } }
  if (!g.upd && Date.now() - g.sent >= 25 * 60e3) { g.upd = true; const m = Math.round((Date.now() - g.sent) / 60e3);
    msgs.push(`⏱ SEGUIMIENTO (${m} min después del aviso) · ${g.n}\n${g.dir === 1 ? 'COMPRA' : 'VENTA'} desde ${usd(g.e)} · ahora ${usd(live[4])}\nCon US$100: ${d100(g.dir * (live[4] - g.e) / g.e * 100 - FEE_)} sin apalancar · ${d100(pl(live[4]))} con x${lev}`); }
}
st.seg = (st.seg || []).filter(g => !g.done && Date.now() - g.sent < 3 * 864e5);
// 5) Consenso en velas de 15 min: diferencia entre estrategias comprando y vendiendo
try {
  const u = e => `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=1000${e ? '&endTime=' + e : ''}`;
  const x = await getJ(u()), y = await getJ(u(x[0][0] - 1)), m15 = 9e5, r15 = y.concat(x).map(k => k.slice(0, 6).map(Number)).filter(k => k[0] + m15 <= Date.now());
  const q = { t: [], o: [], h: [], l: [], c: [], v: [] }; for (const k of r15) { q.t.push(k[0]); q.o.push(k[1]); q.h.push(k[2]); q.l.push(k[3]); q.c.push(k[4]); q.v.push(k[5]); }
  const J = indicators(q); J.t = q.t; J.ms = m15;
  let nb = 0, ns = 0; for (const s of S) { const r = run(s, J, { ...CFG, tf: false }, null); if (r.pos?.dir === 1) nb++; else if (r.pos?.dir === -1) ns++; }
  const df = nb - ns, est = df >= 5 ? 1 : df <= -5 ? -1 : 0;
  if (st.cons !== undefined && est !== 0 && est !== st.cons)
    msgs.unshift(`${est === 1 ? '🟢🟢 CONSENSO DE COMPRA' : '🔴🔴 CONSENSO DE VENTA'} (velas de 15 min)\n${nb} estrategias comprando y ${ns} vendiendo: diferencia ${df > 0 ? '+' : ''}${df}.\nEn la prueba con datos reales, entrar con diferencia de 5 o más acertó 37,5%. Señal extra, no garantía.`);
  st.cons = est; st.consDf = df;
} catch (e) { console.log('Consenso no disponible:', e.message); }
st.pos = cur; st.last = new Date().toISOString(); st.src = src;
if (process.env.PRUEBA === 'si') { const k = res.findIndex(r => r.pos); if (k >= 0) msgs.push('🧪 MENSAJE DE PRUEBA (formato nuevo)\n\n' + fmt(res[k], k)); }
for (const t of haMsgs) for (const id of st.chats) await tg('sendMessage', { chat_id: id, text: `BTC ${usd(live[4])} · simulación, no es consejo financiero\n\n` + t, parse_mode: 'HTML' });
if (msgs.length) for (const id of st.chats) await tg('sendMessage', { chat_id: id, text: `BTC ${usd(live[4])} · señales nuevas (simulación, no es consejo financiero)\n\n` + msgs.join('\n\n') });
console.log(src, closed.length, 'velas;', msgs.length, 'mensajes;', haMsgs.length, 'de alto acierto;', resHA.length, 'estrategias calificadas:', resHA.map(r => r.st.name + ' ' + r.wr.toFixed(0) + '%' + (r.pos ? (r.pos.dir === 1 ? ' COMPRA' : ' VENTA') : '')).join(' | '));
if (DRY) { console.log('TOP10 (1 h):\n' + res.slice(0, CFG.top).map((r, i) => `#${i + 1} ${r.st.name} ${r.wr.toFixed(0)}% ${r.pos ? (r.pos.dir === 1 ? 'COMPRA' : 'VENTA') + ' desde ' + hora(r.pos.et) : 'espera'}`).join('\n') + `\nTotal 1 h: ${res.filter(r => r.pos?.dir === 1).length} comprando, ${res.filter(r => r.pos?.dir === -1).length} vendiendo · consenso 15m ${st.consDf}`); process.exit(0); }
fs.writeFileSync(STATE, JSON.stringify(st, null, 1));
