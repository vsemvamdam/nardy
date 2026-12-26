import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/poker.js'
const random=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const rank=(...cards)=>cards.map(c=>4*'23456789TJQKA'.indexOf(c[0])+'cdhs'.indexOf(c[1]))
const category=v=>Math.floor(v/1048576)
const action=(s,type,to)=>g.apply(s,to==null?{type}:{type,to})
const sum=xs=>xs.reduce((a,b)=>a+b,0)

test('High hand ordering, wheel, double trips and flush kickers',()=>{
  const samples=[
    ['2c','4h','5d','9s','Jc'], ['2d','2h','4c','7d','Ah'], ['4h','4d','3c','3s','9h'],
    ['3h','3d','3s','4c','Th'], ['Ah','2h','3h','4h','5c'], ['2c','4c','5c','9c','Jc'],
    ['Ah','Ad','As','Kc','Kh'], ['Th','Ts','Td','Tc','7s'], ['9d','Td','Jd','Qd','Kd']
  ]
  samples.forEach((cards,index)=>assert.equal(category(g.evaluate(rank(...cards))),index))
  assert.ok(g.evaluate(rank('2d','3c','4h','5d','6d'))>g.evaluate(rank('Ad','2c','3h','4d','5d')))
  assert.equal(g.evaluate(rank('As','Ad','Ah','Kc','Ks','Kh','2h')),g.evaluate(rank('As','Ad','Ah','Kc','Ks')))
  assert.ok(g.evaluate(rank('As','Ks','Qs','Js','9s'))>g.evaluate(rank('As','Ks','Qs','Js','8s')))
  assert.equal(g.evaluate(rank('As','Ad','Kc','Ks','Qs','Qd','2c')),g.evaluate(rank('As','Ad','Kc','Ks','Qs')))
})

test('Omaha requires two private cards and three board cards',()=>{
  const board=rank('As','Ks','Qs','Js','Ts')
  assert.equal(category(g.best(rank('Ac','Ad'),board)),8)
  assert.equal(category(g.best(rank('Ac','Ad','4s','2h'),board)),3)
  assert.equal(category(g.best(rank('Ac','Ad','4s','2s'),board)),5)
  assert.equal(category(g.best(rank('9s','8s','4d','2d'),board)),8)
})

test('Side pots pay only eligible hands, return excess, assign odd chips clockwise',()=>{
  const paid=[100,200,300,400,400,500],scores=[9,7,5,3,3,2]
  const {gains,pots}=g.split(paid,[false,true,false,false,false,false],scores,4)
  assert.deepEqual(gains,[600,0,900,150,150,100])
  assert.equal(pots.length,5)
  assert.equal(pots.at(-1).refund,true)
  assert.deepEqual(g.split([3,3,3],[false,false,true],[3,3,-1],0).gains,[4,5,0])
  assert.deepEqual(g.split([70,10],[true,false],[-1,-1],0).gains,[60,20])
})

test('A short all-in does not reopen action. Cumulative short raises do.',()=>{
  let s=g.create({n:3},()=>0)
  assert.equal(s.turn,0)
  s.stacks[2]=65
  assert.throws(()=>action(s,'raise',39))
  assert.throws(()=>action(s,'raise',40.1))
  assert.throws(()=>action(s,'raise',1000))
  action(s,'raise',60);action(s,'call');action(s,'allin')
  assert.equal(s.bet,85)
  assert.deepEqual(g.legal(s),[{type:'fold'},{type:'call'}])
  assert.throws(()=>action(s,'raise',125))
  s=g.create({n:4},()=>0)
  s.stacks[0]=75;s.stacks[1]=90
  action(s,'raise',60);action(s,'allin');action(s,'allin');action(s,'call')
  assert.equal(s.turn,3)
  assert.ok(g.legal(s).some(m=>m.type==='raise'&&m.to===140))
})

test('Heads-up button, BB option, timeout, showdown and hidden folded cards',()=>{
  const s=g.create({n:2,variant:'omaha',hands:2},()=>0)
  assert.equal(s.sbSeat,s.dealer)
  assert.equal(s.turn,0)
  action(s,'call');g.timeout(s)
  assert.equal(s.board.length,3);assert.equal(s.turn,1)
  while(s.phase==='play')action(s,'check')
  assert.ok(g.view(s,-1).holes.every(h=>h.length===4))
  while(s.phase==='break')action(s,'next')
  assert.equal(s.hand,2);assert.equal(s.dealer,1)
  g.timeout(s)
  assert.equal(s.phase,'over')
  assert.deepEqual(g.view(s,-1).holes,[[],[]])
  assert.equal(g.view(s,1).holes[0].length,0)
  assert.throws(()=>action(s,'check'))
})

