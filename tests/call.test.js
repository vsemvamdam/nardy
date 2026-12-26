import test from 'node:test'
import assert from 'node:assert/strict'
import {receiveSignal,iceServers,inbox,activeCall,updateCall} from '../src/call.js'
import {handle} from '../src/server.js'
import {sqlite} from '../src/sqlite.js'

test('Calls · private ICE, temporary credentials, only current seated members can participate',async()=>{
 const db=sqlite()
 const now=1712345678000
 const temp='test-ice-only'
 const env={ICE_SERVERS_JSON:JSON.stringify([{urls:'turns:example.org:5349',sharedSecret:temp}])}
 const ice=await iceServers(env,'guest',now)
 assert.equal(ice[0].username,Math.floor(now/1000+3600)+':guest')
 assert(ice[0].credential.length>15)
 assert(!JSON.stringify(ice).includes(temp))
 let code
 async function request(user,op,data={},time=now){
  const req=new Request('https://example.org/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':String(user).repeat(64)},body:JSON.stringify({code,op,...data})})
  return (await handle(req,db,null,env,time)).json()
 }
 try{
  const r=await request(1,'create',{id:'pool',bots:[0,0]})
  code=r.code
  assert(code)
  const a=r.me,b=(await request(2,'join')).me,c=(await request(3,'join',{watch:true})).me
  const first='1'.repeat(32),second='2'.repeat(32)
  assert.equal((await request(3,'ice')).error,'denied')
  assert.equal((await request(3,'call',{session:second})).error,'denied')
  assert.equal((await request(1,'ice'))[0].urls,ice[0].urls)
  await request(1,'call',{session:first,audio:true})
  await request(2,'call',{session:second,video:true})
  const d={session:first,target:second,to:b,payload:{link:'a'.repeat(32),type:'offer',sdp:'v=0\r\n'}}
  assert((await request(1,'signal',{...d,to:a})).error)
  assert((await request(1,'signal',{...d,to:c})).error)
  assert((await request(1,'signal',{...d,payload:{type:'bad'}})).error)
  assert.equal((await request(1,'signal',d)).signals.length,0)
  const recipient=await request(2,'poll')
  assert.equal(recipient.signals.length,1)
  assert.equal(recipient.signals[0].from,a)
  assert.equal((await request(2,'poll',{cursor:recipient.signals[0].num})).signals.length,0)
  assert.equal((await request(3,'poll')).signals.length,0)
  const proposal=(await request(1,'change',{id:'chess',opts:{n:2}})).proposal
  const switched=await request(2,'vote',{token:proposal.token,accept:true})
  assert.equal(switched.config.id,'chess')
  assert.equal(switched.code,code)
  assert.equal(switched.members.find(m=>m.id===a).call,first)
  assert.equal(switched.members.find(m=>m.id===b).call,second)
  const restart='3'.repeat(32)
  assert.equal((await request(2,'call',{session:restart})).signals.length,0)
  assert.equal((await request(2,'call',{session:null,previous:second})).error,'stale')
  assert.equal((await request(1,'signal',d)).error,'stale')
  assert.equal((await request(1,'poll',{},now+91000)).members.filter(m=>m.call).length,0)
 } finally {db.close()}
})
test('Calls · nine seats, 72 directional descriptions, retry isolation, TTL, block, teardown',()=>{
 const seats=Array.from({length:9},(_,i)=>String(i)),now=12345
 const r={seats,members:Object.fromEntries(seats.map(s=>[s,{}])),media:0,signals:[]}
 const token=id=>id.repeat(32)
 for(const id of seats)updateCall(r,id,{session:token(id)},now)
 for(const id of seats)for(const to of seats)if(id!==to){
  const d={session:token(id),target:token(to),to,payload:{link:token(id),type:id<to?'offer':'answer',sdp:'v=0'}}
  receiveSignal(r,id,d,now)
  receiveSignal(r,id,d,now)
 }
 assert.equal(r.signals.length,72)
 for(const id of seats)assert.equal(inbox(r,id,0,[],now).length,8)
 assert.equal(inbox(r,'1',0,['2'],now).length,7)
 assert.equal(inbox(r,'1',0,[],now+31000).length,0)
 updateCall(r,'3',{session:null,previous:token('3')},now)
 assert.equal(activeCall(r,'3',now),null)
 assert.equal(inbox(r,'1',0,[],now).length,7)
 assert.equal(inbox(r,'3',0,[],now).length,0)
})

test('Calls · mobile relay variants, custom ICE selection and session renewal after sleep',async()=>{
 const host='staticauth.openrelay.metered.ca'
 const original={urls:['turn:'+host+':80'],credential:'ephemeral',username:'test'}
 const defaults={defaultIce:async()=>[original]}
 const [fallback]=await iceServers(defaults,'a',0)
 assert(fallback.urls.includes('turns:'+host+':443?transport=tcp'))
 assert(fallback.urls.includes('turn:'+host+':443'))
 assert.equal(original.urls.length,1)
 const [custom]=await iceServers({...defaults,ICE_SERVERS_JSON:'[{"urls":"stun:example.org"}]'},'a',0)
 assert.equal(custom.urls,'stun:example.org')
 const session='1'.repeat(32)
 const r={seats:['b','c'],callSeats:['a','b','c'],members:{a:{},b:{},c:{},d:{}},signals:[],media:0}
 updateCall(r,'a',{session,audio:true},1)
 updateCall(r,'b',{session:'2'.repeat(32)},1)
 assert.throws(()=>updateCall(r,'d',{session},2))
 receiveSignal(r,'a',{session,target:'2'.repeat(32),to:'b',payload:{link:'d'.repeat(32),type:'offer',sdp:'v=0'}},3)
 assert.equal(activeCall(r,'a',91000),null)
 updateCall(r,'a',{session,heartbeat:true,audio:true},91001)
 assert.equal(activeCall(r,'a',91001),session)
 assert.deepEqual(r.signals,[])
 updateCall(r,'a',{session:'3'.repeat(32)},91002)
 assert.throws(()=>updateCall(r,'a',{session,heartbeat:true},91003),/stale/)
 assert.equal(activeCall(r,'a',91004),'3'.repeat(32))
})

test('Calls · invalid entries do not break independent relays or expose keys',async()=>{
 const valid={urls:['turn:example.org:3478?transport=tcp','turns:example.org:443?transport=tcp'],sharedSecret:'only-in-fixture'}
 const list=[null,{urls:'turns:bad@host:443'},{urls:'turn:a:0'},{urls:'turn:host:70000'},{urls:'stun:a:3478?transport=tcp'},{urls:'turn:t:443',sharedSecret:''},{urls:'turns:t:5349?transport=udp',sharedSecret:'bad'},valid]
 const env={ICE_SERVERS_JSON:JSON.stringify(list)}
 const [a,...rest]=await iceServers(env,'ab',1000)
 assert.deepEqual(a.urls,valid.urls)
 assert.equal(rest.length,0)
 assert(!JSON.stringify(a).includes(valid.sharedSecret))
 assert.notEqual(a.credential,(await iceServers(env,'ab',1000+3600000))[0].credential)
 assert.notEqual(a.credential,(await iceServers(env,'cd',1000))[0].credential)
 for(const raw of ['null','{}','not-json','[{"urls":"turn:missing.invalid:80"}]']){
  const defaults=await iceServers({ICE_SERVERS_JSON:raw},'a',0)
  assert(defaults.some(s=>String(s.urls).startsWith('stun:')))
 }
})
