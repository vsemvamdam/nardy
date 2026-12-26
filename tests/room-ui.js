import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const root=process.env.VSEM_LOCAL||'http://127.0.0.1:4173/'
assert.match(root,/^http:\/\/127.0.0.1:\d+\/?$/)
const browser=await chromium.launch()
const errors=[]
const page=async()=>{
 const p=await browser.newPage({hasTouch:true,viewport:{width:375,height:667},reducedMotion:'reduce'})
 p.setDefaultTimeout(16000)
 p.on('pageerror',e=>errors.push(e.message))
 return p
}
const tap=(p,id)=>p.locator('#'+id).tap()
try{
 const [a,b,c]=await Promise.all([page(),page(),page()])
 await a.goto(root)
 await tap(a,'cup')
 await a.locator('#otherWeek').waitFor()
 await tap(a,'otherWeek')
 await a.getByText('Текущая неделя').waitFor()
 await tap(a,'closePanel')
 await tap(a,'game-poker');await tap(a,'mode-friend')
 await a.fill('#pass','local-test');await a.check('#persistent')
 await a.selectOption('#count','4')
 await a.selectOption('#bot3','6')
 await tap(a,'fill')
 assert.equal(await a.inputValue('#bot3'),'6')
 await a.selectOption('#variant','omaha')
 assert.equal(await a.inputValue('#pass'),'local-test')
 assert(await a.isChecked('#persistent'))
 await a.selectOption('#bot2','0')
 await tap(a,'start');await a.waitForSelector('#ready')
 for(const p of [b,c]){
  await p.goto(a.url())
  await p.waitForSelector('#password')
  await p.fill('#password','local-test');await tap(p,'enter');await p.waitForSelector('#ready')
 }
 await a.waitForFunction(()=>[...document.querySelectorAll('.lounge .player .grow')].filter(x=>x.innerText==='Свободно').length===0)
 await tap(a,'switch');await tap(a,'pick-chess');await tap(a,'start')
 await tap(b,'accept');await tap(c,'accept')
 await c.getByText('Вы наблюдаете за столом').waitFor()
 assert.equal(await c.locator('#seat').count(),0)
 await tap(a,'ready');await tap(b,'ready')
 await c.waitForSelector('[data-square=e2].occupied')
 await tap(b,'resign');await tap(b,'confirm')
 await tap(a,'again')
 await a.getByText('Ждём согласия на реванш').waitFor()
 assert.equal(await a.locator('#again').count(),0)
 await tap(b,'again')
 await a.waitForSelector('[data-square=e2].occupied:enabled')
 await tap(a,'resign');await tap(a,'confirm')
 await b.waitForSelector('#again')
 await tap(b,'seat');await tap(c,'seat')
 await c.waitForSelector('#ready')
 assert.equal(a.url(),c.url())
 assert.deepEqual(errors,[])
 console.log('PASS · previous cup, bot level preservation, password, spectator consent, two rematch votes and released seat')
}finally{await browser.close()}
