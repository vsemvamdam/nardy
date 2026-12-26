import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/durak.js'
function fixture(hands,variant='transfer'){
  const s=g.create({n:hands.length,variant},()=>.4)
  Object.assign(s,{hands,deck:[],lead:0,first:0,turn:0,def:1,cap:Math.min(6,hands[1].length),trump:3,known:hands.map(()=>[])})
  s.discard=Array.from({length:36},(_,i)=>i+16).filter(c=>!hands.flat().includes(c))
  return s
}
const play=(s,type,c,target)=>g.apply(s,c===undefined?{type}:target===undefined?{type,c}:{type,c,target})
const has=(s,type,c)=>g.legal(s).some(a=>a.type===type&&(c===undefined||c===a.c))
const rng=seed=>()=>((seed=Math.imul(1103515245,seed)+12345>>>0)/4294967296)

test('Suit, rank, trump, legal throw ranks and no transfer after cover',()=>{
  const s=fixture([[20,24,29,45],[16,21,23,28,31]])
  play(s,'attack',20)
  assert.equal(has(s,'cover',16),false)
  assert.equal(has(s,'cover',21),false)
  assert.ok(has(s,'cover',23)&&has(s,'cover',28))
  assert.ok(has(s,'transfer',21))
  play(s,'cover',28,20)
  assert.equal(has(s,'attack',24),false)
  assert.ok(has(s,'attack',29))
  play(s,'attack',29)
  assert.equal(has(s,'transfer'),false)
  assert.throws(()=>play(s,'cover',31,20))
  play(s,'cover',31,29)
  play(s,'pass')
  assert.equal(s.turn,1)
  assert.equal(s.pairs.length,0)
})

test('Trump can only be covered by higher trump. Last two empty hands draw.',()=>{
  const s=fixture([[23],[27]])
  play(s,'attack',23);play(s,'cover',27,23)
  assert.equal(s.winner,-1);assert.throws(()=>play(s,'pass'))
  const t=fixture([[23],[48,19]])
  play(t,'attack',23)
  assert.deepEqual(g.legal(t),[{type:'take'}])
  play(t,'take')
  assert.equal(t.winner,0)
})
test('Transfers require enough cards at the next seat and correct variant',()=>{
  for(const s of [fixture([[16,42],[17,38],[19]]),fixture([[16,42],[17,38],[19,20]],'throw')]){
    play(s,'attack',16)
    assert.throws(()=>play(s,'transfer',17))
  }
  const s=fixture([[16,42],[17,38],[19,20]])
  play(s,'attack',16);play(s,'transfer',17)
  assert.equal(s.turn,2);assert.equal(s.cap,2)
  play(s,'cover',20,16);play(s,'cover',19,17)
  assert.ok(s.out.includes(2))
  assert.equal(s.turn,0)
})
test('Take permits matching final throws, is capped and all pickups become public',()=>{
  const s=fixture([[16,18,19],[17,30],[21,24]])
  play(s,'attack',16);play(s,'take')
  assert.ok(has(s,'attack',18))
  play(s,'attack',18)
  assert.equal(s.turn,2)
  assert.deepEqual(g.view(s,-1).known[1],[16,18])
  assert.deepEqual(g.view(s,-1).hands[1],[])
})
test('Attackers draw before defender. The visible trump stays public.',()=>{
  const s=fixture([[16,18],[20,30]])
  s.deck=[51,50,49,48,47,46,45,44,43,42];s.bottom=51
  play(s,'attack',16);play(s,'cover',20,16);play(s,'pass')
  assert.ok([42,43,44,45,46].every(c=>s.hands[0].includes(c)))
  assert.ok(s.hands[1].includes(51));assert.deepEqual(s.known[1],[51])
})
test('A player already out does not turn the remaining bot’s win into a loss',()=>{
  const duel=fixture([[44,21],[18,42,23]],'throw')
  const three=fixture([[44,21],[18,42,23],[]],'throw')
  three.out=[2]
  const choice=s=>g.bot(g.view(s,0),6,()=>.5,1)
  assert.deepEqual(choice(duel),{type:'attack',c:44})
  assert.deepEqual(choice(three),choice(duel))
})
test('Leaving defender and leaving lead preserve a playable turn',()=>{
  const s=fixture([[16,23],[17,30],[21,26]])
  play(s,'attack',16)
  g.leave(s,1)
  assert.equal(s.turn,2);assert.ok(g.legal(s).length)
  g.leave(s,0)
  assert.equal(s.winner,2)
})
for(const variant of Object.keys(g.variants))test(variant+' · six levels with rematch, full table, secrets, 36 distinct cards',()=>{
  const dice=rng(314159)
  for(let level=1;level<=6;level++)for(const n of [2,6])for(let cycle=0;cycle<2;cycle++){
    let s=g.create({variant,n},dice),k=0
    while(s.winner===null){
      assert.ok(k++<2500)
      const v=g.view(s,s.turn),watch=g.view(s,-1)
      for(const ob of [v,watch])assert.ok(!('deck' in ob||'repeats' in ob||'dead' in ob))
      assert.ok(watch.hands.every(h=>!h.length))
      assert.ok(v.hands.every((h,i)=>i===s.turn||!h.length))
      const act=g.bot(v,level,dice,1)
      s=g.apply(JSON.parse(JSON.stringify(s)),act)
      const cards=s.hands.flat().concat(s.deck,s.dead,s.discard,s.pairs.flatMap(p=>[p.attack,p.cover]).filter(c=>c!=null))
      assert.equal(cards.length,36);assert.equal(new Set(cards).size,36)
      assert.ok(s.pairs.length<=s.cap)
    }
    assert.equal(new Set(s.places).size,n)
  }
})
