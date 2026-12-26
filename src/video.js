// The room stores signalling, never audio/video. One bundled peer per participant.
const uid=()=>crypto.randomUUID().replaceAll('-','')
const css=`
.vg-call,.vg-call .vc-controls,.vg-call .vc-strip{display:flex;align-items:center;gap:5px;min-width:0}
.vg-call{max-width:100%;padding:4px 8px;justify-content:center}
.vg-call .vc-controls{flex:none}
.vg-call .vc-strip{flex:1;overflow-x:auto;scrollbar-width:thin;scroll-snap-type:x proximity}
.vg-call .vc-strip:empty{display:none}
.vg-call button,.vc-dialog button{display:inline-flex;flex:none;gap:5px;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:6px 10px;font:550 14px/1.2 system-ui;white-space:nowrap}
.vg-call button[aria-pressed=true]{background:#a7d5ba;color:#0a312b}
.vg-call .vc-end,.vc-dialog .vc-leave{color:#ffdbcd;background:#722d2a}
.vg-call .vc-listen,.vg-call .vc-play{color:#efd397}
.vg-call .vc-peer{position:relative;display:grid;place-content:center;flex:0 0 104px;min-width:0;min-height:0;height:70px;border-radius:10px;overflow:hidden;border:1px solid #b09b6644;background:#0004;color:#fff3dc;padding:0;scroll-snap-align:start;max-width:100%}
.vg-call .vc-peer.me{order:2}
.vg-call .vc-peer video{position:absolute;width:100%;height:100%;object-fit:cover;inset:0;margin:0}
.vg-call .vc-peer.mirror video,.vc-dialog video.mirror{transform:scaleX(-1)}
.vg-call .vc-peer.voice video{opacity:0}
.vg-call .vc-peer small{position:absolute;bottom:0;left:0;right:0;text-align:center;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;background:#0009;color:#fff;font:500 12px/1.35 system-ui;padding:0 2px}
.vg-call .vc-peer.voice small{background:none;bottom:50%;transform:translateY(50%)}
.vg-call .vc-peer.pending{border-color:#eabc78}
.vg-call .vc-peer.quiet small:before{content:'○ '}
.vg-call .vc-peer.pending small:before{content:'… '}
.vg-call [hidden],.vc-dialog [hidden]{display:none!important}
.vc-dialog{max-width:min(92vw,680px);padding:16px}
.vc-dialog>div{display:flex;align-items:center;justify-content:space-between;gap:10px}
.vc-dialog video{display:block;width:100%;max-height:55dvh;object-fit:contain;border-radius:14px;background:black}
.vc-dialog .vc-person{min-width:0;overflow-wrap:anywhere}
.vc-dialog label{margin:12px 0}
.vc-dialog .vc-state{margin:10px 0;font-size:.95rem}
.vc-dialog .vc-actions{flex-wrap:wrap}
@media(max-width:760px),(max-height:530px){
 .vg-call{padding:3px 5px;gap:4px}
 .vg-call .vc-controls{gap:4px}
 .vg-call .vc-strip{scrollbar-width:none;gap:4px}
 .vg-call .vc-strip::-webkit-scrollbar{display:none}
 .vg-call .vc-peer{flex-basis:76px;height:48px}
 .vg-call.active .vc-controls button{padding:5px;width:44px}
 .vg-call.active .vc-controls span{display:none}
}
@media(max-width:400px){
 .vg-call:not(.active) .vc-controls button{font-size:13px;padding:5px;gap:3px}
 .vg-call .vc-peer{flex-basis:64px}
}
@media(max-width:350px){
 .vg-call:not(.active) .vc-controls button{font-size:12px;padding:4px}
 .vg-call .vc-peer{flex-basis:57px}
}`
const mic='<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6"/>'
const cam='<rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/>'
const phones='<path d="M3 15v-3a9 9 0 0 1 18 0v3M3 14h4v7H5a2 2 0 0 1-2-2ZM21 14h-4v7h2a2 2 0 0 0 2-2Z"/>'
const end='<path d="M2 15v-3q9-9 20 0v3l-5 2-2-4q-3-1-6 0l-2 4Z"/>'
const sliders='<path d="M3 6h9m5 0h4M3 12h4m5 0h9M3 18h9m5 0h4"/><circle cx="14.5" cy="6" r="2.5"/><circle cx="9.5" cy="12" r="2.5"/><circle cx="14.5" cy="18" r="2.5"/>'
const icon=(path,on=true)=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+path+(on?'':'<path d="M3 2L21 22"/>')+'</svg>'
function videoBox(parent,stream,name,me=false){
 const box=document.createElement('button'),el=document.createElement('video'),caption=document.createElement('small')
 box.className='vc-peer'+(me?' me':' pending')
 el.playsInline=true;el.muted=true;el.autoplay=true;el.srcObject=stream
 // Voice must play without waiting for the first video frame. A combined
 // <video> stays at HAVE_NOTHING in Chromium while the sender's camera is off.
 const audio=me?null:document.createElement('audio')
 if(audio){audio.autoplay=true;box.append(audio)}
 caption.textContent=name
 box.append(el,caption);parent.appendChild(box)
 return {el,box,caption,audio}
}
export function video(container,request,lang,toast) {
 const t=(ru,en)=>lang==='en'?en:ru
 const peers=new Map()
 let room=null,session=null,confirmed=false,local=null,self=null,alive=true,busy=false,ice=[],lastHeartbeat=0,revision=0
 let lastSignal=0,epoch=0,iceAt=0,zoom=null,renewing=false
 const button=(cls,svg,name)=>'<button class="'+cls+'" title="'+name+'" aria-label="'+name+'" hidden>'+icon(svg)+'<span>'+name+'</span></button>'
 container.innerHTML=`<style>${css}</style><div class="vg-call">
   <div class="vc-controls">
    <button data-kind="audio"></button><button data-kind="video"></button>
    ${button('vc-listen',phones,t('Слушать','Listen'))}
    ${button('vc-options',sliders,t('Связь','Call settings'))}
    ${button('vc-play',phones,t('Слышать звук','Hear audio'))}
    ${button('vc-end',end,t('Выйти из звонка','Hang up'))}
   </div><div class="vc-strip"></div></div>
   <dialog class="vc-dialog" aria-label="${t('Звонок','Call')}">
    <div><strong class="vc-person"></strong><button class="vc-close">${t('Закрыть','Close')}</button></div>
    <p class="vc-state" role="status"></p>
    <label hidden>${t('Микрофон','Microphone')}<select data-device="audio"></select></label>
    <label hidden>${t('Камера','Camera')}<select data-device="video"></select></label>
    <div class="vc-actions"><button class="vc-retry">${t('Переподключить','Reconnect')}</button>
    <button class="vc-leave">${t('Выйти из звонка','Hang up')}</button></div>
   </dialog>`
 const find=selector=>container.querySelector(selector)
 const controls=find('.vg-call'),strip=find('.vc-strip')
 const buttons=container.querySelectorAll('[data-kind]'),hang=find('.vc-end'),play=find('.vc-play')
 const listen=find('.vc-listen'),options=find('.vc-options'),dialog=find('.vc-dialog'),preview=document.createElement('video')
 preview.muted=true;preview.autoplay=true;preview.playsInline=true
 const devices=dialog.querySelectorAll('[data-device]')
 const track=kind=>local?.getTracks().find(t=>t.kind===kind&&t.readyState==='live')||null
 const present=kind=>!!track(kind)
 const info=()=>({session,audio:present('audio'),video:present('video')})
 const active=p=>alive && session && peers.get(p.id)===p
 const error=()=>toast(t('Связь прервалась. Игра продолжается.','Call interrupted. The game continues.'))
 const current=()=>room?.members.find(m=>m.id===room.me)
 function showMedia(p){
  if(!p||!active(p))return
  p.el.play().catch(()=>{})
  if(p.audio.srcObject?.getAudioTracks().length)p.audio.play().catch(e=>{
   if(active(p)&&e.name==='NotAllowedError')play.hidden=false
  })
 }
 function status(){
  if(!dialog.open||!zoom)return
  const own=zoom===self,others=[...peers.values()],connected=others.filter(p=>!p.box.classList.contains('pending')).length
  const pending=!own&&zoom.box.classList.contains('pending')
  const state=own?(others.length?t('Подключено собеседников','Peers connected')+' · '+connected+'/'+others.length:t('Ждём собеседника','Waiting for others')):
   pending?t('Восстанавливаем связь…','Reconnecting…'):zoom.box.classList.contains('quiet')?t('Микрофон выключен','Microphone off'):t('На связи','Connected')
  find('.vc-person').textContent=zoom.caption.textContent
  find('.vc-state').textContent=state
  preview.hidden=zoom.box.classList.contains('voice')||pending
  preview.classList.toggle('mirror',zoom.box.classList.contains('mirror'))
  if(preview.srcObject!==zoom.el.srcObject)preview.srcObject=zoom.el.srcObject
  if(!preview.hidden&&preview.paused)preview.play().catch(()=>{})
 }
 async function enumerate(){
  if(!dialog.open||!navigator.mediaDevices?.enumerateDevices)return
  const list=await navigator.mediaDevices.enumerateDevices().catch(()=>[])
  for(const select of devices){
   const k=select.dataset.device,tr=track(k)
   const choices=list.filter(d=>d.kind===k+'input'&&d.deviceId)
   select.parentElement.hidden=!tr||choices.length<2
   if(select.parentElement.hidden)continue
   select.replaceChildren(...choices.map((d,i)=>new Option(d.label||String(i+1),d.deviceId)))
   select.value=tr.getSettings().deviceId
  }
 }
 function enlarge(p){
  if(!p)return
  zoom=p
  if(!dialog.open){find('.vc-state').after(preview);dialog.showModal()}
  status();enumerate()
  for(const remote of peers.values())showMedia(remote)
 }
 function paint(){
  controls.hidden=!room || !allowed(room.me) || !!room.cancelled
  controls.classList.toggle('active',!!session||busy)
  buttons.forEach(b=>{
   const k=b.dataset.kind, isMic=k==='audio', on=present(k)
   const name=isMic?t('Микрофон','Mic'):t('Камера','Camera')
   b.disabled=busy
   if(b.getAttribute('aria-pressed')===String(on))return
   b.setAttribute('aria-pressed',String(on))
   b.innerHTML=icon(isMic?mic:cam,on)+'<span>'+name+'</span>'
   b.title=(on?t('Выключить ','Turn off '):t('Включить ','Turn on '))+(isMic?t('микрофон','microphone'):t('камеру','camera'))
   b.setAttribute('aria-label',name)
  })
  listen.hidden=!!session||busy
  options.hidden=!session
  hang.hidden=!session&&!busy
  self?.box.classList.toggle('voice',!present('video'))
  self?.box.classList.toggle('quiet',!present('audio'))
  self?.box.classList.toggle('mirror',track('video')?.getSettings().facingMode!=='environment')
  for(const select of devices)select.disabled=busy
  status()
 }
 function drop(id){
  const p=peers.get(id)
  if(!p)return
  if(zoom===p)dialog.close()
  peers.delete(id)
  clearTimeout(p.batch)
  p.pc.ontrack=null;p.pc.onconnectionstatechange=null;p.pc.onicecandidate=null
  p.pc.close();p.el.srcObject=null;p.audio.srcObject=null;p.box.remove()
 }
 function leave(send=true){
  const old=session
  epoch++;session=null;confirmed=false;renewing=false
  if(dialog.open)dialog.close()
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
 // A full SDP replaces its previous version in the single per-pair mailbox.
 // No separate trickle packets can overtake an offer or erase a pending answer.
 function publish(p){
  if(!active(p)||p.pc.connectionState==='connected')return
  const {type,sdp}=p.pc.localDescription
  if(sdp===p.posted)return
  p.posted=sdp
  p.outgoing=p.outgoing.then(()=>send(p,{type,sdp,link:p.link})).catch(()=>recover(p))
 }
 function remote(p,desc){
  p.incoming=p.incoming.then(async()=>{
   if(!active(p))return
   if(!p.pc.remoteDescription){
    await p.pc.setRemoteDescription({type:desc.type,sdp:desc.sdp})
    return
   }
   // Late relay candidates often arrive after Wi-Fi and cellular candidates.
   // Add only the new lines, never restart a completed SDP negotiation.
   if(p.pc.connectionState==='connected')return
   let index=-1
   for(const line of desc.sdp.split(/\r?\n/)){
    if(line.startsWith('m='))index++
    if(index>=0&&line.startsWith('a=candidate:')&&!p.pc.remoteDescription.sdp.includes(line))
     await p.pc.addIceCandidate({candidate:line.slice(2),sdpMLineIndex:index})
   }
  }).catch(()=>recover(p))
  return p.incoming
 }
 async function negotiate(p,offer) {
  try{
   const pc=p.pc
   if(offer){
    await remote(p,offer)
    if(!active(p)||!pc.remoteDescription)return
    p.transceivers=pc.getTransceivers()
    for(const tx of p.transceivers)tx.direction='sendrecv'
   }else p.transceivers=['audio','video'].map(kind=>pc.addTransceiver(kind,{direction:'sendrecv'}))
   await replace(p)
   if(!active(p))return
   await pc.setLocalDescription(offer?await pc.createAnswer():await pc.createOffer())
   if(!active(p))return
   const flush=()=>{clearTimeout(p.batch);publish(p)}
   pc.onicecandidate=e=>{
    if(!active(p)||pc.connectionState==='connected')return
    if(!e.candidate)flush()
    else if(p.posted&&['relay','srflx'].includes(e.candidate.type)){
     clearTimeout(p.batch);p.batch=setTimeout(flush,200)
    }
   }
   if(pc.iceGatheringState==='complete')flush()
   else p.batch=setTimeout(flush,1600)
  }catch{recover(p)}
 }
 function connect(member,offer=null) {
  drop(member.id)
  const stream=new MediaStream()
  const pc=new RTCPeerConnection({iceServers:ice,bundlePolicy:'max-bundle'})
  const p={pc,lost:0,count:0,id:member.id,session:member.call,link:offer?.link||uid(),created:Date.now(),
   outgoing:Promise.resolve(),incoming:Promise.resolve(),...videoBox(strip,stream,member.name)}
  peers.set(member.id,p)
  p.box.onclick=()=>enlarge(p)
  pc.ontrack=e=>{
   if(!active(p))return
   if(e.track.kind==='audio')p.audio.srcObject=new MediaStream([e.track])
   else if(!stream.getTracks().includes(e.track))stream.addTrack(e.track)
   e.track.onunmute=()=>showMedia(p)
  }
  pc.onconnectionstatechange=()=>{
   if(!active(p))return
   if(pc.connectionState==='connected'){
    p.lost=0;p.box.classList.remove('pending')
    p.count=0;quality(p).catch(()=>{})
    showMedia(p)
   }
   if(['disconnected','failed'].includes(pc.connectionState))recover(p)
   status()
  }
  negotiate(p,offer)
 }
 const allowed=id=>(room.callSeats||room.seats).includes(id)
 function reconcile() {
  const others=room.members.filter(m=>m.id!==room.me && m.call && allowed(m.id))
  for(const p of peers.values())if(!others.some(m=>m.id===p.id && m.call===p.session))drop(p.id)
  for(const sig of room.signals||[]) {
   if(sig.num<=lastSignal || sig.session!==session)continue
   lastSignal=sig.num
   const from=others.find(m=>m.id===sig.from && m.call===sig.source)
   if(!from)continue
   const desc=sig.payload,p=peers.get(sig.from)
   if(desc.type==='offer' && sig.from<room.me){
    if(p?.link!==desc.link)connect(from,desc)
    else remote(p,desc)
   }else if(desc.type==='answer' && room.me<sig.from && p?.link===desc.link)remote(p,desc)
   else if(desc.type==='retry' && room.me<sig.from && p?.link===desc.link)drop(sig.from)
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
  status()
 }
 function heartbeat(){
  if(!session||!confirmed||renewing)return
  renewing=true;lastHeartbeat=Date.now()
  const old=session
  request('call',{...info(),heartbeat:true}).catch(e=>{
   if(old!==session)return
   if(['stale','denied','late','missing'].includes(e.message)){leave(false);error()}
   else lastHeartbeat=Date.now()-20000
  }).finally(()=>{if(old===session)renewing=false})
 }
 function update(next){
  if(!alive || !next || !Array.isArray(next.members))return
  if(room && room.code!==next.code){leave(false);revision=0;lastSignal=0}
  if(next.revision<revision)return
  revision=next.revision
  room=next;paint()
  if(!allowed(room.me)||room.cancelled){if(session||busy)leave();return}
  if(!session)return
  if(current()?.call!==session){
   if(confirmed){
    // Renew the existing session after a long background pause only if
    // the server still knows this exact id. A replacement tab wins.
    if(!current()?.call){if(Date.now()-lastHeartbeat>4000)heartbeat()}
    else leave(false)
   }
   return
  }
  confirmed=true
  if(Date.now()-lastHeartbeat>25000)heartbeat()
  if(Date.now()-iceAt>3000000){
   iceAt=Date.now()
   const old=session
   request('ice',{}).then(servers=>{
    if(!alive || old!==session)return
    ice=servers
    for(const p of peers.values())p.pc.setConfiguration({iceServers:ice,bundlePolicy:'max-bundle'})
   }).catch(()=>{iceAt=Date.now()-2950000})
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
 function stop(tr){
  tr.onended=null;tr.stop()
  local?.removeTrack(tr)
 }
 async function toggle(kind,deviceId='') {
  if(!alive || busy || !room || !allowed(room.me))return
  if(!window.RTCPeerConnection || (kind&&!navigator.mediaDevices?.getUserMedia)) {
   toast(t('Браузер не поддерживает звонок','Calls are unavailable in this browser'));return
  }
  busy=true;paint()
  const currentEpoch=epoch
  const valid=()=>alive&&currentEpoch===epoch&&allowed(room.me)
  let asking=false
  try{
   const old=track(kind)
   if(old&&!deviceId)stop(old)
   else if(kind){
    asking=true
    const acquire=()=>navigator.mediaDevices.getUserMedia(kind==='audio'
      ? {audio:{echoCancellation:true,noiseSuppression:true,...(deviceId?{deviceId:{exact:deviceId}}:{})},video:false}
      : {video:{...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:'user'}),width:{ideal:640},height:{ideal:360},frameRate:{ideal:16,max:20}},audio:false})
    let stream
    try{stream=await acquire()}catch(e){
     // Some mobile camera drivers require releasing the old lens first.
     if(!old||!deviceId||kind!=='video'||e.name!=='NotReadableError'||!valid())throw e
     stop(old);stream=await acquire()
    }
    asking=false
    if(!valid()){stream.getTracks().forEach(tr=>tr.stop());return}
    if(!local)local=new MediaStream()
    const next=stream.getTracks()[0]
    next.onended=()=>{
     if(!alive||!local?.getTracks().includes(next))return
     local.removeTrack(next);paint();enumerate();sync().catch(()=>{})
     toast(kind==='video'?t('Камера отключена','Camera disconnected'):t('Микрофон отключён','Microphone disconnected'))
    }
    if(old)stop(old)
    local.addTrack(next)
   }
   if(!session){
    if(!local)local=new MediaStream()
    const config=await request('ice',{})
    if(!valid())return
    ice=config;iceAt=Date.now();session=uid()
    self=videoBox(strip,local,t('Вы','You'),true)
    self.box.onclick=()=>enlarge(self)
   }
   self.el.play().catch(()=>{})
   await sync()
  }catch(e){
   if(currentEpoch!==epoch)return
   if(!confirmed)leave()
   else if(asking)sync().catch(()=>{})
   else lastHeartbeat=Date.now()-21000
   if(dialog.open)dialog.close()
   if(asking)toast(kind==='audio'?t('Нет доступа к микрофону','Microphone unavailable'):t('Нет доступа к камере','Camera unavailable'))
   else error()
  }finally{if(currentEpoch===epoch){busy=false;paint();enumerate()}}
 }
 async function restart(){
  if(!session||busy)return
  dialog.close()
  busy=true;paint()
  const old=session
  try{
   const config=await request('ice',{})
   if(session!==old)return
   ice=config;iceAt=Date.now()
   for(const id of peers.keys())drop(id)
   session=uid();confirmed=false;renewing=false
   await sync()
  }catch{
   if(old!==session&&!confirmed)leave()
   error()
  }finally{busy=false;paint()}
 }
 buttons.forEach(b=>{b.onclick=()=>toggle(b.dataset.kind)})
 listen.onclick=()=>toggle(null)
 hang.onclick=()=>leave()
 options.onclick=()=>enlarge(self)
 find('.vc-leave').onclick=()=>leave()
 find('.vc-close').onclick=()=>dialog.close()
 find('.vc-retry').onclick=restart
 devices.forEach(el=>{el.onchange=()=>toggle(el.dataset.device,el.value)})
 dialog.onclose=()=>{if(!dialog.open){preview.srcObject=null;preview.remove();zoom=null}}
 const resume=()=>{
  play.hidden=true
  for(const p of peers.values())showMedia(p)
  if(session&&confirmed&&!document.hidden&&Date.now()-lastHeartbeat>20000)heartbeat()
 }
 play.onclick=resume
 const hide=()=>leave()
 const mediaDevices=navigator.mediaDevices
 mediaDevices?.addEventListener?.('devicechange',enumerate)
 window.addEventListener('pagehide',hide)
 document.addEventListener('visibilitychange',resume)
 window.addEventListener('online',resume)
 paint()
 return {update,destroy(){
  if(!alive)return
  alive=false;window.removeEventListener('pagehide',hide)
  document.removeEventListener('visibilitychange',resume)
  mediaDevices?.removeEventListener?.('devicechange',enumerate)
  window.removeEventListener('online',resume)
  leave();container.replaceChildren()
 }}
}
