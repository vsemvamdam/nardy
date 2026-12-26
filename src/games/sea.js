// Fleet coordinates are row-major. Marks on boards are public. Ship arrays never are.
export const title = ['Морской бой', 'Battleship']
export const variants = {
  classic: ['Классический', 'Classic'],
  expanded: ['Расширенный', 'Expanded']
}
export const seats = [2, 2]
const specs = {
  classic: [10,[4,3,3,2,2,2,1,1,1,1]],
  expanded: [12,[5,4,4,3,3,3,2,2,2,2,1,1,1,1]]
}
const UNKNOWN = 0, MISS = 1, HIT = 2, SUNK = 3, WATER = 4
const letters = lang => lang==='en' ? 'ABCDEFGHIJKL' : 'АБВГДЕЖЗИКЛМ'
const coord = (i, size, lang) => letters(lang)[i % size]+(1+Math.floor(i/size))
export function rules(variant, lang) {
  const [w,fleet] = specs[variant]
  const ships = [...new Set(fleet)].map(l => fleet.filter(x=>x===l).length+'×'+l).join(', ')
  return lang==='en'
    ? `Each player places a fleet on a ${w}×${w} grid. Ships (count × length) are ${ships}. Place them horizontally or vertically, with a gap even at corners. Take turns firing at a square on the enemy grid. A hit grants another shot. A sunk ship is outlined in red and adjacent water is marked automatically. Sink all enemy ships to win.`
    : `Поле ${w}×${w}. Состав флота (количество × длина) — ${ships}. Корабли располагаются по горизонтали или вертикали и не касаются друг друга даже углами. Стреляйте по очереди по клеткам соперника. Попадание даёт ещё один выстрел. Потопленный корабль отмечается красным, вода вокруг него открывается автоматически. Потопите весь флот соперника для победы.`
}
export function label(action,lang) {
  if(action.type==='fire') return coord(action.at,action.size===12?12:10,lang)
  return lang==='en'?'Deploy fleet':'Расстановка флота'
}
function ring(ship,w) {
  const out = new Set()
  for(const i of ship) {
    const x=i%w, y=Math.floor(i/w)
    for(let col=Math.max(0,x-1); col<=Math.min(w-1,x+1);col++) {
      for(let row=Math.max(0,y-1);row<=Math.min(w-1,y+1);row++) out.add(row*w+col)
    }
  }
  return [...out].filter(i=>!ship.includes(i))
}
function line(start,n,vertical,w) {
  if(!Number.isInteger(start) || start<0 || start>=w*w || (vertical?Math.floor(start/w):start%w)+n>w) return null
  return Array.from({length:n},(_,i)=>start+i*(vertical?w:1))
}
function fits(ship, fleet,w) {
  if (!ship) return false
  const blocked = new Set(ship.concat(ring(ship,w)))
  return fleet.every(other=>!other || other.every(i=>!blocked.has(i)))
}
export function validFleet(fleet,variant) {
  const [w,lens] = specs[variant]
  if(!Array.isArray(fleet) || fleet.length!==lens.length) return false
  const used = new Set()
  for(let k=0;k<lens.length;k++) {
    const ship=fleet[k]
    if(!Array.isArray(ship) || ship.length!==lens[k] || !ship.every(Number.isInteger)) return false
    const cells = [...ship].sort((a,b)=>a-b)
    const expected = line(cells[0],lens[k],cells[1]-cells[0]===w,w)
    if(!expected || expected.some((c,i)=>c!==cells[i] || used.has(c))) return false
    for(const c of ship.concat(ring(ship,w))) used.add(c)
  }
  return true
}
const lines = new Map()
function paths(w,l) {
  const key=w*100+l
  if (!lines.has(key)) {
    const out=[]
    for(let i=0;i<w*w;i++) for(let j=0;j<(l===1?1:2);j++) {
      const ship=line(i,l,j,w)
      if(ship) out.push({ship,halo:ring(ship,w)})
    }
    lines.set(key,out)
  }
  return lines.get(key)
}
// Backtracking also handles deterministic or adversarial test generators.
export function deploy(variant,rng=Math.random) {
  const [w,lens]=specs[variant], blocked=new Uint8Array(w*w), fleet=[]
  function place(k) {
    if(k===lens.length) return true
    const options=paths(w,lens[k]), start=Math.floor(rng()*options.length)
    for(let t=0;t<options.length;t++) {
      const {ship,halo}=options[(start+t)%options.length]
      if(ship.some(i=>blocked[i]))continue
      for(const i of ship) blocked[i]++
      for(const i of halo) blocked[i]++
      fleet.push(ship.slice())
      if(place(k+1))return true
      fleet.pop()
      for(const i of ship) blocked[i]--
      for(const i of halo) blocked[i]--
    }
    return false
  }
  if(!place(0))throw Error('Cannot fit fleet')
  return fleet
}
export function create({variant='classic',n=2}={}) {
  if(!Object.hasOwn(variants,variant) || n!==2) throw Error('Invalid table')
  const [size,lens]=specs[variant]
  return {variant,n,size,phase:'setup',winner:null,turn:0,fleets:[null,null],
    boards:[0,1].map(()=>Array(size*size).fill(UNKNOWN)),remaining:[lens.slice(),lens.slice()],last:null,shots:0}
}
export function view(s,seat) {
  const {variant,n,size,phase,winner,turn,last,shots}=s
  return {variant,n,size,phase,winner,turn,shots,last:last&&{...last},
    boards:s.boards.map(b=>b.slice()),remaining:s.remaining.map(b=>b.slice()),
    own:(seat===0||seat===1) ? s.fleets[seat]?.map(a=>a.slice())??null : null}
}
export function legal(v) {
  if (v.winner!==null)return []
  if (v.phase==='setup')return [{type:'auto'}]
  const out=[], b=v.boards[1-v.turn]
  for(let i=0;i<b.length;i++)if(b[i]===UNKNOWN) out.push({type:'fire',at:i,size:v.size})
  return out
}
export function apply(s,a,rng=Math.random) {
  if(s.winner!==null || !a) throw Error('Invalid turn')
  const p=s.turn, q=1-p
  if(s.phase==='setup') {
    if(a.type!=='auto' && (a.type!=='place' || !validFleet(a.fleet,s.variant))) throw Error('Invalid fleet')
    s.fleets[p]=a.type==='auto'?deploy(s.variant,rng):a.fleet.map(ship=>ship.slice())
    if(p===1) s.phase='play'
    s.turn=q
    return s
  }
  const i=a.at, b=s.boards[q]
  if(a.type!=='fire' || !Number.isInteger(i) || i<0 || i>=b.length || b[i]!==UNKNOWN || (a.size!==undefined && a.size!==s.size)) throw Error('Invalid shot')
  const ship=s.fleets[q].find(x=>x.includes(i))
  b[i]=ship?HIT:MISS
  if(!ship) s.turn=q
  else if (ship.every(x=>b[x]===HIT)) {
    for (const x of ship) b[x]=SUNK
    for (const x of ring(ship,s.size)) if(!b[x]) b[x]=WATER
    s.remaining[q].splice(s.remaining[q].indexOf(ship.length),1)
    if(!s.remaining[q].length) s.winner=p
  }
  s.last={at:i,target:q,mark:b[i]}
  s.shots++
  return s
}
function targetScores(b,w,alive,level,rng,budget) {
  const hits=[], possible=[], scores=new Float64Array(b.length)
  b.forEach((x,i)=>{if(x===HIT)hits.push(i)})
  const blocked=new Uint8Array(b.length)
  if(hits.length && level>=3) {
    for(const h of hits)for(const x of ring([h],w)){
      if(Math.abs(x-h)!==w && Math.abs(x-h)!==1)blocked[x]=1
      if(level<4 && !b[x] && !blocked[x]) scores[x]+=10
    }
  }
  if(level===2 || level===3) {
    for(let i=0;i<b.length;i++)if(!b[i] && !blocked[i]){
      scores[i]+=rng()
      if(level===2) {
        if(hits.some(x=>Math.abs(x-i)===w || (Math.abs(x-i)===1 && Math.floor(x/w)===Math.floor(i/w))))scores[i]+=2
      } else {
        const aligned=hits.some(h=>(Math.abs(h-i)===1 || Math.abs(h-i)===w) && hits.includes(h+(h-i)))
        if(aligned) scores[i]+=20
        if(alive[0]>1 && (i+Math.floor(i/w))%2===0) scores[i]+=1
      }
    }
    return scores
  }
  // Count placements consistent with misses, hits, no touching and unsunk lengths.
  for(const l of new Set(alive)) {
    const choices=[], count=alive.filter(x=>x===l).length
    for(const path of paths(w,l)){
      let h=0,ok=true
      for(const i of path.ship) {
        if(b[i]===HIT)h++
        else if(b[i] || blocked[i]) {ok=false;break}
      }
      if(!ok || h===l || (hits.length && path.halo.some(i=>b[i]===HIT)))continue
      choices.push({path,h})
    }
    possible.push({choices,count})
    const weight=level>=6 ? count*w*w/Math.max(1,choices.length) : 1
    for(const {path,h} of choices) {
      for(const i of path.ship) if(!b[i]) {
        scores[i]+=weight*(h?1000*h*h:1)
        if(level>=6 && h===l-1) scores[i]+=weight*(h?200:0.35)
      }
    }
  }
  // Approximate joint posterior by sampling compatible residual fleets.
  if(level===6 && budget>2) {
    const start=Date.now(),weights=new Uint32Array(b.length)
    let samples=0
    for(let attempt=0;attempt<1200;attempt++){
      if(!(attempt%16) && Date.now()-start>=Math.min(36,budget*.65))break
      const busy=new Uint8Array(b.length), filled=[]
      let ok=true, left=hits.length
      for(const group of possible){
        const choices=group.choices
        for(let k=0;k<group.count;k++) {
          let chosen=null
          const first=Math.floor(rng()*choices.length)
          for(let r=0;r<choices.length;r++){
            const c=choices[(first+r)%choices.length]
            if(c.path.ship.some(i=>busy[i]))continue
            if(!chosen || c.h>chosen.h) chosen=c
            if(chosen.h || !left)break
          }
          if(!chosen) {ok=false;break}
          left-=chosen.h
          for(const i of chosen.path.ship)busy[i]=1
          for(const i of chosen.path.halo)busy[i]=1
          filled.push(chosen)
        }
        if(!ok)break
      }
      if(ok && !left) {
        samples++
        for(const c of filled)for(const i of c.path.ship) if(!b[i])weights[i]+=c.h?50:1
      }
    }
    if(samples)for(let i=0;i<scores.length;i++)scores[i]+=weights[i]*7/samples
  }
  return scores
}
export function bot(v,level,rng=Math.random,budgetMs=100) {
  if(v.winner!==null)return null
  if(v.phase==='setup') {
    // Keep the water revealed by a destroyed ship small by sharing buffer
    // zones and tucking the long ships against the perimeter.
    const attempts=[0,1,1,1,2,6,budgetMs<=2?24:120][level]
    let fleet, best=-Infinity
    const start=Date.now()
    for(let n=0;n<attempts;n++) {
      const candidate=deploy(v.variant,rng), w=v.size
      const sectors=new Set()
      let value=0
      if(attempts>1)for(const ship of candidate){
        if(ship.length===1)continue
        for(const x of ring(ship,w))sectors.add(x)
        for(const i of ship)if(!Math.min(i%w,w-1-i%w,Math.floor(i/w),w-1-Math.floor(i/w)))value+=1.5
      }
      value-=sectors.size
      if(value>best){best=value;fleet=candidate}
      if(budgetMs>2 && Date.now()-start>budgetMs*.65)break
    }
    return {type:'place',fleet}
  }
  const q=1-v.turn,b=v.boards[q], opts=legal(v)
  if(level===1 || (level<5 && rng() < [0,0,.71,.44,.16][level]))return opts[Math.floor(rng()*opts.length)]
  const scores=targetScores(b,v.size,v.remaining[q],level,rng,budgetMs)
  let best=-1,action=null
  for(const a of opts) {
    if(!('at' in a))continue
    const i=a.at
    let score=scores[i]+rng()*.00001
    if(level>=6 && v.remaining[q][0]>1 && (i+Math.floor(i/v.size))%2===0)score+=.3
    if(level===6){
      const w=v.size, x=i%w,y=Math.floor(i/w)
      // Deployment leaves more viable slots at the edges, especially for singles.
      if(x===0 || x===w-1)score*=1.62
      if(y===0 || y===w-1)score*=1.62
    }
    if(score>best) {best=score;action=a}
  }
  return action
}
const seaCSS=`
.seaGame{margin:auto;max-width:950px;--sea-gold:var(--gold,#e6ca8c);color:var(--text,#fff3da);text-align:center;font:500 .94rem/1.3 system-ui,sans-serif}
.seaGame .sg-wrap{display:flex;align-items:flex-start;justify-content:center;gap:1rem}
.seaGame .sg-map{flex:1 1 0;max-width:min(100%,53dvh)}
.seaGame .sg-grid{display:grid;aspect-ratio:1;grid-template-columns:repeat(var(--w),minmax(0,1fr));grid-template-rows:repeat(var(--w),minmax(0,1fr));background:radial-gradient(at 32% 23%,#165764,#0a3442 70%);border:1px solid #ac8853;border-radius:.6rem;padding:.3rem;isolation:isolate;box-shadow:inset 0 3px 12px #0007,0 8px 18px #0002;container-type:inline-size}
.seaGame .sg-grid span{display:grid;place-items:center;font-size:clamp(.65rem,3.3cqw,.875rem);color:#c6dddc}
.seaGame button.sg-cell{margin:0;padding:0;display:grid;place-items:center;color:white;position:relative;background:transparent;border-radius:1px;border:1px solid #8db9b82c;width:100%;height:100%;min-width:0;min-height:0;box-shadow:none;opacity:1;transform:none;touch-action:manipulation;font:600 clamp(.66rem,5cqw,1.6rem)/1 system-ui}
.seaGame button.sg-cell:enabled:hover,.seaGame button.sg-cell:focus-visible{background:#c6e8da36;outline:1px solid var(--sea-gold);z-index:1}
.seaGame .sg-cell.ship:before,.seaGame .sg-cell.m3:before{content:'';position:absolute;inset:3%;border-radius:28%;box-shadow:inset 0 1px 2px #fff6,0 1px 2px #0017;background:linear-gradient(120deg,#cce1df,#8396a2 62%,#647580);z-index:-1}
.seaGame .sg-cell.m3:before{background:linear-gradient(135deg,#b84d41,#763636)}
.seaGame .sg-cell.ship.sel:before{background:linear-gradient(135deg,#fff4b1,#e0ae54)}
.seaGame .sg-cell.m1{color:#b5e3e7}.seaGame .sg-cell.m2{color:#ffb072;text-shadow:0 1px 5px #9e1a0d;background:#ad331b66}
.seaGame .sg-cell.m2:before{display:none}.seaGame .sg-cell.m4{background:#081c2455;color:#86b6bf}
.seaGame button.sg-cell.latest{outline:2px solid var(--sea-gold);outline-offset:-2px}
.seaGame .sg-top,.seaGame .sg-tools,.seaGame .sg-dock,.seaGame .sg-switch{display:flex;align-items:center;justify-content:center;gap:.5rem;flex-wrap:wrap;margin:.48rem 0}
.seaGame .sg-top{justify-content:space-between;font-size:.89rem}
.seaGame .sg-top strong{color:var(--sea-gold)}.seaGame .sg-dock{max-width:310px}
.seaGame .sg-tools button,.seaGame .sg-switch button,.seaGame .sg-dock button{min-height:38px;font-size:.88rem;padding:.46rem .7rem}
.seaGame .sg-dock button{font:700 1rem/1 monospace;color:#bbd2d5;padding:.3rem .46rem;min-width:34px;min-height:34px;letter-spacing:1px}
.seaGame .sg-dock button.picked,.seaGame .sg-switch button.picked{outline:1px solid var(--sea-gold);color:var(--sea-gold)}
.seaGame .sg-help{font-size:.88rem;color:var(--sea-gold);min-height:1.3em;margin:.36rem auto}.seaGame .sg-side{max-width:310px;align-self:center}
.seaGame .sg-switch{display:none}
@media(max-width:680px) and (orientation:portrait){
.seaGame .sg-wrap{flex-direction:column;align-items:center;gap:0}
.seaGame .sg-map{width:min(100%,48dvh);flex:auto}.seaGame .sg-map.hide{display:none}
.seaGame .sg-dock{margin:.25rem auto;gap:.3rem;max-width:none}
.seaGame .sg-switch{display:flex}.seaGame .sg-top{margin:.32rem 0}.seaGame .sg-side{max-width:none}
.seaGame .sg-tools{gap:.34rem;margin:.33rem auto}.seaGame .sg-tools button{padding:.36rem .48rem}
}
@media(max-height:490px) and (orientation:landscape){.seaGame .sg-map{max-width:65dvh}.seaGame .sg-wrap{gap:.75rem}.seaGame .sg-top{font-size:.75rem;margin:.1rem}.seaGame .sg-side{max-width:44vw}}
`
export function render(root,v,ctx) {
  const en=ctx.lang==='en', t=(ru,eng)=>en?eng:ru
  const ui=ctx.ui,w=v.size, lens=specs[v.variant][1], setup=v.phase==='setup' && v.winner===null
  const player=ctx.seat===0||ctx.seat===1, mine=player?ctx.seat:0, enemy=1-mine
  const editing=setup && ctx.active && player
  if(editing && (!ui.fleet || ui.fleetVariant!==v.variant || ui.owner!==mine)){const fleet=deploy(v.variant); Object.assign(ui,{fleet,fleetVariant:v.variant,owner:mine,selected:0,vertical:fleet[0][1]-fleet[0][0]===w})}
  if(!setup)delete ui.fleet
  const names=player?[t('Мой флот','My fleet'),t('Соперник','Opponent')]:[t('Игрок 1','Player 1'),t('Игрок 2','Player 2')]
  const side=ui.side==='mine'?mine:enemy
  const result=['',t('Мимо','Miss'),t('Ранен','Hit'),t('Потоплен','Sunk'),t('Вода','Water')]
  function grid(p) {
    const ships=p===mine && player?(editing?ui.fleet:v.own):null
    const hidden=!setup && side!==p, interact=editing || (!setup && ctx.active && player && p===enemy && v.turn===mine && v.winner===null)
    let html='<span></span>'+[...letters(ctx.lang).slice(0,w)].map(c=>'<span>'+c+'</span>').join('')
    for(let i=0;i<w*w;i++){
      if(i%w===0)html+='<span>'+(i/w+1)+'</span>'
      const mark=v.boards[p][i], ship=ships?.findIndex(a=>a?.includes(i))??-1
      const last=v.last?.target===p && v.last.at===i
      const note=coord(i,w,ctx.lang)+' '+(result[mark] || (ship>=0?t('Корабль','Ship'):''))
      html+='<button class="sg-cell m'+mark+(ship>=0?' ship':'')+(editing && ship===ui.selected?' sel':'')+(last?' latest':'')+'" aria-label="'+note+'" data-i="'+i+'" '+(!interact||mark?'disabled':'')+'>'+['','•','✕','×','·'][mark]+'</button>'
    }
    return '<section class="sg-map '+(hidden?'hide':'')+'"><div class="sg-top"><strong>'+names[Number(p!==mine)]+'</strong><span>'+(editing?t('Расстановка','Placement'):t('Корабли','Ships')+' '+v.remaining[p].length+'/'+lens.length)+'</span></div><div class="sg-grid" style="--w:'+(w+1)+'">'+html+'</div></section>'
  }
  const waiting=t('Соперник расставляет корабли','Waiting for deployment')
  const instruction=t('Выберите корабль и клетку носа','Select a ship and its bow square')
  const setupUI=editing?`<div class="sg-side"><div class="sg-dock">${lens.map((l,k)=>'<button class="'+(k===ui.selected?'picked':'')+'" data-k="'+k+'" aria-label="'+(k+1)+' · '+l+'">'+(ui.fleet[k]?'▪':'▫').repeat(l)+'</button>').join('')}</div>
  <div class="sg-help" aria-live="polite">${instruction}</div>
  <div class="sg-tools"><button data-a="clear">${t('Вручную','Manual')}</button><button data-a="rotate">${ui.vertical?t('Вертикаль','Vertical'):t('Горизонталь','Horizontal')}</button><button data-a="auto">${t('Авто','Random')}</button>
  <button class="primary" data-a="ready" ${validFleet(ui.fleet,v.variant)?'':'disabled'}>${t('Готово','Ready')}</button></div></div>`:''
  const note=v.last?(v.last.target===mine?names[0]:names[1])+' · '+coord(v.last.at,w,ctx.lang)+' · '+result[v.last.mark]:t('Выберите цель','Choose your target')
  root.innerHTML=`<style>${seaCSS}</style><div class="seaGame">
    ${setup?'':'<div class="sg-switch">'+[enemy,mine].map(p=>'<button class="'+(p===side?'picked':'')+'" data-side="'+p+'">'+names[Number(p!==mine)]+'</button>').join('')+'</div>'}
    <div class="sg-wrap">${setup?grid(mine)+setupUI:grid(enemy)+grid(mine)}</div>
    ${editing?'':'<div class="sg-help" aria-live="polite">'+(setup?waiting:note)+'</div>'}</div>`
  const tell=msg=>{root.querySelector('.sg-help').textContent=msg}
  const refresh=()=>render(root,v,ctx)
  root.querySelectorAll('.seaGame button').forEach(btn=>{
    const data=btn.dataset
    btn.onclick=()=>{
      if(data.side!==undefined){ui.side=+data.side===mine?'mine':'enemy';refresh();return}
      if(!ctx.active || !player)return
      if(editing) {
        if(data.k!==undefined){
          ui.selected=+data.k
          const ship=ui.fleet[ui.selected]
          ui.vertical=!!ship && ship[1]-ship[0]===w
        } else if(data.a==='auto'){ui.fleet=deploy(v.variant);ui.selected=0;ui.vertical=ui.fleet[0][1]-ui.fleet[0][0]===w}
        else if(data.a==='clear'){ui.fleet=lens.map(()=>null);ui.selected=0;ui.vertical=false}
        else if(data.a==='ready') {ctx.send({type:'place',fleet:ui.fleet.map(ship=>ship.slice())});return}
        else {
          const k=ui.selected, old=ui.fleet[k], rotating=data.a==='rotate'
          if(rotating)ui.vertical=!ui.vertical
          if(!rotating || old) {
            const cells=line(rotating?old[0]:+data.i,lens[k],ui.vertical,w)
            if(!fits(cells,ui.fleet.filter((_,j)=>j!==k),w)) {
              if(rotating){refresh();tell(t('Выберите место для поворота','Choose another square to rotate'))}
              else tell(t('Нужен зазор. Выберите другую клетку','Leave a gap. Choose another square'))
              return
            }
            ui.fleet[k]=cells
            const next=ui.fleet.indexOf(null)
            if(next!==-1)ui.selected=next
          }
        }
        refresh()
      } else if(data.i!==undefined && ctx.seat===v.turn)ctx.send({type:'fire',at:+data.i,size:w})
    }
    btn.onkeydown=e=>{
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-w,ArrowDown:w}[e.key]
      if(!delta||data.i===undefined)return
      e.preventDefault()
      for(let i=+data.i+delta;i>=0&&i<w*w;i+=delta) {
        const target=btn.parentElement.querySelector('[data-i="'+i+'"]')
        if(!target.disabled){target.focus();break}
      }
    }
  })
}
