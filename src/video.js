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
.vg-call .vc-options.trouble,.vg-call .vc-play{background:#5c4014;border-color:#eabc78;color:#fff1d5}
.vg-call .vc-peer.quiet small:before{content:'○ '}
.vg-call .vc-peer.pending small:before{content:'… '}
.vg-call [hidden],.vc-dialog [hidden]{display:none!important}
.vc-dialog{max-width:min(92vw,680px);padding:16px}
.vc-dialog>div{display:flex;align-items:center;justify-content:space-between;gap:10px}
.vc-dialog video{display:block;width:100%;max-height:55dvh;object-fit:contain;border-radius:14px;background:black}
.vc-dialog .vc-person{min-width:0;overflow-wrap:anywhere}
.vc-dialog label{margin:12px 0}
.vc-dialog .vc-state{margin:10px 0 0;font-size:.95rem}
.vc-dialog .vc-path,.vc-dialog .vc-notice{font-size:.9rem;line-height:1.4;margin:.35rem 0 .5rem;color:#b8decf}
.vc-dialog .vc-notice{color:#f7d79a}
.vc-dialog .vc-mode{display:flex;align-items:center;gap:10px;margin:5px 0;min-height:44px;cursor:pointer}
.vc-dialog .vc-mode input{margin:0;width:22px;height:22px;accent-color:#e7c383}
.vc-dialog .vc-test,.vc-dialog .vc-hear{width:100%;margin-bottom:8px}
.vc-dialog .vc-result{font-size:.9rem;line-height:1.4;margin:.15rem 0 .7rem;color:#b8decf}
.vc-dialog .vc-result:empty{display:none}
.vc-dialog .vc-result[data-state=missing]{color:#f7d79a}
.vc-dialog .vc-actions button{flex:1}
.vc-dialog .vc-actions button,.vc-dialog .vc-close{white-space:normal}
.vc-dialog select{min-width:0;max-width:100%}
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
 // A transport preference is local to this tab. Never persist devices, SDP
 // or credentials. A reload still requires an explicit join.
 let relayOnly=false,waitingSince=0,refreshing=false
 try{relayOnly=sessionStorage.getItem('vsem:relay')==='1'}catch{}
 const hasTurn=servers=>servers.some(server=>[].concat(server.urls).some(url=>/^turns?:/i.test(url)))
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
    <p class="vc-path"></p>
    <p class="vc-notice" role="status" hidden></p>
    <button type="button" class="vc-hear primary" hidden>${t('Слышать звук','Hear audio')}</button>
    <label class="vc-mode"><input type="checkbox" class="vc-relay">${t('Только через TURN','Use TURN only')}</label>
    <button type="button" class="vc-test">${t('Проверить TURN','Test TURN')}</button>
    <p class="vc-result" role="status" aria-live="polite"></p>
    <label hidden>${t('Микрофон','Microphone')}<select data-device="audio"></select></label>
    <label hidden>${t('Камера','Camera')}<select data-device="video"></select></label>
    <div class="vc-actions"><button class="vc-retry">${t('Переподключить','Reconnect')}</button>
    <button class="vc-leave">${t('Выйти из звонка','Hang up')}</button></div>
   </dialog>`
 const find=selector=>container.querySelector(selector)
 const controls=find('.vg-call'),strip=find('.vc-strip')
 const buttons=container.querySelectorAll('[data-kind]'),hang=find('.vc-end'),play=find('.vc-play')
 const listen=find('.vc-listen'),options=find('.vc-options'),dialog=find('.vc-dialog'),preview=document.createElement('video')
 const relay=find('.vc-relay'),notice=find('.vc-notice'),pathLabel=find('.vc-path')
 const test=find('.vc-test'),result=find('.vc-result')
 let probe=null
 preview.muted=true;preview.autoplay=true;preview.playsInline=true
 const devices=dialog.querySelectorAll('[data-device]')
 const track=kind=>local?.getTracks().find(t=>t.kind===kind&&t.readyState==='live')||null
 const present=kind=>!!track(kind)
 const info=()=>({session,audio:present('audio'),video:present('video')})
 const active=p=>alive && session && peers.get(p.id)===p
 const error=()=>toast(t('Связь прервалась. Игра продолжается.','Call interrupted. The game continues.'))
 const current=()=>room?.members.find(m=>m.id===room.me)
 const participants=()=>room.members.filter(m=>m.id!==room.me && m.call && allowed(m.id))
 const offline=()=>navigator.onLine===false
 // Request only a new allocation. No SDP is sent, no devices are opened,
 // and neither the ICE configuration nor the active call is modified.
 function endProbe(){
  const item=probe
  probe=null
  if(item){
   clearTimeout(item.timer)
   if(item.pc){item.pc.onicecandidate=null;item.pc.close()}
  }
  result.textContent='';delete result.dataset.state
  test.disabled=busy
 }
 async function testTurn(){
  if(!session||busy||probe||!dialog.open)return
  const item={session,pc:null,timer:null}
  probe=item;test.disabled=true
  result.dataset.state='checking'
  result.textContent=t('Проверяем доступность TURN…','Checking TURN availability…')
  const current=()=>probe===item&&alive&&session===item.session&&dialog.open
  const finish=ok=>{
   if(probe!==item)return
   const visible=current()
   endProbe()
   if(!visible)return
   result.dataset.state=ok?'received':'missing'
   result.textContent=ok?t('Получен адрес ретранслятора. Передача звука и видео не проверялась.','Relay address received. Audio and video delivery were not tested.'):
    t('Адрес ретранслятора не получен. Проверьте сеть или повторите позже.','No relay address received. Check your network or try again later.')
  }
  item.timer=setTimeout(()=>finish(false),14000)
  try{
   const servers=await request('ice',{})
   if(!current()||!hasTurn(servers)){finish(false);return}
   const pc=item.pc=new RTCPeerConnection({iceServers:servers,iceTransportPolicy:'relay',bundlePolicy:'max-bundle'})
   pc.onicecandidate=e=>{
    const c=e.candidate
    if(!c)finish(false)
    else if(c.type==='relay'||/\btyp relay\b/.test(c.candidate))finish(true)
   }
   pc.addTransceiver('audio',{direction:'recvonly'})
   const offer=await pc.createOffer()
   if(current())await pc.setLocalDescription(offer)
  }catch{finish(false)}
 }
 function blocked(p,value){
  if(!active(p))return
  p.blocked=value
  play.hidden=![...peers.values()].some(peer=>peer.blocked)
  status()
 }
 function showMedia(p){
  if(!p||!active(p)||document.hidden)return
  p.el.play().catch(()=>{})
  if(p.audio.srcObject?.getAudioTracks().length)p.audio.play().then(()=>blocked(p,false)).catch(e=>{
   if(e.name==='NotAllowedError')blocked(p,true)
  })
 }
 // A configured TURN server does not mean a call used it. Only keep the
 // selected route type for diagnostics, never a network address or report.
 async function inspect(p){
  if(!active(p)||p.inspecting||p.pc.connectionState!=='connected')return
  p.inspecting=true;p.checked=Date.now()
  try{
   const stats=await p.pc.getStats()
   if(!active(p)||p.pc.connectionState!=='connected')return
   const rows=[...stats.values()]
   const chosen=rows.find(s=>s.type==='transport'&&s.selectedCandidatePairId)
   const pair=stats.get(chosen?.selectedCandidatePairId)||rows.find(s=>s.type==='candidate-pair'&&s.state==='succeeded'&&(s.nominated||s.selected))
   const localType=stats.get(pair?.localCandidateId)?.candidateType,remoteType=stats.get(pair?.remoteCandidateId)?.candidateType
   p.route=localType==='relay'||remoteType==='relay'?'relay':localType&&remoteType?'direct':null
   status()
  }catch{/* Statistics are optional. A missing report is not a failed call. */}
  finally{p.inspecting=false}
 }
 function status(){
  if(!session)return
  const others=[...peers.values()],total=participants().length
  const connected=others.filter(p=>!p.box.classList.contains('pending')).length
  if(connected>=total)waitingSince=0
  else if(!waitingSince)waitingSince=Date.now()
  const slow=waitingSince&&Date.now()-waitingSince>10000
  options.classList.toggle('trouble',!!(slow||offline()))
  if(!dialog.open||!zoom)return
  const own=zoom===self,selected=own?others:[zoom]
  const pending=!own&&zoom.box.classList.contains('pending')
  const state=own?(total?t('Подключено собеседников','Peers connected')+' · '+connected+'/'+total:t('Ждём собеседника','Waiting for others')):
   pending?t('Восстанавливаем связь…','Reconnecting…'):zoom.box.classList.contains('quiet')?t('Микрофон выключен','Microphone off'):t('На связи','Connected')
  find('.vc-person').textContent=zoom.caption.textContent
  if(find('.vc-state').textContent!==state)find('.vc-state').textContent=state
  const count=route=>selected.filter(p=>p.route===route).length
  const labels=[]
  if(count('direct'))labels.push(t('Напрямую','Direct')+' · '+count('direct'))
  if(count('relay'))labels.push(t('Через TURN','Via TURN')+' · '+count('relay'))
  pathLabel.textContent=labels.join('   /   ')||(pending||!connected?'':t('Маршрут уточняется','Checking connection path'))
  pathLabel.hidden=!pathLabel.textContent
  const warning=offline()?t('Нет сети. Повторим подключение, когда сеть появится.','Offline. The call will retry when online.'):
   !play.hidden?t('Браузер ожидает вашего разрешения на звук.','The browser needs a tap to play audio.'):
   relayOnly&&!hasTurn(ice)?t('TURN недоступен. Снимите флажок, чтобы разрешить прямую связь.','TURN is unavailable. Uncheck this option to allow a direct call.'):
   !hasTurn(ice)?t('TURN не настроен. Для звонка нужна прямая связь.','TURN is not configured. Calls require a direct connection.'):
   slow&&relayOnly?t('Нет связи через TURN. Попробуйте другую сеть или отключите этот режим.','No connection via TURN yet. Try another network or turn this mode off.'):
   slow?t('Проверьте сеть. Если связи нет, попробуйте режим TURN.','Check your network. If the call still fails, try TURN.'):
   t('При смене режима звонок подключится заново.','Switching modes reconnects the call.')
  if(notice.textContent!==warning)notice.textContent=warning
  find('.vc-hear').hidden=play.hidden
  notice.hidden=false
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
  for(const remote of peers.values()){showMedia(remote);inspect(remote)}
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
  relay.disabled=busy||(!relayOnly&&!hasTurn(ice))
  test.disabled=busy||!!probe
  if(!busy)relay.checked=relayOnly
  find('.vc-retry').disabled=busy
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
  play.hidden=![...peers.values()].some(peer=>peer.blocked)
  clearTimeout(p.batch)
  p.pc.ontrack=null;p.pc.onconnectionstatechange=null;p.pc.oniceconnectionstatechange=null;p.pc.onicecandidate=null
  p.pc.close();p.el.srcObject=null;p.audio.srcObject=null;p.box.remove()
 }
 function leave(send=true){
  endProbe()
  const old=session
  epoch++;session=null;confirmed=false;renewing=false;waitingSince=0;refreshing=false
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
  p.route=null
  p.box.classList.add('pending')
  status()
 }
 // A full SDP replaces its previous version in the single per-pair mailbox.
 // No separate trickle packets can overtake an offer or erase a pending answer.
 function publish(p){
  if(!active(p)||!p.pc.localDescription||p.pc.connectionState==='connected')return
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
   const flush=()=>{clearTimeout(p.batch);publish(p)}
   // WebKit may emit the first candidate during setLocalDescription. Keep
   // one ordered mailbox, then flush again for slower TCP/TLS candidates.
   pc.onicecandidate=e=>{
    if(!active(p))return
    if(e.candidate?.type==='relay')p.relaySeen=true
    if(pc.connectionState==='connected')return
    if(!e.candidate)flush()
    else {
     clearTimeout(p.batch);p.batch=setTimeout(flush,180)
    }
   }
   const desc=offer?await pc.createAnswer():await pc.createOffer()
   if(!active(p))return
   await pc.setLocalDescription(desc)
   if(!active(p))return
   if(pc.iceGatheringState==='complete')flush()
   else if(!p.batch)p.batch=setTimeout(flush,900)
  }catch{recover(p)}
 }
 /** @returns {RTCConfiguration} */
 function connectionOptions(only){
  return {iceServers:ice,bundlePolicy:'max-bundle',iceTransportPolicy:only?'relay':'all'}
 }
 function connect(member,offer=null,only=relayOnly) {
  drop(member.id)
  const stream=new MediaStream()
  const pc=new RTCPeerConnection(connectionOptions(only))
  const p={pc,only,lost:0,count:0,route:null,checked:0,relaySeen:false,id:member.id,session:member.call,link:offer?.link||uid(),created:Date.now(),
   outgoing:Promise.resolve(),incoming:Promise.resolve(),...videoBox(strip,stream,member.name)}
  peers.set(member.id,p)
  p.box.onclick=()=>enlarge(p)
  pc.ontrack=e=>{
   if(!active(p))return
   if(e.track.kind==='audio')p.audio.srcObject=new MediaStream([e.track])
   else if(!stream.getTracks().includes(e.track))stream.addTrack(e.track)
   e.track.onunmute=()=>showMedia(p)
  }
  const changed=()=>{
   if(!active(p))return
   if([pc.connectionState,pc.iceConnectionState].some(state=>['disconnected','failed','closed'].includes(state)))recover(p)
   else if(pc.connectionState==='connected'){
    p.lost=0;p.box.classList.remove('pending')
    p.count=0;quality(p).catch(()=>{})
    showMedia(p);inspect(p)
   }
   status()
  }
  pc.onconnectionstatechange=changed
  pc.oniceconnectionstatechange=changed
  negotiate(p,offer)
 }
 const allowed=id=>(room.callSeats||room.seats).includes(id)
 function reconcile() {
  const others=participants()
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
   else if(desc.type==='retry' && room.me<sig.from && p?.link===desc.link)connect(from,null,fallback(p))
  }
  for(const m of others) {
   const p=peers.get(m.id)
   if(p){
    p.box.classList.toggle('voice',!m.video)
    p.box.classList.toggle('quiet',!m.audio)
    p.caption.textContent=m.name
    quality(p).catch(()=>{})
    if(dialog.open&&Date.now()-p.checked>4000)inspect(p)
    const elapsed=Date.now()-(p.lost||p.created)
    if(!offline()&&((p.lost && elapsed>4800) || (p.pc.connectionState!=='connected' && elapsed>22000))) {
     if(room.me<m.id)connect(m,null,fallback(p))
     else {p.lost=0;p.created=Date.now();send(p,{type:'retry',link:p.link}).catch(()=>{})}
    }
   }
   if(!peers.has(m.id) && room.me<m.id)connect(m)
  }
  status()
 }
 // A mobile handoff can leave a nominated direct route with a bad NAT
 // mapping. Only try relay-only automatically after we actually gathered a
 // relay candidate. If that attempt fails, allow all routes again.
 const fallback=p=>relayOnly||(!p.only&&p.relaySeen&&hasTurn(ice))
 function renewIce(){
  if(!session||refreshing||offline()||Date.now()-iceAt<2400000)return
  const old=session
  refreshing=true
  request('ice',{}).then(servers=>{
   if(!alive||old!==session)return
   ice=servers;iceAt=Date.now()
   for(const p of peers.values()){
    try{p.pc.setConfiguration(connectionOptions(p.only))}catch{/* New calls will use refreshed credentials. */}
   }
  }).catch(()=>{if(old===session)iceAt=Date.now()-2370000})
   .finally(()=>{if(old===session)refreshing=false})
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
  renewIce()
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
     if(!old||!deviceId||kind!=='video'||!['NotReadableError','AbortError'].includes(e.name)||!valid())throw e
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
 async function restart(force=relayOnly){
  if(!session||busy)return
  endProbe()
  dialog.close()
  busy=true;paint()
  const old=session,currentEpoch=epoch
  try{
   const config=await request('ice',{})
   if(session!==old)return
   if(force&&!hasTurn(config)){toast(t('Сервер TURN недоступен.','TURN server unavailable.'));return}
   relayOnly=force
   try{sessionStorage.setItem('vsem:relay',force?'1':'0')}catch{}
   ice=config;iceAt=Date.now()
   for(const id of peers.keys())drop(id)
   session=uid();confirmed=false;renewing=false;refreshing=false;waitingSince=0
   await sync()
  }catch{
   if(currentEpoch!==epoch)return
   if(old!==session&&!confirmed)leave()
   error()
  }finally{if(currentEpoch===epoch){busy=false;paint()}}
 }
 buttons.forEach(b=>{b.onclick=()=>toggle(b.dataset.kind)})
 listen.onclick=()=>toggle(null)
 hang.onclick=()=>leave()
 options.onclick=()=>enlarge(self)
 find('.vc-leave').onclick=()=>leave()
 find('.vc-close').onclick=()=>{endProbe();dialog.close()}
 test.onclick=testTurn
 find('.vc-retry').onclick=()=>restart()
 relay.onchange=()=>restart(relay.checked)
 devices.forEach(el=>{el.onchange=()=>toggle(el.dataset.device,el.value)})
 dialog.onclose=()=>{if(!dialog.open){endProbe();preview.srcObject=null;preview.remove();zoom=null}}
 const resume=event=>{
  if(!alive||!session||document.hidden)return
  play.hidden=true
  self?.el.play().catch(()=>{})
  for(const p of peers.values())showMedia(p)
  if(!confirmed)return
  renewIce()
  if(event.type==='online'){
   for(const p of peers.values())if(p.lost||['closed','failed'].includes(p.pc.connectionState))p.lost=Date.now()-5000
   heartbeat()
  }else if(Date.now()-lastHeartbeat>20000)heartbeat()
  status()
 }
 play.onclick=resume
 find('.vc-hear').onclick=resume
 const hide=()=>leave()
 const mediaDevices=navigator.mediaDevices
 mediaDevices?.addEventListener?.('devicechange',enumerate)
 window.addEventListener('pagehide',hide)
 document.addEventListener('visibilitychange',resume)
 window.addEventListener('online',resume)
 window.addEventListener('offline',status)
 paint()
 return {update,destroy(){
  if(!alive)return
  alive=false;window.removeEventListener('pagehide',hide)
  document.removeEventListener('visibilitychange',resume)
  mediaDevices?.removeEventListener?.('devicechange',enumerate)
  window.removeEventListener('online',resume)
  window.removeEventListener('offline',status)
  leave();container.replaceChildren()
 }}
}
