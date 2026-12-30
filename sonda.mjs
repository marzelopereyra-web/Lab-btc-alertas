// Qué fuentes de precios de otros mercados se pueden leer desde un navegador (CORS) y qué ofrecen.
import {execFileSync} from 'node:child_process';
function c(n,u,body,f){try{const a=['-sS','-m','20','-D','-','-o','/tmp/b','-H','Origin: null','-H','User-Agent: Mozilla/5.0',...(body?['-X','POST','-H','Content-Type: application/json','-d',JSON.stringify(body)]:[]),u];const h=execFileSync('curl',a).toString();const t=execFileSync('cat',['/tmp/b'],{maxBuffer:1e9}).toString();let x;try{x=f(JSON.parse(t))}catch(e){x=t.slice(0,120)}console.log('##',n,(h.match(/HTTP\S* \d+/g)||[]).at(-1),'CORS',(h.match(/access-control-allow-origin: .*/i)||['no'])[0].trim(),x)}catch(e){console.log('##',n,'ERR',e.message.slice(0,100))}}
const n=j=>JSON.stringify(j).slice(0,160);
c('okx','https://www.okx.com/api/v5/market/candles?instId=XAU-USDT-SWAP&bar=1H&limit=2',null,n);
c('kraken xStocks','https://api.kraken.com/0/public/AssetPairs?aclass_base=tokenized_asset',null,j=>Object.keys(j.result).filter(x=>/SPY|QQQ|NVDA|GLD|TSLA|USO/.test(x)).join(' '));
c('kraken fx','https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=60',null,j=>JSON.stringify(j).slice(0,120));
c('gate','https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract=XAU_USDT&interval=1h&limit=2',null,n);
c('bitget','https://api.bitget.com/api/v2/mix/market/candles?symbol=XAUUSDT&productType=usdt-futures&granularity=1H&limit=2',null,n);
c('mexc','https://contract.mexc.com/api/v1/contract/kline/XAU_USDT?interval=Min60',null,n);
c('hl dexs','https://api.hyperliquid.xyz/info',{type:'perpDexs'},j=>j.map(x=>x&&x.name).join(' '));
for(const d of ['xyz','flx','km','cash','vntl'])c('hl '+d,'https://api.hyperliquid.xyz/info',{type:'metaAndAssetCtxs',dex:d},j=>j[0].universe.map((x,i)=>x.name+(x.isDelisted?'(X)':'')+':'+Math.round(j[1][i].dayNtlVlm/1e6)+'M').join(' '));
const now=Date.now();
for(const k of ['GOLD','CL','SP500','XYZ100','EUR','NVDA','GER40','COPPER'])for(const iv of ['1h','1d'])c('hl vela '+k+iv,'https://api.hyperliquid.xyz/info',{type:'candleSnapshot',req:{coin:'xyz:'+k,interval:iv,startTime:now-400*864e5,endTime:now}},j=>j.length+' desde '+new Date(j[0].t).toISOString()+' '+JSON.stringify(j.at(-1)));
