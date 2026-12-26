import test from 'node:test'
import assert from 'node:assert/strict'
import * as poker from '../src/games/poker.js'
import * as durak from '../src/games/durak.js'
import * as domino from '../src/games/domino.js'

// Public actions and voluntary departures can occur at any stage, including
// at a break or when the active player is waiting for an opponent to act.
const sum=xs=>xs.reduce((total,v)=>total+v,0)
for(const [id,g] of Object.entries({poker,durak,domino})){
  test(id+' · 1500 seeded games with timeouts and departures',()=>{
    let seed=45512
    const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    for(let k=0;k<1500;k++){
      const n=2+Math.floor(rng()*(g.seats[1]-1))
      const opts={n,variant:Object.keys(g.variants)[k%2],teams:Math.floor(k/2)%2,mode:k%3?'free':'tournament',hands:3}
      let s=g.create(opts,rng),count=0
      while(s.winner===null){
        assert.ok(++count<=2500)
        if(rng()<.10)s=g.leave(s,Math.floor(rng()*n),rng)
        else if(rng()<.20)s=g.timeout(s,rng)
        else s=g.apply(s,g.bot(g.view(s,s.turn),k%3+1,rng,1),rng)
        if(s.winner===null){
          assert.ok(!s.left[s.turn])
          assert.ok(g.legal(g.view(s,s.turn)).length)
        }
        if(id==='poker')assert.equal(sum(s.stacks)+sum(s.paid),sum(s.buyins))
        else if(id==='durak')assert.equal(s.deck.length+sum(s.hands.map(h=>h.length))+s.dead.length+
          s.discard.length+sum(s.pairs.map(p=>p.cover===null?1:2)),36)
        else assert.equal(s.deck.length+sum(s.hands.map(h=>h.length))+s.dead.length+s.chain.length,28)
      }
      assert.equal(new Set(s.places).size,n)
    }
  })
}
