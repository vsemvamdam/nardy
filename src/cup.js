import {check} from './table.js'
export const WEEK=604800000
export const cupStart=now=>Math.floor((now+3*86400000)/WEEK)*WEEK-3*86400000+5*86400000+16*3600000
export function newCup(start){return {start,roster:[],rounds:[],done:false}}
export function register(t,p,now){
 check(now<t.start&&!t.done,'late')
 if(t.roster.some(x=>x.id===p.id))return
 check(t.roster.length<16,'full')
 t.roster.push({id:p.id,name:p.name})
}
// Times are in UTC, persisted on the bracket. Delayed requests cannot restart
// a check-in window. Earlier registration breaks a draw or a mutual no-show.
export async function advance(t,now,make,read){
 if(t.done||now<t.start)return false
 let changed=false
 const seed=p=>t.roster.findIndex(x=>x.id===p.id)
 for(let i=0;i<6;i++){
  let last=t.rounds.at(-1),next=[],opens=t.start
  if(last){
   for(const pair of last){
    if(!pair.winner){
     const r=await read(pair.code)
     if(r?.state?.winner!=null){
      pair.winner=pair.players[Math.max(0,r.state.winner)]
      pair.reason=r.state.winner<0?'draw':r.log?.at(-1)?.label?.[1]==='Time out'?'time':'game'
      pair.closed=Math.min(now,r.last??now)
     }else if((!r?.state&&now>=pair.due)||now>=pair.end){
      pair.winner=pair.players.find(p=>r?.ready.includes(p.id))||pair.players[0]
      pair.reason=r?.state?'time':'walkover'
      pair.closed=r?.state?pair.end:pair.due
     }
     if(pair.winner)changed=true
    }
    if(pair.winner)next.push(pair.winner)
    opens=Math.max(opens,pair.closed??t.start)
   }
   if(next.length!==last.length)return changed
   next.sort((a,b)=>seed(a)-seed(b))
  }else next=t.roster.slice()
  if(next.length<=1){t.done=true;t.champion=next[0]||null;return true}
  const round=[]
  while(next.length){
   const a=next.shift(),b=next.pop()
   if(!b)round.push({players:[a],winner:a,reason:'bye',closed:opens})
   else round.push({players:[a,b],code:await make(a,b,opens),due:opens+300000,end:opens+1800000})
  }
  t.rounds.push(round);changed=true
 }
 return changed
}
