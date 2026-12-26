// No personal devices, playback or captured media, only candidate classes.
import {chromium} from 'playwright'
import {randomBytes} from 'node:crypto'
const url='https://nardy-video-chef.ichefi.chatgpt.site/'
const browser=await chromium.launch()
try{
 const p=await browser.newPage()
 const token=randomBytes(32).toString('hex')
 const api=async d=>{
  const r=await p.request.post(url+'api/vsem',{headers:{'X-Vsem':token},data:d})
  if(!r.ok())throw Error('API '+r.status())
  return r.json()
 }
 const {code}=await api({op:'create',id:'chess',bots:[0,0]})
 const ice=await api({op:'ice',code})
 await p.goto(url)
 const stats=await p.evaluate(async ice=>{
  const probe=async server=>{
   const pc=new RTCPeerConnection({iceServers:[server],iceTransportPolicy:'relay'})
   const res={protocol:server.urls.split(':')[0],port:server.urls.split(':').pop(),relay:0,errors:[]}
   const time=Date.now()
   const completed=new Promise(r=>{
    pc.onicecandidate=e=>{if(!e.candidate)r();else if(e.candidate.type==='relay'){res.relay++;r()}}
    pc.onicecandidateerror=e=>res.errors.push(e.errorCode)
   })
   pc.addTransceiver('audio',{direction:'recvonly'})
   await pc.setLocalDescription(await pc.createOffer())
   await Promise.race([completed,new Promise(r=>setTimeout(r,28000))])
   pc.close()
   return {...res,ms:Date.now()-time}
  }
  return Promise.all(ice.flatMap(s=>[].concat(s.urls).filter(u=>/^turns?:/.test(u)).map(urls=>probe({...s,urls}))))
 },ice)
 console.log('TURN providers',JSON.stringify(stats))
 if(!stats.some(x=>x.relay))process.exitCode=1
}catch(e){console.error('ICE check did not finish',e.name);process.exitCode=1}finally{await browser.close()}
