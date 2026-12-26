// Two friends, one persistent table. Only run on a disposable local deployment.
// PLAYWRIGHT_BROWSERS_PATH=../browsers node tests/evening.js
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'

const origin=process.env.VSEM_LOCAL||'http://127.0.0.1:4173'
assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const dir=process.env.EVENING_DIR||'.cache/evening'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const faults=[]
const snapshots=new Map()
const latest=p=>snapshots.get(p)
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function wait(predicate,reason,timeout=16000){
 const until=Date.now()+timeout
 while(Date.now()<until){
  if(faults.length)throw Error(faults.join(' | '))
  if(await predicate())return
  await sleep(100)
 }
 throw Error('Timed out · '+reason)
}
async function player(deny=false){
 const mobile=process.env.MOBILE==='1'
 const p=await browser.newPage({viewport:mobile?{width:320,height:568}:{width:1190,height:840},locale:'ru-RU',isMobile:mobile,hasTouch:mobile})
 p.setDefaultTimeout(11000)
 p.on('pageerror',err=>faults.push(err.message))
 p.on('response',async res=>{
  if(!res.url().endsWith('/api/vsem')||!res.ok())return
  let r
  try{r=await res.json()}catch{return}
  if(!r.config)return
  if(r.view?.variant==='holdem'){
   if('deck' in r.view)faults.push('Private deck exposed')
   if(r.view.holes.some((cards,i)=>i!==r.seat&&!(r.view.scores[i]>=0)&&cards.length))faults.push('Hidden hand exposed')
  }
  if(!latest(p) || latest(p).revision<=r.revision)snapshots.set(p,r)
 })
 if(deny)await p.addInitScript(()=>{
  const devices=navigator.mediaDevices
  const original=devices.getUserMedia.bind(devices)
  devices.getUserMedia=async opts=>{
   if(opts.video)throw new DOMException('Synthetic camera denial','NotAllowedError')
   return original(opts)
  }
 })
 return p
}
const click=(p,id)=>p.locator(id).first().click()
const seat=p=>latest(p)?.seat
const on=(p,key)=>latest(p)?.members?.find(m=>m.id===latest(p).me)?.[key]
const known=(p,id)=>latest(p)?.config.id===id
const active=(p,id)=>known(p,id)&&latest(p).view?.winner===null
async function snap(p,name){
 if(process.env.MOBILE==='1'&&!name.includes('spectator')){
  const clipped=await p.evaluate(()=>[...document.querySelectorAll('.vc-controls button:not([hidden]),#board,#actions button')].filter(el=>{
   const r=el.getBoundingClientRect()
   return r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1
  }).map(el=>el.id||el.className||el.tagName))
  assert.deepEqual(clipped,[],name+' mobile controls must fit on screen')
 }
 await p.screenshot({path:dir+'/'+name+'.png'})
}
async function ready(group,id){
 for(const p of group)await click(p,'#ready')
 await wait(()=>group.every(p=>active(p,id)),id+' ready')
}
async function switchGame(a,b,id,count=2) {
 await click(a,'#switch');await click(a,'#pick-'+id)
 if(count>2) {
  await a.locator('#count').selectOption(String(count))
  await a.locator('#bot2').selectOption('0')
  await a.locator('#bot3').selectOption('4')
  await a.locator('#opt-timer').selectOption('90')
 }
 await click(a,'#start')
 await click(b,'#accept')
 await wait(()=>[a,b].every(p=>known(p,id)),id+' agreement')
}
async function media(p,kind){
 await click(p,'[data-kind="'+kind+'"]')
 await wait(()=>on(p,kind),kind+' on')
}
async function reload(p){
 const {match,seq,seat,me}=latest(p)
 snapshots.delete(p)
 await p.reload()
 await wait(()=>latest(p)?.match===match && latest(p).seq>=seq,'restore')
 assert.equal(latest(p).me,me)
 assert.equal(latest(p).seat,seat)
 assert.equal(await p.locator('.vc-peer.me').count(),0)
}
async function scenario(denied) {
 const [a,b,c,d]=await Promise.all([player(),player(denied),player(),player()])
 const tag=denied?'denied':'normal'
 await a.goto(origin)
 await click(a,'#game-nardy')
 await click(a,'#mode-friend')
 await a.locator('#persistent').check()
 await click(a,'#start')
 await click(a,'#share')
 const link=await a.locator('#url').inputValue()
 assert.equal(a.url(),link)
 assert(await a.locator('img[alt=QR]').evaluate(img=>img.naturalWidth>80))
 await click(a,'#closePanel')
 await b.goto(link)
 await wait(()=>seat(b)===1 && latest(a)?.members.length===2,'two seated')
 assert.equal(await b.locator('video').count(),0)
 await Promise.all([media(a,'audio'),media(b,'audio')])
 if(process.env.REQUIRE_RTC)await wait(async()=>(await Promise.all([a,b].map(p=>p.evaluate(()=>{
  const audio=document.querySelector('.vc-peer:not(.me) audio')
  return audio&&!audio.paused&&audio.currentTime>.25
 })))).every(Boolean),'two-way voice before video')
 await media(a,'video')
 if(denied){
  await click(b,'[data-kind=video]')
  await b.getByText('Нет доступа к камере').waitFor()
  assert(!on(b,'video')&&on(b,'audio'))
 }else await media(b,'video')
 await wait(()=>[a,b].every(p=>latest(p).members.filter(m=>m.call).length===2),'call membership')
 const calls=[on(a,'call'),on(b,'call')],ids=latest(a).seats.slice()
 function same(){
  assert.equal(a.url(),link)
  assert.equal(b.url(),link)
  assert.deepEqual(latest(a).seats.slice(0,2),ids)
  assert.deepEqual([on(a,'call'),on(b,'call')],calls)
 }
 await ready([a,b],'nardy')
 const playing=()=>b.evaluate(()=>[...document.querySelectorAll('.vc-peer:not(.me) video')].some(el=>el.videoWidth>0 && !el.paused))
 if(process.env.REQUIRE_RTC)await wait(playing,'video decoded during nardy')
 const activePlayer=[a,b][latest(a).view.turn]
 await click(activePlayer,'[data-step]')
 await click(activePlayer,'.vg-cell.opt')
 await click(activePlayer,'.vg-cell.dest')
 await wait(()=>latest(a).seq>=2&&latest(b).seq===latest(a).seq,'accepted die and move')
 assert.deepEqual(latest(a).view.pts,latest(b).view.pts)
 same()
 await snap(a,tag+'-nardy')
 console.log(tag,'nardy invite, QR, first die, two participants, local media OK')
 await switchGame(a,b,'chess');await ready([a,b],'chess')
 same()
 await b.context().setOffline(true)
 await click(a,'[data-square=e2]');await click(a,'[data-square=e4]')
 await wait(()=>latest(a).seq===1,'e4')
 await b.getByText(/Нет сети/).waitFor()
 await b.context().setOffline(false)
 await wait(()=>latest(b).seq===1,'network recovery')
 assert.equal(latest(a).view.fen,latest(b).view.fen)
 await click(b,'[data-square=e7]');await click(b,'[data-square=e5]')
 await wait(()=>latest(a).seq===2 && latest(b).seq===2,'e5')
 assert.deepEqual(latest(a).view.history,['e4','e5'])
 same()
 if(process.env.REQUIRE_RTC)await wait(playing,'video decoded during chess')
 await snap(a,tag+'-chess')
 console.log(tag,'chess, network loss, board recovery, unchanged calls and URL OK')
 await switchGame(a,b,'poker',4)
 same()
 await c.goto(link)
 await wait(()=>seat(c)===2,'third player')
 await d.goto(link)
 await wait(()=>seat(d)===-1 && latest(a).members.length===4,'watcher')
 assert.equal(await d.locator('#ready').count(),0)
 await ready([a,b,c],'poker')
 await wait(()=>active(d,'poker'),'observer')
 // The initial dealer is random. Check/call around to the actual bot seat.
 for(let k=0;k<4 && !latest(a).log.some(entry=>entry.actor===3);k++){
  const before=latest(a).seq
  const actor=latest(a).view.turn
  if(actor<3)await click([a,b,c][actor],'.controls .primary[data-m]')
  await wait(()=>[a,b,c,d].every(p=>latest(p).seq>before),'poker first orbit')
 }
 assert(latest(a).log.some(entry=>entry.actor===3))
 same()
 assert.equal(latest(a).config.bots[3],4)
 for(const p of [a,b,c,d]){
  assert.equal(p.url(),link)
  assert.equal(latest(p).view.holes.flat().length,p===d?0:2)
  assert.equal(latest(p).view.holes.filter(h=>h.length).length,p===d?0:1)
 }
 assert.equal(await d.locator('.controls button').count(),0)
 const hand=latest(b).view.holes[1]
 if(process.env.REQUIRE_RTC)await wait(playing,'video decoded during poker')
 await snap(d,tag+'-spectator')
 await snap(a,tag+'-poker')
 await reload(b)
 assert.deepEqual(latest(b).view.holes[1],hand)
 await media(b,'audio')
 calls[1]=on(b,'call')
 assert(calls[1])
 same()
 await click(a,'#chat')
 await a.locator('#msg').fill('Ещё одну партию?')
 await click(a,'#submit')
 await wait(()=>latest(d).chat.at(-1)?.msg==='Ещё одну партию?','watcher chat')
 await click(a,'#closePanel')
 const current=latest(a).view.turn
 const before=latest(a).seq
 if(current<3){
  await click([a,b,c][current],'.controls [data-m]')
  await wait(()=>latest(d).seq>before,'poker action')
 }
 assert.equal(latest(d).view.holes.flat().length,0)
 await click(d,'#log');await click(d,'#replay')
 await d.locator('#repBoard .poker').waitFor()
 await click(d,'#closePanel')
 if(process.env.REQUIRE_RTC)await wait(playing,'video restored')
 const decoded=await playing()
 console.log(tag,'poker, mixed table, third participant, private spectator replay, chat, reload and consent OK. Remote video decoded after reload:',decoded)
 for(const p of [a,b])await click(p,'.vc-end')
 await wait(()=>!on(a,'call')&&!on(b,'call'),'hang up')
 await Promise.all([a,b,c,d].map(p=>p.close()))
 assert.deepEqual(faults,[])
}
try{await scenario(false);await scenario(true)}finally{await browser.close()}
