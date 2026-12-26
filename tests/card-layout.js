// Local responsive layout check. Usage: node tests/card-layout.js
import * as pw from 'playwright'
import {build} from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const source=`
import * as poker from './src/games/poker.js'
import * as durak from './src/games/durak.js'
import * as domino from './src/games/domino.js'
const games={poker,durak,domino}
window.inspectGame=(id,lang,n,variant)=>{
  let seed=149, rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const g=games[id],s=g.create({variant,n},rng),root=document.getElementById('board')
  const ctx={lang,theme:{},seat:s.turn,active:true,ui:{},names:Array.from({length:n},(_,i)=>'Игрок '+(i+1)),send:a=>{
    g.apply(s,a,rng)
    window.played=true
  },redraw:()=>g.render(root,g.view(s,s.turn),ctx)}
  ctx.redraw()
  window.played=false
  window.finishGame=()=>{
    const visitor=ctx.seat
    let count=0,manual=1
    while(s.winner===null&&count++<2000){
      if(s.turn===visitor){
        window.played=false
        ctx.redraw()
        const el=root.querySelector('button.vcard,button.dmTile')||root.querySelector('.controls .primary,.controls button')
        if(!el)throw Error('No enabled action in '+id)
        el.click()
        if(!window.played)root.querySelector('.controls button')?.click()
        if(!window.played)throw Error('Button failed in '+id)
        manual++
      }else g.apply(s,g.bot(g.view(s,s.turn),3,rng,1),rng)
    }
    if(s.winner===null)throw Error('Game stalled in '+id)
    ctx.active=false;ctx.redraw()
    return manual
  }
}
`
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd()},write:false,bundle:true,platform:'browser'})
const css=fs.readFileSync('public/club.css','utf8')
const engines=process.argv.length>2?process.argv.slice(2):['chromium','firefox','webkit']
for(const name of engines){
  const browser=await pw[name].launch({headless:true})
  try{
    const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setContent('<meta name="viewport" content="width=device-width"><style>'+css+'</style><div id="desk"><div id="board"></div></div>')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    let tested=0
    for(const [width,height] of [[320,568],[390,844],[844,390],[1024,768],[1440,900]]){
      await page.setViewportSize({width,height})
      for(const [id,n,variant] of [['poker',9,'omaha'],['durak',6,'transfer'],['domino',4,'goat'],['poker',2,'holdem'],['durak',2,'throw'],['domino',2,'classic']]){
        await page.evaluate(data=>window.inspectGame(...data),[id,tested%2?'en':'ru',n,variant])
        const bounds=await page.locator('.felt').evaluate(el=>({height:el.offsetHeight,width:el.offsetWidth,scroll:el.scrollWidth}))
        assert.ok(bounds.width>150&&bounds.height>100)
        assert.ok(bounds.scroll<=bounds.width+1,JSON.stringify({name,id,width,bounds}))
        if(process.env.SCREENSHOTS&&width===390)await page.screenshot({path:process.env.SCREENSHOTS+'/'+name+'-'+id+n+'.png'})
        const button=page.locator('.felt button').first()
        if(width===390)await button.tap({timeout:2500})
        else if(width===1024)await button.press('Enter',{timeout:2500})
        else await button.click({timeout:2500})
        if(!await page.evaluate(()=>window.played))await page.locator('.felt .controls button').first().click({timeout:2000})
        assert.ok(await page.evaluate(()=>window.played))
        if(width===390)assert.ok(await page.evaluate(()=>window.finishGame())>0)
        assert.deepEqual(errors,[])
        if(process.env.VERBOSE)console.log(name,width,id,n,bounds)
        tested++
      }
    }
    console.log(name,tested,'layouts passed')
  } finally{await browser.close()}
}
