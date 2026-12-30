// Prueba de fuentes de datos para otros mercados (oro, petróleo, índices, acciones, divisas).
const H={'user-agent':'Mozilla/5.0',origin:'null'};
async function g(n,u,f){try{const r=await fetch(u,{headers:H,signal:AbortSignal.timeout(20000)});const t=await r.text();let x;try{x=f(JSON.parse(t))}catch(e){x=t.slice(0,150)}console.log('##',n,r.status,'CORS',r.headers.get('access-control-allow-origin'),x)}catch(e){console.log('##',n,'ERR',e.message)}}
const nc=/^(XA|XPT|XPD|CL|BZ|NG|NATGAS|COPPER|HG|SPX|SPY|QQQ|NDX|NAS|US|DAX|GER|EWG|JP|EUR|GBP|JPY|TSLA|NVDA|AAPL|MSFT|META|AMZN|GOOG|WTI|BRENT|USO|DJ|DIA|IWM|CORN|WHEAT|SOY|COFFEE|COCOA|SUGAR|HK|KR|CORE)/;
await g('fapi info','https://fapi.binance.com/fapi/v1/exchangeInfo',j=>j.symbols.filter(s=>s.contractType!=='PERPETUAL'||s.underlyingType!=='COIN').map(s=>[s.symbol,s.underlyingType,s.status,new Date(s.onboardDate).toISOString().slice(0,10)].join(':')).join(' '));
await g('fapi XAU','https://fapi.binance.com/fapi/v1/klines?symbol=XAUUSDT&interval=1h&limit=2',j=>JSON.stringify(j));
await g('spot PAXG','https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=1h&limit=2',j=>JSON.stringify(j).slice(0,200));
await g('okx','https://www.okx.com/api/v5/public/instruments?instType=SWAP',j=>j.data.filter(s=>nc.test(s.instId)||(s.instCategory&&s.instCategory!=='1')).map(s=>s.instId+':'+s.instCategory+':'+new Date(+s.listTime).toISOString().slice(0,10)).join(' '));
await g('okx XAU','https://www.okx.com/api/v5/market/candles?instId=XAU-USDT-SWAP&bar=1H&limit=2',j=>JSON.stringify(j));
await g('bybit','https://api.bybit.com/v5/market/instruments-info?category=linear&limit=1000',j=>j.result.list.filter(s=>nc.test(s.symbol)).map(s=>s.symbol+':'+new Date(+s.launchTime).toISOString().slice(0,10)).join(' '));
await g('bybit XAU','https://api.bybit.com/v5/market/kline?category=linear&symbol=XAUUSDT&interval=60&limit=2',j=>JSON.stringify(j));
for(const s of ['GC=F','SI=F','CL=F','ES=F','NQ=F','^GDAXI','EURUSD=X','ZW=F','ZS=F','CT=F','KC=F','NG=F','HG=F','ZB=F','YM=F','JPY=X','NVDA','BTC-USD'])await g('yahoo '+s,`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1h&range=730d`,j=>{const r=j.chart.result[0];return r.timestamp.length+' velas desde '+new Date(r.timestamp[0]*1e3).toISOString()});
