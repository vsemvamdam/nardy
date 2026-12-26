// Exercise production signalling with fake devices. Never persist IPs, SDP,
// credentials, invite codes, call recordings or participant images.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const origin=process.env.VSEM_LOCAL||'https://nardy-video-chef.ichefi.chatgpt.site/'
assert.match(origin,/^(https:\/\/nardy-video-chef\.ichefi\.chatgpt\.site\/?|http:\/\/127\.0\.0\.1:\d+\/?)$/)
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const players=[],errors=[]
const tap=(p,s)=>p.locator(s).first().tap()
const live=async(p,kind)=>p.waitForFunction(k=>{
 const media=document.querySelector('.vc-peer:not(.me) '+k)
 return media&&!media.paused&&media.currentTime>.25&&(k==='audio'||media.videoWidth>0)
},kind,{timeout:40000})
try{
 for(const width of [320,390]){
  const p=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true,locale:'ru-RU',reducedMotion:'reduce'})
  await p.addInitScript(()=>{
   window.pcs=[]
   window.RTCPeerConnection=class extends window.RTCPeerConnection{
    constructor(opts){super(opts);window.pcs.push(this)}
   }
  })
  p.on('pageerror',e=>errors.push(e.name))
  players.push(p)
 }
 const [a,b]=players
 await a.goto(origin)
 for(const s of ['#game-chess','#mode-friend','#start'])await tap(a,s)
 await a.waitForSelector('#ready')
 await b.goto(a.url())
 await b.waitForSelector('#ready')
 await Promise.all(players.map(p=>tap(p,'#ready')))
 for(const p of players)await p.waitForSelector('#board .vg-grid')
 await Promise.all(players.map(p=>tap(p,'[data-kind=audio]')))
 for(const p of players)await p.waitForSelector('[data-kind=audio][aria-pressed=true]')
 await Promise.all(players.map(async p=>{
  const enable=p.locator('.vc-play')
  await Promise.race([enable.waitFor({timeout:40000}),live(p,'audio')])
  if(await enable.isVisible())await enable.tap()
  await live(p,'audio')
 }))
 console.log('PASS · two-way voice without video')
 await Promise.all(players.map(p=>tap(p,'[data-kind=video]')))
 await Promise.all(players.map(p=>live(p,'video')))
 await tap(a,'[data-square=e2]');await tap(a,'[data-square=e4]')
 await b.waitForSelector('[data-square=e4].occupied')
 for(const p of players){
  const rect=await p.locator('.vc-end').boundingBox()
  assert.ok(rect.x>=0&&rect.x+rect.width<=p.viewportSize().width)
  const stats=await p.evaluate(async()=>{
   const pc=window.pcs.find(x=>x.connectionState==='connected')
   const rows=[...(await pc.getStats()).values()]
   const audio=rows.find(r=>r.type==='inbound-rtp'&&r.kind==='audio')
   const video=rows.find(r=>r.type==='inbound-rtp'&&r.kind==='video')
   const pair=rows.find(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded')
   const path=rows.find(r=>r.id===pair?.localCandidateId)?.candidateType
   return {samples:audio?.totalSamplesReceived,frames:video?.framesDecoded,path}
  })
  assert(stats.samples>0&&stats.frames>0)
  console.log('PASS · media with a confirmed move',stats)
 }
 await tap(a,'[data-kind=video]')
 await a.waitForSelector('[data-kind=video][aria-pressed=false]')
 await live(b,'audio')
 await tap(b,'.vc-options');await tap(b,'.vc-close')
 assert.deepEqual(errors,[])
 console.log('PASS · controls, voice after camera off')
}finally{
 for(const p of players)if(await p.locator('.vc-end').isVisible())await tap(p,'.vc-end').catch(()=>{})
 await new Promise(resolve=>setTimeout(resolve,1000))
 await browser.close()
}