test('The last big blind rotates correctly entering heads-up after any departure',()=>{
  for(const variant of Object.keys(g.variants))for(const gone of [0,1,2]){
    const s=g.create({variant,n:3,mode:'tournament'},()=>0)
    assert.equal(s.bbSeat,2)
    g.leave(s,gone)
    while(s.phase==='play')g.timeout(s)
    assert.equal(s.phase,'break')
    action(s,'next')
    assert.equal(s.bbSeat,gone===0?1:0)
    assert.equal(s.dealer,gone===2?1:2)
    assert.equal(s.turn,s.sbSeat)
    assert.equal(s.sbSeat,s.dealer)
    assert.equal(sum(s.stacks)+sum(s.paid),sum(s.buyins))
  }
})

test('Free refill between hands changes buy-in and preserves net gains',()=>{
  const s=g.create({n:2,hands:2},()=>0)
  assert.throws(()=>action(s,'refill'))
  action(s,'fold')
  assert.equal(s.phase,'break');assert.equal(s.turn,0)
  action(s,'refill')
  assert.equal(s.buyins[0],1010)
  assert.equal(sum(s.stacks)+sum(s.paid),sum(s.buyins))
  g.leave(s,1)
  assert.equal(s.winner,0)
  assert.equal(sum(s.net),0)
})

test('Tournament blind growth and departure during betting',()=>{
  const s=g.create({n:4,mode:'tournament',growth:1},()=>0)
  g.leave(s,1)
  assert.equal(s.left[1],true)
  while(s.phase==='play')g.timeout(s)
  assert.deepEqual(g.legal(s),[{type:'next'}])
  action(s,'next')
  assert.equal(s.bb,40)
  assert.equal(s.dealer,2)
  assert.equal(s.holes[1].length,0)
})

for(const variant of Object.keys(g.variants))test(variant+' · six levels, two sessions, nine players, tournament and privacy',()=>{
  const rng=random(7391)
  for(let level=1;level<=6;level++)for(let cycle=0;cycle<2;cycle++){
    let s=g.create({n:9,variant,mode:cycle?'free':'tournament',stack:100,blind:20,growth:2,hands:3},rng)
    let moves=0
    while(s.winner===null){
      assert.ok(++moves<3000)
      const v=g.view(s,s.turn),watch=g.view(s,-1)
      assert.ok(!('deck' in v)&&!('deck' in watch))
      if(s.phase==='play'){
        assert.ok(watch.holes.every(h=>!h.length))
        assert.ok(v.holes.every((h,i)=>i===s.turn||!h.length))
      }
      const a=g.bot(v,level,rng,1)
      assert.ok(g.legal(v).some(m=>JSON.stringify(a)===JSON.stringify(m)))
      s=g.apply(JSON.parse(JSON.stringify(s)),a,rng)
      const all=s.holes.flat().concat(s.deck,s.board)
      assert.equal(all.length,52);assert.equal(new Set(all).size,52)
      assert.equal(sum(s.stacks)+sum(s.paid),sum(s.buyins))
      assert.ok(s.stacks.every(v=>Number.isSafeInteger(v)&&v>=0))
    }
    assert.equal(sum(s.net),0)
    assert.equal(new Set(s.places).size,9)
  }
})

test('Resigning after an all-in does not reveal cards or eliminate the only remaining player',()=>{
  for(const variant of Object.keys(g.variants)){
    const s=g.create({n:2,variant,mode:'tournament'},()=>0)
    action(s,'allin')
    assert.equal(s.stacks[0],0)
    g.leave(s,0)
    assert.equal(s.winner,1)
    assert.deepEqual(s.places,[1,0])
    assert.deepEqual(s.winners,[1])
    assert.deepEqual(s.stacks,[980,1020])
    assert.deepEqual(g.view(s,-1).holes,[[],[]])
    assert.throws(()=>action(s,'call'))
  }
})
test('Draws split the pot without granting a win to either account',()=>{
  const s=g.create({n:2},()=>0)
  s.holes=[rank('Ac','3h'),rank('2s','7d')]
  s.deck=rank('As','Ks','Qs','Js','Ts')
  action(s,'call')
  while(s.winner===null)action(s,'check')
  assert.deepEqual(s.net,[0,0])
  assert.equal(s.winner,-1)
  assert.deepEqual(s.winners,[])
})
