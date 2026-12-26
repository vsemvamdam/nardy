import test from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/nardy.js'
import Engine from '../dev/src/engine.js'
function seed(n){return ()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296)}
function position(pieces,bar,dice,other={}){
 const s=g.create({variant:'short'},seed(27)),pts=Array(24).fill(0)
 for(const [idx,v] of Object.entries(pieces))pts[idx]=v
 const off=[1,-1].map((sign,i)=>15-bar[i]-pts.reduce((n,v)=>n+Math.max(v*sign,0),0))
 return {...s,turn:0,pts,bar,off,phase:'move',rolled:dice,dice,...other}
}
const action=(s,from,to)=>g.legal(s).find(m=>m.from===from&&m.to===to)
test('Nardy · original long engine, valid legacy state, dice decided by the server',()=>{
 const before=g.create({variant:'long'},seed(100))
 assert.equal(before.phase,'roll')
 assert.throws(()=>g.apply(before,{type:'roll',dice:[6,6]}))
 const s=g.apply(before,{type:'roll'},()=>.51)
 assert.deepEqual(s.dice,[4,4,4,4])
 assert.deepEqual(g.legal(s),Engine.legalMoves(s).map(m=>({type:'move',...m})))
 assert.equal(s.stats[s.turn].hist[3],2)
 const step=g.apply(s,g.legal(s)[0])
 assert.equal(step.dice.length,3)
 assert.throws(()=>g.apply(step,{type:'undo'}))
 assert.deepEqual(g.fromLegacy(step).pts,step.pts)
 assert.throws(()=>g.fromLegacy({...step,pts:[1,2]}))
})
test('Backgammon · hit, bar priority, blocked return and larger die',()=>{
 const s=position({1:2,4:-1},[0,0],[3,1])
 const hit=g.apply(s,action(s,1,4))
 assert.equal(hit.pts[4],1)
 assert.deepEqual(hit.bar,[0,1])
 const bar=position({0:-2,2:1},[1,0],[1,3])
 assert.ok(g.legal(bar).every(m=>m.from===-1&&m.to===2))
 const forced=position({2:-2},[1,0],[1,2])
 assert.deepEqual(g.legal(forced),[{type:'move',from:-1,to:1,die:2}])
 const blocked=position({0:-2,1:-2},[1,0],[],{phase:'roll'})
 const rolls=[0,.22]
 assert.equal(g.apply(blocked,{type:'roll'},()=>rolls.shift()).turn,1)
})
test('Backgammon · maximum dice, larger die only on furthest point, gammon and backgammon',()=>{
 const s=position({19:1,22:1},[0,0],[6,2])
 assert.equal(action(s,22,24).die,2)
 assert.ok(!g.legal(s).some(m=>m.from===22&&m.die===6))
 for(const [pieces,points] of [[{23:1,0:-14},1],[{23:1,0:-15},2],[{23:1,20:-1,0:-14},3]]){
   const pos=position(pieces,[0,0],[1]),over=g.apply(pos,g.legal(pos)[0])
   assert.equal(over.winner,0)
   assert.equal(over.points,points)
   assert.throws(()=>g.apply(over,{type:'next'}))
 }
})
test('Backgammon · cube ownership, refusal, Crawford, post-Crawford',()=>{
 let s=position({0:2,23:-2},[0,0],[],{phase:'roll',target:3})
 const offer=g.apply(s,{type:'double'})
 assert.equal(offer.turn,1)
 const take=g.apply(offer,{type:'take'})
 assert.equal(take.turn,0)
 assert.equal(take.owner,1)
 assert.equal(take.cube,2)
 assert.throws(()=>g.apply(take,{type:'double'}))
 const pass=g.apply(offer,{type:'pass'})
 assert.deepEqual(pass.score,[1,0])
 assert.equal(pass.winner,null)
 const crc=g.apply({...pass,score:[2,0]},{type:'next'},seed(314))
 assert.equal(crc.crawford,true)
 assert.throws(()=>g.apply({...crc,phase:'roll'},{type:'double'}))
 const post=g.apply({...crc,phase:'next',score:[2,1]},{type:'next'},seed(483))
 assert.equal(post.crawford,false)
 assert.ok(g.legal({...post,phase:'roll'}).some(m=>m.type==='double'))
})
test('Backgammon · no further doubles once a single win decides the match for either side',()=>{
 const s=position({0:2,23:-2},[0,0],[],{phase:'roll',target:7,cube:4,owner:0,score:[3,4]})
 assert.deepEqual(g.legal(s),[{type:'roll'}])
 assert.throws(()=>g.apply(s,{type:'double'}))
 assert.ok(g.legal({...s,score:[2,4]}).some(m=>m.type==='double'))
 assert.ok(g.legal({...s,score:[3,2]}).some(m=>m.type==='double'))
})
test('Nardy · complete matches at each target, conserved checker counts, rematch',()=>{
 for(const variant of Object.keys(g.variants))for(const target of [1,3,5,7,11]){
   const rng=seed(23+target),ai=seed(3211)
   let s=g.create({variant,target},rng), i=0
   while(s.winner===null){
     assert.ok(++i<12000)
     s=g.apply(s,g.bot(g.view(s,s.turn),2,ai,1),rng)
     for(const p of [0,1]){
       const onboard=s.pts.reduce((sum,v)=>sum+Math.max(0,v*(p?-1:1)),0)
       assert.equal(onboard+s.off[p]+s.bar[p],15)
     }
   }
   assert.ok(s.score[s.winner]>=target)
   assert.deepEqual(g.create({variant,target},rng).score,[0,0])
 }
})
