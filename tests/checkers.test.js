import test from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../src/games/checkers.js'

function pos(variant,map) {
 const s=g.create({variant}),n=s.size
 s.board.fill(0)
 for(const [cell,v] of Object.entries(map)){
   const x=cell.charCodeAt(0)-97,y=n-Number(cell.slice(1))
   assert.equal((x+y)%2,1)
   s.board[y*n+x]=v
 }
 return s
}
test('Draughts · men, initial rows, obligatory backward jumps, blocked side',()=>{
 for(const variant of Object.keys(g.variants)){
   const s=g.create({variant})
   assert.equal(s.board.filter(x=>x===1).length,variant==='international'?20:12)
   const p=pos(variant,{c5:1,d4:-1,a1:1}),m=g.legal(p)
   assert.equal(m.length,1)
   assert.equal(g.label(m[0]),'c5×e3')
   assert.equal(g.apply(p,m[0]).winner,variant==='giveaway'?1:0)
   assert.throws(()=>g.apply(p,{...m[0],take:[]}))
 }
})
test('Draughts · Russian choice versus maximum capture and all route landings',()=>{
 const map={a3:1,b4:-1,d6:-1,g3:1,h8:-1,f4:-1}
 const ru=g.legal(pos('russian',map)).map(g.label)
 assert.ok(ru.includes('a3×c5×e7'))
 assert.ok(ru.includes('g3×e5×c7'))
 const split={a3:1,b4:-1,d6:-1,g3:1,h4:-1}
 split.g1=1;split.f2=-1
 assert.ok(g.legal(pos('russian',split)).some(m=>m.take.length===1))
 assert.ok(g.legal(pos('international',split)).every(m=>m.take.length===2))
})
test('Draughts · Russian mid-sequence crowning, international delayed promotion',()=>{
 const ru=pos('russian',{b6:1,c7:-1,g5:-1})
 const chain=g.legal(ru)
 assert.deepEqual(chain.map(g.label),['b6×d8×h4'])
 assert.equal(g.apply(ru,chain[0]).board[chain[0].path.at(-1)],2)
 const intl=pos('international',{b8:1,c9:-1,e9:-1})
 const moves=g.legal(intl)
 assert.equal(g.label(moves[0]),'b8×d10×f8')
 assert.equal(moves[0].king,false)
})
test('Draughts · flying king cannot cross a captured piece twice',()=>{
 const s=pos('russian',{c3:2,e5:-1,b2:-1}),routes=g.legal(s)
 assert.equal(routes.length,4)
 assert.ok(routes.every(m=>m.take.length===1))
 assert.throws(()=>g.apply(s,{...routes[0],path:[...routes[0].path,56]}))
})
test('Draughts · quiet king draw and repetition',()=>{
 for(const variant of Object.keys(g.variants)){
   const s=pos(variant,{a1:2,f8:-2})
   s.quiet=variant==='international'?49:29
   assert.equal(g.apply(s,g.legal(s)[0]).reason,'limit')
 }
 let p=pos('russian',{a1:2,f8:-2})
 for(let i=0;i<3&&p.winner===null;i++)for(const str of ['a1–b2','f8–e7','b2–a1','e7–f8']){
   p=g.apply(p,g.legal(p).find(m=>g.label(m)===str))
   if(p.winner!==null)break
 }
 assert.equal(p.reason,'repeat')
})

test('Draughts · switching from two kings versus one to one each restarts the five-move limit',()=>{
 const s=pos('russian',{c3:2,d4:-2,f8:-2})
 Object.assign(s,{limit:5,elapsed:4})
 const next=g.apply(s,g.legal(s).find(m=>g.label(m)==='c3×e5'))
 assert.equal(next.limit,5)
 assert.equal(next.elapsed,0)
 assert.equal(next.winner,null)
})

test('Draughts · two-piece tables find forced wins and longest defenses',()=>{
 for(const [variant,board,distance] of [
   ['russian',{b4:1,f8:-1},13],
   ['international',{b4:1,h10:-1},17],
   ['giveaway',{c3:1,h8:-1},16]
 ]){
   for(const turn of [0,1]){
     let s=pos(variant,board)
     if(turn){s.board=s.board.reverse().map(p=>-p);s.turn=turn}
     let plies=0
     while(s.winner===null&&plies<=distance){
       const m=g.bot(s,6,()=>.5,1)
       s=g.apply(s,m)
       plies++
     }
     assert.equal(s.winner,turn)
     assert.equal(plies,distance)
   }
 }
})
