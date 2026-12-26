// Cross-engine UI check. Run only against a disposable local build.
// PLAYWRIGHT_BROWSERS_PATH=../browsers node tests/multiplayer.js
import {chromium,firefox,webkit} from 'playwright'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const base=process.env.VSEM_LOCAL||'http://127.0.0.1:4173'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const ids=['nardy','chess','checkers','poker','durak','domino','sea','pool']
const subset=process.argv.slice(2)
const jobs=(subset.length?subset:ids).slice()
assert.ok(jobs.every(id=>ids.includes(id)))
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const click=(p,selector)=>p.locator(selector).first().click()
const browsers=await Promise.all([chromium,firefox,webkit].map(b=>b.launch({headless:true})))
const results=[]

function privacy(id,r){
  if(!r.view)return
  const v=r.view
  for(const field of ['deck','fleets','dead','repeats','rng'])assert.ok(!Object.hasOwn(v,field),'Unexpected private field '+field)
  assert.ok(!Object.hasOwn(r,'state'),'Unexpected server state')
  if(id==='sea'){
    if(r.seat<0)assert.equal(v.own,null)
    else if(v.phase==='play')assert.ok(v.own?.length>0)
  }
  if(id==='durak'||id==='domino'||id==='poker'){
    const h=id==='poker'?v.holes:v.hands
    h.forEach((cards,i)=>{
      const shown=id==='poker'&&v.scores[i]>=0
      if(i!==r.seat&&!shown)assert.equal(cards.length,0,'Wrong hand visible')
      if(i===r.seat){
        if(id==='poker'&&v.phase==='play')assert.equal(cards.length,v.variant==='omaha'?4:2)
        if(id!=='poker')assert.equal(cards.length,v.counts[i])
      }
    })
  }
}
function sharedView(id,r){
  const v={...r.view}
  if(id==='sea')delete v.own
  if(id==='domino')delete v.required
  if(id==='poker')delete v.holes
  if(id==='durak'||id==='domino')delete v.hands
  return v
}

async function act(id,p,v){
  if(id==='nardy'){
    if(v.phase==='roll')return click(p,'#board [data-step]')
    await click(p,'#board .vg-cell.opt')
    return click(p,'#board .vg-cell.dest')
  }
  if(id==='chess'||id==='checkers'){
    await click(p,'#board .vg-cell:enabled')
    return click(p,'#board .vg-cell.dest')
  }
  if(id==='poker')return click(p,'#board [data-m].primary')
  if(id==='durak'){
    if(await p.locator('#board [data-dc]').count())return click(p,'#board [data-dc]')
    return click(p,'#board [data-da]')
  }
  if(id==='domino'){
    if(await p.locator('#board [data-tile]').count())return click(p,'#board [data-tile]')
    return click(p,'#board [data-dm]')
  }
  if(id==='sea'){
    if(v.phase==='setup'){
      await click(p,'#board [data-a=auto]')
      return click(p,'#board [data-a=ready]')
    }
    return click(p,'#board .sg-cell:enabled:visible')
  }
  if(id==='pool')return click(p,'#board .pg-shot')
  throw Error('Unknown game')
}

