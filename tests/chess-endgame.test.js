import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import * as chess from '../src/games/chess.js'

const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
function position(type,black,roll){
 const c=new Chess()
 for(;;){
   c.clear()
   const cells=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(1+(i>>3)))
   const pos=()=>cells.splice(Math.floor(roll()*cells.length),1)[0]
   const color=black?'b':'w'
   c.put({type:'k',color},pos())
   const target=pos()
   c.put({type:'k',color:black?'w':'b'},target)
   c.put({type,color},pos())
   if(c.isAttacked(target,color))continue
   c.setTurn(color)
   return {...chess.create(),turn:+black,fen:c.fen(),seen:[c.hash()]}
 }
}
for(const type of ['q','r'])for(const defender of [1,6]){
 test('Chess · K'+type.toUpperCase()+'–K · 100 positions against level '+defender,()=>{
   const roll=rng(55555)
   let wins=0,draws=0,longest=0
   for(let k=0;k<100;k++){
     const black=k%2===1,ai=rng(8282+k)
     let s=position(type,black,roll)
     while(s.winner===null){
       const level=s.turn===+black?6:defender
       s=chess.apply(s,chess.bot(s,level,ai,1))
       assert.ok(s.history.length<=100)
     }
     if(s.winner===+black&&s.reason==='mate')wins++
     if(s.winner===-1)draws++
     longest=Math.max(longest,s.history.length)
   }
   assert.deepEqual({wins,draws},{wins:100,draws:0})
   assert.ok(longest<=(type==='q'?19:31))
 })
}
test('Chess · bare king takes an undefended rook to save a draw',()=>{
 const s={...chess.create(),fen:'7k/6R1/8/8/8/8/8/K7 b - - 0 1',turn:1}
 const move=chess.bot(s,6,Math.random,1)
 assert.deepEqual(move,{from:'h8',to:'g7'})
 assert.equal(chess.apply(s,move).reason,'material')
})
