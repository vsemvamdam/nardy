import test from 'node:test'
import assert from 'node:assert/strict'
import {copyFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {handle} from '../src/server.js'
import {sqlite} from '../src/sqlite.js'
import {cupStart,WEEK} from '../src/cup.js'
import {games,config} from '../src/games.js'
import {rates,scoreKey} from '../src/social.js'

const monday=Date.UTC(2026,11,21)
const day=86400000
function lab(t,file=false){
 const folder=file?mkdtempSync(join(tmpdir(),'vsem-')):null
 let src=file?join(folder,'main.sqlite'):':memory:',db=sqlite(src)
 let now=monday
 const token=id=>id.toString(16).padStart(64,'0')
 const raw=async(id,op,fields={},account=null,env={})=>{
  const req=new Request('https://local.test/api/vsem',{method:'POST',
   headers:{'Content-Type':'application/json','X-Vsem':token(id)},body:JSON.stringify({op,name:'P'+id,...fields})})
  const response=await handle(req,db,account,{TESTING:true,...env},now)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.notEqual(response.status,500,'Server error in '+op)
  return response.json()
 }
 async function call(id,op,fields,account,env){
  const data=await raw(id,op,fields,account,env)
  assert.equal(data.error,undefined,op+' '+id+' '+data.error)
  return data
 }
 const reject=async(id,op,fields,reason,account)=>{
  assert.equal((await raw(id,op,fields,account)).error,reason,op+' should reject '+reason)
 }
 const restore=()=>{
  db.close()
  const copy=join(folder,'backup.sqlite')
  copyFileSync(src,copy)
  src=copy;db=sqlite(src)
 }
 t.after(()=>{db.close();if(folder)rmSync(folder,{recursive:true,force:true})})
 return {call,reject,raw,restore,advance:ms=>{now+=ms},at:ts=>{now=ts},time:()=>now}
}
const meta=r=>({code:r.code,seq:r.seq,match:r.match})
const ready=async(call,code,players=[1,2],match=null)=>{
 let r
 for(const i of players)r=await call(i,'ready',{code,match})
 assert.ok(r.view&&r.match)
 return r
}
const nil=hands=>hands.every(h=>!h.length)
test('Room · access, seat release, expiry, blocked chat, private media validation',async t=>{
 const {call,reject,advance}=lab(t)
 const {code}=await call(1,'create',{id:'chess',password:'locked'})
 await reject(2,'join',{code,password:'no'},'password')
 const joined=await call(2,'join',{code,password:'locked'})
 assert.equal(joined.seat,1)
 assert.ok(!('pass' in joined)&&!('password' in joined))
 await reject(2,'lock',{code},'denied')
 await call(1,'lock',{code})
 await reject(3,'join',{code,password:'locked'},'locked')
 await call(1,'lock',{code})
 const s=await call(3,'join',{code,password:'locked'})
 assert.equal(s.seat,-1)
 await reject(3,'stand',{code},'denied')
 await reject(3,'sit',{code},'full')
 await call(2,'stand',{code})
 assert.equal((await call(3,'sit',{code})).seat,1)
 await call(3,'chat',{code,text:'👋'})
 await reject(3,'chat',{code,text:'again'},'rate')
 advance(800)
 await reject(3,'chat',{code,image:'data:image/png;base64,bm90LWltYWdl'},'illegal')
 await reject(3,'chat',{code,image:'data:image/svg+xml;base64,AAAA'},'illegal')
 await reject(3,'chat',{code,image:'z'.repeat(34000)},'large')
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAoMBgE7nUKQAAAAASUVORK5CYII='
 assert.equal((await call(3,'chat',{code,image})).chat.at(-1).image,image)
 await call(1,'block',{target:s.me})
 assert.equal((await call(1,'poll',{code})).chat.length,0)
 await call(1,'kick',{code,target:s.me})
 await reject(3,'join',{code,password:'locked'},'denied')
 const next=await call(1,'create',{id:'nardy',permanent:true})
 advance(15*day)
 await reject(1,'poll',{code},'missing')
 assert.equal((await call(1,'poll',{code:next.code})).code,next.code)
})
test('Room · same link, live membership and consent from nardy via chess to Omaha, seats, resume, duplicate ready and stale move',async t=>{
 const {call,raw,reject,restore}=lab(t,true)
 const {code}=await call(1,'create',{id:'nardy',opts:{variant:'long'},permanent:true})
 const me=await call(2,'join',{code})
 const watcher=await call(3,'join',{code,watch:true})
 assert.equal(watcher.view,null)
 await call(1,'call',{code,session:'1'.repeat(32),audio:true})
 await call(2,'call',{code,session:'2'.repeat(32),audio:true})
 const s=await ready(call,code)
 await reject(1,'ready',{code,match:null},'stale')
 await reject(3,'ready',{code,match:null},'stale')
 const actor=1+s.view.turn
 await reject(3-actor,'play',{...meta(s),action:{type:'roll'}},'turn')
 await reject(3,'play',{...meta(s),action:{type:'roll'}},'stale')
 await reject(actor,'play',{...meta(s),action:{type:'roll',dice:[6,6]}},'illegal')
 const dup=await Promise.all([0,1].map(()=>raw(actor,'play',{...meta(s),action:{type:'roll'}})))
 assert.equal(dup.filter(x=>x.error==='stale').length,1)
 const rolled=dup.find(x=>!x.error)
 assert.equal(rolled.seq,1)
 assert.ok(rolled.log[0].label[0].includes('·'))
 restore()
 const reloaded=await call(actor,'join',{code})
 assert.deepEqual(reloaded.view,rolled.view)
 assert.equal(reloaded.seat,actor-1)
 const m=games.nardy.legal(reloaded.view)[0]
 await call(actor,'play',{...meta(reloaded),action:m})
 await reject(actor,'play',{...meta(reloaded),action:m},'stale')
 const first=await call(1,'change',{code,id:'chess'})
 assert.equal(first.config.id,'nardy')
 assert.equal((await call(2,'vote',{code,token:first.proposal.token,accept:false})).config.id,'nardy')
 const second=await call(1,'change',{code,id:'chess'})
 await reject(2,'vote',{code,token:first.proposal.token,accept:true},'stale')
 const yes=await call(2,'vote',{code,token:second.proposal.token,accept:true})
 assert.equal(yes.config.id,'chess')
 const chess=await ready(call,code)
 await call(1,'play',{...meta(chess),action:{from:'e2',to:'e4'}})
 const c=await call(1,'change',{code,id:'poker',opts:{n:9,variant:'omaha'},bots:[0,0,0,2,3,4,5,6,1]})
 const switched=await call(2,'vote',{code,token:c.proposal.token,accept:true})
 assert.equal(switched.members.length,3)
 assert.deepEqual(switched.seats.slice(0,2),me.seats)
 assert.equal(switched.members.filter(x=>x.call).length,2)
 const third=await call(3,'sit',{code})
 assert.equal(third.seat,2)
 const poker=await ready(call,code,[1,2,3])
 assert.equal(poker.code,code)
 assert.equal(poker.config.id,'poker')
 assert.equal(poker.view.holes.length,9)
 assert.equal(poker.view.holes[2].length,4)
 assert.ok(poker.view.holes.every((h,i)=>i===2||!h.length))
 assert.ok(!Object.hasOwn(poker.view,'deck'))
 const observer=await call(4,'join',{code,watch:true})
 assert.ok(nil(observer.view.holes))
 const privateReplay=await call(1,'frame',{...meta(poker),seat:2})
 assert.equal(privateReplay.view.holes[0].length,4)
 assert.equal(privateReplay.view.holes[2].length,0)
 const publicReplay=await call(4,'frame',{...meta(poker),seat:2})
 assert.equal(publicReplay.seat,-1)
 assert.ok(nil(publicReplay.view.holes))
 const stranger=await call(5,'create',{id:'chess'})
 await reject(5,'frame',{...meta(poker),code:stranger.code},'denied')
 await call(1,'kick',{code,target:observer.me})
 await reject(4,'frame',meta(poker),'denied')
})
test('Room · rematch after both agree, repeated resignation and flag fall settle once',async t=>{
 const {call,raw,reject,advance}=lab(t)
 const {code}=await call(1,'create',{id:'chess',opts:{clock:'120+1'}})
 await call(2,'join',{code})
 const s=await ready(call,code)
 advance(3000)
 const first=await call(1,'play',{...meta(s),action:{from:'b1',to:'c3'}})
 assert.deepEqual(first.clocks,[118000,120000])
 const ends=await Promise.all([1,2].map(()=>raw(2,'resign',meta(first))))
 assert.equal(ends.filter(x=>x.error==='finished').length,1)
 const p=await call(1,'profile')
 assert.equal(p.xp,60);assert.equal(p.wins,1);assert.deepEqual(p.ratings,{})
 const one=await call(1,'ready',{code,match:s.match})
 assert.equal(one.match,s.match)
 const matches=await Promise.all([1,2].map(()=>raw(2,'ready',{code,match:s.match})))
 assert.equal(matches.filter(x=>x.error==='stale').length,1)
 const two=matches.find(x=>!x.error)
 assert.notEqual(two.match,s.match)
 assert.equal(two.seq,0)
 advance(120000)
 const end=await call(1,'poll',{code})
 assert.equal(end.view.winner,1)
 await reject(1,'play',{...meta(end),action:{from:'b1',to:'a3'}},'finished')
 assert.equal((await call(1,'profile')).history.length,2)
})
test('Quick match · cancellation, block, duplicate queue, rated clocks, seasonal leaderboard and profile transfer',async t=>{
 const {call,reject,advance}=lab(t)
 const opt={id:'chess',opts:{clock:'300+0'}}
 const a=await call(1,'match',opt)
 assert.equal((await call(1,'match',opt)).code,a.code)
 assert.equal((await call(1,'cancel',{code:a.code})).cancelled,true)
 await reject(1,'ready',{code:a.code,match:null},'late')
 const b=await call(2,'match',opt)
 assert.notEqual(b.code,a.code)
 await call(2,'block',{target:a.me})
 const c=await call(1,'match',opt)
 assert.notEqual(c.code,b.code)
 const d=await call(3,'match',opt)
 assert.equal(d.code,b.code)
 const {code}=d
 await reject(4,'join',{code},'locked')
 const r=await ready(call,code,[2,3])
 await reject(2,'cancel',{code},'denied')
 advance(121000)
 const poll=await call(2,'poll',{code})
 assert.equal(poll.view.winner,null)
 assert.equal(poll.clocks[0],179000)
 assert.equal((await call(1,'poll',{code:c.code})).cancelled,true)
 await call(2,'resign',meta(r))
 const key=scoreKey(d.config,monday)
 assert.equal((await call(3,'profile')).ratings[key],1216)
 assert.equal((await call(2,'profile')).ratings[key],1184)
 assert.deepEqual((await call(1,'leaderboard',{key})).map(x=>x.score),[1216,1184])
 await call(3,'save',{private:true})
 assert.deepEqual((await call(1,'leaderboard',{key})).map(x=>x.score),[1184])
 assert.deepEqual(await call(1,'leaderboard',{key:scoreKey(d.config,monday+100*day)}),[])
 const account='account-a'
 assert.equal((await call(3,'profile',{},account)).canTransfer,true)
 assert.equal((await call(3,'profile',{},account)).xp,0)
 const transfer=await call(3,'transfer',{},account)
 assert.equal(transfer.xp,60)
 assert.equal(transfer.ratings[key],1216)
 await reject(3,'transfer',{},'denied',account)
 assert.equal((await call(8,'frame',meta(r),account)).seat,1)
 assert.equal((await call(8,'profile',{},account)).xp,60)
 assert.equal((await call(8,'profile',{},account,{TEST_PREMIUM:'1',TESTING:false})).premium,false)
 assert.equal((await call(8,'profile',{},account,{TEST_PREMIUM:'1'})).premium,true)
})
test('Social · contact consent, private requests, invite, report, block, multiplayer Elo',async t=>{
 const {call,reject}=lab(t)
 const a=await call(1,'profile'),b=await call(2,'save',{private:true})
 await reject(1,'friend',{target:b.id},'denied')
 await call(2,'save',{private:false})
 await call(1,'friend',{target:b.id})
 assert.equal((await call(2,'friends'))[0].request,true)
 await call(2,'friend',{target:a.id})
 assert.equal((await call(2,'friends'))[0].request,false)
 const {code}=await call(1,'create',{id:'pool'})
 await call(1,'invite',{target:b.id,code})
 assert.equal((await call(2,'profile')).inbox[0].code,code)
 assert.equal(await call(2,'report',{target:a.id,reason:'spam'}),true)
 await call(2,'block',{target:a.id})
 await reject(1,'invite',{target:b.id,code},'denied')
 assert.equal((await call(1,'friends')).length,0)
 assert.deepEqual(rates([1200,1200,1200],[0,1,2]),[1216,1200,1184])
 assert.deepEqual(rates([1200,1200,1200,1200],[0,0,1,1]),[1211,1211,1189,1189])
})
test('Cup · managed clock, check-in, draw, no-show, restart, flag, reward exactly once',async t=>{
 const {call,reject,at,restore}=lab(t,true),start=cupStart(monday)
 assert.equal(new Date(start).getUTCDay(),6)
 assert.equal(new Date(start).getUTCHours(),16)
 for(const id of [1,2,3,4,5])await call(id,'register')
 await call(5,'withdraw')
 at(start)
 await reject(5,'register',{},'late')
 const first=await call(1,'cup')
 assert.equal(first.roster.length,4)
 assert.equal(first.rounds[0].length,2)
 const code=first.rounds[0][0].code
 assert.ok(code)
 assert.equal(first.rounds[0][1].code,undefined)
 let state=await ready(call,code,[1,4])
 for(const m of ['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1','f6g8']){
  state=await call(state.view.turn?4:1,'play',{...meta(state),action:{from:m.slice(0,2),to:m.slice(2)}})
 }
 assert.equal(state.view.winner,-1)
 const second=(await call(2,'cup')).rounds[0][1].code
 await call(3,'ready',{code:second,match:null})
 at(start+300001)
 restore()
 const bracket=await call(1,'cup')
 assert.equal(bracket.rounds[0][0].reason,'draw')
 assert.equal(bracket.rounds[0][1].reason,'walkover')
 assert.equal(bracket.rounds[0][1].winner.name,'P3')
 await reject(2,'ready',{code:second,match:null},'late')
 const final=bracket.rounds[1][0].code
 await ready(call,final,[1,3])
 at(start+600002)
 const results=await Promise.all([call(1,'cup'),call(3,'cup')])
 assert.ok(results.every(x=>x.done&&x.champion.name==='P3'))
 assert.equal(results[0].rounds[1][0].reason,'time')
 const before=await call(3,'profile')
 assert.equal(before.xp,560)
 assert.equal(before.credit,330)
 assert.ok(before.badges.includes('cup'))
 await call(3,'cup')
 assert.deepEqual(await call(3,'profile'),before)
 at(monday+WEEK)
 assert.equal((await call(3,'cup',{start})).champion.name,'P3')
 assert.equal((await call(3,'cup')).roster.length,0)
})
test('Server · network rooms and full observer-safe log replay for every variant', {timeout:120000},async t=>{
 const {call,advance}=lab(t)
 let gamesPlayed=0,moves=0
 for(const [id,g] of Object.entries(games))for(const variant of Object.keys(g.variants)){
  const {code}=await call(1,'create',{id,opts:{variant,n:2}})
  await call(2,'join',{code});await call(3,'join',{code,watch:true})
  let r=await ready(call,code),i=0
  const tick=()=>{advance(2);assert.ok(++i<3600,id+' '+variant+' failed to finish')}
  while(r.view.winner===null){
   tick()
   const player=r.view.turn+1
   if(r.seat!==r.view.turn)r=await call(player,'poll',{code})
   const a=g.bot(r.view,3,Math.random,1)
   assert.ok(a,id)
   r=await call(player,'play',{...meta(r),action:a})
   moves++
  }
  assert.ok([-1,0,1].includes(r.view.winner))
  const final=await call(3,'frame',meta(r))
  assert.equal(final.seat,-1)
  assert.equal(final.view.winner,r.view.winner)
  const opened=await call(3,'frame',{...meta(r),seq:0})
  if(id==='poker')assert.ok(nil(opened.view.holes)&&!('deck' in opened.view))
  if(id==='domino'||id==='durak')assert.ok(nil(opened.view.hands)&&!('deck' in opened.view))
  if(id==='sea')assert.equal((await call(3,'frame',{...meta(r),seq:2})).view.own,null)
  const next=await ready(call,code,[1,2],r.match)
  assert.notEqual(next.match,r.match)
  assert.equal(next.seq,0)
  gamesPlayed++
 }
 assert.equal(gamesPlayed,16)
 t.diagnostic(gamesPlayed+' variant rooms, '+moves+' validated actions')
})
test('Server · load and independent persistent rooms, mixed maximum seats', {timeout:45000},async t=>{
 const {call}=lab(t)
 const rooms=[]
 for(const [id,n] of [['poker',9],['durak',6],['domino',4]]){
  const {code}=await call(1,'create',{id,opts:{n},bots:Array.from({length:n},(_,i)=>i<2?0:1)})
  await call(2,'join',{code})
  const s=await ready(call,code)
  assert.equal(s.seats.length,n)
  assert.equal(s.config.bots.filter(Boolean).length,n-2)
  const v=await call(3,'join',{code})
  assert.equal(v.seat,-1)
  assert.ok(nil(v.view.holes||v.view.hands))
 }
 for(let i=1;i<=32;i++)rooms.push((await call(i,'create',{id:'chess',permanent:true})).code)
 const start=performance.now(),rss=process.memoryUsage().rss
 for(let i=0;i<40;i++){
  const states=await Promise.all(rooms.map((code,j)=>call(j+1,'poll',{code})))
  assert.ok(states.every((r,j)=>r.code===rooms[j]&&r.members.length===1))
 }
 t.diagnostic('1280 in-process polls / 32 rooms in '+Math.round(performance.now()-start)+' ms, RSS change '+((process.memoryUsage().rss-rss)/1048576).toFixed(1)+' MiB')
})

test('Server · bot seats act on public observations, server deals and spectator projections survive restore',async t=>{
 const {call,advance}=lab(t)
 for(const [id,n] of [['poker',9],['durak',6],['domino',4],['sea',2]]){
  const {code}=await call(1,'create',{id,opts:{n},bots:[0,...Array(n-1).fill(1)]})
  await call(2,'join',{code,watch:true})
  let r=await ready(call,code,[1]),steps=0,bots=0
  while(r.view.winner===null){
   assert.ok(++steps<2000,id)
   advance(1000)
   if(r.view.turn===0){
    const action=games[id].bot(r.view,3,Math.random,1)
    r=await call(1,'play',{...meta(r),action})
   }else{
    const prev=r.seq
    r=await call(1,'poll',{code})
    assert.equal(r.seq,prev+1)
    bots++
   }
   const pub=await call(2,'frame',{...meta(r),seat:0})
   assert.equal(pub.seat,-1)
   if(id==='poker')assert.ok(pub.view.holes.every((h,i)=>!h.length||pub.view.scores[i]>=0))
   if(id==='durak'||id==='domino')assert.ok(nil(pub.view.hands))
   if(id==='sea')assert.equal(pub.view.own,null)
   assert.ok(!('deck' in pub.view))
  }
  assert.ok(bots>0)
  assert.deepEqual((await call(1,'profile')).ratings,{})
 }
})
test('Server · active month, bounded chat and session restore with multiple account IDs',async t=>{
 const {call,reject,advance,restore}=lab(t,true)
 const {code}=await call(1,'create',{id:'poker'})
 await call(2,'join',{code})
 const s=await ready(call,code)
 await call(1,'resign',meta(s))
 await call(1,'transfer',{},'user')
 const next=await ready(call,code,[1,2],s.match)
 await reject(5,'frame',meta(next),'denied','user')
 const long=await call(1,'create',{id:'nardy'})
 for(let i=0;i<34;i++){
  advance(day)
  const r=await call(1,'chat',{code:long.code,text:'D'+i})
  assert.ok(r.chat.length<=20)
 }
 restore()
 const copy=await call(1,'poll',{code:long.code})
 assert.equal(copy.chat.length,20)
 assert.equal(copy.chat[0].msg,'D14')
 assert.equal(copy.chat.at(-1).msg,'D33')
})
test('Server · full 16-player bracket, old check-ins cannot restart the clock',async t=>{
 const {call,at}=lab(t)
 const start=cupStart(monday)
 for(let i=1;i<=16;i++)await call(i,'register')
 at(start+25*60000)
 const result=await call(1,'cup')
 assert.equal(result.done,true)
 assert.deepEqual(result.rounds.map(x=>x.length),[8,4,2,1])
 assert.equal(result.rounds[0][0].due,start+300000)
 assert.equal(result.rounds[3][0].due,start+4*300000)
})
test('Ranked multiplayer · queue persists until full, no bots or tournament rating leakage',async t=>{
 const {call}=lab(t)
 const opts={id:'poker',opts:{variant:'omaha',n:4},bots:[0,6,6,6]}
 const {code}=await call(1,'match',opts)
 for(const i of [2,3,4])assert.equal((await call(i,'match',opts)).code,code)
 const r=await ready(call,code,[1,2,3,4])
 assert.ok(r.config.bots.every(x=>x===0))
 let s=r
 for(let i=1;i<4&&s.view.winner===null;i++)s=await call(i,'resign',meta(s))
 assert.equal(s.view.winner,3)
 const key=scoreKey(r.config,monday)
 const ranks=await call(1,'leaderboard',{key})
 assert.equal(ranks.length,4)
 assert.equal(ranks[0].name,'P4')
 assert.equal(ranks[0].score,1216)
})

test('Store · simultaneous unlock spends once, account sync, name and title round trip, guest transfer',async t=>{
 const {call,reject}=lab(t,true)
 const r=await call(1,'create',{id:'chess'})
 const {code}=r
 await call(2,'join',{code})
 const lock=await call(1,'save',{theme:{board:'gold'},name:'Лена',title:'cup'})
 assert.equal(lock.theme.board,undefined)
 assert.equal(lock.title,undefined)
 assert.equal((await call(1,'poll',{code})).names[0],'Лена')
 assert.equal((await call(2,'poll',{code})).members.find(x=>x.id===r.me).name,'Лена')
 await reject(1,'unlock',{category:'board',material:'gold',cost:0},'denied')
 await reject(1,'unlock',{category:'chips',material:'marble'},'denied')
 let match=null
 for(let i=0;i<3;i++){
  const s=await ready(call,code,[1,2],match)
  await call(2,'resign',meta(s))
  match=s.match
 }
 const carved=await call(1,'unlock',{category:'pieces',material:'carved'})
 assert.equal(carved.credit,90)
 assert.equal(carved.theme.pieces,'carved')
 const both=await Promise.all([0,1].map(()=>call(1,'unlock',{category:'cards',material:'carbon'})))
 assert.ok(both.every(x=>x.credit===10))
 assert.deepEqual(both[0].inventory,['carbon'])
 assert.equal((await call(1,'save',{title:'streak',name:'Лена'})).title,'streak')
 const same=await call(1,'unlock',{category:'dice',material:'carbon'})
 assert.equal(same.credit,10)
 await call(1,'transfer',{},'account-b')
 const synced=await call(5,'profile',{},'account-b')
 assert.equal(synced.theme.dice,'carbon')
 assert.equal(synced.theme.cards,'carbon')
 assert.equal(synced.theme.pieces,'carved')
 assert.equal(synced.credit,10)
 assert.deepEqual(synced.inventory,['carbon'])
})
test('Leaderboard · independent ranks by rules, time controls, format and season',async t=>{
 const {call}=lab(t)
 const seen=new Set()
 for(const [id,opts] of [
  ['nardy',{variant:'short',target:1}],['nardy',{variant:'short',target:5}],['nardy',{variant:'long'}],
  ['checkers',{variant:'russian'}],['checkers',{variant:'international'}],['checkers',{variant:'giveaway'}],
  ['chess',{clock:'60+0'}],['chess',{clock:'180+2'}],['chess',{clock:'3600+30'}],
  ['poker',{variant:'omaha',mode:'tournament'}],['poker',{variant:'omaha',mode:'free'}],
  ['poker',{variant:'holdem',mode:'free'}]
 ]){
   const key=scoreKey(config(id,opts),monday)
   assert.ok(!seen.has(key));seen.add(key)
   assert.deepEqual(await call(1,'leaderboard',{key}),[])
   const {code}=await call(1,'match',{id,opts})
   assert.equal((await call(2,'match',{id,opts})).code,code)
   const s=await ready(call,code)
   await call(2,'resign',meta(s))
   assert.deepEqual(await call(1,'leaderboard',{key}),[{name:'P1',score:1216},{name:'P2',score:1184}])
 }
 assert.equal(Object.keys((await call(1,'profile')).ratings).length,seen.size)
 assert.notEqual(scoreKey(config('domino',{n:4,teams:0}),monday),scoreKey(config('domino',{n:4,teams:1}),monday))
})

test('Mobile · delta polling carries clocks, never resends photos and invalidates on privacy or turn change',async t=>{
 const {call,advance,reject}=lab(t)
 const {code,me}=await call(1,'create',{id:'chess'})
 const {me:other}=await call(2,'join',{code})
 const r=await ready(call,code)
 let full=await call(2,'chat',{code,text:'a'.repeat(240)})
 const next={...meta(r),knownRevision:full.revision,viewer:me,privacy:0}
 advance(3000)
 const delta=await call(1,'poll',next)
 assert.equal(delta.unchanged,true)
 assert.ok(!('view' in delta)&&!('chat' in delta)&&!('log' in delta))
 assert.equal(delta.clocks[0],r.clocks[0]-3000)
 assert.ok((await call(2,'poll',next)).view)
 await call(1,'block',{target:other})
 const hidden=await call(1,'poll',next)
 assert.equal(hidden.privacy,1);assert.deepEqual(hidden.chat,[])
 const a='1'.repeat(32),b='2'.repeat(32)
 await call(1,'call',{code,session:a,audio:true})
 await call(2,'call',{code,session:b,video:true})
 await reject(2,'signal',{code,session:b,target:a,to:me,payload:{type:'retry',link:b}},'denied')
 const blocked=(await call(1,'poll',next)).members.find(m=>m.id===other)
 assert.equal(blocked.call,null);assert.equal(blocked.video,false)
 const moved=await call(1,'play',{...meta(r),action:{from:'e2',to:'e4'}})
 assert.equal((await call(1,'poll',next)).seq,moved.seq)
 t.diagnostic('Response bytes · '+JSON.stringify(full).length+' to '+JSON.stringify(delta).length)
})
test('Switch · smaller game needs consent, retains audio, no move or private hand for observer',async t=>{
 const {call,reject}=lab(t)
 const {code}=await call(1,'create',{id:'poker',opts:{n:3}})
 await call(2,'join',{code})
 const third=await call(3,'join',{code})
 await call(4,'join',{code,watch:true})
 const session='a'.repeat(32)
 await call(3,'call',{code,session,audio:true})
 const initial=await ready(call,code,[1,2,3])
 await reject(1,'change',{...meta(initial),id:'chess'},'full')
 const proposal=await call(1,'change',{...meta(initial),id:'chess',allowWatching:true})
 assert.deepEqual(proposal.proposal.watching,[third.me])
 const vote={code,token:proposal.proposal.token,accept:true}
 assert.equal((await call(2,'vote',vote)).config.id,'poker')
 const watch=await call(3,'vote',vote)
 assert.equal(watch.seat,-1);assert.equal(watch.code,code)
 assert.equal(watch.members.find(x=>x.id===third.me).call,session)
 await call(3,'call',{code,session,heartbeat:true,audio:true})
 await call(3,'ice',{code})
 await reject(4,'ice',{code},'denied')
 const active=await ready(call,code)
 await reject(3,'play',{...meta(active),action:{from:'e2',to:'e4'}},'stale')
 const small=await call(1,'change',{id:'poker',code})
 await call(2,'vote',{code,token:small.proposal.token,accept:true})
 await ready(call,code)
 assert.ok(nil((await call(3,'poll',{code})).view.holes))
})