async function scenario(id,bot){
  const errors=[],latest=new Map(),frames=new Map(),clients=[]
  let checks=0
  const current=p=>latest.get(p)
  async function until(test,reason){
    const end=Date.now()+17000
    do{
      if(errors.length)throw errors[0]
      if(test())return
      await wait(75)
    }while(Date.now()<end)
    throw Error(id+' '+reason+' timed out')
  }
  async function client(i){
    const page=await browsers[i].newPage({viewport:{width:i===1?430:1220,height:890},locale:'ru-RU',reducedMotion:'reduce'})
    clients.push(page)
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>errors.push(error))
    page.on('response',async response=>{
      if(!response.url().endsWith('/api/vsem'))return
      const data=await response.json().catch(()=>null)
      if(!data||page.isClosed())return
      try{
        assert.ok(response.ok(),'API '+response.request().postDataJSON().op+' client '+i+' '+response.status()+' '+String(data.error||''))
        if(!data.view&&!data.config)return
        privacy(id,data)
        checks++
        if(data.config){
          assert.equal(data.config.id,id);assert.equal(data.rated,false)
          if(!current(page)||data.revision>=current(page).revision)latest.set(page,data)
        }else if(data.view){
          const list=frames.get(page)||[]
          list.push(data);frames.set(page,list)
        }
      }catch(e){errors.push(e)}
    })
    return page
  }
  try{
    const a=await client(0)
    await a.goto(base)
    await click(a,'#game-'+id);await click(a,'#mode-friend')
    if(bot)await a.locator('#bot1').selectOption('2')
    await click(a,'#start')
    await a.waitForSelector('#ready')
    await until(()=>current(a)?.seat===0,'host seat')
    const url=a.url()
    assert.ok(url.startsWith(base+'/?table='))
    const actors=[a]
    if(!bot){
      const b=await client(1)
      await b.goto(url)
      await until(()=>current(b)?.seat===1,'guest seat')
      actors.push(b)
    }
    const w=await client(2)
    await w.goto(url)
    await until(()=>current(w)?.seat===-1,'spectator seat')
    assert.equal(await w.locator('#ready').count(),0)
    for(const p of actors)await click(p,'#ready')
    await until(()=>clients.every(p=>current(p)?.view),'deal')
    const match=current(a).match
    await Promise.all(clients.map(p=>p.waitForURL(url)))
    assert.ok(clients.every(p=>current(p).match===match&&p.url()===url))
    assert.equal(current(a).config.bots[1],bot?2:0)
    const variant=current(a).view.variant
    const seq=()=>Math.max(...clients.map(p=>current(p).seq))
    const sync=()=>clients.every(p=>current(p).seq===seq())
    const quorum=async()=>{
      await until(sync,'convergence')
      for(const p of clients){
        assert.equal(current(p).match,match)
        assert.deepEqual(sharedView(id,current(p)),sharedView(id,current(a)))
        await p.waitForSelector('#board > :not(style)')
        assert.ok((await p.locator('#board').boundingBox()).height>65,'Empty table')
      }
    }
    const complete=()=>{
      const high=clients.find(p=>current(p).seq===seq()),r=current(high)
      return r.log.some(m=>m.actor===0)&&r.log.some(m=>m.actor===1)&&
        (id!=='sea'||[0,1].every(i=>r.log.filter(m=>m.actor===i).length>=2))&&
        (id!=='nardy'||[0,1].every(i=>r.log.some(m=>m.actor===i&&m.label[0].includes('–'))))
    }
    for(let count=0;!complete()&&count<45;count++){
      if(errors.length)throw errors[0]
      let high=clients.find(p=>current(p).seq===seq())
      const {view:v,seq:before}=current(high)
      assert.equal(v.winner,null,id+' ended before both participants acted')
      const actor=actors[v.turn]
      if(!actor){
        await until(()=>seq()>before,'bot response')
        continue
      }
      await until(()=>current(actor).seq>=before,'player turn')
      if(current(actor).seq>before)continue
      await actor.locator('#status .gold').filter({hasText:'Ваш ход'}).waitFor()
      await act(id,actor,v)
      await until(()=>current(actor).seq>before,'accepted action')
    }
    assert.ok(complete(),id+' missing turn')
    await until(()=>!bot||current(a).view.turn===0||current(a).view.winner!==null,'bot turn complete')
    await quorum()
    assert.equal(await w.locator('#board .vg-cell:enabled,#board [data-step],#board [data-dc],#board [data-da],#board [data-tile],#board [data-dm],#board [data-m],#board .pg-shot,#board .sg-cell:enabled,#resign').count(),0)
    await click(w,'#log');await click(w,'#replay')
    await w.waitForSelector('#repBoard > :not(style)')
    await until(()=>frames.get(w)?.length>=2,'spectator replay')
    assert.ok(frames.get(w).every(r=>r.seat===-1))
    await click(w,'#closePanel')
    const reload=actors.at(-1),old=current(reload)
    latest.delete(reload)
    await reload.reload()
    await reload.locator('#status .gold').waitFor()
    await reload.waitForURL(url)
    await until(()=>current(reload)?.match===match,'restore match')
    const resumed=current(reload)
    assert.equal(resumed.seat,old.seat)
    assert.equal(resumed.me,old.me)
    assert.equal(resumed.seq,old.seq)
    assert.deepEqual(resumed.view,old.view)
    assert.equal(reload.url(),url)
    await quorum()
    if(errors.length)throw errors[0]
    const actions=[0,1].map(i=>current(a).log.filter(m=>m.actor===i).length)
    const result={id,variant,bot,actions,checks,frames:frames.get(w).length}
    results.push(result)
    console.log('PASS',id,variant,bot?'bot':'friends',actions.join('/'),checks)
  }finally{await Promise.all(clients.map(p=>p.close().catch(()=>{})))}
}
async function worker(){
  while(jobs.length){
    const id=jobs.shift()
    for(const bot of [false,true]){
      try{await scenario(id,bot)}
      catch(e){console.error('FAIL',id,bot?'bot':'friends',e.message.slice(0,350));process.exitCode=1}
    }
  }
}
try{
  await Promise.all([worker(),worker()])
  if(!process.exitCode&&!subset.length){
    assert.equal(results.length,16)
    results.sort((x,y)=>ids.indexOf(x.id)-ids.indexOf(y.id)||Number(x.bot)-Number(y.bot))
    const gameNames={nardy:'Нарды',chess:'Шахматы',checkers:'Шашки',poker:'Покер',durak:'Дурак',domino:'Домино',sea:'Морской бой',pool:'Бильярд'}
    const variantNames={long:'Длинные',classic:'Классический',russian:'Русские',holdem:'Холдем',throw:'Подкидной',eight:'Пул-8'}
    const rows=ids.map(id=>{
      const [a,b]=results.filter(r=>r.id===id)
      return '| '+gameNames[id]+' | '+(id==='chess'?'Классические':id==='domino'?'Классическое':variantNames[a.variant])+' | '+a.actions.join(' / ')+' | '+b.actions.join(' / ')+' | '+(a.checks+b.checks)+' |'
    })
    writeFileSync('docs/MULTI.md',[
      '# Проверка сетевых игр',
      '',
      'Локальная сборка. Команда для повторения при работающем сервере на порте 4173 — `node tests/multiplayer.js`.',
      '',
      'Создано 16 отдельных комнат без рейтинга. Для каждого раздела проверены два сценария. В первом Chromium и Firefox управляют местами 1 и 2. Во втором Chromium играет с серверным ботом уровня 2. В обоих сценариях WebKit входит зрителем по той же ссылке. Каждая страница открывается в отдельном чистом контексте.',
      '',
      '| Игра | Вариант | Действия мест 1 / 2 | Действия игрока / бота | Проверенные ответы |',
      '|---|---|---:|---:|---:|',
      ...rows,
      '',
      'Все 16 сценариев прошли. В нардах и морском бое у обоих участников подтверждены соответственно перемещение шашки и выстрел. Количество действий включает также броски и расстановку флота. Проверялись совпадение публичной позиции, отсутствие управления у зрителя, просмотр повтора зрителем, сохранность позиции и места после перезагрузки. В ответах проверялись отсутствие колоды и закрытых полей, скрытие чужих рук и отсутствие флота у зрителя.',
      '',
      'Это автоматизация первых ходов в настольных браузерах Playwright с отдельным узким окном Firefox. Мышь и действия участников эмулированы. Не проверялись реальные телефоны, разные физические сети, звонки или завершение партий в браузерах этим сценарием. Результаты полных партий движков приведены в matrix.json.',''
    ].join('\n'))
  }
}finally{await Promise.all(browsers.map(b=>b.close()))}
