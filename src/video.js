// Pairwise RTC, one bundled connection per participant. No media is sent to
// the game server. Sender tracks can change without renegotiating the table.
const uid=()=>crypto.randomUUID().replaceAll('-','')
const css=`
.vg-call{display:flex;align-items:center;gap:.5rem;max-width:100%;min-width:0;flex-wrap:wrap}
.vg-call .vc-controls,.vg-call .vc-strip{display:flex;align-items:center;gap:.36rem;min-width:0;overflow:auto}
.vg-call .vc-strip{flex:1 1 200px;scrollbar-width:thin}
.vg-call .vc-strip:empty{display:none}
.vg-call button{display:inline-flex;gap:.28rem;align-items:center;justify-content:center;min-height:38px;padding:.4rem .62rem;font-size:.875rem;white-space:nowrap}
.vg-call button[aria-pressed=true]{background:#a7d5ba;color:#0a312b}
.vg-call .vc-end{color:#ffc3ad}
.vg-call .vc-peer{position:relative;display:grid;place-content:center;min-width:82px;height:60px;border-radius:9px;overflow:hidden;border:1px solid #b09b6644;background:#0004;color:#fff3dc}
.vg-call .vc-peer video{position:absolute;width:100%;height:100%;object-fit:cover;inset:0;margin:0}
.vg-call .vc-peer.me video{transform:scaleX(-1)}
.vg-call .vc-peer.voice video{opacity:0}
.vg-call .vc-peer small{position:absolute;bottom:0;left:0;right:0;text-align:center;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;background:#0007;color:#fff;font:500 .75rem/1.4 system-ui;padding:0 .2rem}
.vg-call .vc-peer.voice small{position:static;background:none}
.vg-call .vc-peer.pending{opacity:.65}
.vg-call .vc-peer.pending small:before{content:'… '}
.vg-call .vc-peer.quiet small:before{content:'○ '}
.vg-call .vc-peer:fullscreen{width:100%;height:100%;background:#101512}
.vg-call .vc-peer:fullscreen video{object-fit:contain}
.vg-call [hidden]{display:none}
`
const mic='<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6"/>'
const cam='<rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/>'
const icon=(path,on=false)=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">'+path+(on?'':'<path d="M3 2L21 22"/>')+'</svg>'
function untilGathered(pc) {
 if(pc.iceGatheringState==='complete')return Promise.resolve()
 return new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve()}
  const check=()=>{if(pc.iceGatheringState==='complete')done()}
  const timer=setTimeout(done,3300)
  pc.addEventListener('icegatheringstatechange',check)
 })
}
function videoBox(parent,stream,name,me=false){
 const box=document.createElement('div'),el=document.createElement('video'),caption=document.createElement('small')
 box.className='vc-peer'+(me?' me':' pending')
 el.playsInline=true;el.muted=me;el.autoplay=true;el.srcObject=stream
 caption.textContent=name
 box.append(el,caption);parent.appendChild(box)
 box.onclick=()=>{
  el.play().catch(()=>{})
  if(document.fullscreenElement)document.exitFullscreen()?.catch(()=>{})
  else if(box.requestFullscreen)box.requestFullscreen().catch(()=>{})
  else el.webkitEnterFullscreen?.()
 }
 return {el,box,caption}
}
export function video(container,request,lang,toast) {
 const t=(ru,en)=>lang==='en'?en:ru
 const peers=new Map()
 let room=null,session=null,confirmed=false,local=null,self=null,alive=true,busy=false,ice=[],lastHeartbeat=0,revision=0
 let lastSignal=0,epoch=0,iceAt=0
 container.innerHTML=`<style>${css}</style><div class="vg-call">
   <div class="vc-controls">
     <button data-kind="audio"></button><button data-kind="video"></button>
     <button class="vc-end" hidden>${t('Выйти из звонка','Hang up')}</button>
     <button class="vc-play" hidden>${t('Слышать звук','Hear audio')}</button>
   </div><div class="vc-strip"></div></div>`
 const controls=container.querySelector('.vg-call'),strip=container.querySelector('.vc-strip')
 const buttons=container.querySelectorAll('[data-kind]'),hang=container.querySelector('.vc-end'),play=container.querySelector('.vc-play')
 const track=kind=>local?.getTracks().find(t=>t.kind===kind&&t.readyState==='live')||null
 const present=(kind)=>!!track(kind)
 const info=()=>({session,audio:present('audio'),video:present('video')})
 const active=p=>alive && session && peers.get(p.id)===p
 const error=()=>toast(t('Связь прервалась. Игра продолжается.','Call interrupted. The game continues.'))
 const current=()=>room?.members.find(m=>m.id===room.me)
 function paint(){
  controls.hidden=!room || !room.seats.includes(room.me)
  buttons.forEach(b=>{
   const k=b.dataset.kind, isMic=k==='audio', on=present(k)
   b.disabled=busy
   b.setAttribute('aria-pressed',String(on))
   b.innerHTML=icon(isMic?mic:cam,on)+(isMic?t('Микрофон','Mic'):t('Камера','Camera'))
   b.title=(on?t('Выключить ','Turn off '):t('Включить ','Turn on '))+b.textContent.toLowerCase()
  })
  hang.hidden=!session
  self?.box.classList.toggle('voice',!present('video'))
  self?.box.classList.toggle('quiet',!present('audio'))
 }
 function drop(id){
  const p=peers.get(id)
  if(!p)return
  peers.delete(id)
  p.pc.ontrack=null;p.pc.onconnectionstatechange=null
  p.pc.close();p.el.srcObject=null;p.box.remove()
 }
 function leave(send=true){
  const old=session
  epoch++;session=null;confirmed=false
  for(const id of peers.keys())drop(id)
  for(const tr of local?.getTracks()||[]){tr.onended=null;tr.stop()}
  if(self)self.el.srcObject=null
  self=null;local=null;strip.replaceChildren()
  play.hidden=true;busy=false;paint()
  if(old && send)request('call',{session:null,previous:old}).catch(()=>{})
 }
 const send=(p,payload)=>active(p)?request('signal',{to:p.id,target:p.session,session,payload}):Promise.resolve()
 async function quality(p) {
  if(!active(p) || !p.transceivers)return
  const count=peers.size
  if(count===p.count)return
  p.count=count
  for(const tx of p.transceivers){
   const sender=tx.sender, kind=tx.receiver.track.kind
   const params=sender.getParameters()
   if(!params.encodings?.length)continue
   if(kind==='audio')params.encodings[0].maxBitrate=count>=4?21000:32000
   else {
    params.encodings[0].maxBitrate=count>=5?86000:count>=3?145000:365000
    params.encodings[0].scaleResolutionDownBy=count>=5?2.5:count>=3?1.75:1
    params.encodings[0].maxFramerate=count>=5?8:16
   }
   try{await sender.setParameters(params)}catch{/* Safari may control the bitrate itself. */}
  }
 }
 async function replace(p) {
  if(!active(p) || !p.transceivers)return
  for(const tx of p.transceivers){
   const next=track(tx.receiver.track.kind)
   if(tx.sender.track!==next)await tx.sender.replaceTrack(next)
  }
  p.count=0
  await quality(p)
 }
 function recover(p) {
  if(!active(p))return
  if(!p.lost)p.lost=Date.now()
  p.box.classList.add('pending')
 }
 async function negotiate(p,description=null) {
  try{
   const pc=p.pc
   if(description){
    await pc.setRemoteDescription({type:'offer',sdp:description})
    p.transceivers=pc.getTransceivers()
    for(const tx of p.transceivers)tx.direction='sendrecv'
   }else p.transceivers=['audio','video'].map(kind=>pc.addTransceiver(kind,{direction:'sendrecv'}))
   await replace(p)
   if(!active(p))return
   await pc.setLocalDescription(description?await pc.createAnswer():await pc.createOffer())
   await untilGathered(pc)
   if(!active(p))return
   const {sdp,type}=pc.localDescription
   await send(p,{type,sdp,link:p.link})
  }catch{recover(p)}
 }
 function connect(member,offer=null) {
  drop(member.id)
  const stream=new MediaStream()
  const pc=new RTCPeerConnection({iceServers:ice,bundlePolicy:'max-bundle'})
  const p={pc,lost:0,count:0,id:member.id,session:member.call,link:offer?.link||uid(),created:Date.now(),
    ...videoBox(strip,stream,member.name)}
  peers.set(member.id,p)
  pc.ontrack=e=>{
   if(!active(p))return
   if(!stream.getTracks().includes(e.track))stream.addTrack(e.track)
   e.track.onunmute=()=>{if(active(p))p.el.play().catch(()=>{play.hidden=false})}
  }
  pc.onconnectionstatechange=()=>{
   if(!active(p))return
   if(pc.connectionState==='connected'){
    p.lost=0;p.box.classList.remove('pending')
    p.count=0;quality(p).catch(()=>{})
    p.el.play().catch(()=>{play.hidden=false})
   }
   if(['disconnected','failed'].includes(pc.connectionState))recover(p)
  }
  negotiate(p,offer?.sdp)
 }
 function reconcile() {
  const others=room.members.filter(m=>m.id!==room.me && m.call && room.seats.includes(m.id))
  for(const p of peers.values())if(!others.some(m=>m.id===p.id && m.call===p.session))drop(p.id)
  for(const sig of room.signals||[]) {
   if(sig.num<=lastSignal || sig.session!==session)continue
   lastSignal=sig.num
   const from=others.find(m=>m.id===sig.from && m.call===sig.source)
   if(!from)continue
   const desc=sig.payload,p=peers.get(sig.from)
   if(desc.type==='offer' && sig.from<room.me && p?.link!==desc.link)connect(from,desc)
   else if(desc.type==='answer' && p?.link===desc.link && p.pc.signalingState==='have-local-offer') {
    p.pc.setRemoteDescription({type:'answer',sdp:desc.sdp}).catch(()=>recover(p))
   } else if(desc.type==='retry' && room.me<sig.from && p?.link===desc.link)drop(sig.from)
  }
  for(const m of others) {
   const p=peers.get(m.id)
   if(p){
    p.box.classList.toggle('voice',!m.video)
    p.box.classList.toggle('quiet',!m.audio)
    p.caption.textContent=m.name
    quality(p).catch(()=>{})
    const elapsed=Date.now()-(p.lost||p.created)
    if((p.lost && elapsed>5500) || (p.pc.connectionState!=='connected' && elapsed>22000)) {
     if(room.me<m.id)drop(m.id)
     else {p.lost=0;p.created=Date.now();send(p,{type:'retry',link:p.link}).catch(()=>{})}
    }
   }
   if(!peers.has(m.id) && room.me<m.id)connect(m)
  }
 }
 function update(next){
  if(!alive || !next || !Array.isArray(next.members))return
  if(room && room.code!==next.code){leave(false);revision=0;lastSignal=0}
  if(next.revision<revision)return
  revision=next.revision
  room=next;paint()
  if(!session)return
  if(!room.seats.includes(room.me)){leave();return}
  if(current()?.call!==session){
   // A different tab can take over. Never keep its predecessor recording.
   if(confirmed)leave(false)
   return
  }
  confirmed=true
  if(Date.now()-lastHeartbeat>25000) {
   lastHeartbeat=Date.now()
   request('call',{...info(),heartbeat:true}).catch(()=>{})
  }
  if(Date.now()-iceAt>3000000){
   iceAt=Date.now()
   request('ice',{}).then(servers=>{
    if(!alive || !session)return
    ice=servers
    for(const p of peers.values())p.pc.setConfiguration({iceServers:ice,bundlePolicy:'max-bundle'})
   }).catch(()=>{})
  }
  try{reconcile()}catch{error();leave()}
 }
 async function sync(){
  if(!session)return
  const old=session
  lastHeartbeat=Date.now()
  await Promise.all([...peers.values()].map(p=>replace(p).catch(()=>recover(p))))
  if(alive && old===session)await request('call',{...info(),heartbeat:confirmed})
 }
 async function toggle(kind) {
  if(!alive || busy || !room || !room.seats.includes(room.me))return
  if(!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
   toast(t('Браузер не поддерживает звонок','Calls are unavailable in this browser'));return
  }
  busy=true;paint()
  const currentEpoch=epoch
  let stream
  try{
   const old=track(kind)
   if(old){old.onended=null;old.stop();local.removeTrack(old)}
   else{
    stream=await navigator.mediaDevices.getUserMedia(kind==='audio'
     ? {audio:{echoCancellation:true,noiseSuppression:true},video:false}
     : {video:{facingMode:'user',width:{ideal:640},height:{ideal:360},frameRate:{ideal:16,max:20}},audio:false})
    if(!alive || currentEpoch!==epoch || !room.seats.includes(room.me)){
     stream.getTracks().forEach(t=>t.stop());return
    }
    if(!local)local=new MediaStream()
    const next=stream.getTracks()[0]
    next.onended=()=>{
     if(!alive||!session)return
     local.removeTrack(next);paint();sync().catch(()=>{})
    }
    local.addTrack(next)
    if(!session) {
     ice=await request('ice',{})
     if(!alive || currentEpoch!==epoch)return
     iceAt=Date.now()
     session=uid()
     self=videoBox(strip,local,t('Вы','You'),true)
    }
    self.el.play().catch(()=>{})
   }
   await sync()
  }catch(e){
   if(currentEpoch!==epoch)return
   if(!confirmed)leave(false)
   if(!stream)toast(kind==='audio'?t('Нет доступа к микрофону','Microphone unavailable'):t('Нет доступа к камере','Camera unavailable'))
   else error()
  }finally{busy=false;paint()}
 }
 buttons.forEach(b=>{b.onclick=()=>toggle(b.dataset.kind)})
 hang.onclick=()=>leave()
 play.onclick=()=>{
  play.hidden=true
  for(const p of peers.values())p.el.play().catch(()=>{play.hidden=false})
 }
 const hide=()=>leave()
 window.addEventListener('pagehide',hide)
 paint()
 return {update,destroy(){
  if(!alive)return
  alive=false;window.removeEventListener('pagehide',hide);leave();container.replaceChildren()
 }}
}
