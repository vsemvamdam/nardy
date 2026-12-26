import {waitMedia} from './wait-media.js'
// Two independent, temporary guests. No addresses, tokens, SDP or captured media in logs.
import {chromium} from 'playwright'
import {createHmac} from 'node:crypto'
const {peers,code,salt}=JSON.parse(Buffer.from(process.env.PAIR,'base64'))
const i=Number(process.env.SEAT)
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const p=await browser.newPage({viewport:{width:i?390:320,height:i?844:568},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
const tap=s=>p.locator(s).first().tap()
let step='start'
try{
 const trace=await fetch('https://www.cloudflare.com/cdn-cgi/trace',{signal:AbortSignal.timeout(6000)}).then(r=>r.text()).catch(()=>'')
 const ip=trace.match(/^ip=([0-9.]+)$/m)?.[1]
 if(ip)console.log('Network prefix comparison tag',createHmac('sha256',salt).update(ip.split('.').slice(0,3).join('.')).digest('hex').slice(0,10))
 await p.addInitScript(key=>{
  localStorage.setItem('vg:guest',JSON.stringify(key))
  window.links=[]
  window.RTCPeerConnection=class extends window.RTCPeerConnection{
   constructor(opts){super(opts);window.links.push(this)}
  }
 },peers[i])
 await p.goto('https://nardy-video-chef.ichefi.chatgpt.site/?table='+code)
 step='seat'
 await tap('#ready')
 await p.waitForSelector('#board .vg-grid',{timeout:245000})
 step='media'
 await tap('[data-kind=audio]')
 await p.waitForSelector('[data-kind=audio][aria-pressed=true]')
 await tap('[data-kind=video]')
 await p.waitForSelector('[data-kind=video][aria-pressed=true]')
 step='gameplay'
 if(!i){await tap('[data-square=e2]');await tap('[data-square=e4]')}
 await p.waitForSelector('[data-square=e4].occupied')
 if(i){await tap('[data-square=e7]');await tap('[data-square=e5]')}
 await p.waitForSelector('[data-square=e5].occupied')
 console.log('Moves confirmed on independent machine')
 step='incoming'
 await waitMedia(p,async()=>{
  const pc=window.links.find(pc=>pc.connectionState==='connected')
  if(!pc)return false
  const live=kind=>document.querySelector('.vc-peer:not(.me) '+kind)
  const play=document.querySelector('.vc-play')
  if(play&&!play.hidden)play.click()
  const stats=[...(await pc.getStats()).values()]
  const rx=k=>stats.find(r=>r.type==='inbound-rtp'&&r.kind===k)
  return rx('audio')?.totalAudioEnergy>0&&rx('video')?.framesDecoded>=6&&live('audio')?.currentTime>.3&&live('video')?.videoWidth
 },null,{timeout:95000,polling:300})
 await p.waitForTimeout(4000)
 console.log('Connected',await p.evaluate(async()=>{
  const pc=window.links.find(pc=>pc.connectionState==='connected')
  const stats=[...(await pc.getStats()).values()]
  const pair=stats.find(s=>s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded')
  const typ=id=>stats.find(s=>s.id===id)?.candidateType
  const rx=k=>stats.find(r=>r.type==='inbound-rtp'&&r.kind===k)
  return {local:typ(pair?.localCandidateId),remote:typ(pair?.remoteCandidateId),frames:rx('video')?.framesDecoded,audio:rx('audio')?.packetsReceived}
 }))
 await p.waitForTimeout(14000)
 await tap('[data-kind=video]')
 await p.waitForSelector('[data-kind=video][aria-pressed=false]')
 console.log('Camera stopped, audio remains enabled')
 await p.waitForTimeout(12000)
}catch(e){
 console.error('FAIL',step,e.name)
 console.log(await p.evaluate(()=>window.links?.map(pc=>[pc.connectionState,pc.iceGatheringState,pc.localDescription?.sdp.match(/typ (?:srflx|host|relay)/g)])).catch(()=>null))
 process.exitCode=1
}finally{
 if(await p.locator('.vc-end').isVisible())await tap('.vc-end').catch(()=>{})
 await p.waitForTimeout(900)
 await browser.close()
}
