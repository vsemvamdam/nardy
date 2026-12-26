import test from 'node:test'
import assert from 'node:assert/strict'
import {Chess} from 'chess.js'
import * as g from '../src/games/chess.js'

function fen(text){
 const c=new Chess(text)
 return {...g.create(),fen:text,turn:+(c.turn()==='b'),seen:[c.hash()]}
}
const play=(s,uci)=>uci.split(' ').reduce((state,m)=>g.apply(state,{from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]}),s)
test('Chess · legal SAN, both castling rights and path attack',()=>{
 const s=fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
 assert.equal(play(s,'e1g1 e8c8').history.join(' '),'O-O O-O-O')
 assert.throws(()=>play(fen('4kr2/8/8/8/8/8/8/4K2R w K - 0 1'),'e1g1'))
 assert.throws(()=>play(g.create(),'e2e5'))
 assert.equal(g.legal(g.create()).length,20)
})
test('Chess · en passant available only on immediate reply',()=>{
 const s=play(g.create(),'e2e4 a7a6 e4e5 d7d5')
 const m=play(s,'e5d6')
 assert.equal(new Chess(m.fen).get('d5'),undefined)
 assert.equal(m.history.at(-1),'exd6')
 assert.throws(()=>play(s,'a2a3 a6a5 e5d6'))
})
test('Chess · promotion choices, stalemate, checkmate and PGN roundtrip',()=>{
 const s=fen('7k/P7/8/8/8/8/8/K7 w - - 0 1')
 assert.deepEqual(g.legal(s).filter(m=>m.from==='a7').map(m=>m.promotion).sort(),['b','n','q','r'])
 assert.equal(play(s,'a7a8n').reason,'material')
 assert.throws(()=>play(s,'a7a8'))
 const stalemate=play(fen('7k/5K2/8/6Q1/8/8/8/8 w - - 0 1'),'g5g6')
 assert.equal(stalemate.reason,'stalemate')
 const mate=play(g.create(),'f2f3 e7e5 g2g4 d8h4')
 assert.equal(mate.winner,1)
 assert.equal(mate.reason,'mate')
 assert.throws(()=>play(mate,'e2e4'))
 assert.equal(g.legal(mate).length,0)
 const c=new Chess();c.loadPgn(g.pgn(mate))
 assert.equal(c.fen(),mate.fen)
 assert.equal(g.label({},'ru',mate),'Qh4#')
})
test('Chess · server flag, threefold, 50 moves and material',()=>{
 assert.equal(g.timeout(g.create()).winner,1)
 assert.equal(g.timeout(fen('7k/8/8/8/8/8/8/KQ6 w - - 0 1')).winner,-1)
 assert.equal(play(g.create(),'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').reason,'repeat')
 assert.equal(play(fen('7k/8/8/8/8/8/8/KQ6 w - - 99 51'),'b1b2').reason,'fifty')
})
test('Chess · search picks a forced mate, all levels produce legal actions',()=>{
 const s=fen('7k/5K2/8/6Q1/8/8/8/8 w - - 0 1')
 assert.equal(g.apply(s,g.bot(s,6,()=>.5,25)).winner,0)
 for(let i=1;i<=6;i++){
   const state=g.create()
   assert.doesNotThrow(()=>g.apply(state,g.bot(state,i,()=>.3,10)))
 }
})
