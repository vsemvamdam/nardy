/**
 * Deterministic table integration checks. No network, database or browser.
 * node tests/matrix.js writes a fresh report only after every check succeeds.
 * The mixed run drives "human" slots through the play API with scripted moves.
 */
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {Chess} from 'chess.js'
import {games,ids,config,secret} from '../src/games.js'
import {begin,visible,snapshot,frame,move} from '../src/table.js'

const seed=Number(process.env.MATRIX_SEED||371102)
const cycles=Number(process.env.MIXED_CYCLES||8)
const budgetMs=1
const random=x=>()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)
const sum=a=>a.reduce((x,y)=>x+y,0)
const wire=value=>JSON.parse(JSON.stringify(value))
const array=n=>Array.from({length:n},(_,i)=>i)
const stats={moves:0,projections:0,replayChecks:0,hiddenChanges:0,restores:0,duplicateResultsBlocked:0}
const start=performance.now()

function unique(values,n,lo=0,hi=n-1){
  assert.equal(values.length,n)
  assert.equal(new Set(values).size,n)
  assert.ok(values.every(i=>Number.isSafeInteger(i)&&i>=lo&&i<=hi))
}
function verifyState(id,s){
  assert.ok(Number.isInteger(s.turn)&&s.turn>=0&&s.turn<s.n)
  assert.ok(s.winner===null||(Number.isInteger(s.winner)&&s.winner>=-1&&s.winner<s.n))
  if(s.places)unique(s.places,s.n)
  if(s.winner===-1&&s.winners)assert.deepEqual(s.winners,[])
  switch(id){
    case 'nardy':
      for(let i=0;i<2;i++){
        assert.equal(sum(s.pts.map(v=>Math.max(0,i?-v:v)))+s.bar[i]+s.off[i],15)
        assert.ok(s.bar[i]>=0&&s.off[i]>=0)
      }
      assert.ok(s.dice.every(d=>Number.isInteger(d)&&d>=1&&d<=6))
      break
    case 'chess':{
      const chess=new Chess(s.fen)
      assert.equal(chess.turn(),s.turn?'b':'w')
      for(const color of ['w','b'])assert.equal(chess.board().flat().filter(p=>p?.type==='k'&&p.color===color).length,1)
      if(s.winner!==null){
        const restored=new Chess()
        restored.loadPgn(games.chess.pgn(s))
        assert.equal(restored.fen(),s.fen)
        assert.equal(chess.isCheckmate(),s.winner!==-1)
      }
      break
    }
    case 'checkers':{
      const max=s.size===10?20:12
      assert.equal(s.board.length,s.size**2)
      assert.ok(s.board.every((p,i)=>!p||([-2,-1,1,2].includes(p)&&(Math.floor(i/s.size)+i)%2===1)))
      assert.ok(s.board.filter(p=>p>0).length<=max&&s.board.filter(p=>p<0).length<=max)
      break
    }
    case 'poker':
      unique([...s.deck,...s.holes.flat(),...s.board],52)
      assert.ok(s.stacks.concat(s.paid).every(v=>Number.isSafeInteger(v)&&v>=0))
      assert.equal(sum(s.stacks)+sum(s.paid),sum(s.buyins))
      if(s.winner!==null)assert.equal(sum(s.net),0)
      break
    case 'durak':{
      const played=s.pairs.flatMap(p=>[p.attack,p.cover]).filter(c=>c!==null)
      unique([...s.hands.flat(),...s.deck,...s.dead,...s.discard,...played],36,16,51)
      assert.ok(s.pairs.length<=s.cap&&s.cap<=6)
      break
    }
    case 'domino':{
      const chain=s.chain.map(([a,b])=>Math.min(a,b)*7+Math.max(a,b))
      const tiles=[...s.hands.flat(),...s.deck,...s.dead,...chain]
      unique(tiles,28,0,48)
      assert.ok(tiles.every(c=>Math.floor(c/7)<=c%7))
      assert.ok(s.chain.every((p,i)=>!i||p[0]===s.chain[i-1][1]))
      break
    }
    case 'sea':
      for(let i=0;i<2;i++){
        const fleet=s.fleets[i]
        if(!fleet)continue
        assert.ok(games.sea.validFleet(fleet,s.variant))
        const ships=new Set(fleet.flat())
        assert.ok(s.boards[i].every((mark,j)=>!mark||ships.has(j)===(mark===2||mark===3)))
      }
      if(s.winner!==null)assert.equal(s.remaining[1-s.winner].length,0)
      break
    case 'pool':
      unique(s.balls.map(b=>b.id),s.balls.length,0,15)
      assert.ok(s.balls.every(({x,y})=>x>=14&&x<=986&&y>=14&&y<=486))
      if(s.variant==='pyramid')assert.equal(s.balls.length+sum(s.score),16)
      break
    default:throw Error('Missing invariant for '+id)
  }
}
function projections(r,time){
  const {id}=r.config,s=r.state,g=games[id]
  if(!secret(id))return
  const snap=snapshot(r)
  for(const seat of [-1,...array(s.n)]){
    const v=visible(r,seat,time).view
    stats.projections++
    const replay=frame(snap,seat)
    assert.deepEqual(replay.view,v)
    assert.ok(!('state' in replay))
    stats.replayChecks++
    for(const field of ['deck','fleets','dead','repeats','rng'])assert.ok(!Object.hasOwn(v,field))
    // A hidden value must have no observable effect, even in replay frames.
    const changed={...s}
    if(s.deck)changed.deck=s.deck.map(()=>-951)
    if(id==='sea'){
      assert.deepEqual(v.own,seat<0?null:s.fleets[seat])
      changed.fleets=s.fleets.map((ships,i)=>seat===i?ships:[[-952]])
    }else{
      const key=id==='poker'?'holes':'hands'
      changed[key]=s[key].map((h,i)=>{
        const publicHand=id==='poker'&&s.scores[i]>=0
        const entitled=seat===i||publicHand
        assert.deepEqual(v[key][i],entitled?h:[])
        return entitled?h:h.map(()=>-953)
      })
      if(id==='domino'&&seat!==s.turn)changed.required=-954
      if(id==='durak')changed.repeats={private:-955}
    }
    assert.deepEqual(g.view(changed,seat),v)
    stats.hiddenChanges++
  }
}

