// Baja velas de 1 h de varios mercados y las deja en el log comprimidas (gzip + base64) para analizarlas fuera de GitHub.
import zlib from 'node:zlib';
const UA={'user-agent':'Mozilla/5.0'},now=Date.now(),out={now,y:{},hl:{},okx:{}};
const J=async(u,o={})=>{for(let k=0;;k++){try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(25000),...o});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}catch(e){if(k>2)throw e;await new Promise(s=>setTimeout(s,1500*(k+1)))}}};
const yh=async(k,s)=>{const r=(await J(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1h&range=730d`)).chart.result[0],q=r.indicators.quote[0];out.y[k]=r.timestamp.map((t,i)=>[t*1e3,...['open','high','low','close','volume'].map(f=>q[f][i]==null?null:+q[f][i].toPrecision(8))]).filter(x=>x[4]!=null&&x[1]!=null)};
const btc=async()=>{const d=Date.UTC(2024,7,1),ini=[];for(let t=d;t<now;t+=36e8)ini.push(t);out.y.BTC=(await Promise.all(ini.map(t=>J(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=1000&startTime=${t}&endTime=${t+36e8-1}`)))).flat().map(k=>k.slice(0,6).map(Number))};
const hl=async c=>{out.hl[c]=(await J('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin:'xyz:'+c,interval:'1h',startTime:now-5000*36e5,endTime:now}})})).map(k=>[k.t,+k.o,+k.h,+k.l,+k.c,+k.v])};
const okx=async s=>{out.okx[s]=(await J(`https://www.okx.com/api/v5/market/candles?instId=${s}&bar=1H&limit=300`)).data.map(k=>k.slice(0,6).map(Number)).reverse()};
const T=[btc(),...Object.entries({ORO:'GC=F',PET:'CL=F',COB:'HG=F',SP:'ES=F',NDX:'NQ=F',EUR:'EURUSD=X',DAX:'^GDAXI',PLA:'SI=F'}).map(([k,s])=>yh(k,s)),...['GOLD','CL','COPPER','SP500','XYZ100','EUR'].map(hl),...['XAU-USDT-SWAP','CL-USDT-SWAP','XCU-USDT-SWAP','US500-USDT-SWAP','US100-USDT-SWAP'].map(okx)];
for(const r of await Promise.allSettled(T))if(r.status==='rejected')console.log('## falla',r.reason.message);
for(const g of ['y','hl','okx'])for(const k in out[g])console.log('##',g,k,out[g][k].length,new Date(out[g][k][0][0]).toISOString());
const b=zlib.gzipSync(JSON.stringify(out),{level:9}).toString('base64');
for(let i=0;i<b.length;i+=8000)console.log('VELAS '+b.slice(i,i+8000));
