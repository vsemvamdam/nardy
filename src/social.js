import {check} from './table.js'
import {uid} from './games.js'
export const clean=(s,max=24)=>String(s??'').replace(/[<>\u0000-\u001f\u202a-\u202e]/g,'').trim().slice(0,max)
export function season(now){let d=new Date(now);return d.getUTCFullYear()+'Q'+(1+Math.floor(d.getUTCMonth()/3))}
export function profile(id,name=''){
 return {id,name:clean(name)||'Гость '+id.slice(0,4),private:false,friends:[],requests:[],blocked:[],history:[],inbox:[],xp:0,credit:0,wins:0,series:0,badges:[],ratings:{},theme:{},inventory:[]}
}
export function scoreKey(c,now){
 const {id,opts:o}=c
 const group=id==='chess'?o.clock:id==='poker'?o.mode:id==='nardy'&&o.target>1?'to'+o.target:
   id==='domino'&&o.n===4&&o.teams?'team':''
 return [season(now),id,o.variant,group,o.n].join('/')
}
export function rates(values,places){
 return values.map((v,i)=>Math.round(v+32*values.reduce((total,w,j)=>i===j?total:total+(places[i]===places[j]?.5:places[i]<places[j]?1:0)-1/(1+10**((w-v)/400)),0)/(values.length-1)))
}
export function grant(p,win,draw){
 p.xp+=win?60:draw?30:15;p.credit+=win?30:10;p.wins+=Number(win);p.series=win?p.series+1:0
 for(const [id,test] of [['start',true],['first',win],['streak',p.series>=3],['ten',p.wins>=10]])if(test&&!p.badges.includes(id))p.badges.push(id)
}
export async function award(tx,r,now){
 if(r.settled===r.match||r.state.winner===null)return
 r.settled=r.match
 const {state:s,config:c}=r
 const players=await Promise.all(r.seats.map(x=>x?tx.get('p/'+x):null))
 const key=scoreKey(c,r.start??now),rated=!!r.rated&&players.every(Boolean)&&!c.bots.some(Boolean)
 const winners=s.winners||[s.winner],draw=s.winner<0&&(!s.winners?.length||s.winners.length===s.n)
 const order=players.map((p,i)=>draw?0:winners.includes(i)?0:s.teams?1:s.places?.includes(i)?s.places.indexOf(i)+1:1)
 const points=rates(players.map(p=>p?.ratings[key]??1200),order)
 for(let i=0;i<players.length;i++){
  const p=players[i];if(!p)continue
  const win=!draw&&winners.includes(i)
  grant(p,win,draw)
  p.history.unshift({match:r.match,code:r.code,seq:r.seq,seat:i,key,win,draw,rated,when:now,names:r.names,ids:r.seats,id:c.id,variant:c.opts.variant})
  p.history=p.history.slice(0,60)
  if(rated)p.ratings[key]=points[i]
  tx.put('p/'+p.id,p)
 }
}
export const costs={walnut:0,marble:0,carved:120,gold:300,carbon:80,obsidian:80}
const categories=['board','pieces','dice','cards','avatar','frame']
export function owns(p,material){
 return Object.hasOwn(costs,material)&&(!costs[material]||p.inventory.includes(material)||material==='carved'&&p.wins>0)
}
export async function social(tx,p,d,now){
 const {op}=d
 if(op==='leaderboard'){
  check(typeof d.key==='string'&&d.key.length<150)
  return tx.leaderboard(d.key)
 }
 if(op==='unlock'){
  const {category,material}=d
  check(categories.includes(category)&&typeof material==='string'&&Object.hasOwn(costs,material))
  if(!owns(p,material)){
   const cost=costs[material]
   check(p.credit>=cost)
   p.credit-=cost
   p.inventory.push(material)
  }
  p.theme[category]=material
 }
 if(op==='save'){
  p.name=clean(d.name)||p.name
  if(typeof d.private==='boolean')p.private=d.private
  if(d.title===''||p.badges.includes(d.title))p.title=d.title
  if(d.theme&&typeof d.theme==='object')for(const k of categories)if(typeof d.theme[k]==='string'&&owns(p,d.theme[k]))p.theme[k]=d.theme[k]
 }
 if(op==='friends'){
  const rows=await Promise.all([...new Set([...p.friends,...p.requests])].map(id=>tx.get('p/'+id)))
  return rows.filter(Boolean).map(x=>({name:x.name,id:x.id,request:p.requests.includes(x.id)}))
 }
 if(['friend','block','invite','report'].includes(op)){
  check(typeof d.target==='string'&&/^[a-f0-9]{24}$/.test(d.target)&&d.target!==p.id)
  const other=await tx.get('p/'+d.target);check(other,'missing')
  if(op==='report'){tx.put('report/'+uid(),{from:p.id,to:other.id,when:now,reason:clean(d.reason,300)});return true}
  if(op==='block'){
   p.privacy=(p.privacy||0)+1
   if(!p.blocked.includes(other.id))p.blocked.push(other.id)
   else p.blocked=p.blocked.filter(x=>x!==other.id)
   for(let [a,b] of [[p,other],[other,p]]){
    for(const k of ['friends','requests'])a[k]=a[k].filter(x=>x!==b.id)
    a.inbox=a.inbox.filter(x=>x.sender!==b.id)
   }
  }else{
   check(!p.blocked.includes(other.id)&&!other.blocked.includes(p.id))
   if(op==='invite'){
    check(typeof d.code==='string'&&/^[A-F0-9]{10}$/.test(d.code))
    const r=await tx.get('r/'+d.code)
    check(r?.members[p.id]&&p.friends.includes(other.id))
    other.inbox=[{code:r.code,from:p.name,sender:p.id},...other.inbox].slice(0,12)
   }else if(p.requests.includes(other.id)){
    p.requests=p.requests.filter(x=>x!==other.id)
    p.friends.push(other.id);other.friends.push(p.id)
   }else if(!other.requests.includes(p.id)&&!other.friends.includes(p.id)){
    check(!other.private&&other.requests.length<50)
    other.requests.push(p.id)
   }
  }
  tx.put('p/'+other.id,other)
 }
 tx.put('p/'+p.id,p)
 return p
}