function table(id,opts,bots){
  return {config:config(id,opts,bots),seats:array(bots.length).map(String),
    names:array(bots.length).map(i=>'QA '+i),code:'QA',rated:false}
}
function play(r,seriesSeed){
  const {id,opts,bots}=r.config,g=games[id],dice=random(seriesSeed)
  const personal=array(opts.n).map(i=>random(seriesSeed+10007*(i+1)))
  let clock=1000000
  const previous=r.match
  begin(r,clock,dice)
  assert.notEqual(previous,r.match)
  assert.equal(r.seq,0);assert.equal(r.log.length,0)
  assert.equal(r.state.winner,null)
  verifyState(id,r.state);projections(r,clock)
  let scripted=0
  const realRandom=Math.random
  try{
    while(r.state.winner===null){
      assert.ok(r.seq<3000,'No result after 3000 actions')
      const turn=r.state.turn,before=r.seq
      const v=wire(visible(r,turn,clock).view)
      const choices=g.legal(v)
      assert.ok(choices.length,'Empty action set')
      Math.random=personal[turn]
      const command=bots[turn]?'bot':'play'
      const action=bots[turn]?null:g.bot(v,2+(turn%3),personal[turn],budgetMs)
      if(action)scripted++
      if(!bots[turn]&&!action)throw Error('Incomplete scripted action')
      move(r,command,turn,action,++clock,dice,budgetMs)
      assert.equal(r.seq,before+1)
      assert.ok(r.log.at(-1)?.label?.every(label=>typeof label==='string'&&label.length>0))
      verifyState(id,r.state);projections(r,clock)
      if(r.seq%9===1){
        const live=visible(r,r.state.turn,clock)
        r.state=wire(r.state)
        assert.deepEqual(wire(visible(r,r.state.turn,clock)),wire(live))
        stats.restores++
      }
      stats.moves++
    }
  }finally{Math.random=realRandom}
  assert.deepEqual(g.legal(g.view(r.state,r.state.turn)),[])
  const settled=wire(r.state)
  assert.throws(()=>move(r,'bot',r.state.turn,null,clock,dice,budgetMs),/finished/)
  assert.deepEqual(wire(r.state),settled)
  stats.duplicateResultsBlocked++
  return {seed:seriesSeed,moves:r.seq,winner:r.state.winner,...(scripted?{scripted}:{})}
}
const matrix=[],mixed=[]
for(const id of ids)for(const variant of Object.keys(games[id].variants)){
  const base=seed+matrix.length*100003
  try{
    for(let level=1;level<=6;level++){
      const r=table(id,{variant,n:2},[level,level])
      const first=play(r,base+level*2),rematch=play(r,base+level*2+1)
      matrix.push({id,variant,level,first,rematch})
    }
    const n=games[id].seats[1]
    if(n>2){
      const series=[]
      for(let k=0;k<cycles;k++){
        const bots=array(n).map(i=>i<2?0:1+(i+k)%6)
        const opts={variant,n,teams:k%2,mode:k%2?'free':'tournament',growth:3,blind:50,stack:500,hands:5}
        const r=table(id,opts,bots)
        series.push({bots,...play(r,base+4000+k)})
      }
      assert.ok(series.some(s=>s.scripted>0))
      mixed.push({id,variant,n,series})
    }
    console.log(id,variant,'OK',stats.moves)
  }catch(error){
    console.error('Matrix failure',id,variant,'seed base',base)
    throw error
  }
}
assert.equal(matrix.length,96)
assert.equal(mixed.length,6)
const report={seed,budgetMs,elapsedMs:Math.round(performance.now()-start),cells:matrix.length,
  games:matrix.length*2,mixedGames:mixed.length*cycles,scriptedSeats:[0,1],stats,matrix,mixed}
writeFileSync(process.env.MATRIX_OUT||'docs/matrix.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(stats))
