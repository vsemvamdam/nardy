import test from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/sea.js'

function rng(seed) {return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
for(const variant of Object.keys(g.variants)){
 const rand=rng(440101)
 test('Sea · '+variant+' · automatic, manual placement, invalid geometry and redaction',()=>{
  for(let i=0;i<100;i++){
   const fleet=g.deploy(variant,rand)
   assert.equal(g.validFleet(fleet,variant),true)
  }
  const s=g.create({variant}),fleet=g.deploy(variant,rand)
  assert.throws(()=>g.apply(s,{type:'fire',at:0}))
  const invalid=[
   [],fleet.slice(1),[...fleet.slice(0,-1),fleet[0]],
   [[s.size-2,s.size-1,s.size,s.size+1],...fleet.slice(1)],
   [[0,1,2,4],...fleet.slice(1)],
   [...fleet.slice(0,-1),[fleet[0][0]]],
   [...fleet.slice(0,-1),[s.size*s.size]],
   [...fleet.slice(0,-1),[fleet[0][0]+1]]
  ]
  for(const bad of invalid)assert.throws(()=>g.apply(s,{type:'place',fleet:bad}))
  assert.equal(s.turn,0)
  const action={type:'place',fleet}
  g.apply(s,action)
  assert.equal(g.label(action,'en'),'Deploy fleet')
  assert.equal(g.view(s,1).own,null)
  assert.equal(g.view(s,-1).own,null)
  g.apply(s,{type:'auto'},rand)
  for(const seat of [-1,0,1]){
   const view=g.view(s,seat)
   assert(!Object.hasOwn(view,'fleets'))
   assert.equal(view.boards.flat().some(Boolean),false)
   if(seat>=0)assert.deepEqual(view.own,s.fleets[seat])
   if(seat!==0)assert(!JSON.stringify(view).includes(JSON.stringify(fleet)))
  }
  const copy=g.view(s,0)
  copy.own[0][0]=-99
  assert.deepEqual(s.fleets[0],fleet)
  assert.equal(s.phase,'play')
  assert.equal(s.turn,0)
 })
 test('Sea · '+variant+' · misses, repeated shots, hits, forced finish, win',()=>{
  const s=g.create({variant})
  for(let i=0;i<2;i++)g.apply(s,{type:'auto'},rand)
  const fire=at=>g.apply(s,{type:'fire',at})
  for(const x of [null,'x',NaN,1.1,-1,s.size**2])assert.throws(()=>fire(x))
  for(const seat of [1,0]){
   const miss=s.boards[seat].findIndex((_,i)=>!s.fleets[seat].flat().includes(i))
   fire(miss)
   assert.equal(s.turn,seat)
   assert.equal(s.boards[seat][miss],1)
  }
  const ship=s.fleets[1][0]
  fire(ship[0])
  assert.equal(s.turn,0)
  assert.equal(s.boards[1][ship[0]],2)
  assert.throws(()=>fire(ship[0]))
  fire(ship[1])
  const aim=g.bot(g.view(s,0),6,rand,1)
  assert(aim.at===ship[2] || aim.at===2*ship[0]-ship[1])
  ship.slice(2).forEach(fire)
  for(const c of ship)assert.equal(s.boards[1][c],3)
  assert.throws(()=>fire(s.boards[1].indexOf(4)))
  s.fleets[1].slice(1).flat().forEach(fire)
  assert.equal(s.winner,0)
  assert.deepEqual(s.remaining[1],[])
  assert.throws(()=>fire(1))
  assert.deepEqual(g.legal(g.view(s,0)),[])
 })
 test('Sea · '+variant+' · every level plays two complete games from masked views',()=>{
  for(let level=1;level<=6;level++)for(let game=0;game<2;game++) {
   let s=g.create({variant})
   while(s.winner===null){
    const action=g.bot(g.view(s,s.turn),level,rand,1)
    s=JSON.parse(JSON.stringify(g.apply(s,action,rand)))
    assert(s.shots<=2*s.size*s.size)
   }
   assert([0,1].includes(s.winner))
  }
 })
}
