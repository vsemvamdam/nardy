import {waitMedia} from './wait-media.js'
// Offline interoperability fixture. No camera or microphone is requested.
import {chromium,webkit,firefox} from 'playwright'
import {readFileSync} from 'node:fs'
import {sqlite} from '../src/sqlite.js'
import {handle} from '../src/server.js'
const db=sqlite(),url='http://127.0.0.1:4173'
let code
async function send(user,op,data={}) {
 const req=new Request(url+'/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':String(user).repeat(64)},body:JSON.stringify({code,op,...data})})
 const res=await handle(req,db,null,{ICE_SERVERS_JSON:process.env.ICE_SERVERS_JSON})
 const value=await res.json()
 if(!res.ok)throw Error(op+'/'+value.error)
 return value
}
const engine=process.env.MIXED==='firefox'?firefox:webkit
const browsers=[await chromium.launch(),await engine.launch(engine===firefox?{firefoxUserPrefs:{'media.peerconnection.ice.loopback':true}}:{})]
const errors=[]
try{
 code=(await send(1,'create',{id:'nardy',bots:[0,0]})).code
 await send(2,'join')
 const pages=await Promise.all(browsers.map(async(b,i)=>{
  const page=await b.newPage({viewport:{width:320,height:568},hasTouch:true})
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style><main></main>'}))
  page.on('pageerror',err=>errors.push(err.name))
  await page.goto(url)
  await page.evaluate(()=>{
   window.calls=[]
   const fake=async opts=>{
    if(opts.audio){
     const ac=new AudioContext(),tone=ac.createOscillator(),dst=ac.createMediaStreamDestination()
     window.ac=ac;window.source=tone;window.dst=dst
     const zero=ac.createGain();zero.gain.value=0;tone.connect(zero).connect(ac.destination)
     tone.connect(dst);tone.start()
     await ac.resume()
     return dst.stream
    }else{
     const img=document.createElement('canvas');img.width=320;img.height=220
     const context=img.getContext('2d')
     setInterval(()=>{context.fillStyle=Date.now()%500>250?'red':'green';context.fillRect(0,0,320,220)},100)
     return img.captureStream(10)
    }
   }
   Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake}})
   window.RTCPeerConnection=class extends window.RTCPeerConnection{constructor(opts){super(opts);window.calls.push(this)}}
  })
  await page.exposeFunction('rpc',(op,data)=>send(i+1,op,data))
  await page.addScriptTag({content:readFileSync('src/video.js','utf8').replace('export function video','window.video=function video')})
  await page.evaluate(async()=>{
   let cursor=0
   async function request(op,data) {
    const next=await window.rpc(op,{...data,cursor})
    if(next.members){
     window.controller.update(next)
     for(const msg of next.signals)cursor=Math.max(cursor,msg.num)
    }
    return next
   }
   window.controller=window.video(document.querySelector('main'),request,'ru',msg=>console.error(msg))
   await request('poll',{})
   window.poll=setInterval(()=>request('poll',{}),380)
  })
  page.setDefaultTimeout(18000)
  return page
 }))
 const check=(page,kind)=>waitMedia(page,async k=>{
  const pc=window.calls.find(c=>c.connectionState==='connected')
  const media=document.querySelector('.vc-peer:not(.me) '+k)
  if(!pc||!media||media.paused||media.currentTime<.25)return false
  const inbound=[...(await pc.getStats()).values()].find(r=>r.type==='inbound-rtp'&&r.kind===k)
  return inbound?.packetsReceived>5&&(k==='video'?media.videoWidth>0:inbound.totalAudioEnergy>0)
 },kind,{polling:250})
 for(const kind of ['audio','video']){
  await Promise.all(pages.map(p=>p.locator('[data-kind='+kind+']').tap()))
  await Promise.all(pages.map(async p=>{
   if(kind==='audio'){
    await p.waitForSelector('.vc-peer:not(.me):not(.pending)')
    if(await p.locator('.vc-play').isVisible())await p.locator('.vc-play').tap()
   }
   await check(p,kind)
  }))
  console.log('Chromium ↔',engine.name(),kind,'incoming RTP and playback OK')
 }
 for(const p of pages)await p.evaluate(()=>{clearInterval(window.poll);window.controller.destroy()})
 if(errors.length)throw Error(errors.join(', '))
}finally{
 await Promise.all(browsers.map(b=>b.close()))
 db.close()
}
