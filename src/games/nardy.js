import Engine from '../../dev/src/engine.js'
import LegacyBot from '../../dev/src/bot.js'
import {finish,texture,disc} from './wood.js'

export const title=['Нарды','Backgammon'], variants={long:['Длинные','Long Nardy'],short:['Короткие','Backgammon']}, seats=[2,2]
export function options(_,lang){
  const en=lang==='en'
  return [{key:'target',label:en?'Match':'Матч',values:[1,3,5,7,11].map(n=>[n,n===1?(en?'Single game':'Одна партия'):(en?'First to ':'До ')+n])}]
}
export function rules(v,lang){
  return lang==='en'?
    'The higher die starts. Race all 15 checkers home and bear them off. Tap the starting point and then a marked destination. Every step is final. Use as many dice as possible, the higher die if only one can be used, doubles four times. A larger die can bear off only your furthest checker. If the opponent has borne off none, score two points. '+
    (v==='long'?'Both players travel in the same direction. Occupied opposing points block you. Lift one from the head per turn, two on your first 3–3, 4–4 or 6–6. Six consecutive points cannot trap the entire opposing force.':
      'Move in opposite directions. The opening dice are played. A single opposing checker goes to the bar when hit. Re-enter all your bar checkers before moving others. Two or more block a point. A gammon with an opposing checker still on the bar or in your home scores three. In a match, double before rolling. Accept to own the cube or pass and lose its old value. The cube is frozen for the first game at match point (Crawford). No more doubles when either side would win the match with a single win at the current value.'):
    'Первым ходит игрок, выбросивший больше. Заведите 15 шашек в дом и снимите их. Нажмите на пункт, затем на цель. Каждый шаг окончателен. Играйте максимум костей. Если доступна только одна из двух, используйте старшую. Дубль играется четырежды. Лишние очки можно использовать только для снятия самой дальней шашки. Если соперник ничего не снял, это марс и два очка. '+
    (v==='long'?'Оба идут в одном направлении. Пункты соперника закрыты. С головы берут по одной шашке, а в свой первый ход при 3–3, 4–4 и 6–6 можно две. Нельзя запереть все шашки соперника блоком из шести пунктов.':
      'Движение встречное. Играются кости стартового броска. Одиночную чужую шашку можно выбить на бар. Сначала верните с бара все свои шашки. Пункты с двумя и более чужими закрыты. Марс с чужой шашкой на баре или в вашем доме даёт три очка. В матче до броска можно удвоить ставку партии. Принявший владеет кубом, отказавшийся проигрывает по прежней цене. В первой партии при одном очке до победы куб не используется (правило Кроуфорда). Удвоений больше нет, когда при текущем кубе обычная победа любого из игроков завершит матч.')
}
const die=rng=>1+Math.floor(rng()*6)
const sign=p=>p?-1:1
const abs=(s,p,i)=>s.variant==='long'?Engine.absOf(p,i):p?23-i:i
const count=(s,p,i)=>s.pts[abs(s,p,i)]*sign(p)
const initialStats=()=>[0,1].map(()=>({rolls:0,doubles:0,hist:[0,0,0,0,0,0],total:0}))
const shortStart=()=>[2,0,0,0,0,-5,0,-3,0,0,0,5,-5,0,0,0,3,0,5,0,0,0,0,-2]
export function create({variant='long',target=1}={},rng=Math.random){
  return start({variant,target:[1,3,5,7,11].includes(Number(target))?Number(target):1,score:[0,0],game:0,v:0,stats:initialStats()},rng)
}
function start(prev,rng) {
  const {variant,target,score,stats}=prev
  const rolloff=Engine.rollOff(()=>die(rng))
  const crawford=variant==='short'&&target>1&&!prev.crawfordUsed&&score.includes(target-1)
  const s={...Engine.act(prev,{type:'newgame',rolloff}).state,variant,target,n:2,stats,bar:[0,0],cube:1,owner:-1,crawford,crawfordUsed:!!prev.crawfordUsed||crawford}
  if(variant!=='short')return s
  s.pts=shortStart()
  return roll(s,rolloff.at(-1))
}
export function fromLegacy(state){
  const s=structuredClone(state)
  if(!s||!Array.isArray(s.pts)||s.pts.length!==24||!s.pts.every(Number.isInteger)||
    ![0,1].includes(s.turn)||!['roll','move'].includes(s.phase)||!Array.isArray(s.off)||
    ![0,1].every(p=>s.pts.reduce((n,v)=>n+Math.max(v*sign(p),0),0)+s.off[p]===15)||
    !Array.isArray(s.dice)||s.dice.length>4||s.dice.some(d=>!Number.isInteger(d)||d<1||d>6))throw Error('Invalid save')
  return {...s,variant:'long',target:1,n:2,bar:[0,0],owner:-1,cube:1,stats:initialStats(),winner:null}
}
export const view=s=>s
function shortSingle(s,d){
  const p=s.turn, moves=[]
  if(s.bar[p])return count(s,p,d-1)>=-1?[{from:-1,to:d-1,die:d}]:[]
  let first=-1
  for(let i=0;i<24;i++){
    if(count(s,p,i)<=0)continue
    if(first<0)first=i
    const dest=i+d
    if(dest<24?count(s,p,dest)>=-1:first>=18&&(dest===24||first===i))
      moves.push({from:i,to:Math.min(24,dest),die:d})
  }
  return moves
}
function raw(s,m){
  if(s.variant==='long')return Engine.applyRaw(s,m)
  const p=s.turn, q=1-p, g=sign(p),pts=s.pts.slice(),bar=s.bar.slice(),off=s.off.slice(),dice=s.dice.slice()
  if(m.from===-1)bar[p]--
  else pts[abs(s,p,m.from)]-=g
  if(m.to===24)off[p]++
  else{
    const target=abs(s,p,m.to)
    if(pts[target]===-g){bar[q]++;pts[target]=0}
    pts[target]+=g
  }
  dice.splice(dice.indexOf(m.die),1)
  return {...s,pts,bar,off,dice}
}
function shortDepth(s){
  if(!s.dice.length)return 0
  let best=0
  for(const d of new Set(s.dice))for(const m of shortSingle(s,d)){
    best=Math.max(best,1+shortDepth(raw(s,m)))
    if(best===s.dice.length)return best
  }
  return best
}
function steps(s){
  if(s.variant==='long')return Engine.legalMoves(s)
  const moves=[]
  let best=0
  for(const d of new Set(s.dice))for(const m of shortSingle(s,d)){
    const length=1+shortDepth(raw(s,m))
    if(length>best){moves.length=0;best=length}
    if(length===best)moves.push(m)
  }
  if(best===1&&s.dice.length===2&&s.dice[0]!==s.dice[1]){
    const high=Math.max(...s.dice)
    if(moves.some(m=>m.die===high))return moves.filter(m=>m.die===high)
  }
  return moves
}
export function legal(s){
  if(s.winner!==null)return []
  if(s.phase==='next')return [{type:'next'}]
  if(s.phase==='offer')return [{type:'take'},{type:'pass'}]
  if(s.phase==='roll'){
    const choices=[{type:'roll'}]
    const liveCube=s.score.some(points=>points+s.cube<s.target)
    if(s.variant==='short'&&s.target>1&&liveCube&&!s.crawford&&(s.owner===-1||s.owner===s.turn))choices.push({type:'double'})
    return choices
  }
  return steps(s).map(m=>({type:'move',...m}))
}
function advance(s){
  const done=s.turnsDone.slice()
  done[s.turn]++
  return {...s,turn:1-s.turn,turnsDone:done,phase:'roll',headUsed:0,dice:[]}
}
const spread=pair=>pair[0]===pair[1]?pair.concat(pair):pair.slice()
function roll(s,pair){
  const p=s.turn,stats=s.stats.slice(),r=stats[p],hist=r.hist.slice()
  hist[pair[0]-1]++;hist[pair[1]-1]++
  stats[p]={hist,rolls:r.rolls+1,doubles:r.doubles+Number(pair[0]===pair[1]),total:r.total+(pair[0]+pair[1])*(pair[0]===pair[1]?2:1)}
  const N={...s,rolled:pair,dice:spread(pair),stats,phase:'move',headUsed:0,lastRoll:{p,dice:pair},lastMoves:[]}
  return steps(N).length?N:advance(N)
}
function award(s,p,dropped=false){
  const q=1-p,mars=!dropped&&!s.off[q]
  const backgammon=!!(mars&&s.variant==='short'&&(s.bar[q]||Array.from({length:6},(_,i)=>count(s,q,i)).some(a=>a>0)))
  const score=s.score.slice(),points=s.cube*(backgammon?3:mars?2:1)
  score[p]+=points
  const over=score[p]>=s.target
  return {...s,score,points,mars,backgammon,roundWinner:p,winner:over?p:null,turn:p,phase:over?'over':'next',dice:[]}
}
export function apply(s,a,rng=Math.random){
  const m=legal(s).find(m=>m.type===a?.type&&(m.type!=='move'||m.die===a.die&&m.from===a.from&&m.to===a.to))
  if(!m||Object.keys(a).some(k=>!Object.hasOwn(m,k)))throw Error('Illegal nardy move')
  const turn=s.turn,N={...s,v:s.v+1}
  if(m.type==='roll')return roll(N,[die(rng),die(rng)])
  if(m.type==='next')return start(N,rng)
  if(m.type==='double')return {...N,turn:1-turn,phase:'offer'}
  if(m.type==='pass')return award(N,1-turn,true)
  if(m.type==='take')return {...N,cube:s.cube*2,owner:turn,turn:1-turn,phase:'roll'}
  const after=raw(N,m)
  after.lastMoves=s.lastMoves.concat({...m,p:turn})
  if(after.off[turn]===15)return award(after,turn)
  return after.dice.length&&steps(after).length?after:advance(after)
}
export function label(a,lang,after) {
  const en=lang==='en'
  if(a.type==='move')return (a.from===-1?(en?'Bar':'Бар'):a.from+1)+'–'+(a.to===24?(en?'Off':'Снята'):a.to+1)+' ('+a.die+')'
  if(a.type==='roll'&&after?.rolled?.length)return after.rolled.join(' · ')
  return ({roll:['Бросить','Roll'],next:['Новая партия','Next game'],double:['Удвоить','Double'],take:['Принять','Take'],pass:['Отказаться','Pass']})[a.type]?.[+en]||''
}
function race(s,p){
  let v=s.bar[p]*25
  for(let i=0;i<24;i++)v+=Math.max(0,count(s,p,i))*(24-i)
  return v
}
function shortSide(s,p){
  let v=-race(s,p)-s.bar[p]*9+s.off[p]*4,prime=0
  for(let i=0;i<24;i++){
    const n=count(s,p,i)
    if(n>=2){
      prime++;v+=prime*1.75+(i>=18?2+s.bar[1-p]*2:0)-Math.max(n-3,0)*1.1
    }else{
      prime=0
      if(n!==1)continue
      let risk=0
      for(let d=1;d<=6;d++){
        if(i+d>=24?s.bar[1-p]&&i+d===24:count(s,p,i+d)<0)risk++
      }
      v-=(i+7)*Math.min(1,risk*.26)
    }
  }
  return v
}
function score(s,p){
  if(s.off[p]===15)return 1e6
  if(s.off[1-p]===15)return -1e6
  return s.variant==='long'?LegacyBot.evaluate(s,p):shortSide(s,p)-shortSide(s,1-p)
}
// All dice combinations are hypothetical, never taken from the game RNG.
const dicePairs=[]
for(let a=1;a<=6;a++)for(let b=a;b<=6;b++)dicePairs.push([a,b])
dicePairs.sort((a,b)=>Number(a[0]===a[1])-Number(b[0]===b[1]))
function future(st,p,depth,stop){
  let best=-Infinity
  if(depth>0&&st.dice.length){
    for(const m of steps(st)){
      if(stop())break
      const child=raw(st,m)
      best=Math.max(best,future(child,p,depth-1,stop))
    }
  }
  return best===-Infinity?score(st,p):best
}
export function bot(s,level,rng=Math.random,budgetMs=100){
  const started=Date.now(),p=s.turn,choices=legal(s)
  if(choices.length===1)return choices[0]
  if(s.phase==='offer')return choices[Number(level>1&&score(s,p)<-Math.max(12,race(s,p)*.26))]
  if(s.phase==='roll')return choices[Number(level>=2&&s.target-s.score[p]>s.cube&&score(s,p)>Math.max(10,race(s,p)*.24))]
  if(level===1)return choices[Math.floor(rng()*choices.length)]
  const fast=budgetMs<=1,noise=[0,0,11,s.variant==='long'?9.4:11,4.5,1.3,0][level]
  let nodes=fast?[0,0,0,0,15,55,164][level]:[0,0,0,0,500,3000,30000][level]
  const stop=()=>{if(!fast&&!(nodes%8)&&Date.now()-started>=budgetMs)nodes=0;return --nodes<0}
  const rows=choices.map(m=>{
    const st=raw(s,m)
    let value=score(st,p)
    if(level===2){
      value=-race(st,p)+st.off[p]*4+(m.from===0?4:0)
      if(st.variant==='short'){
        // Prefer making safe points to trading exposed checkers forever.
        value+=st.bar[1-p]*4
        for(let j=0;j<24;j++)if(count(st,p,j)===1)value-=3+j*.11
      }else if(m.to!==24&&count(st,p,m.to)===1)value+=2
    }
    return {m,st,v:value+rng()*noise}
  }).sort((a,b)=>b.v-a.v)
  if(level===3&&rng()<(s.variant==='long'?.11:.18))return rows[Math.floor(rng()*rows.length)].m
  if(level<=3||rows[0].v>=1e6)return rows[0].m
  if(level<6&&rng()<(level===4?.145:.055))return rows[Math.floor(rng()*rows.length)].m
  const top=rows.slice(0,fast?3:level+1)
  // Fully search all remaining checker steps for the best few candidate roots.
  for(let d=1;d<s.dice.length;d++){
    const next=top.map(row=>future(row.st,p,d,stop))
    if(nodes<0||!fast&&Date.now()-started>=budgetMs)break
    top.forEach((row,i)=>{row.v=next[i]})
    top.sort((a,b)=>b.v-a.v)
  }
  if(level<5||s.dice.length>1||top[0].v>=1e6)return top[0].m
  const samples=fast?(level===5?2:5):level===5?8:21
  let weight=0
  for(let i=0;i<samples;i++){
    const pair=dicePairs[Math.floor((i+.5)*21/samples)],w=pair[0]===pair[1]?1:2
    const values=top.map(row=>{
      const reply={...advance(row.st),rolled:pair,dice:spread(pair),phase:'move'}
      return -future(reply,1-p,fast?1:level===6?4:2,stop)
    })
    if(nodes<0||!fast&&Date.now()-started>=budgetMs)break
    top.forEach((row,j)=>{row.v=(row.v*weight+values[j]*w)/(weight+w)})
    weight+=w
  }
  top.sort((a,b)=>b.v-a.v)
  return top[0].m
}

