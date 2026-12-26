import {atomic} from './store.js'
import {config,uid} from './games.js'
import {begin,visible,check,move,snapshot,frame,expired} from './table.js'
import {profile,social,clean,award,scoreKey} from './social.js'
import {newCup,advance,cupStart,register} from './cup.js'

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
function codeOf(d){check(/^[0-9A-F]{10}$/.test(d.code),'missing');return 'r/'+d.code}
function seatsReady(r){return r.seats.every((a,i)=>r.config.bots[i]||a&&r.ready.includes(a))}
const validImage=s=>typeof s==='string'&&s.length<30000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s)
async function tournament(tx,p,d,now){
 const start=cupStart(now), k='cup/'+start
 const t=await tx.get(k)||newCup(start)
 if(d.op==='register')register(t,p,now)
 if(d.op==='withdraw'&&now<start)t.roster=t.roster.filter(a=>a.id!==p.id)
 const changed=await advance(t,now,async(a,b)=>{
  const r=room(a,config('chess',{clock:'300+0'}),now)
  r.members[b.id]={name:b.name};setup(r,r.config,[a.id,b.id]);r.cup=true;r.rated=true
  tx.put('r/'+r.code,r);return r.code
 },c=>tx.get('r/'+c))
 if(changed&&t.champion&&t.roster.length>=2){
  const champ=await tx.get('p/'+t.champion.id)
  if(!champ.badges.includes('cup'))champ.badges.push('cup')
  champ.credit+=300;champ.xp+=500;tx.put('p/'+champ.id,champ)
 }
 if(changed||d.op!=='cup')tx.put(k,t)
 const output=structuredClone(t)
 for(let pair of output.rounds.flat())if(!pair.players.some(x=>x.id===p.id))delete pair.code
 return {...output,now}
}
async function dispatch(tx,id,guest,account,d,now,env){
 const {op}=d,key='p/'+id
 let p=await tx.get(key)
 if(!p){p=profile(id,d.name);tx.put(key,p)}
 if(op==='profile')return {...p,account,canTransfer:account&&!!(await tx.get('p/'+guest))?.xp,premium:env.TEST_PREMIUM==='1'&&env.TESTING===true}
 if(op==='transfer'&&account){
  const from=await tx.get('p/'+guest)
  check(from&&from.xp&&!from.moved)
  for(let field of ['wins','xp','credit']){p[field]+=from[field];from[field]=0}
  p.badges=[...new Set(p.badges.concat(from.badges))];from.moved=true
  p.theme=from.theme;p.history=[...p.history,...from.history].slice(0,60)
  from.history=[];tx.put('p/'+guest,from);tx.put(key,p);return p
 }
 if(['save','friends','friend','block','report','invite','leaderboard'].includes(op))return social(tx,p,d,now)
 if(['register','cup','withdraw'].includes(op))return tournament(tx,p,d,now)
 if(op==='frame'){
  check(/^[a-f0-9]{32}$/.test(d.match)&&Number.isInteger(d.seq))
  const f=await tx.get('f/'+d.match+'/'+d.seq)
  check(f,'missing')
  const seat=f.seats.indexOf(id)
  check(seat>=0||(await tx.get(codeOf(d)))?.members[id])
  return frame(f,seat)
 }
 let r,dirty=false,played=false
 if(op==='create'){
  const c=config(d.id,d.opts,d.bots)
  r=room(p,c,now)
  if(d.password){check(typeof d.password==='string'&&d.password.length<=64);r.pass=await pwd(d.password,r.code)}
  r.permanent=d.permanent===true
  dirty=true
 }else if(op==='match'){
  const c=config(d.id,{variant:d.opts.variant,n:2})
  const k='queue/'+scoreKey(c,now)
  const wait=await tx.get(k)
  if(wait?.code&&wait.id!==id&&now-wait.at<120000&&!p.blocked.includes(wait.id)){
   const queued=await tx.get('r/'+wait.code)
   const opponent=await tx.get('p/'+wait.id)
   if(queued&&!queued.seats[1]&&!opponent.blocked.includes(id)){
    r=queued;r.members[id]={name:p.name};setup(r,c,[wait.id,id]);tx.put(k,{})
   }
  }
  if(!r){
   if(wait?.id===id&&now-wait.at<120000)r=await tx.get('r/'+wait.code)
   else{r=room(p,c,now);r.rated=true;tx.put(k,{id,code:r.code,at:now})}
  }
  dirty=true
 }else{
  r=await tx.get(codeOf(d))
  check(r&&(r.permanent||now-r.seen<14*86400000),'missing')
  check(!r.banned.includes(id))
  if(op==='join'&&!r.members[id]){
   check(!r.locked&&!r.rated&&Object.keys(r.members).length<30,'locked')
   check(!r.pass||d.password&&await pwd(String(d.password),r.code)===r.pass,'password')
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
 const playing=r.state?.winner===null
 if(op==='ice'){
  return env.ICE_SERVERS_JSON?JSON.parse(env.ICE_SERVERS_JSON):[{urls:'stun:stun.cloudflare.com:3478'}]
 }
 if(op==='chat'){
  check(!me.sent||now-me.sent>600,'rate')
  const msg=clean(d.text,260),image=validImage(d.image)?d.image:null
  check(msg||image,'illegal')
  me.sent=now;r.chat=[...r.chat,{id,name:me.name,msg,image,at:now}].slice(-20);dirty=true
 }
 if(op==='signal'){
  check(me.call&&r.members[d.to]?.call&&d.to!==id&&JSON.stringify(d.payload||'').length<16000)
  r.signals=r.signals.filter(x=>now-x.at<30000).slice(-54)
  r.signals.push({from:id,to:d.to,at:now,payload:d.payload,num:++r.media,session:r.members[d.to].call})
  dirty=true
 }
 if(op==='call'){
  check(!d.session||seat>=0&&/^[a-f0-9]{32}$/.test(d.session))
  me.call=d.session||null;dirty=true
 }
 if(op==='lock'){check(owner&&!r.rated);r.locked=!r.locked;dirty=true}
 if(op==='kick'){
  check(owner&&!r.rated&&d.target!==id&&r.members[d.target]&&(!playing||!r.seats.includes(d.target)))
  r.banned.push(d.target);delete r.members[d.target]
  setupUnlessInGame(r,d.target);dirty=true
 }
 if(op==='sit'||op==='stand'){
  check(!r.rated&&!playing)
  let players=r.seats.filter(x=>x&&x!==id)
  if(op==='sit')players.push(id)
  check(players.length<=r.config.bots.filter(x=>!x).length,'full')
  setup(r,r.config,players);dirty=true
 }
 if(op==='change'){
  check(seat>=0&&!r.rated)
  const c=config(d.id,d.opts,d.bots);c.bots[0]=0
  check(c.bots.filter(x=>!x).length>=r.seats.filter(Boolean).length,'full')
  r.proposal={config:c,votes:[id],token:uid()}
  dirty=true
 }
 if(op==='vote'){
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
  if(seatsReady(r)){begin(r,now);played=true}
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
   move(r,act,seat,d.action,now,undefined,60);dirty=played=true
   await award(tx,r,now)
  }
 }else if(op==='play'||op==='resign')throw Error('finished')
 if(played)tx.put('f/'+r.match+'/'+r.seq,snapshot(r))
 if(dirty){r.seen=now;r.revision++;tx.put('r/'+r.code,r)}
 const signals=r.signals.filter(x=>x.num>(d.cursor||0)&&x.to===id&&x.session===me.call&&now-x.at<30000)
 return {...visible(r,r.seats.indexOf(id),now),code:r.code,host:r.host,me:id,rated:r.rated,locked:r.locked,permanent:r.permanent,
  members:Object.entries(r.members).map(([id,m])=>({id,name:m.name,call:m.call})),seats:r.seats,ready:r.ready,proposal:r.proposal,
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
  const raw=await request.text()
  check(raw.length<=34000,'large')
  const d=JSON.parse(raw);check(d&&typeof d.op==='string')
  return reply(await atomic(db,tx=>dispatch(tx,id,guest,!!accountId,d,now,env)))
 }catch(e){
  const code=['stale','turn','denied','illegal','password','rate','large','missing','locked','finished','late','full','game'].includes(e.message)?e.message:'server'
  if(env.TESTING&&code==='server')console.error(e.message)
  return reply({error:code},code==='server'?500:code==='stale'?409:400)
 }
}
