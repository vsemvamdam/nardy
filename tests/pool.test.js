import test from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/pool.js'
const cue=(angle=0,power=100,id=0)=>({type:'shoot',angle,power,cue:id})
const ball=(id,x,y)=>({id,x,y})
test('Pool · bounds, no arbitrary placement, invalid powers, first cue',()=>{
 for(const variant of Object.keys(g.variants)){
  const s=g.create({variant})
  for(const a of [null,{},cue(0,1,1),cue(0,101),cue(0,0),cue(NaN),cue(Infinity),cue(-7),{...cue(),x:50,y:100}]){
   assert.throws(()=>g.apply(s,a))
  }
  assert.equal(s.shots,0)
  assert.equal(s.balls.length,16)
  g.apply(s,cue())
  assert.equal(s.last.a.cue,0)
  assert(s.last.pots.length>0)
  assert.equal(s.last.foul,null)
 }
})
test('Pool · scratch, ball in hand, foul on wrong target and failed break',()=>{
 let s=g.create()
 s.balls=[ball(0,500,100),ball(1,320,200),ball(8,730,300)]
 s.shots=1
 g.apply(s,cue(-Math.PI/2,45))
 assert.equal(s.last.foul,'scratch')
 assert.equal(s.turn,1)
 assert(s.hand)
 assert.throws(()=>g.apply(s,{...cue(),x:320,y:200}))
 g.apply(s,{...cue(0,1),x:100,y:200})
 assert.equal(s.last.foul,'miss')
 assert.equal(s.turn,0)
 s=g.create()
 s.shots=1
 s.groups=[1,2]
 s.balls=[ball(0,100,250),ball(1,300,100),ball(9,250,250),ball(8,500,250)]
 g.apply(s,cue())
 assert.equal(s.last.foul,'wrong')
 assert(s.hand)
 s=g.create()
 g.apply(s,cue(0,34))
 assert.equal(s.last.foul,'break')
})
test('Pool · assignment, eight after clearance, premature eight',()=>{
 for(const early of [true,false]){
  const s=g.create()
  s.shots=1
  s.groups=[1,2]
  s.balls=[ball(0,500,280),ball(8,500,100),ball(10,760,240)]
  if(early)s.balls.push(ball(1,900,300))
  g.apply(s,cue(-Math.PI/2,45))
  assert.equal(s.winner,early?1:0)
  assert.throws(()=>g.apply(s,cue()))
 }
 const s=g.create()
 s.shots=1
 s.balls=[ball(0,500,280),ball(5,500,100),ball(8,760,240)]
 g.apply(s,cue(-Math.PI/2,45))
 assert.deepEqual(s.groups,[1,2])
 assert.equal(s.turn,0)
})
test('Pool · open table with all other balls gone allows a clean eight',()=>{
 const s=g.create()
 s.shots=4
 s.balls=[ball(0,500,280),ball(8,500,100)]
 g.apply(s,cue(-Math.PI/2,45))
 assert.equal(s.last.foul,null)
 assert.equal(s.winner,0)
})
test('Pool · a glancing break and follow-up do not leave stationary balls overlapping',()=>{
 const s=g.create()
 g.apply(s,cue(.020873005298199132,94.48308025859296))
 g.apply(s,cue(-2.465720841696992,46.06868598903314))
 for(const b of s.balls)for(const c of s.balls)if(c.id!==b.id)
   assert.ok(Math.hypot(c.x-b.x,c.y-b.y)>=27.99999)
})
test('Pyramid · foul, penalty choice and result at eight',()=>{
 const s=g.create({variant:'pyramid'})
 s.shots=5
 s.score=[0,7]
 s.balls=s.balls.slice(0,9)
 g.apply(s,cue(0,1,0))
 assert.equal(s.phase,'penalty')
 assert.equal(s.turn,1)
 assert.throws(()=>g.apply(s,cue()))
 assert.throws(()=>g.apply(s,{type:'penalty',id:103}))
 const id=s.balls[2].id
 g.apply(s,{type:'penalty',id})
 assert.equal(s.winner,1)
 assert(!s.balls.some(b=>b.id===id))
 assert.equal(s.score[1],8)
})
for(const variant of Object.keys(g.variants)){
 test('Pool · '+variant+' · equal final state at 24, 30, 60 and 120 FPS',()=>{
  const s=g.create({variant})
  const a=cue(.012,96),ref=g.simulate(s.balls,a,variant)
  assert(ref.first!==null)
  assert(ref.ticks>0 && ref.ticks<1440)
  for(const fps of [24,30,60,120]){
   const {frames,balls,pots}=g.simulate(s.balls,a,variant,true)
   let frame
   for(let i=0;i<frames.length-1+60/fps;i+=60/fps)frame=frames[Math.min(frames.length-1,Math.round(i))]
   assert.deepEqual(frame,ref.balls)
   assert.deepEqual(pots,ref.pots)
   assert.deepEqual(balls,ref.balls)
  }
 })
 test('Pool · '+variant+' · six levels, rematches, no duplicated or lost balls',()=>{
  let seed=11311
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let level=1;level<=6;level++)for(let game=0;game<2;game++) {
   let s=g.create({variant})
   while(s.winner===null){
    const action=g.bot(g.view(s),level,rng,1)
    const prior=s.balls.length
    s=JSON.parse(JSON.stringify(g.apply(s,action)))
    assert.equal(new Set(s.balls.map(b=>b.id)).size,s.balls.length)
    if(variant==='pyramid')assert.equal(s.balls.length+s.score[0]+s.score[1],16)
    else assert.equal(s.balls.length,prior-s.last.pots.filter(id=>id && (id!==8 || s.shots!==1)).length)
    assert(s.balls.every(b=>b.x>=14&&b.x<=986&&b.y>=14&&b.y<=486))
    for(const b of s.balls)for(const c of s.balls)if(c.id>b.id)assert.ok(Math.hypot(c.x-b.x,c.y-b.y)>=27.99999)
    assert(s.shots<500)
   }
   assert([0,1,-1].includes(s.winner))
  }
 })
}
