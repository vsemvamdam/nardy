import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import {sqlite} from '../src/sqlite.js'
import {handle} from '../src/server.js'
import assert from 'node:assert/strict'

// A synthetic device is compulsory here. No real microphone or camera.
const n=Number(process.env.PEERS||2)
const db=sqlite(),errors=[]
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const url='http://127.0.0.1:4173'
let code
async function send(user,op,data={}) {
 const req=new Request(url+'/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':String(user).repeat(64)},body:JSON.stringify({code,op,...data})})
 const res=await handle(req,db,null,{ICE_SERVERS_JSON:process.env.ICE_SERVERS_JSON||'[]'})
 const value=await res.json()
 if(!res.ok)throw Error(op+'/'+value.error)
 return value
}
try{
 const created=await send(1,'create',{id:'poker',opts:{n},bots:Array(n).fill(0)})
 code=created.code
 for(let i=2;i<=n;i++)await send(i,'join')
 const pages=await Promise.all(Array.from({length:n},async(_,i)=>{
  const page=await browser.newPage({viewport:{width:580,height:400}})
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}))
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.goto(url)
  await page.exposeFunction('rpc',(op,data)=>send(i+1,op,data))
  await page.addScriptTag({content:readFileSync('src/video.js','utf8').replace('export function video','window.video=function video')})
  await page.evaluate(async()=>{
   let cursor=0
   async function request(op,data) {
    const next=await window.rpc(op,{...data,cursor})
    if(next.members){
     window.controller.update(next)
     for(const msg of next.signals)cursor=Math.max(cursor,msg.num)
    }
    return next
   }
   window.controller=window.video(document.querySelector('main'),request,'ru',msg=>console.error(msg))
   await request('poll',{})
   window.poll=setInterval(()=>request('poll',{}),380)
  })
  assert.equal(await page.locator('video').count(),0)
  return page
 }))
 await Promise.all(pages.map(p=>p.locator('[data-kind=audio]').click()))
 await Promise.all(pages.map(p=>p.waitForFunction(count=>document.querySelectorAll('.vc-peer:not(.pending)').length===count,n,{timeout:26000})))
 console.log('Audio connected, seats',n)
 const camera=pages[0].locator('[data-kind=video]')
 await camera.click()
 await Promise.all(pages.slice(1).map(p=>p.waitForFunction(()=>[...document.querySelectorAll('.vc-peer:not(.me) video')].some(v=>v.videoWidth>0),null,{timeout:10000})))
 console.log('Video decoded by',n-1,'peers')
 await camera.click()
 await pages[0].locator('[data-kind=audio]').click()
 await pages[0].waitForFunction(()=>!document.querySelector('.me video').srcObject.getTracks().length)
 await pages[0].locator('[data-kind=audio]').click()
 await pages[0].locator('.vc-end').click()
 await pages[1].waitForFunction(count=>document.querySelectorAll('video').length===count-1,n)
 await pages[0].locator('[data-kind=audio]').click()
 await pages[1].waitForFunction(count=>document.querySelectorAll('.vc-peer:not(.pending)').length===count,n)
 if(n===2){
  const proposal=(await send(1,'change',{id:'chess',opts:{n:2}})).proposal
  await send(2,'vote',{token:proposal.token,accept:true})
  await pages[0].waitForTimeout(1000)
  assert.equal(await pages[0].locator('.vc-peer:not(.pending)').count(),2)
 }
 for(const p of pages)await p.evaluate(()=>{clearInterval(window.poll);window.controller.destroy()})
 assert.deepEqual(errors,[])
 console.log('RTC · synthetic audio/video, device release, leave, rejoin, cleanup OK')
} finally {
 await browser.close()
 db.close()
}
