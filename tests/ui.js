import * as pw from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const ids=['nardy','chess','checkers','poker','durak','domino','sea','pool']
const base=process.env.URL||'http://127.0.0.1:4173/'
const folder=process.env.SHOTS||'../views'
const sizes=[[1440,930],[320,568],[390,844],[844,390],[430,932],[768,1024],[1024,768]]
const click=async(page,sel)=>{await page.locator(sel).first().click({timeout:4000})}
fs.mkdirSync(folder,{recursive:true})
async function check(page,id,name){
 for(let [width,height] of sizes){
  await page.setViewportSize({width,height})
  await page.waitForTimeout(40)
  const bounds=await page.evaluate(id=>{
   const el=document.querySelector(id?'#board':'.tiles')
   const rect=el.getBoundingClientRect()
   return {overflow:document.body.scrollWidth-innerWidth,w:Math.round(rect.width),h:Math.round(rect.height),bottom:Math.round(rect.bottom)}
  },id)
  if(bounds.overflow>1||bounds.w<200||bounds.h<60)throw Error(JSON.stringify([id,width,height,name,bounds]))
  if(bounds.bottom>height+5)console.log('scroll',name,id||'home',width,bounds.bottom-height)
  if(name==='chromium'&&[390,1440,320].includes(width))await page.screenshot({path:folder+'/'+(id||'home')+'-'+width+'.png',fullPage:true})
 }
}
async function run(name){
 const browser=await pw[name].launch({headless:true,...(name==='chromium'?{args:['--disable-webgl']}: {})})
 try{
  const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(name,e.message)})
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))})
  page.setDefaultTimeout(6000)
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#game-nardy')
  await check(page,null,name)
  for(const id of ids){
   console.log(name,'start',id)
   await page.setViewportSize({width:390,height:844})
   await page.locator('#game-'+id).tap()
   assert.equal(await page.locator('#bot1 option').count(),6)
   await click(page,'#start')
   await page.waitForSelector('#board > :not(style)')
   await page.waitForTimeout(250)
   await check(page,id,name)
   if(id==='checkers'){const pieces=await page.locator('.vg-grid .vg-man').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));assert.equal(pieces.length,24);assert.ok(pieces.every(w=>w>14),'tiny checkers')}
   await click(page,'#book')
   assert((await page.locator('dialog').innerText()).length>60)
   await click(page,'#closePanel')
   await click(page,'#settings');await click(page,'#set')
   await click(page,'#log');await click(page,'#replay')
   await page.waitForSelector('#repBoard > :not(style)')
   if(['chess','checkers'].includes(id)){
    const first=()=>page.locator('#repBoard [data-square]').first().getAttribute('data-square')
    const original=await first()
    await click(page,'#repBoard [data-flip]')
    assert.notEqual(await first(),original)
   }
   await click(page,'#closePanel')
   await page.reload();await page.waitForSelector('#board > :not(style)')
   await click(page,'#resign');await click(page,'#confirm')
   await click(page,'#again');await page.waitForSelector('#resign')
   await click(page,'#back')
  }
  await click(page,'#lang');await page.locator('#game-nardy').filter({hasText:'Backgammon'}).waitFor()
  await click(page,'#game-chess');assert.equal(await page.locator('#bot1 option').last().textContent(),'Invincible')
  await click(page,'#closePanel')
  for(const sel of ['#profile','#shop','#ranks','#cup']){
   await click(page,sel);await page.waitForSelector('dialog[open]');await click(page,'#closePanel')
  }
  assert.equal(errors.length,0)
  console.log(name,'PASS')
 }finally{await browser.close()}
}
for(let name of process.argv.length>2?process.argv.slice(2):['chromium','webkit','firefox'])try{await run(name)}catch(e){console.error(name,e);process.exitCode=1}
