import {writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {Worker,isMainThread,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import assert from 'node:assert/strict'
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const folder=process.env.RESULTS||'docs/league'
const count=+(process.env.N||100), base=+(process.env.SEED||453709)
const combos=[[2,1],[3,2],[4,3],[5,4],[6,5],[6,4],[6,3],[6,2],[6,1]]
async function run(id,v){
 const g=await import('../src/games/'+id+'.js')
 const results=[]
 const path=folder+'/'+id+'-'+v+'.json'
 if(existsSync(path)&&!process.env.RETRY)return
 for(const [a,b] of combos){
  let w=0,tie=0,n=0,moves=0,bb=0,hands=0,ms=0,score=[],bad=0
  for(let k=0;k<count;k++){
   let seed=base+Math.floor(k/2)*113, dice=random(seed),rng=[random(seed+91929),random(seed+353535)]
   const side=k%2,opts={variant:v,n:2,hands:1,mode:'free',blind:20,stack:1000,target:1}
   let s=g.create(opts,dice),i=0
   while(s.winner===null){
    assert(++i<2500,id+' '+v+' stalled '+a+b+' '+k)
    const seat=s.turn,level=seat===side?a:b,obs=g.view(s,seat)
    const now=performance.now(),action=g.bot(obs,level,rng[seat],1)
    ms+=performance.now()-now
    try{s=g.apply(s,action,dice)}catch(e){bad++;throw Error([id,v,a,b,k,i,JSON.stringify(action),e.message].join(' '))}
    moves++
   }
   assert([-1,0,1].includes(s.winner))
   assert.equal(g.create(opts,random(seed+1)).winner,null)
   n++;w+=s.winner===side?1:0;tie+=s.winner<0?1:0
   score.push(s.winner<0?.5:s.winner===side?1:0)
   if(id==='poker'){hands+=s.hand;bb+=s.net[side]/s.blind}
  }
  const mean=(w+tie*.5)/n
  const pairs=score.filter((_,i)=>i%2===1).map((x,i)=>(x+score[i*2])/2)
  const width=1.96*Math.sqrt(pairs.reduce((z,x)=>z+(x-mean)**2,0)/(pairs.length-1)/pairs.length)
  results.push({a,b,n,w,tie,score:+mean.toFixed(3),ci95:[+Math.max(0,mean-width).toFixed(3),+Math.min(1,mean+width).toFixed(3)],moves,bad,msPerMove:+(ms/moves).toFixed(4),...(id==='poker'?{hands,bb100:+(bb*100/hands).toFixed(2)}:{})})
  console.log(id,v,a,b,n,mean,results.at(-1).msPerMove)
 }
 writeFileSync(path,JSON.stringify({id,variant:v,seed:base,results},null,2)+'\n')
}
if(isMainThread){
 mkdirSync(folder,{recursive:true})
 const tasks=[]
 for(let id of process.argv.slice(2).length?process.argv.slice(2):['chess','pool','nardy','checkers','poker','sea','durak','domino']){
  let m=await import('../src/games/'+id+'.js')
  for(let v of Object.keys(m.variants).filter(x=>!process.env.VARIANT||process.env.VARIANT===x))tasks.push([id,v])
 }
 async function worker(){
  while(tasks.length){
   const t=tasks.shift()
   await new Promise(resolve=>{
    let w=new Worker(new URL(import.meta.url),{workerData:t})
    w.on('error',e=>{console.error('FAIL',t,e);process.exitCode=1})
    w.on('exit',resolve)
   })
  }
 }
 await Promise.all(Array.from({length:Math.min(6,Math.max(2,availableParallelism()-2))},worker))
}else await run(...workerData)