const style=`
.vg-race{margin:auto;width:min(100%,68dvh,730px);color:var(--text,#fff5dc);font:500 .9rem/1.3 system-ui;container-type:inline-size}
.vg-line{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:0 0 .45rem;flex-wrap:wrap;font-variant-numeric:tabular-nums}
.vg-line b{color:var(--gold,#e3be75)}
.vg-nardy{display:grid;grid-template-columns:repeat(6,minmax(0,1fr)) 4.4cqi repeat(6,minmax(0,1fr));grid-template-rows:43% 14% 43%;aspect-ratio:1.22;padding:clamp(7px,1.65cqi,14px)}
.vg-bed{position:absolute;inset:clamp(7px,1.65cqi,14px);background:repeating-linear-gradient(53deg,#fff1 0 .3px,transparent .3px 3px),radial-gradient(ellipse,#24624d,#0a3227 86%);box-shadow:inset 0 0 14px #001308}
.vg-spine{grid-area:1/7/4/8;position:relative;background:linear-gradient(90deg,#321908,#825435 15%,#58331a 47%,#351709 50%,#92613d 55%,#4d260e);box-shadow:0 0 0 1px #321804,2px 1px 5px #0007}
.vg-spine:before,.vg-spine:after{content:'';position:absolute;left:0;right:0;top:13%;height:7%;background:linear-gradient(90deg,#8e6533,#f5df94 36%,#724519 49%,#ffe696 56%,#805222);box-shadow:0 1px 2px #1009}
.vg-spine:after{top:80%}
.vg-nardy button.vg-cell{background:transparent;cursor:pointer}
.vg-nardy button.vg-cell:disabled{cursor:default}
.vg-nardy .vg-cell:before{content:'';position:absolute;inset:0 2% 7%;clip-path:polygon(0 0,100% 0,50% 100%);background:linear-gradient(120deg,#fff1,transparent,#0006),var(--ivory)}
.vg-nardy .vg-cell.alt:before{background-color:var(--rosewood)}
.vg-nardy .vg-cell.btm:before{transform:rotate(180deg);inset:7% 2% 0}
.vg-nardy .vg-cell.opt{background:linear-gradient(180deg,#ccae6533,#d2983d22);box-shadow:inset 0 0 0 1px #eac174aa}
.vg-nardy .vg-cell.opt:hover,.vg-nardy .vg-cell.sel{background:#fff3ac4d;box-shadow:inset 0 0 0 2px #ffe69c;border-radius:5px}
.vg-nardy .vg-cell.dest{background:#59edac40;box-shadow:inset 0 0 0 2px #7affbc;border-radius:5px}
.vg-nardy .vg-man{width:93%;position:absolute;pointer-events:none}
.vg-nardy .vg-man b{position:absolute;inset:0;display:grid;place-items:center;color:#2c1c0e;font:800 clamp(11px,3.4cqi,21px)/1 system-ui}
.vg-nardy .vg-man.dark b{color:#fff8db}
.vg-nardy .vg-cell small{position:absolute;inset:auto 0 0;text-align:center;font:700 clamp(10px,2.8cqi,16px)/1 system-ui;color:#ffefc2d9}
.vg-nardy .vg-cell.btm small{top:0;bottom:auto}
.vg-nardy .vg-cell.dest small,.vg-nardy .vg-cell.opt small{color:#fff8ce}
.vg-nardy .vg-cell.dest small{background:#abffd2;color:#113422;border-radius:6px}
.vg-nardy .vg-cell.last small{border-bottom:2px solid #eca848}
.vg-middle{grid-area:2/1/3/14;display:flex;gap:1.35cqi;align-items:center;justify-content:center;position:relative;pointer-events:none}
.vg-die{position:relative;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);aspect-ratio:1;width:min(9cqi,52px);box-sizing:border-box;padding:1.3%;background:linear-gradient(130deg,#fff3,transparent,#0002),var(--die);border-radius:18%;box-shadow:0 3px 0 #7b6244,0 4px 5px #0019,inset 0 1px 0 #fff9}
.vg-die i{border-radius:100%;background:var(--dot);margin:9%;box-shadow:0 1px #fff6}
.vg-die.spent{opacity:.45}
.vg-stat{padding:.75rem;background:#0003;border:1px solid #e3be7550;border-radius:10px;margin-top:.6rem}
.vg-stat table{width:100%;font-variant-numeric:tabular-nums;text-align:center;border-spacing:.12rem}
.vg-stat th,.vg-stat td{padding:2px;font:inherit;color:inherit}
.vg-stat th{font-weight:700;color:var(--gold,#e3be75)}
@media(prefers-reduced-motion:no-preference){.vg-die.rolling{animation:vg-roll .39s ease-out}@keyframes vg-roll{0%{transform:translateY(-25%) scale(.72) rotate(-95deg)}75%{transform:translateY(6%) rotate(8deg)}}}
@media(orientation:landscape) and (max-height:560px){.vg-race{width:min(100%,85dvh)}.vg-race .vg-foot{gap:4px}.vg-line{font-size:13px}}
`
const faces=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]]
const pipDie=(v,spent,roll)=>'<div aria-label="'+v+'" class="vg-die'+(spent?' spent':'')+(roll?' rolling':'')+'">'+faces[v].map(i=>'<i style="grid-area:'+Math.ceil(i/3)+'/'+((i-1)%3+1)+'"></i>').join('')+'</div>'
export function render(root,s,ctx){
  const {ui,active,lang}=ctx,en=lang==='en',p=s.turn
  const moves=active?legal(s):[],steps=moves.filter(m=>m.type==='move')
  const tag=s.v+'_'+s.game
  if(ui.turnTag!==tag||!active){ui.from=null;ui.turnTag=tag}
  if(steps[0]?.from===-1)ui.from=-1
  const selected=steps.filter(m=>m.from===ui.from)
  const sides=en?['White','Black']:['Белые','Чёрные']
  const short=s.variant==='short',me=ctx.seat===1?1:0
  const toBoard=a=>me&&!short?Engine.absOf(me,a):me?23-a:a
  let html='<style>'+texture+style+'</style><div class="vg-race"><div class="vg-line">'
  const info=i=>'<span>'+(i?'⚫':'⚪')+' '+race(s,i)+' · '+(en?'Off ':'Снято ')+s.off[i]+(s.bar[i]?' · '+(en?'Bar ':'Бар ')+s.bar[i]:'')+'</span>'
  html+=info(0)+'<b>'+s.score.join(' ∶ ')+(s.target>1?' / '+s.target:'')+(short&&s.target>1?' · '+(s.crawford?(en?'Crawford':'Кроуфорд'):'×'+s.cube):'')+'</b>'+info(1)
  html+='</div><div class="vg-wood vg-nardy" style="'+finish(ctx)+'"><div class="vg-bed"></div><div class="vg-spine"></div>'
  for(let j=0;j<24;j++){
    const btm=j>=12,col=j%12,point=toBoard(btm?j:11-j),i=abs(s,p,point)
    const v=s.pts[point],count=Math.abs(v)
    const opt=steps.some(m=>m.from===i),dest=selected.some(m=>m.to===i)
    const last=s.lastMoves.some(m=>m.to<24&&abs(s,m.p,m.to)===point)
    const cl=[btm?'btm':'',(col+Number(btm))%2?'alt':'',opt?'opt':'',dest?'dest':'',ui.from===i?'sel':'',last?'last':''].join(' ')
    const txt=(en?'Point ':'Пункт ')+(i+1)+(v?', '+sides[+(v<0)]+' '+count:'')
    html+='<button type="button" class="vg-cell '+cl+'" aria-label="'+txt+'" data-point="'+i+'" style="grid-area:'+(btm?3:1)+'/'+(col+(col>=6?2:1))+'"'+(opt||dest?'':' disabled')+'>'
    for(let k=0;k<count;k++){
      const offset=Math.min(20,66/(count-1))*k
      html+=disc(Math.sign(v)).replace('<i class=','<i style="'+(btm?'bottom':'top')+':'+offset+'%" class=')
        .replace('</i>',count>3&&k===count-1?'<b>'+count+'</b></i>':'</i>')
    }
    html+='<small>'+(i+1)+'</small></button>'
  }
  const rollTag=s.stats[0].rolls+s.stats[1].rolls, anim=ui.rollTag!==rollTag
  ui.rollTag=rollTag
  const pair=s.rolled.length?spread(s.rolled):s.rolloff.at(-1),left=s.dice.slice()
  html+='<div class="vg-middle">'+pair.map(d=>{
    const idx=left.indexOf(d)
    if(idx>=0)left.splice(idx,1)
    return pipDie(d,idx<0&&s.rolled.length,anim)
  }).join('')+'</div></div><div class="vg-foot">'
  if(s.phase==='next'||s.phase==='over'){
    html+='<b>'+sides[s.roundWinner]+' +'+s.points+(s.backgammon?(en?' · Backgammon':' · Кокс'):s.mars?(en?' · Gammon':' · Марс'):'')+'</b>'
  }
  if(s.phase==='offer')html+='<strong>'+(en?'Double to ':'Удвоение до ')+s.cube*2+'</strong>'
  if(steps.length)html+='<span>'+(ui.from===-1?(en?'Enter from the bar':'Вход с бара'):selected.length?(en?'Choose destination':'Выберите цель'):(en?'Choose checker':'Выберите шашку'))+'</span>'
  moves.forEach((m,i)=>{
    if(m.type==='move'&&(m.to!==24||m.from!==ui.from))return
    const text=m.type==='move'?(en?'Bear off · ':'Снять · ')+m.die:label(m,lang)
    html+='<button data-step="'+i+'"'+(m.type==='pass'||m.type==='double'?'':' class="primary"')+'>'+text+'</button>'
  })
  html+='<button data-stats aria-expanded="'+!!ui.stats+'">'+(en?'Rolls':'Броски')+'</button></div>'
  if(ui.stats){
    html+='<div class="vg-stat"><table><thead><tr><th>'+(en?'Dice':'Кости')+'</th>'+[1,2,3,4,5,6].map(d=>'<th>'+d+'</th>').join('')+'<th>Σ</th></tr></thead><tbody>'
    s.stats.forEach((r,i)=>{html+='<tr><th>'+sides[i]+'</th>'+[...r.hist,r.total].map(v=>'<td>'+v+'</td>').join('')+'</tr>'})
    html+='</tbody></table>'+(en?'Rolls / doubles':'Броски / дубли')+' · '+s.stats.map((r,i)=>sides[i]+' '+r.rolls+'/'+r.doubles).join(' · ')+'</div>'
  }
  root.innerHTML=html+'</div>'
  for(const b of root.querySelectorAll('[data-point]:not(:disabled)'))b.onclick=()=>{
    const i=Number(b.dataset.point),m=selected.find(m=>m.to===i)
    if(m){ui.from=null;ctx.send(m);return}
    ui.from=ui.from===i?null:i;ctx.redraw()
  }
  for(const b of root.querySelectorAll('[data-step]'))b.onclick=()=>ctx.send(moves[Number(b.dataset.step)])
  root.querySelector('[data-stats]').onclick=()=>{ui.stats=!ui.stats;ctx.redraw()}
}
