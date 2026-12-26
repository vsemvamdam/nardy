import {waitMedia} from './wait-media.js'
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import {sqlite} from '../src/sqlite.js'
import {handle} from '../src/server.js'
import assert from 'node:assert/strict'

// A synthetic device is compulsory here. No real microphone or camera.
const n=Number(process.env.PEERS||2)
const db=sqlite(),errors=[]
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream=device-count=4','--use-fake-ui-for-media-stream']})
const url='http://127.0.0.1:4173'
let code
async function send(user,op,data={}) {
 const req=new Request(url+'/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':String(user).repeat(64)},body:JSON.stringify({code,op,...data})})
 const res=await handle(req,db,null,{ICE_SERVERS_JSON:process.env.ICE_SERVERS_JSON||'[]'})
 const value=await res.json()
 if(!res.ok)throw Error(op+'/'+value.error)
 return value
}
try{
 const created=await send(1,'create',{id:'poker',opts:{n},bots:Array(n).fill(0)})
 code=created.code
 for(let i=2;i<=n;i++)await send(i,'join')
 const pages=await Promise.all(Array.from({length:n},async(_,i)=>{
  const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true})
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style><main></main>'}))
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.goto(url)
  await page.evaluate(()=>{
   window.calls=[];window.acquired=[]
   const acquire=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
   navigator.mediaDevices.getUserMedia=async opts=>{
    const stream=await acquire(opts)
    window.acquired.push(...stream.getTracks())
    return stream
   }
   window.RTCPeerConnection=class extends window.RTCPeerConnection{
    constructor(...args){super(...args);window.calls.push(this)}
   }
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
  assert.equal(await page.locator('video').count(),0)
  return page
 }))
 const assertMobile=async page=>{
  assert(await page.evaluate(()=>{
   const buttons=[...document.querySelectorAll('.vc-controls button:not([hidden])')]
   return document.body.scrollWidth<=innerWidth&&buttons.every(b=>{
    const r=b.getBoundingClientRect()
    return r.left>=0&&r.right<=innerWidth&&r.height>=44&&r.width>=44&&b.getAttribute('aria-label')
   })&&document.querySelector('.vg-call').getBoundingClientRect().height<=56
  }))
 }
 await assertMobile(pages[0])
 await Promise.all(pages.map(p=>p.locator('[data-kind=audio]').tap()))
 await Promise.all(pages.map(p=>p.waitForFunction(count=>document.querySelectorAll('.vc-peer:not(.pending)').length===count,n,{timeout:26000})))
 const audioLive=async p=>waitMedia(p,async expected=>{
  const elements=[...document.querySelectorAll('.vc-peer:not(.me) audio')]
  const calls=window.calls.filter(c=>c.connectionState==='connected')
  if(elements.length!==expected||calls.length!==expected||!elements.every(el=>el.currentTime>.2&&!el.paused&&!el.muted))return false
  const samples=await Promise.all(calls.map(async pc=>[...(await pc.getStats()).values()].some(s=>
   s.type==='inbound-rtp'&&s.kind==='audio'&&s.packetsReceived>5&&s.totalSamplesReceived>1000&&s.totalAudioEnergy>0)))
  return samples.every(Boolean)
 },n-1,{timeout:18000,polling:300})
 await Promise.all(pages.map(audioLive))
 console.log('Audio before any camera · playing elements with nonzero energy',n*(n-1))
 await assertMobile(pages[0])
 await pages[0].setViewportSize({width:568,height:320})
 await assertMobile(pages[0])
 await pages[0].setViewportSize({width:320,height:568})
 const camera=pages[0].locator('[data-kind=video]')
 await camera.click()
 await Promise.all(pages.slice(1).map(p=>p.waitForFunction(()=>[...document.querySelectorAll('.vc-peer:not(.me) video')].some(v=>v.videoWidth>0),null,{timeout:10000})))
 console.log('Video decoded by',n-1,'peers')
 await pages[1].locator('.vc-peer:not(.me):not(.voice)').first().tap()
 await pages[1].waitForFunction(()=>document.querySelector('.vc-dialog video')?.videoWidth>0)
 await pages[1].locator('.vc-close').tap()
 await assertMobile(pages[0])
 if(n===2){
  const page=pages[0],selector='[data-device=video]'
  await page.locator('.vc-options').tap()
  await page.locator(selector).waitFor()
  const old=await page.locator(selector).inputValue()
  // Chromium fake devices 0 and 3 model standard I420 cameras.
  // Index 1 is a 16-bit depth sensor and index 2 uses MJPEG.
  const other=await page.locator(selector).evaluate(el=>[el.options[0],el.options[3]].find(o=>o&&o.value!==el.value)?.value)
  assert(other&&other!==old)
  await page.locator(selector).selectOption(other)
  await page.waitForFunction(id=>document.querySelector('.me video').srcObject.getVideoTracks()[0]?.getSettings().deviceId===id,other)
  assert(await page.evaluate(()=>window.acquired.filter(t=>t.kind==='video'&&t.readyState==='ended').length===1))
  await page.locator('.vc-close').tap()
  await page.waitForFunction(id=>window.calls.some(pc=>pc.connectionState==='connected'&&
   pc.getSenders().some(s=>s.track?.kind==='video'&&s.track.getSettings().deviceId===id)),other)
  const decoded=async()=>{
   const pc=window.calls.find(c=>c.connectionState==='connected')
   const stat=[...(await pc.getStats()).values()].find(s=>s.type==='inbound-rtp'&&s.kind==='video')
   return stat?.framesDecoded||0
  }
  const beforeSwitch=await pages[1].evaluate(decoded)
  const afterSwitch=await waitMedia(pages[1],async n=>{
   const pc=window.calls.find(c=>c.connectionState==='connected')
   const stat=[...(await pc.getStats()).values()].find(s=>s.type==='inbound-rtp'&&s.kind==='video')
   return stat?.framesDecoded>n+10&&stat.framesDecoded
  },beforeSwitch)
  console.log('Decoded additional frames after camera replacement',afterSwitch-beforeSwitch)
  console.log('Mobile camera switch, old track stopped, zoom and decoded video OK')
 }
 if(n===9&&process.env.ALL_CAMERAS==='1'){
  await Promise.all(pages.slice(1).map(p=>p.locator('[data-kind=video]').tap()))
  await Promise.all(pages.map(p=>waitMedia(p,async()=>{
   const calls=window.calls.filter(c=>c.connectionState==='connected')
   const frames=await Promise.all(calls.map(async pc=>[...(await pc.getStats()).values()].some(s=>s.type==='inbound-rtp'&&s.kind==='video'&&s.framesDecoded>2)))
   return frames.length===8&&frames.every(Boolean)
  },null,{timeout:45000,polling:500})))
  console.log('Decoded video in every direction · 72 inbound streams')
  await Promise.all(pages.slice(1).map(p=>p.locator('[data-kind=video]').tap()))
 }
 await camera.click()
 await pages[0].locator('[data-kind=audio]').click()
 await pages[0].waitForFunction(()=>!document.querySelector('.me video').srcObject.getTracks().length)
 await pages[0].locator('[data-kind=audio]').click()
 await pages[0].locator('.vc-end').click()
 await pages[1].waitForFunction(count=>document.querySelectorAll('video').length===count-1,n)
 const before=await pages[0].evaluate(()=>window.acquired.length)
 await pages[0].locator('.vc-listen').tap()
 await audioLive(pages[0])
 assert.equal(await pages[0].evaluate(()=>window.acquired.length),before)
 await pages[0].locator('[data-kind=audio]').click()
 await pages[1].waitForFunction(count=>document.querySelectorAll('.vc-peer:not(.pending)').length===count,n)
 if(n===2){
  await pages[0].locator('.vc-options').tap()
  await pages[0].locator('.vc-retry').tap()
  await Promise.all(pages.map(audioLive))
  assert(await pages[0].evaluate(()=>window.calls.filter(c=>c.connectionState==='closed').length>=2))
  console.log('Listen only, explicit reconnection and two-way audio recovery OK')
  const proposal=(await send(1,'change',{id:'chess',opts:{n:2}})).proposal
  await send(2,'vote',{token:proposal.token,accept:true})
  await pages[0].waitForTimeout(1000)
  assert.equal(await pages[0].locator('.vc-peer:not(.pending)').count(),2)
  // A replacement tab owns this seat. The older page must release all
  // devices, and a cancelled permission prompt must never re-open them.
  await send(1,'call',{session:'f'.repeat(32)})
  await pages[0].waitForFunction(()=>document.querySelector('.vc-end').hidden&&window.acquired.every(t=>t.readyState==='ended'))
  await pages[0].evaluate(()=>{
   const capture=navigator.mediaDevices.getUserMedia
   navigator.mediaDevices.getUserMedia=async opts=>{
    const stream=await capture(opts)
    await new Promise(resolve=>{window.releasePermission=resolve})
    return stream
   }
  })
  await pages[0].locator('[data-kind=video]').tap()
  await pages[0].waitForFunction(()=>!!window.releasePermission)
  await pages[0].locator('.vc-end').tap()
  await pages[0].evaluate(()=>window.releasePermission())
  await pages[0].waitForFunction(()=>window.acquired.every(t=>t.readyState==='ended'))
  assert.equal(await pages[0].locator('.vc-peer').count(),0)
  console.log('Stale tab and cancelled permission release every track OK')
 }
 for(const p of pages)assert(await p.evaluate(()=>{
  clearInterval(window.poll);window.controller.destroy()
  return window.acquired.every(tr=>tr.readyState==='ended')&&window.calls.every(pc=>pc.connectionState==='closed')
 }))
 assert.deepEqual(errors,[])
 console.log('RTC · synthetic audio/video, device release, leave, rejoin, cleanup OK')
} finally {
 await browser.close()
 db.close()
}
