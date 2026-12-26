import {games,systemRandom,uid} from './games.js'
export function check(ok,code='denied'){if(!ok)throw Error(code)}
export function begin(r,now=Date.now(),rng=systemRandom){
 const {id,opts}=r.config
 const [seconds,bonus]=String(opts.clock||'600+5').split('+').map(Number)
 Object.assign(r,{match:uid(),state:games[id].create(opts,rng),seq:0,log:[],start:now,
 clocks:id==='chess'?[seconds*1000,seconds*1000]:null,bonus:bonus*1000,ready:[],proposal:null,
 limit:id==='poker'?(opts.timer||30)*1000:r.rated&&id!=='chess'?120000:null})
 r.last=now
 r.nextBot=now
 r.waitingUntil=null
}
export function timeLeft(r,now){
 let c=r.clocks?.slice()
 if(c&&r.state.winner==null)c[r.state.turn]=Math.max(0,c[r.state.turn]-Math.max(0,now-r.last))
 return c
}
export function expired(r,now){
 return r.state?.winner===null && ((r.limit&&now-r.last>=r.limit)||(r.clocks&&timeLeft(r,now)[r.state.turn]<=0))
}
export function move(r,kind,seat,action,now=Date.now(),rng=systemRandom,budget=100){
 const {id,bots}=r.config, g=games[id], s=r.state, turn=s.turn
 check(s.winner===null,'finished')
 let label,actor=turn
 if(r.clocks)r.clocks=timeLeft(r,now)
 if(kind==='resign'||kind==='timeout'){
  actor=kind==='timeout'?turn:seat
  check(actor>=0&&actor<s.n&&!s.left?.[actor]&&!s.out?.includes(actor))
  label=kind==='timeout'?['Время вышло','Time out']:['Сдача','Resigned']
  if(kind==='timeout'&&g.timeout)r.state=g.timeout(s,rng)
  else if(g.leave)r.state=g.leave(s,actor,rng)
  else s.winner=1-actor
 }else{
  if(kind==='bot'){
   check(bots[turn]>0)
   action=g.bot(structuredClone(g.view(s,turn)),bots[turn],Math.random,budget)
  }else check(seat===turn&&!bots[turn],'turn')
  try{
   r.state=g.apply(s,action,rng)
   label=['ru','en'].map(l=>String(g.label(action,l,r.state)).slice(0,180))
  }catch{throw Error('illegal')}
 }
 check(r.state&&Number.isInteger(r.state.turn),'state')
 if(r.clocks&&r.state.turn!==turn&&kind!=='timeout')r.clocks[turn]+=r.bonus
 if(kind!=='resign'||actor===turn||r.state.turn!==turn)r.last=Math.max(now,r.last)
 r.seq++
 r.log.push({actor,label,seq:r.seq})
 if(r.log.length>1000)r.log.shift()
 r.nextBot=now+(id==='pool'?1400:500)
}
export function snapshot(r){
 const {state,config,match,seq,seats,names,log}=r
 return {state,config,match,seq,seats,names,code:r.code,solo:r.solo,item:log.at(-1)}
}
export function frame(f,seat){
 return {id:f.config.id,match:f.match,seq:f.seq,view:games[f.config.id].view(f.state,seat),names:f.names,item:f.item,seat}
}
export function visible(r,seat,now){
 return {config:r.config,match:r.match,seq:r.seq,log:r.log,names:r.names,seat,view:r.state?games[r.config.id].view(r.state,seat):null,
 clocks:r.state?timeLeft(r,now):null,remaining:r.limit?Math.max(0,r.limit-Math.max(0,now-r.last)):null}
}

