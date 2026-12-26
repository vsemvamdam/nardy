import {activeCall,updateCall,receiveSignal,inbox,iceServers} from './call.js'
import {atomic} from './store.js'
import {config,uid} from './games.js'
import {begin,visible,check,move,snapshot,frame,expired} from './table.js'
import {profile,social,clean,award,scoreKey} from './social.js'
import {WEEK,newCup,advance,cupStart,register} from './cup.js'

const enc=new TextEncoder()
async function hash(text){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text))),b=>b.toString(16).padStart(2,'0')).join('')}
async function pwd(text,salt){
 const k=await crypto.subtle.importKey('raw',enc.encode(text),'PBKDF2',false,['deriveBits'])
 return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:100000,hash:'SHA-256'},k,256)).join('.')
}
function setup(r,c,players){
 r.config=c
 r.seats=c.bots.map(l=>l?null:players.shift()||null)
 r.names=r.seats.map((x,i)=>x?r.members[x].name:c.bots[i]?'Bot '+c.bots[i]:'')
 Object.assign(r,{ready:[],proposal:null,seq:0,state:null,match:null,log:[],clocks:null,limit:null})
}
function room(p,c,now){
 const code=uid().slice(0,10).toUpperCase()
 const r={code,host:p.id,members:{[p.id]:{name:p.name}},banned:[],locked:false,chat:[],signals:[],created:now,seen:now,permanent:false,revision:1,media:0}
 c.bots[0]=0
 setup(r,c,[p.id])
 return r
}
function codeOf(d){check(typeof d.code==='string'&&/^[0-9A-F]{10}$/.test(d.code),'missing');return 'r/'+d.code}
function seatsReady(r){return r.seats.every((a,i)=>r.config.bots[i]||a&&r.ready.includes(a))}
const validImage=s=>{
 if(typeof s!=='string'||s.length>=30000)return false
 const match=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s)
 if(!match)return false
 try{
  const bytes=atob(match[2])
  if(match[1]==='jpeg')return bytes.startsWith('\xff\xd8\xff')&&bytes.endsWith('\xff\xd9')
  if(match[1]==='webp')return bytes.startsWith('RIFF')&&bytes.slice(8,12)==='WEBP'
  return bytes.startsWith('\x89PNG\r\n\x1a\n')&&bytes.slice(12,16)==='IHDR'
 }catch{return false}
}
function validConfig(d){
 check(typeof d.id==='string'&&(d.opts===undefined||d.opts&&typeof d.opts==='object'&&!Array.isArray(d.opts))&&(d.bots===undefined||Array.isArray(d.bots)),'game')
 check(d.opts?.variant===undefined||typeof d.opts.variant==='string','game')
 return config(d.id,d.opts,d.bots)
}
async function tournament(tx,p,d,now){
 const current=cupStart(now)
 const start=d.op==='cup'&&d.start===current-WEEK?d.start:current
 const k='cup/'+start,t=await tx.get(k)||newCup(start)
 if(d.op==='register')register(t,p,now)
 if(d.op==='withdraw'){check(now<start,'late');t.roster=t.roster.filter(a=>a.id!==p.id)}
 const changed=await advance(t,now,async(a,b,opens)=>{
  const r=room(a,config('chess',{clock:'300+0'}),opens)
  r.members[b.id]={name:b.name};setup(r,r.config,[a.id,b.id]);r.cup=true;r.rated=true
  r.waitingUntil=opens+300000
  tx.put('r/'+r.code,r);return r.code
 },async c=>{
  const r=await tx.get('r/'+c)
  if(!r)return null
  if(expired(r,now)){
   const flag=r.last+r.clocks[r.state.turn]
   move(r,'timeout',r.state.turn,null,flag)
   await award(tx,r,flag)
   tx.put('f/'+r.match+'/'+r.seq,snapshot(r))
   r.revision++;tx.put('r/'+r.code,r)
  }else if(!r.state&&r.waitingUntil<=now&&!r.cancelled){
   r.cancelled=true;r.revision++;tx.put('r/'+r.code,r)
  }
  return r
 })
 if(changed&&t.champion&&t.roster.length>=2&&!t.rewarded){
  const champ=await tx.get('p/'+t.champion.id)
  if(!champ.badges.includes('cup'))champ.badges.push('cup')
  champ.credit+=300;champ.xp+=500;t.rewarded=true;tx.put('p/'+champ.id,champ)
 }
 if(changed||d.op!=='cup')tx.put(k,t)
 const output=structuredClone(t)
 for(let pair of output.rounds.flat())if(!pair.players.some(x=>x.id===p.id))delete pair.code
 return {...output,now}
}
async function match(tx,p,d,now){
 const c=validConfig(d)
 c.bots.fill(0)
 const ranking=scoreKey(c,now),key='queue/'+ranking+'/'+JSON.stringify(c.opts)
 const q=await tx.get(key)||{entries:[]}
 const entries=(q.entries||[]).filter(x=>x.until>now)
 const mine=entries.find(x=>x.ids.includes(p.id))
 const eligible=entries.filter(x=>x.ids.length<c.opts.n&&!x.ids.some(id=>p.blocked.includes(id)))
 const weight=x=>Math.abs(x.rating-(p.ratings[ranking]??1200))
 eligible.sort((a,b)=>weight(a)-weight(b))
 for(const entry of mine?[mine]:eligible.slice(0,8)){
  const r=await tx.get('r/'+entry.code)
  if(!r||r.cancelled||r.state)continue
  if(r.seats.includes(p.id))return r
  if((await Promise.all(entry.ids.map(id=>tx.get('p/'+id)))).some(other=>other.blocked.includes(p.id)))continue
  r.members[p.id]={name:p.name}
  entry.ids.push(p.id)
  const i=r.seats.indexOf(null)
  r.seats[i]=p.id;r.names[i]=p.name
  entry.until=r.waitingUntil=now+120000
  tx.put(key,{entries})
  return r
 }
 const r=room(p,c,now)
 r.rated=true;r.queueKey=key;r.waitingUntil=now+120000
 entries.push({code:r.code,ids:[p.id],until:r.waitingUntil,rating:p.ratings[ranking]??1200})
 tx.put(key,{entries})
 return r
}
async function dequeue(tx,r){
 if(!r.queueKey)return
 const q=await tx.get(r.queueKey)
 if(q)tx.put(r.queueKey,{entries:q.entries.filter(x=>x.code!==r.code)})
 delete r.queueKey
}
async function dispatch(tx,id,guest,account,d,now,env){
 const {op}=d,key='p/'+id
 let p=await tx.get(key)
 if(!p){p=profile(id,d.name);tx.put(key,p)}
 if(op==='profile')return {...p,account,canTransfer:account&&!!(await tx.get('p/'+guest))?.xp&&!(await tx.get('p/'+guest)).moved,premium:env.TEST_PREMIUM==='1'&&env.TESTING===true}
 if(op==='transfer'&&account){
  const from=await tx.get('p/'+guest)
  check(from&&from.xp&&!from.moved)
  for(let field of ['wins','xp','credit']){p[field]+=from[field];from[field]=0}
  p.badges=[...new Set(p.badges.concat(from.badges))];from.moved=true
  p.series=Math.max(p.series,from.series);from.series=0
  p.theme={...from.theme,...p.theme};p.ratings={...from.ratings,...p.ratings}
  p.inventory=[...new Set([...p.inventory,...from.inventory])]
  p.history=[...p.history,...from.history].sort((a,b)=>b.when-a.when).slice(0,60)
  from.history=[];from.badges=[];from.inventory=[];from.ratings={};from.theme={}
  tx.put('p/'+guest,from);tx.put(key,p);return p
 }
 if(['save','unlock','friends','friend','block','report','invite','leaderboard'].includes(op))return social(tx,p,d,now)
 if(['register','cup','withdraw'].includes(op))return tournament(tx,p,d,now)
 if(op==='frame'){
  check(typeof d.match==='string'&&/^[a-f0-9]{32}$/.test(d.match)&&Number.isSafeInteger(d.seq)&&d.seq>=0)
  const f=await tx.get('f/'+d.match+'/'+d.seq)
  check(f,'missing')
  let seat=f.seats.indexOf(id)
  // Imported access covers only the matches accepted at transfer time.
  if(seat<0&&account)seat=f.seats.findIndex((x,i)=>x&&p.history.some(h=>h.match===f.match&&h.seat===i&&h.ids[i]===x))
  if(seat<0){
   check(f.code&&f.code===d.code)
   const room=await tx.get(codeOf(d))
   check(room?.members[id]&&(room.permanent||now-room.seen<14*86400000))
  }
  return frame(f,seat)
 }
 let r,dirty=false,played=false
 if(op==='create'){
  const c=validConfig(d)
  r=room(p,c,now)
  if(d.password){check(typeof d.password==='string'&&d.password.length<=64);r.pass=await pwd(d.password,r.code)}
  r.permanent=d.permanent===true
  dirty=true
 }else if(op==='match'){
  r=await match(tx,p,d,now);dirty=true
 }else{
  r=await tx.get(codeOf(d))
  check(r&&(r.permanent||now-r.seen<14*86400000),'missing')
  check(!r.banned.includes(id))
  if(op==='join'&&!r.members[id]){
   check(!r.locked&&!r.rated&&Object.keys(r.members).length<30,'locked')
   check(!r.pass||typeof d.password==='string'&&d.password.length>0&&d.password.length<=64&&await pwd(d.password,r.code)===r.pass,'password')
   const host=await tx.get('p/'+r.host)
   check(!host.blocked.includes(id)&&!p.blocked.includes(r.host))
   r.members[id]={name:p.name}
   const spot=r.seats.findIndex((a,i)=>!a&&!r.config.bots[i])
   if(spot>=0&&!d.watch&&!r.state){r.seats[spot]=id;r.names[spot]=p.name}
   dirty=true
  }
 }
 check(Object.hasOwn(r.members,id))
 const me=r.members[id],owner=r.host===id,seat=r.seats.indexOf(id)
 if(me.name!==p.name){
  me.name=p.name
  if(seat>=0)r.names[seat]=p.name
  dirty=true
 }
 const playing=r.state?.winner===null
 if(r.waitingUntil&&now>=r.waitingUntil&&!r.state&&!r.cancelled){
  r.cancelled=true;await dequeue(tx,r);dirty=true
 }
 if(op==='cancel'||(op==='stand'&&r.rated)){
  check(seat>=0&&r.rated&&!r.cup&&!r.state)
  r.cancelled=true;await dequeue(tx,r);dirty=true
 }
 if(r.cancelled)check(['cancel','stand','poll','join'].includes(op),'late')
 if(op==='ice'){
  check(seat>=0)
  return iceServers(env,id,now)
 }
 if(op==='chat'){
  check(!me.sent||now-me.sent>600,'rate')
  const msg=clean(d.text,260),image=validImage(d.image)?d.image:null
  check((d.image==null||d.image===''||image)&&(msg||image),'illegal')
  me.sent=now;r.chat=[...r.chat,{id,name:me.name,msg,image,at:now}].slice(-20);dirty=true
 }
 if(op==='signal'){
  check(!p.blocked.includes(d.to))
  receiveSignal(r,id,d,now);dirty=true
 }
 if(op==='call'){
  updateCall(r,id,d,now);dirty=true
 }
 if(op==='lock'){check(owner&&!r.rated);r.locked=!r.locked;dirty=true}
 if(op==='kick'){
  check(owner&&!r.rated&&typeof d.target==='string'&&d.target!==id&&Object.hasOwn(r.members,d.target)&&(!playing||!r.seats.includes(d.target)))
  r.banned.push(d.target);delete r.members[d.target]
  setupUnlessInGame(r,d.target);dirty=true
 }
 if(op==='sit'||(op==='stand'&&!r.rated)){
  check(!r.rated&&!playing&&(op==='sit'?seat<0:seat>=0))
  let players=r.seats.filter(x=>x&&x!==id)
  if(op==='sit')players.push(id)
  check(players.length<=r.config.bots.filter(x=>!x).length,'full')
  setup(r,r.config,players);dirty=true
 }
 if(op==='change'){
  check(d.match===undefined||d.match===r.match,'stale')
  check(seat>=0&&!r.rated)
  const c=validConfig(d);c.bots[0]=0
  check(c.bots.filter(x=>!x).length>=r.seats.filter(Boolean).length,'full')
  r.proposal={config:c,votes:[id],token:uid()}
  dirty=true
 }
 if(op==='vote'){
  check(typeof d.accept==='boolean','illegal')
  check(seat>=0&&r.proposal?.token===d.token&&d.token,'stale')
  if(!d.accept)r.proposal=null
  else if(!r.proposal.votes.includes(id))r.proposal.votes.push(id)
  dirty=true
 }
 if(r.proposal&&r.seats.every(x=>!x||r.proposal.votes.includes(x))){
  setup(r,r.proposal.config,r.seats.filter(Boolean));dirty=true
 }
 if(op==='ready'){
  check(seat>=0&&!playing&&(!r.rated||!r.state)&&d.match===r.match,'stale')
  if(!r.ready.includes(id))r.ready.push(id)
  if(seatsReady(r)){await dequeue(tx,r);begin(r,now);played=true}
  dirty=true
 }
 if(r.state?.winner===null){
  let act=null
  if(expired(r,now))act='timeout'
  else if(op==='play'||op==='resign'){
   check(seat>=0&&d.seq===r.seq&&d.match===r.match,'stale')
   act=op
  }else if(op==='poll'&&r.config.bots[r.state.turn]&&now>=(r.nextBot||0))act='bot'
  if(act){
   move(r,act,seat,d.action,act==='timeout'&&r.clocks?r.last+r.clocks[r.state.turn]:now,undefined,60);dirty=played=true
   await award(tx,r,now)
  }
 }else if(op==='play'||op==='resign')throw Error('finished')
 if(played)tx.put('f/'+r.match+'/'+r.seq,snapshot(r))
 if(dirty){r.seen=now;r.revision++;tx.put('r/'+r.code,r)}
 const signals=inbox(r,id,d.cursor||0,p.blocked,now)
 return {...visible(r,r.seats.indexOf(id),now),code:r.code,host:r.host,me:id,rated:!!r.rated,cup:!!r.cup,cancelled:!!r.cancelled,waitingUntil:r.waitingUntil,locked:r.locked,permanent:r.permanent,
  members:Object.entries(r.members).map(([id,m])=>({id,name:m.name,call:p.blocked.includes(id)?null:activeCall(r,id,now),video:m.video,audio:m.audio})),seats:r.seats,ready:r.ready,proposal:r.proposal,
  chat:r.chat.filter(x=>!p.blocked.includes(x.id)),signals,revision:r.revision}
}
function setupUnlessInGame(r,id){
 if(r.seats.includes(id))setup(r,r.config,r.seats.filter(x=>x&&x!==id))
}
export async function handle(request,db,accountId=null,env={},now=Date.now()){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}})
 if(request.method==='GET')return reply({app:'VSEM Games',version:'1.0.0'})
 const origin=request.headers.get('origin')
 if(request.method!=='POST'||origin&&origin!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'denied'},403)
 try{
  const token=request.headers.get('x-vsem')
  check(/^[a-f0-9]{64}$/.test(token))
  const guest=(await hash('guest/'+token)).slice(0,24),id=accountId?(await hash('user/'+accountId)).slice(0,24):guest
  check(Number(request.headers.get('content-length')||0)<=48000,'large')
  const raw=await request.text()
  check(raw.length<=34000,'large')
  let d
  try{d=JSON.parse(raw)}catch{throw Error('illegal')}
  check(d&&typeof d.op==='string')
  check(['profile','transfer','save','unlock','friends','friend','block','report','invite','leaderboard','register','cup','withdraw','frame','create','match','join','ice','chat','signal','call','lock','kick','sit','stand','change','vote','ready','play','poll','resign','cancel'].includes(d.op),'illegal')
  return reply(await atomic(db,tx=>dispatch(tx,id,guest,!!accountId,d,now,env)))
 }catch(e){
  const code=['stale','turn','denied','illegal','password','rate','large','missing','locked','finished','late','full','game'].includes(e.message)?e.message:'server'
  if(env.TESTING&&code==='server')console.error(e.message)
  return reply({error:code},code==='server'?500:code==='stale'?409:400)
 }
}
