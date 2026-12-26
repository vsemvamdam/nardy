import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/domino.js'
const rng=seed=>()=>((seed=Math.imul(1103515245,seed)+12345>>>0)/4294967296)
const play=(s,c,side)=>g.apply(s,{type:'play',c,side})
const action=(s,type)=>g.apply(s,{type})
function fixture(hands,chain,opts={}){
  const s=g.create({n:hands.length,...opts},()=>.5)
  return Object.assign(s,{hands,chain,turn:0,last:1,required:null,deck:[]})
}
test('Forced opener, legal tile orientation, no drawing with a fit',()=>{
  const s=g.create({n:4,variant:'goat'},rng(14))
  assert.equal(s.required,8)
  assert.deepEqual(g.legal(s),[{type:'play',c:8,side:'start'}])
  assert.equal(g.view(s,-1).required,null)
  const t=fixture([[9,10],[18,19]],[[1,4]])
  assert.throws(()=>action(t,'draw'));assert.throws(()=>play(t,9,'right'))
  play(t,9,'left');play(t,18,'right')
  assert.deepEqual(t.chain,[[2,1],[1,4],[4,2]])
})
test('Draw until playable or pass. A blocked round scores the lowest hand.',()=>{
  const s=fixture([[9,10],[17,18]],[[6,6]])
  s.deck=[13,1]
  assert.deepEqual(g.legal(s),[{type:'draw'}])
  assert.throws(()=>action(s,'pass'))
  action(s,'draw');action(s,'draw')
  assert.ok(g.legal(s).every(m=>m.type==='play'))
  const t=fixture([[8],[18,19]],[[6,6]])
  action(t,'pass')
  assert.deepEqual(t.missing[0],[6])
  action(t,'pass')
  assert.equal(t.previous.fish,true);assert.equal(t.winner,0);assert.equal(t.scores[0],13)
})
test('Goat penalty threshold, 0–0 exception and partner scoring',()=>{
  const s=fixture([[9],[0],[48],[16]],[[2,5]],{variant:'goat',teams:1})
  play(s,9,'left')
  assert.equal(s.scores[1],14);assert.equal(s.scores[0],0)
  assert.equal(s.phase,'break')
  const t=fixture([[9],[0]],[[2,5]],{variant:'goat'})
  play(t,9,'left')
  assert.equal(t.scores[1],0);assert.equal(t.pending[1],10)
  const u=fixture([[9],[0],[48],[16]],[[2,5]],{variant:'goat'})
  u.scores[1]=97
  play(u,9,'left')
  assert.equal(u.winner,0);assert.deepEqual(u.winners,[0,2]);assert.equal(u.scores[1],111)
})
test('Fish tie and pair departure',()=>{
  const s=fixture([[8],[2]],[[5,6]])
  action(s,'pass');action(s,'pass');assert.equal(s.winner,-1)
  const t=g.create({n:4,variant:'goat'},rng(11))
  g.leave(t,0)
  assert.deepEqual(t.winners,[1,3])
})
for(const variant of Object.keys(g.variants))test(variant+' · six levels with rematch, full table, secrets, 28 distinct tiles',()=>{
  const dice=rng(314159)
  for(let level=1;level<=6;level++)for(const n of [2,4])for(let cycle=0;cycle<2;cycle++){
    let s=g.create({variant,n,teams:cycle},dice),k=0
    while(s.winner===null){
      assert.ok(k++<2500)
      const v=g.view(s,s.turn),watch=g.view(s,-1)
      for(const ob of [v,watch])assert.ok(!('deck' in ob||'dead' in ob))
      assert.ok(watch.hands.every(h=>!h.length))
      assert.ok(v.hands.every((h,i)=>i===s.turn||!h.length))
      const act=g.bot(v,level,dice,1)
      s=g.apply(JSON.parse(JSON.stringify(s)),act,dice)
      const tiles=s.hands.flat().concat(s.deck,s.dead,s.chain.map(([x,y])=>7*Math.min(x,y)+Math.max(x,y)))
      assert.equal(tiles.length,28);assert.equal(new Set(tiles).size,28)
      assert.ok(s.chain.every((p,i)=>!i||p[0]===s.chain[i-1][1]))
    }
    assert.equal(new Set(s.places).size,n)
  }
})
