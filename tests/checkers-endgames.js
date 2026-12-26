import assert from 'node:assert/strict'
import * as g from '../src/games/checkers.js'
import {checkerIndex} from '../src/games/checker-index.js'
import endgames from '../src/games/draughts-endings.js'
for(let variant of Object.keys(g.variants)){
 let counts={invalid:0,tested:0,wrong:0,over:0,draws:0}
 const slots=endgames[variant],n=variant==='international'?10:8,N=n*n
 const index=i=>2*(i%(N/2))+1-(Math.floor(2*i/n)%2)
 for(let id=0;id<slots.length;id++){
  let i=Math.floor(id/N),j=id%N
  const type=(i>=N/2?2:1),v=(j>=N/2?-2:-1)
  if(index(i)===index(j)||type===1&&index(i)<n||v===-1&&index(j)>=N-n){counts.invalid++;continue}
  let s=g.create({variant})
  s.board.fill(0);s.board[index(i)]=type;s.board[index(j)]=v
  if(s.board.every(x=>Math.abs(x)!==1))s.limit=5
  const val=slots.charCodeAt(checkerIndex(s.board,0))-77
  const expected=val===0?-1:val>0?0:1
  if(!g.legal(s).length)continue
  counts.tested++
  let moves=0
  while(s.winner===null&&moves++<=45)s=g.apply(s,g.bot(s,6,()=>.5,1))
  if(s.winner===-1)counts.draws++
  if(s.winner!==expected){
   if(++counts.wrong<5)console.log(variant,id,val,s.winner,s.reason)
  } else if(expected!==-1&&moves!==Math.abs(val)-1)counts.over++
 }
 assert.equal(counts.wrong,0)
 assert.equal(counts.over,0)
 assert.equal(counts.tested,n===8?3486:8843)
 console.log(variant,counts)
}
