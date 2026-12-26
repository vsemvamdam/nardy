/**
 * Run: node tests/poker-league.js
 * A block contains two identical shuffled hands with levels swapping seats.
 * A confidence interval is based on independent block means, never on the
 * correlated individual hands. Virtual big blinds are the unit of return.
 */
import * as poker from '../src/games/poker.js'
import {writeFileSync,readFileSync as fsRead} from 'node:fs'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import assert from 'node:assert/strict'

const random=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const comparisons=[[2,1],[3,2],[4,3],[5,4],[6,5],[6,4],[6,3],[6,2],[6,1]]
const pairs=Number(process.env.PAIRS||4000)
const closePairs=Number(process.env.CLOSE_PAIRS||16000)
const seed=Number(process.env.SEED||740313)
const round=v=>Number(v.toFixed(3))
function ci(xs){
  const mean=xs.reduce((x,y)=>x+y)/xs.length
  const variance=xs.reduce((x,y)=>x+(y-mean)**2,0)/(xs.length-1)
  const width=1.96*Math.sqrt(variance/xs.length)
  return {mean:round(mean),ci95:[round(mean-width),round(mean+width)]}
}
function compare(variant,a,b){
  const results=[],won=[],stream=random(seed)
  let decisions=0,elapsed=0
  const sampleSize=a===5&&b===4?closePairs:pairs
  for(let k=0;k<sampleSize;k++){
    const block=Math.floor(stream()*4294967296)
    let delta=0,points=0
    for(let side=0;side<2;side++){
      const deal=random(block),thought=[random(block+19277),random(block+98535)]
      const s=poker.create({variant,n:2,mode:'free',hands:1,stack:1000,blind:20},deal)
      let moves=0
      while(s.winner===null){
        assert.ok(++moves<250)
        const i=s.turn,obs=poker.view(s,i)
        const before=performance.now()
        const move=poker.bot(obs,i===side?a:b,thought[i],1)
        elapsed+=performance.now()-before
        decisions++
        poker.apply(s,move,deal)
      }
      assert.equal(s.net[0]+s.net[1],0)
      delta+=s.net[side]/s.blind
      points+=s.winner===-1?.5:s.winner===side?1:0
    }
    results.push(delta*50)
    won.push(points/2)
  }
  return {variant,a,b,hands:sampleSize*2,bb100:ci(results),score:ci(won),decisions,
    msPerDecision:round(elapsed/decisions),invalid:0}
}
if(isMainThread){
  const jobs=Object.keys(poker.variants).flatMap(v=>comparisons.map(([a,b])=>[v,a,b]))
  const results=[]
  if(process.env.EXTEND_ONLY){
    const previous=JSON.parse(fsRead(process.env.EXTEND_ONLY))
    assert.equal(previous.seed,seed);assert.equal(previous.pairs,pairs)
    results.push(...previous.results.filter(v=>v.a!==5||v.b!==4))
    assert.equal(results.length,16)
    jobs.splice(0,jobs.length,...jobs.filter(([,a,b])=>a===5&&b===4))
  }
  async function run(){
    while(jobs.length){
      const job=jobs.shift()
      const msg=await new Promise((resolve,reject)=>{
        const w=new Worker(new URL(import.meta.url),{workerData:job})
        w.once('message',resolve);w.once('error',reject)
        w.once('exit',code=>{if(code)reject(Error('Worker exit '+code))})
      })
      console.log(...job,msg.bb100.mean,msg.bb100.ci95)
      results.push(msg)
    }
  }
  await Promise.all(Array.from({length:3},run))
  results.sort((x,y)=>x.variant.localeCompare(y.variant)||x.a-y.a||y.b-x.b)
  writeFileSync(process.env.POKER_OUT||'docs/poker-equity.json',JSON.stringify({seed,pairs,closePairs,stackBB:50,budgetMs:1,results},null,2)+'\n')
}else parentPort.postMessage(compare(...workerData))
