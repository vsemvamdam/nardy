import {waitMedia} from './wait-media.js'
// Requires the same disposable dependency as rtc-stage.js:
// npm install --prefix .cache/ice --ignore-scripts node-turn@0.0.6
// No hardware, real room, public relay, SDP logs or recordings.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {chromium,webkit} from 'playwright'
import {sqlite} from '../src/sqlite.js'
import {handle} from '../src/server.js'
const Turn=createRequire(new URL('../.cache/ice/package.json',import.meta.url))('node-turn')
const pass=randomUUID(),url='http://127.0.0.1:4178',db=sqlite()
const coturn=process.env.VSEM_TEST_TURN_KEY
const relay=coturn?null:new Turn({listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],listeningPort:4178,
 authMech:'long-term',credentials:{temporary:pass},debugLevel:'OFF'})
const env={ICE_SERVERS_JSON:JSON.stringify([coturn?
 {urls:'turn:172.29.194.5:3478?transport='+process.env.VSEM_TEST_TURN_PROTO,sharedSecret:readFileSync(coturn,'utf8').trim()}:
 {urls:'turn:127.0.0.1:4178',username:'temporary',credential:pass}])}
const errors=[],browsers=[]
let code
async function send(user,op,data={}){
 const req=new Request(url+'/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':String(user).repeat(64)},body:JSON.stringify({code,op,...data})})
 const res=await handle(req,db,null,env)
 const value=await res.json()
 if(!res.ok)throw Error(op+'/'+value.error)
 return value
}
async function mount(page,language){
 await page.goto(url)
 await page.addStyleTag({path:'public/club.css'})
 await page.addScriptTag({content:readFileSync('src/video.js','utf8').replace('export function video','window.video=function video')})
 await page.evaluate(async lang=>{
  window.calls=[];window.tracks=[];window.iceCount=0
  window.RTCPeerConnection=class extends window.RTCPeerConnection{
   constructor(opts){super(opts);window.calls.push(this)}
  }
  const getUserMedia=async opts=>{
   let stream
   if(opts.audio){
    const ac=new AudioContext(),osc=ac.createOscillator(),dst=ac.createMediaStreamDestination()
    const zero=ac.createGain();zero.gain.value=0
    osc.connect(zero).connect(ac.destination);osc.connect(dst);osc.start()
    await ac.resume()
    window.tone={ac,osc,dst};stream=dst.stream
   }else{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    canvas.width=300;canvas.height=180
    window.animated=setInterval(()=>{ctx.fillStyle=Date.now()%500>250?'green':'blue';ctx.fillRect(0,0,300,180)},100)
    stream=canvas.captureStream(10)
   }
   window.tracks.push(...stream.getTracks())
   return stream
  }
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia}})
  let cursor=0
  async function request(op,data){
   if(op==='ice'){
    window.iceCount++
    if(window.iceMode==='held')await new Promise(resolve=>{window.release=resolve})
    if(window.iceMode==='empty')return []
   }
   const next=await window.rpc(op,{...data,cursor})
   if(next.members){
    window.ctrl.update(next)
    for(const signal of next.signals)cursor=Math.max(cursor,signal.num)
   }
   return next
  }
  window.ctrl=window.video(document.querySelector('main'),request,lang,msg=>console.error(msg))
  await request('poll',{})
  window.poll=setInterval(()=>request('poll',{}),330)
 },language)
}
const tap=(p,selector)=>p.locator(selector).tap()
async function check(p,forced=true){
 await p.waitForSelector('.vc-peer:not(.me):not(.pending)')
 if(await p.locator('.vc-play').isVisible())await tap(p,'.vc-play')
 await waitMedia(p,async only=>{
  const pc=window.calls.findLast(item=>item.connectionState!=='closed')
  if(!pc||pc.connectionState!=='connected')return false
  const media=kind=>document.querySelector('.vc-peer:not(.me) '+kind)
  if(media('audio')?.paused||!media('video')?.videoWidth)return false
  const stats=await pc.getStats(),rows=[...stats.values()]
  const inbound=kind=>rows.find(x=>x.type==='inbound-rtp'&&x.kind===kind)
  const pair=rows.find(x=>x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')
  const local=stats.get(pair?.localCandidateId),peer=stats.get(pair?.remoteCandidateId)
  return (!only||(pc.getConfiguration().iceTransportPolicy==='relay'&&local?.candidateType==='relay'&&peer?.candidateType==='relay'))&&inbound('audio')?.totalAudioEnergy>0&&inbound('video')?.framesDecoded>3
 },forced,{polling:250})
}
let passed=false
try{
 relay?.start()
 code=(await send(1,'create',{id:'chess',bots:[0,0]})).code
 await send(2,'join')
 browsers.push(await chromium.launch())
 browsers.push(await (coturn?chromium:webkit).launch())
 const pages=await Promise.all(browsers.map(async (browser,i)=>{
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
  await p.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<meta name=viewport content="width=device-width,initial-scale=1"><main></main>'}))
  p.on('pageerror',e=>errors.push(e.name))
  p.setDefaultTimeout(22000)
  await p.exposeFunction('rpc',(op,data)=>send(i+1,op,data))
  await mount(p,i?'en':'ru')
  return p
 }))
 const both=fn=>Promise.all(pages.map(fn))
 const join=async p=>{
  await tap(p,'[data-kind=audio]')
  await tap(p,'[data-kind=video]')
 }
 await both(join)
 await both(p=>check(p,false))
 await both(async p=>{
  await tap(p,'.vc-options')
  assert(!await p.isChecked('.vc-relay'))
  await p.locator('.vc-relay').check()
  await p.waitForSelector('.vc-dialog',{state:'hidden'})
 })
 await both(p=>check(p))
 await both(async(p,index)=>{
  await tap(p,'.vc-options')
  await p.waitForFunction(label=>document.querySelector('.vc-path').textContent.includes(label),index?'Via TURN':'Через TURN')
  assert(await p.isChecked('.vc-relay'))
  assert.equal(await p.locator('.vc-test').innerText(),index?'Test TURN':'Проверить TURN')
  await p.evaluate(()=>{
   window.prior={pc:window.calls.at(-1),count:window.calls.length,ice:window.iceCount}
   const button=document.querySelector('.vc-test')
   button.click();button.click()
  })
  await p.waitForSelector('.vc-result[data-state=received]')
  assert(await p.evaluate(()=>{
   const probe=window.calls.at(-1)
   return window.iceCount===window.prior.ice+1&&window.calls.length===window.prior.count+1&&
    window.prior.pc.connectionState==='connected'&&probe.connectionState==='closed'&&
    !probe.getSenders().some(s=>s.track)&&window.tracks.length===2
  }))
  const text=await p.locator('.vc-result').textContent()
  assert.match(text,index?/Relay address received/ : /Получен адрес ретранслятора/)
  assert(!text.includes(pass)&&!text.includes('127.0.0.1')&&!text.includes('temporary'))
  await p.evaluate(()=>{window.iceMode='empty'})
  await tap(p,'.vc-test')
  await p.waitForSelector('.vc-result[data-state=missing]')
  assert(await p.evaluate(()=>window.prior.pc.connectionState==='connected'&&window.tracks.length===2))
  for(const [width,height] of [[568,320],[320,568]]){
   await p.setViewportSize({width,height})
   await p.waitForFunction(()=>{const d=document.querySelector('.vc-dialog');return d.clientWidth+1>=d.scrollWidth&&document.body.scrollWidth<=innerWidth})
  }
  await p.evaluate(()=>{window.iceMode='held'})
  await tap(p,'.vc-test')
  await p.waitForSelector('.vc-result[data-state=checking]')
  await tap(p,'.vc-close')
  await p.evaluate(()=>{window.iceMode=null;window.release()})
  await p.waitForTimeout(250)
  assert(await p.evaluate(()=>!document.querySelector('.vc-result').textContent&&window.calls.length===window.prior.count+1&&window.prior.pc.connectionState==='connected'))
 })
 console.log('PASS · Chromium ↔ '+(coturn?'Chromium':'WebKit')+', mobile relay control and negotiated TURN path in both directions')
 console.log('PASS · standalone TURN allocation, empty config, cancellation, no parallel request, leaked address or new capture')
 // Simulate an abrupt transport loss without changing the ICE config.
 await both(p=>p.evaluate(()=>{
  const pc=window.calls.findLast(item=>item.connectionState!=='closed')
  pc.close();pc.dispatchEvent(new Event('connectionstatechange'))
  window.dispatchEvent(new Event('online'))
 }))
 await both(p=>check(p))
 await both(async p=>assert(await p.evaluate(()=>window.tracks.length===2&&window.tracks.every(t=>t.readyState==='live'))))
 console.log('PASS · closed transports replaced, no duplicate device capture')
 const b=pages[1]
 await mount(b,'en')
 assert.equal(await b.locator('video').count(),0)
 assert.equal(await b.evaluate(()=>window.tracks.length),0)
 await join(b)
 await both(p=>check(p))
 await tap(b,'.vc-options')
 assert(await b.isChecked('.vc-relay'))
 await b.locator('.vc-relay').uncheck()
 await b.waitForFunction(()=>window.calls.at(-1).getConfiguration().iceTransportPolicy==='all')
 await both(p=>check(p,false))
 console.log('PASS · browser reload, explicit consent, retained relay preference, return to automatic mode')
 await both(async p=>assert(await p.evaluate(()=>{
  clearInterval(window.poll);clearInterval(window.animated);window.ctrl.destroy()
  return window.tracks.every(t=>t.readyState==='ended')&&window.calls.every(pc=>pc.connectionState==='closed')
 })))
 assert.deepEqual(errors,[])
 passed=true
}catch(e){console.error(e.message.split('\n').slice(0,3).join('\n'),e.stack.split('\n').find(s=>s.includes('call-recovery.js')))}
finally{
 await Promise.all(browsers.map(b=>b.close()))
 relay?.stop();db.close()
 process.exit(passed?0:1)
}
