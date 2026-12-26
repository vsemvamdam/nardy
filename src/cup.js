import {check} from './table.js'
const WEEK=604800000
export const cupStart=now=>Math.floor((now+3*86400000)/WEEK)*WEEK-3*86400000+5*86400000+16*3600000
export function newCup(start){return {start,roster:[],rounds:[],done:false}}
export function register(t,p,now){
 check(now<t.start&&!t.done,'late')
 t.roster=t.roster.filter(x=>x.id!==p.id)
 check(t.roster.length<16,'full')
 t.roster.push({id:p.id,name:p.name})
}
// Times in UTC. The player with the higher initial seed advances on equal results.
export async function advance(t,now,make,read){
 if(t.done||now<t.start)return false
 let changed=false
 for(let i=0;i<6;i++){
  let last=t.rounds.at(-1),next=[]
  if(last){
   for(const pair of last){
    if(!pair.winner){
     const r=await read(pair.code)
     if(r?.state?.winner!=null){
      pair.winner=pair.players[Math.max(0,r.state.winner)]
      pair.reason=r.state.winner<0?'draw':'game'
     }else if(!r?.state&&now>=pair.due||now>=pair.end){
      pair.winner=pair.players.find(p=>r?.ready.includes(p.id))||pair.players[0]
      pair.reason=r?.state?'time':'walkover'
     }
     if(pair.winner)changed=true
    }
    if(pair.winner)next.push(pair.winner)
   }
   if(next.length!==last.length)return changed
  }else next=t.roster.slice()
  if(next.length<=1){t.done=true;t.champion=next[0]||null;return true}
  const round=[]
  while(next.length){
   const a=next.shift(),b=next.pop()
   if(!b)round.push({players:[a],winner:a,reason:'bye'})
   else round.push({players:[a,b],code:await make(a,b),due:now+300000,end:now+1800000})
  }
  t.rounds.push(round);changed=true
 }
 return changed
}
