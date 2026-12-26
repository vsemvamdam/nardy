import assert from 'node:assert/strict'
import {test} from 'node:test'
import {games} from '../src/games.js'
import {advice} from '../src/coach.js'
const run=(s,uci)=>games.chess.apply(s,{from:uci.slice(0,2),to:uci.slice(2)})
test('Review · compare SAN with SAN and detect a missed mate threat',()=>{
 const s=['f2f3','e7e5'].reduce(run,games.chess.create())
 const a=advice('chess',s,run(s,'g2g4'))
 assert.ok(games.chess.legal(s).some(m=>games.chess.apply(s,m).history.at(-1)===a.label[0]))
 assert.match(a.reason[0],/Qh4#/)
 assert.match(a.reason[1],/mate in one/)
})
test('Review · advice accepts projected positions in every variant, leaves inputs unchanged',()=>{
 for(const [id,g] of Object.entries(games))for(const variant of Object.keys(g.variants)){
  let state=g.create({variant,n:2})
  for(let steps=0;steps<4&&(id==='nardy'&&state.phase!=='move'||id==='sea'&&state.phase==='setup');steps++)
   state=g.apply(state,g.bot(g.view(state,state.turn),1))
  const seat=state.turn,view=g.view(state,seat),copy=structuredClone(view)
  const change=g.bot(structuredClone(view),2,Math.random,5)
  const played=g.view(g.apply(structuredClone(state),change),seat)
  const out=advice(id,view,played)
  assert.ok(out.label.every(Boolean)&&out.reason.every(Boolean),id)
  assert.deepEqual(view,copy)
 }
})
