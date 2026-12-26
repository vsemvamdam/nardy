// Public smoke tests use unranked rooms, no media, no real names.
import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const main='https://nardy-video-chef.ichefi.chatgpt.site/',pages='https://vsemvamdam.github.io/nardy/'
const root=process.env.ENTRY==='pages'?pages:main
const dir=process.env.SHOTS||'../published'
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({headless:true})
const errors=[]
const page=async (width=390,height=844)=>{
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce',locale:'ru-RU'})
 p.setDefaultTimeout(16000)
 p.on('pageerror',err=>{console.error(err.message.slice(0,100));errors.push(err.message)})
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(main))console.error('HTTP',r.status(),new URL(r.url()).pathname)})
 return p
}
try{
 const a=await page(1440,930),b=await page()
 const open=await a.goto(root,{waitUntil:'domcontentloaded',timeout:28000})
 console.log('HTTP',open.status(),new URL(a.url()).hostname)
 await a.waitForSelector('#game-nardy')
 assert(a.url().startsWith(main))
 assert.equal(await a.locator('.tile').count(),8)
 assert.equal((await a.request.get(main+'api/vsem').then(r=>r.json())).version,'1.0.1')
 assert((await a.title()).includes('VSEM Games'))
 await a.screenshot({path:dir+'/home.png',fullPage:true})
 await a.setViewportSize({width:390,height:844})
 await a.screenshot({path:dir+'/phone.png',fullPage:true})
 for(const id of ['nardy','chess','checkers','poker','durak','domino','sea','pool']){
  await a.locator('#game-'+id).tap()
  assert.equal(await a.locator('#bot1 option').count(),6)
  await a.locator('#start').tap()
  await a.waitForSelector('#board > :not(style)')
  await a.waitForTimeout(id==='sea'||id==='pool'?250:1100)
  const dims=await a.locator('#board').boundingBox()
  assert(dims.width>270&&dims.height>110)
  if(id==='checkers')assert((await a.locator('.vg-man').first().boundingBox()).width>18)
  await a.screenshot({path:dir+'/'+id+'.png',fullPage:true})
  await a.reload({waitUntil:'domcontentloaded'})
  await a.waitForSelector('#board > :not(style)')
  await a.locator('#back').tap()
  console.log(id,'bot, board and reload OK')
 }
 await a.locator('#game-chess').tap()
 await a.locator('#mode-friend').tap()
 await a.locator('#start').tap()
 await a.locator('#share').tap()
 const link=await a.locator('#url').inputValue()
 assert(link.startsWith(main+'?table='))
 await a.locator('#closePanel').tap()
 await b.goto(link)
 await Promise.all([a,b].map(p=>p.locator('#ready').tap()))
 for(const p of [a,b])await p.waitForSelector('[data-square=e2]')
 await a.locator('[data-square=e2]').tap()
 await a.locator('[data-square=e4]').tap()
 await b.waitForSelector('[data-square=e4].occupied')
 await b.reload()
 await b.waitForSelector('[data-square=e4].occupied')
 await b.locator('[data-square=e7]').tap()
 await b.locator('[data-square=e5]').tap()
 await a.waitForSelector('[data-square=e5].occupied')
 assert.equal(a.url(),b.url())
 await a.screenshot({path:dir+'/room.png',fullPage:true})
 await a.locator('#resign').tap();await a.locator('#confirm').tap()
 await b.waitForSelector('#again')
 console.log('private invite, two clients, moves, reload and result OK')
 const old=await a.goto(main+'?legacy=1')
 assert.equal(old.status(),200)
 await a.waitForSelector('.lobby-panel')
 console.log('legacy OK')
 assert.equal(errors.length,0)
 console.log('PASS',root)
}finally{await browser.close()}
