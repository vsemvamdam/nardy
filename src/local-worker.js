import {advice} from './coach.js'
import {config,secret} from './games.js'
import {begin,visible,move,snapshot,frame,expired} from './table.js'
function promise(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
const req=indexedDB.open('vsem-tables',1)
req.onupgradeneeded=()=>req.result.createObjectStore('tables')
const db=promise(req)
async function get(key){return promise((await db).transaction('tables').objectStore('tables').get(key))}
async function save(r){
 const t=(await db).transaction('tables','readwrite'), store=t.objectStore('tables')
 store.put(r,'current')
 store.put(snapshot(r),r.match+'/'+r.seq)
 await new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=reject})
}
function seatFor(r){return r.solo?0:r.config.bots[r.state.turn]?-1:r.state.turn}
async function processMessage({op,data:d}){
 if(op==='hint')return advice(d.id,d.view,d.played)
 if(op==='frame'){
  const f=await get(d.match+'/'+d.seq)
  if(!f) throw Error('missing')
  const seat=(!secret(f.config.id)||f.solo)&&Number.isInteger(d.seat)&&d.seat>=0&&d.seat<f.seats.length&&!f.config.bots[d.seat]&&(!f.solo||d.seat===0)?d.seat:-1
  return frame(f,seat)
 }
 let r=await get('current'),now=Date.now(),write=false
 if(op==='new'||op==='rematch'){
  if(op==='rematch'&&(!r||r.state.winner===null||r.match!==d.match||r.seq!==d.seq))throw Error('stale')
  if(op==='new'){
   const c=config(d.id,d.opts,d.bots)
   r={config:c,names:d.names,seats:d.names.map((_,i)=>i),solo:d.solo,training:d.training}
  }
  begin(r,now);write=true
 }else if(!r)throw Error('missing')
 else if(expired(r,now)){move(r,'timeout',r.state.turn,null,now);write=true}
 else if(['bot','play','resign'].includes(op)){
  if(d.match!==r.match||d.seq!==r.seq)throw Error('stale')
  move(r,op,seatFor(r),d.action,now,Math.random,200);write=true
 }
 if(write)await save(r)
 const seat=seatFor(r)
 return {...visible(r,seat,now),solo:r.solo,training:r.training,pass:seat>=0&&!r.solo&&secret(r.config.id)&&!r.config.bots[seat]&&r.state.winner===null}
}
let queue=Promise.resolve()
onmessage=e=>{queue=queue.then(async()=>{
 const {key}=e.data
 try{
  const run=()=>processMessage(e.data)
  const parallel=['frame','hint'].includes(e.data.op)
  const result=parallel||!navigator.locks?await run():await navigator.locks.request('vsem-current-table',run)
  postMessage({key,result})
 }catch(err){postMessage({key,error:err.message})}
})}

