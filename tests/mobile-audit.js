// Clean profile, pass-and-play mode. No public room, media or profile mutations.
import * as pw from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const url=process.env.URL||'http://127.0.0.1:4173/'
const sizes=[[320,568],[568,320],[375,667],[667,375],[390,844],[844,390],[430,932],[932,430],[820,580],[768,1024],[1024,768],[1440,900]]
const ids=['nardy','chess','checkers','poker','durak','domino','sea','pool']
const variants={checkers:'international',poker:'omaha'}
const shots=process.env.MOBILE_SHOTS
if(shots)mkdirSync(shots,{recursive:true})
const tap=(p,selector)=>p.locator(selector).first().tap()
async function resize(p,width,height){
 await p.setViewportSize({width,height})
 // WebKit may deliver a viewport resize one paint later than setViewportSize.
 await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&matchMedia('(width: '+w+'px) and (height: '+h+'px)').matches,[width,height])
 await p.waitForFunction(([w,h])=>{
  const desk=document.getElementById('desk')
  return !desk||getComputedStyle(desk).display===(w>h&&h<=620?'grid':'flex')
 },[width,height])
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
}
async function check(p,name,id,width,height){
 await resize(p,width,height)
 const info=await p.evaluate(()=>{
  const box=sel=>document.querySelector(sel).getBoundingClientRect()
  const board=box('#board'),actions=box('#actions'),status=box('#status'),header=box('.playhead')
  const clipped=[...document.querySelectorAll('#board button:enabled,#actions button,#board input')].filter(el=>{
   const b=el.getBoundingClientRect()
   if(!b.width||!b.height)return false
   const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
   return !el.contains(top)
  }).map(b=>b.id||b.className).slice(0,3)
  return {top:board.y,bottom:board.bottom,actions:actions.bottom,status:status.y,header:header.bottom,width:board.width,height:board.height,overflow:document.body.scrollWidth-innerWidth,clipped}
 })
 const diagnostic=JSON.stringify({name,id,viewport:[width,height],...info})
 if(shots&&ids.includes(id)&&[320,568,390,844].includes(width))await p.screenshot({path:shots+'/'+name+'-'+id+'-'+width+'.png'})
 assert.ok(info.width>=200&&info.height>=70&&info.top>=info.header-1&&info.status>=info.header-1&&info.bottom<=height+1&&info.actions<=height+1&&info.overflow<=1,diagnostic)
 assert.deepEqual(info.clipped,[],diagnostic)
}
async function move(p,id){
 const board=selector=>tap(p,'#board '+selector)
 if(id==='chess'||id==='checkers'){
  await board('.vg-cell:enabled');await board('.vg-cell.dest')
 }else if(id==='nardy'){
  if(await p.locator('[data-step]').count())await board('[data-step]')
  else{await board('.vg-cell.opt');await board('.vg-cell.dest')}
 }else if(id==='poker'){
  await board('.praise')
 }else if(id==='sea'){
  await board('[data-a=clear]')
  assert.ok(await p.locator('[data-a=ready]').isDisabled())
  await board('[data-a=auto]');await board('[data-a=ready]')
 }else if(id==='pool'){
  const current=await p.locator('[data-angle]').innerText()
  await board('[data-fine="1"]')
  assert.notEqual(await p.locator('[data-angle]').innerText(),current)
  await board('.pg-shot')
 }else if(id==='durak')await board('[data-dc]')
 else if(id==='domino')await board('[data-tile]')
 await p.waitForTimeout(120)
 await tap(p,'#log')
 await p.locator('#log1').waitFor()
 await tap(p,'#closePanel')
}
// The opening direction is random, and its longer Russian label used to
// push Ready to a new line in Chromium on Linux. Exercise both explicitly.
async function fleets(p,name){
 for(const variant of ['classic','expanded']){
  await resize(p,320,568)
  await tap(p,'#game-sea')
  await tap(p,'#mode-local')
  await p.locator('#variant').selectOption(variant)
  await tap(p,'#start')
  await tap(p,'#showHand')
  await tap(p,'[data-a=clear]')
  for(const label of ['Горизонталь','Вертикаль']){
   if(label==='Вертикаль')await tap(p,'[data-a=rotate]')
   assert.equal(await p.locator('[data-a=rotate]').innerText(),label)
   for(const [w,h] of [[320,568],[375,667],[390,844]]){
    await check(p,name,'fleet-'+variant+'-'+label,w,h)
    const fit=await p.evaluate(()=>{
     const buttons=[...document.querySelectorAll('.sg-tools button,.sg-dock button')]
     const lines=new Set([...document.querySelectorAll('.sg-tools button')].map(el=>el.offsetTop))
     return lines.size===1&&buttons.every(el=>el.scrollWidth<=el.clientWidth+1)
    })
    assert.ok(fit,[name,variant,label,w].join(' '))
   }
  }
  await tap(p,'#back')
 }
 console.log(name,'both fleets, two orientations per ship, 12 additional layouts passed')
}
async function run(name){
 const browser=await pw[name].launch()
 try{
  const p=await browser.newPage({hasTouch:true,isMobile:name!=='firefox',viewport:{width:320,height:568},reducedMotion:'reduce'})
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await tap(p,'#game-poker')
  await p.locator('#count').selectOption('9')
  await p.locator('#bot8').selectOption('6')
  await p.locator('#bot8').focus()
  await p.locator('#variant').selectOption('omaha')
  assert.equal(await p.locator('#bot8').inputValue(),'6')
  assert.ok(await p.locator('#start').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  await tap(p,'#closePanel')
  let total=0
  for(const id of ids){
   await resize(p,320,568)
   await tap(p,'#game-'+id)
   await tap(p,'#mode-local')
   if(variants[id])await p.locator('#variant').selectOption(variants[id])
   assert.equal(await p.locator('#panel').evaluate(el=>el.scrollWidth-el.clientWidth),0,id)
   assert.ok(await p.locator('#start').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),id)
   await tap(p,'#start')
   await p.waitForSelector('#board > :not(style)')
   if(await p.locator('#showHand').count())await tap(p,'#showHand')
   for(const [w,h] of sizes){await check(p,name,id,w,h);total++}
   await resize(p,...(id==='poker'||id==='pool'?[568,320]:[320,568]))
   await move(p,id)
   await tap(p,'#back')
   assert.deepEqual(errors,[])
   console.log(name,id,'touch and',sizes.length,'layouts OK')
  }
  await fleets(p,name)
  assert.deepEqual(errors,[])
  console.log(name,total,'layouts, 8 moves and 9th-seat configuration passed')
 }finally{await browser.close()}
}
for(const name of process.argv.length>2?process.argv.slice(2):['chromium','webkit','firefox']){
 try{await run(name)}catch(e){console.error(name,e);process.exitCode=1}
}
