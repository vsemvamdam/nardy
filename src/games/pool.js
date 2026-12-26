// Equal masses. The simulation has its own fixed clock. The renderer only samples it.
export const title=['Бильярд','Billiards']
export const variants={eight:['Американский пул-8','Eight-ball'],pyramid:['Свободная пирамида','Free pyramid']}
export const seats=[2,2]
export function rules(variant,lang) {
  if(variant==='eight')return lang==='en'
    ? 'Club eight-ball, no called pockets. Break by pocketing a ball or sending four object balls to cushions. The eight is respotted on the break. The first clean pot after the break assigns solids or stripes. Hit your group first, then pot a ball or touch a cushion. Pot your own ball to continue. A foul or scratch gives ball in hand anywhere. Pot the eight on a clean separate shot after clearing your group. An early or foul eight loses. Draw after 80 scoreless shots.'
    : 'Клубный пул-8 без заказа луз. На разбое нужен забитый шар или касание бортов четырьмя прицельными шарами. Восьмёрку после разбоя возвращаем. Первое чистое попадание в лузу после разбоя задаёт группы. Сначала коснитесь своего шара, затем нужен борт или луза. Свой забитый шар продлевает ход. При фоле или падении битка соперник играет с руки в любом месте. Восьмёрку забейте отдельным чистым ударом после всей своей группы. Преждевременная восьмёрка или фол на ней — поражение. После 80 безрезультатных ударов ничья.'
  return lang==='en'
    ? 'Club free pyramid. Break with the coloured ball. Pot a ball or send four object balls to cushions on the break. Then any ball can be your cue ball. A cue ball counts when potted after contact. Each legal pot scores one and extends your turn. Without a pot, after contact one ball must reach two rails or reach a rail and cross the middle line. On a foul potted balls are respotted and the opponent removes a ball for one point. First to eight wins. Draw after 80 scoreless shots.'
    : 'Клубная свободная пирамида. Разбой цветным шаром. На разбое нужна луза или касание бортов четырьмя прицельными шарами. Затем битком может быть любой шар. Свояк засчитывается после соударения. Каждая луза даёт очко и продолжение хода. Без лузы после контакта один шар должен коснуться двух бортов либо борта и пересечь среднюю линию. При фоле забитые возвращаются, соперник снимает любой шар за очко. До восьми очков. После 80 безрезультатных ударов ничья.'
}
export function label(a,lang) {
  if(a.type==='penalty')return (lang==='en'?'Penalty ':'Штрафной ')+'№'+a.id
  return '№'+a.cue+' · '+(Math.round(a.angle*1800/Math.PI)/10)+'° · '+Math.round(a.power)+'%'
}
const R=14, D=R*2, W=1000, H=500, TAU=Math.PI*2
const pockets=[[0,0],[W/2,0],[W,0],[0,H],[W/2,H],[W,H]]
const group=id=>id===8||!id?0:id<8?1:2
const round=x=>Math.round(x*1e6)/1e6
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x)
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
function initial() {
  const balls=[{id:0,x:240,y:250}]
  const rack=[1,9,2,10,8,3,4,11,5,12,6,13,14,7,15]
  for(let row=0,k=0;row<5;row++)for(let i=0;i<=row;i++,k++){
    balls.push({id:rack[k],x:750+row*(D+.03)*Math.sqrt(.75),y:H/2+(i-row/2)*(D+.03)})
  }
  return balls
}
export function create({variant='eight',n=2}={}) {
  if(n!==2 || !Object.hasOwn(variants,variant))throw Error('Invalid table')
  return {variant,n,turn:0,winner:null,phase:'shoot',balls:initial(),score:[0,0],groups:[0,0],
    shots:0,dry:0,hand:false,last:null}
}
export function view(s) {
  const {balls,score,groups,last}=s
  return {...s,score:score.slice(),groups:groups.slice(),balls:balls.map(b=>({...b})),
    last:last && {...last,from:last.from.map(b=>({...b})),a:{...last.a},pots:last.pots.slice()}}
}
function validSpot(x,y,balls,ignore=-1) {
  return Number.isFinite(x) && Number.isFinite(y) && x>=R && x<=W-R && y>=R && y<=H-R &&
    pockets.every(([a,b])=>(x-a)**2+(y-b)**2>33**2) &&
    balls.every(b=>b.id===ignore || (x-b.x)**2+(y-b.y)**2>D*D)
}
function spot(balls,id) {
  const x=id===0?240:750
  for(let offset=0;offset<700;offset+=D+1)for(const side of [1,-1]) {
    const px=x+offset*side
    if(validSpot(px,H/2,balls)){balls.push({id,x:px,y:H/2});return}
  }
  for(let y=D;y<H;y+=D+1)for(let x=D;x<W;x+=D+1)if(validSpot(x,y,balls)){balls.push({id,x,y});return}
  throw Error('No space')
}
const tickRate=180, drag=500, maxSpeed=1990, minSpeed=120
const speed=power=>minSpeed+(maxSpeed-minSpeed)*power/100
const packed=balls=>balls.filter(b=>b.inPlay).map(({id,x,y})=>({id,x:round(x),y:round(y)}))
// On the final tick a collision can push a stationary ball into another
// stationary ball or a rail. Resolve tiny overlaps without adding energy.
function settlePositions(balls){
  for(let pass=0;pass<96;pass++){
    let changed=false
    for(let i=0;i<balls.length;i++){
      const b=balls[i]
      const x=clamp(b.x,R,W-R),y=clamp(b.y,R,H-R)
      if(b.x!==x||b.y!==y){b.x=x;b.y=y;changed=true}
      for(let j=0;j<i;j++){
        const c=balls[j],dx=b.x-c.x,dy=b.y-c.y
        if(dx*dx+dy*dy>=D*D)continue
        const d=Math.hypot(dx,dy),step=(D+.0001-d)/2
        const sx=d?step*dx/d:step,sy=d?step*dy/d:0
        b.x+=sx;b.y+=sy;c.x-=sx;c.y-=sy
        changed=true
      }
    }
    if(!changed)break
  }
  for(const b of balls){b.x=clamp(b.x,R,W-R);b.y=clamp(b.y,R,H-R)}
}
export function simulate(from,a,variant,record=false) {
  const balls=from.map(({id,x,y})=>({id,x,y,vx:0,vy:0,inPlay:true,rails:0,cross:false}))
  const cue=balls.find(b=>b.id===a.cue)
  if(a.x!==undefined){cue.x=a.x;cue.y=a.y}
  cue.vx=speed(a.power)*Math.cos(a.angle)
  cue.vy=speed(a.power)*Math.sin(a.angle)
  const pots=[],frames=record?[packed(balls)]:[], rails=new Set()
  let first=null,adequate=false,ticks=0
  const radius=variant==='eight'?31:24
  // Max displacement < 12 table units, less than the radius.
  for(;ticks<tickRate*8;ticks++){
    let moving=false
    for(const b of balls){
      if(!b.inPlay || (!b.vx && !b.vy))continue
      moving=true
      const prev=b.x
      b.x+=b.vx/tickRate
      b.y+=b.vy/tickRate
      if(first!==null && ((prev<W/2)!==(b.x<W/2)))b.cross=true
      if(b.y<radius || b.y>H-radius){
        const dx=b.x-Math.round(b.x/(W/2))*(W/2),dy=Math.min(b.y,H-b.y)
        if(dx*dx+dy*dy<=radius*radius){
          b.inPlay=false
          pots.push(b.id)
          continue
        }
      }
      let touches=0
      if((b.x<R && b.vx<0)||(b.x>W-R && b.vx>0)){b.x=clamp(b.x,R,W-R);b.vx*=-.84;touches++}
      if((b.y<R && b.vy<0)||(b.y>H-R && b.vy>0)){b.y=clamp(b.y,R,H-R);b.vy*=-.84;touches++}
      if(first!==null) {
        if(touches){rails.add(b.id);b.rails+=touches}
        if(b.rails>=2 || (b.rails && b.cross))adequate=true
      }
      const mag=Math.sqrt(b.vx*b.vx+b.vy*b.vy)
      const fraction=Math.max(0,1-drag/tickRate/mag)
      b.vx*=fraction
      b.vy*=fraction
    }
    if(!moving)break
    for(let i=0;i<balls.length;i++) {
      const b=balls[i]
      if(!b.inPlay)continue
      for(let j=i+1;j<balls.length;j++){
        const c=balls[j]
        if(!c.inPlay || (!b.vx&&!b.vy&&!c.vx&&!c.vy))continue
        const dx=c.x-b.x
        if(dx>D || dx< -D)continue
        const dy=c.y-b.y,d2=dx*dx+dy*dy
        if(d2>=D*D)continue
        const d=Math.sqrt(d2)||1, nx=dx/d,ny=dy/d
        const shift=(D-d+.0001)/2
        b.x-=shift*nx;b.y-=shift*ny;c.x+=shift*nx;c.y+=shift*ny
        const dv=(b.vx-c.vx)*nx+(b.vy-c.vy)*ny
        if(dv<=0)continue
        if(first===null && (b===cue||c===cue))first=(b===cue?c:b).id
        const impulse=dv*.98
        b.vx-=impulse*nx;b.vy-=impulse*ny;c.vx+=impulse*nx;c.vy+=impulse*ny
      }
    }
    if(record && ticks%3===2)frames.push(packed(balls))
  }
  settlePositions(balls.filter(b=>b.inPlay))
  const state=packed(balls)
  if(record)frames.push(state)
  return {balls:state,first,pots,rail:rails.size>0,breakRails:rails.size-Number(rails.has(cue.id)),adequate,frames,ticks}
}
function target(s,id=s.turn) {
  const g=s.groups[id]
  if(!g)return s.balls.some(b=>group(b.id))?0:8
  return s.balls.some(b=>group(b.id)===g)?g:8
}
const goodTarget=(id,g)=>g===8?id===8:g===0?id!==0&&id!==8:group(id)===g
function finish(s,a,sim) {
  const {first,pots,balls}=sim,p=s.turn,q=1-p,opening=s.shots===0
  let foul=first===null?'miss':null
  let keep=false
  if(!foul && !pots.length && opening && sim.breakRails<4)foul='break'
  if(!foul && !pots.length && !opening && !(s.variant==='eight'?sim.rail:sim.adequate))foul='rail'
  const last={a:{type:'shoot',cue:a.cue,angle:a.angle,power:a.power},pots,from:s.balls,player:p}
  if(a.x!==undefined)Object.assign(last.a,{x:a.x,y:a.y})
  if(s.variant==='eight'){
    const goal=target(s)
    if(!opening && !foul && !goodTarget(first,goal))foul='wrong'
    if(pots.includes(0)){foul='scratch';spot(balls,0)}
    if(pots.includes(8)){
      if(opening)spot(balls,8)
      else s.winner=!foul&&goal===8?p:q
    }
    if(!foul){
      if(!opening && !goal && pots.some(group)){
        s.groups[p]=group(pots.find(group))
        s.groups[q]=3-s.groups[p]
      }
      keep=pots.some(id=>opening || group(id)===s.groups[p])
    }
    s.hand=!!foul
    if(s.groups[p])s.score=s.groups.map(g=>7-balls.filter(b=>group(b.id)===g).length)
  } else if(foul) {
    for(const id of pots)spot(balls,id)
    s.phase='penalty'
  } else {
    s.score[p]+=pots.length
    keep=pots.length>0
    if(s.score[p]>=8)s.winner=p
  }
  s.last={...last,foul}
  s.dry=balls.length<s.balls.length?0:s.dry+1
  if(s.dry>=80 && s.winner===null)s.winner=-1
  if(!keep && s.winner===null)s.turn=q
  s.balls=balls
  s.shots++
  return s
}
export function apply(s,a) {
  if(s.winner!==null || !a)throw Error('Invalid turn')
  if(s.phase==='penalty') {
    if(a.type!=='penalty' || !s.balls.some(b=>b.id===a.id))throw Error('Choose penalty ball')
    s.balls=s.balls.filter(b=>b.id!==a.id)
    if(++s.score[s.turn]>=8)s.winner=s.turn
    s.dry=0
    s.phase='shoot'
    return s
  }
  if(a.type!=='shoot' || !Number.isFinite(a.power) || a.power<1 || a.power>100 ||
     !Number.isFinite(a.angle) || Math.abs(a.angle)>TAU || !s.balls.some(b=>b.id===a.cue) ||
     ((s.variant==='eight'||!s.shots) && a.cue!==0) ||
     ((a.x!==undefined || a.y!==undefined) && (!s.hand || !validSpot(a.x,a.y,s.balls,0)))) throw Error('Invalid shot')
  return finish(s,a,simulate(s.balls,a,s.variant))
}
export function legal(s) {
  if(s.winner!==null)return []
  if(s.phase==='penalty')return s.balls.map(b=>({type:'penalty',id:b.id}))
  if(!s.shots)return [{type:'shoot',cue:0,angle:0,power:100}]
  const pyramid=s.variant==='pyramid', goal=target(s)
  return s.balls.filter(b=>pyramid||!b.id).map(c=>{
    const b=s.balls.find(b=>b!==c && (pyramid||goodTarget(b.id,goal)))||s.balls.find(b=>b!==c)
    return {type:'shoot',cue:c.id,angle:angle(c,b),power:70}
  })
}
function clearPath(from,to,balls,ignore1,ignore2) {
  const dx=to.x-from.x,dy=to.y-from.y,dd=dx*dx+dy*dy
  if(dd<1)return false
  for(const b of balls){
    if(b.id===ignore1 || b.id===ignore2)continue
    const t=clamp(((b.x-from.x)*dx+(b.y-from.y)*dy)/dd,0,1)
    const ex=b.x-from.x-t*dx,ey=b.y-from.y-t*dy
    if(ex*ex+ey*ey<(D-.15)**2)return false
  }
  return true
}
function candidates(s,level,rng) {
  const free=s.variant==='pyramid', goal=target(s), balls=s.balls, actions=[]
  const cues=balls.filter(c=>free || c.id===0)
  if(level===1 && free)cues.splice(0,cues.length,cues[Math.floor(rng()*cues.length)])
  for (const b of balls) {
    if(!free && !goodTarget(b.id,goal))continue
    for(const [x,y] of pockets) {
      const pocket={x,y}, d=dist(b,pocket), cx=(x-b.x)/d,cy=(y-b.y)/d
      const ghost={x:b.x-D*cx,y:b.y-D*cy}
      if(ghost.x<R-.1 || ghost.y<R-.1 || ghost.x>W-R+.1 || ghost.y>H-R+.1)continue
      if(level>=3 && !clearPath(b,pocket,balls,b.id,free?-1:0))continue
      const all=level===2 && free?cues.slice(0,4):cues.slice()
      if(s.hand && level>=3) {
        for(const delta of [110,58,40]){
          const px=b.x-delta*cx,py=b.y-delta*cy
          if(validSpot(px,py,balls,0)){all.push({x:px,y:py,id:0,hand:true});break}
        }
      }
      for(const cue of all) {
        if(cue===b)continue
        const l=dist(cue,ghost)
        if(l<.00001)continue
        const cos=((ghost.x-cue.x)*cx+(ghost.y-cue.y)*cy)/l
        if(cos<.22)continue
        if(level>=3 && !clearPath(cue,ghost,balls,b.id,cue.id))continue
        // Kinetic energy spent rolling to contact and transferring normal velocity.
        const needed=Math.sqrt(2*drag*(l+1.5*(d+35)/(cos*cos)))
        const power=clamp((needed-minSpeed)*100/(maxSpeed-minSpeed)+3,12,100)
        const a={type:'shoot',cue:cue.id,angle:angle(cue,ghost),power}
        if(cue.hand){a.x=cue.x;a.y=cue.y}
        const rank=cos*2.2-l/940-d/820-(needed>maxSpeed?1:0)
        actions.push({a,rank})
      }
    }
    for(const cue of cues) {
      if(cue===b)continue
      const clear=clearPath(cue,b,balls,b.id,cue.id)
      const a={type:'shoot',cue:cue.id,angle:angle(cue,b),power:74}
      actions.push({a,rank:(clear?-4:-8)-dist(cue,b)/1500})
    }
  }
  actions.sort((a,b)=>b.rank-a.rank)
  return actions
}
function estimate(s,a,level) {
  const p=s.turn, q=1-p, free=s.variant==='pyramid'
  const result=finish({...s,score:s.score.slice(),groups:s.groups.slice()},a,simulate(s.balls,a,s.variant))
  if(result.winner!==null)return result.winner===p?1000:result.winner===-1?0:-1000
  const gained=result.last.pots.length
  if(result.last.foul)return -35-Number(result.last.foul==='scratch')
  let value=(result.turn===p?10:-2)+gained
  if(!free && s.groups[p])value+=4*(result.score[p]-s.score[p])-4*(result.score[q]-s.score[q])
  if(level>=5 && !free){
    const cue=result.balls.find(b=>!b.id),goal=target(result)
    let potential=0
    for(const b of result.balls) {
      if(goodTarget(b.id,goal) && clearPath(cue,b,result.balls,b.id,0)){
        potential+=1-dist(cue,b)/1350
      }
    }
    value+=(result.turn===p?1:-1)*potential*.4
  }
  if(level===6 && result.turn===p){
    if(result.balls.some(b=>pockets.some(([x,y])=>Math.hypot(b.x-x,b.y-y)<90) && (free||goodTarget(b.id,target(result)))))value+=1.1
  }
  return value
}
export function bot(s,level,rng=Math.random,budgetMs=100) {
  if(s.winner!==null)return null
  const start=Date.now()
  if(s.phase==='penalty'){
    const actions=legal(s)
    if(level<4)return actions[Math.floor(rng()*actions.length)]
    const safety=b=>Math.min(...pockets.map(([x,y])=>Math.hypot(b.x-x,b.y-y)))
    return {type:'penalty',id:s.balls.slice().sort((a,b)=>safety(b)-safety(a))[0].id}
  }
  if(!s.shots)return {type:'shoot',cue:0,angle:level<=3?(rng()-.5)*.045:0,power:level<=3?86+rng()*14:100}
  const list=candidates(s,level,rng)
  if(!list.length)return legal(s)[0]
  if(level<=2) {
    const jitter=level===1?.16:s.variant==='pyramid'?.03:.075
    const pick=level===1?Math.floor(rng()*list.length):Math.floor(rng()*Math.min(list.length,s.variant==='pyramid'?2:4))
    const a=list[pick].a
    return {...a,angle:a.angle+(rng()-.5)*jitter,power:clamp(a.power+(rng()-.45)*18,8,100)}
  }
  const slow=budgetMs>2
  const limit=(slow?[0,0,0,2,6,18,45]:[0,0,0,1,2,3,5])[level]
  let best=list[0].a, score=-Infinity
  for(let i=0;i<limit;i++){
    if(i && slow && Date.now()-start>=budgetMs*.84)break
    const item=list[i%list.length]
    const delta=level===3?.039:level===4?.018:level===5?.006:0
    let a={...item.a,angle:item.a.angle+(rng()-.5)*delta}
    if(level>=5 && (i>=list.length || item.rank< -3)) {
      const base=list[i%Math.min(list.length,4)].a
      a={...base,angle:base.angle+(rng()-.5)*.105,power:clamp(base.power+(rng()-.4)*32,20,100)}
    }
    const value=estimate(s,a,level)
    if(value>score){score=value;best=a}
    if(score>=1000)break
  }
  return best
}
const poolCSS=`
.poolGame{width:100%;text-align:center;user-select:none;color:var(--text,#fff5dc);font:500 .9rem/1.25 system-ui;--pg-gold:var(--gold,#e3be75)}
.poolGame .pg-wrap{width:min(100%,104dvh);aspect-ratio:1096/596;margin:auto;filter:drop-shadow(0 8px 12px #0004)}
.poolGame .pg-table{display:block;width:100%;height:auto;touch-action:none;outline-offset:1px;cursor:crosshair}
.poolGame .pg-row{display:flex;gap:.48rem;align-items:center;justify-content:center;flex-wrap:wrap;margin:.32rem auto;font-variant-numeric:tabular-nums}
.poolGame .pg-row output{min-width:3.1em;display:inline-block}
.poolGame .pg-row label{display:inline-flex;align-items:center;gap:.25rem}
.poolGame .pg-row input[type=range]{padding:0;width:clamp(68px,16vw,186px);accent-color:var(--pg-gold);min-height:36px;margin:0}
.poolGame button,.poolGame select{font-size:.9rem;padding:.39rem .72rem;min-height:38px;min-width:38px}
.poolGame .pg-row select{width:auto}
.poolGame .pg-row .pg-shot{min-width:82px}
.poolGame .pg-note{min-height:1.3em;color:var(--pg-gold);font-size:.89rem}
@media (max-width:640px) and (orientation:portrait){
.poolGame .pg-wrap{width:min(100%,29dvh);aspect-ratio:596/1096}
.poolGame .pg-table{width:183.8926%;max-width:none;transform:rotate(90deg) translateY(-100%);transform-origin:top left}
.poolGame .pg-row{margin:.2rem auto;gap:.31rem}
.poolGame button,.poolGame select{padding:.28rem .48rem}
}
@media (orientation:landscape) and (max-height:510px){
.poolGame{display:flex;align-items:center;justify-content:center;gap:.35rem}
.poolGame .pg-wrap{width:min(70%,117dvh);margin:0}
.poolGame .pg-info{flex:1;min-width:11rem}
.poolGame .pg-row{margin:.18rem auto;gap:.3rem}
}
`
const palette=['#fffbea','#eeb618','#346cb8','#c52d25','#783e96','#ed711c','#008065','#862527','#151820']
const wood={walnut:['#aa6030','#492515'],marble:['#ddddcb','#54666a'],gold:['#f1cf7f','#885b25'],
  obsidian:['#61657b','#181821'],carbon:['#616d6c','#171d1f'],carved:['#d2935c','#70361f']}
function drawTable(canvas,v,ctx,balls,cue,aim,power,ready) {
  const pen=canvas.getContext('2d'),vertical=canvas.getBoundingClientRect().height>canvas.getBoundingClientRect().width
  const pyramid=v.variant==='pyramid'
  pen.setTransform(1.5,0,0,1.5,72,72)
  pen.clearRect(-48,-48,W+96,H+96)
  function rect(x,y,w,h,r,color){
    pen.beginPath();pen.roundRect(x,y,w,h,r);pen.fillStyle=color;pen.fill()
  }
  function disk(x,y,r,color,border=''){
    pen.beginPath();pen.arc(x,y,r,0,TAU)
    if(color){pen.fillStyle=color;pen.fill()}
    if(border){pen.lineWidth=2;pen.strokeStyle=border;pen.stroke()}
  }
  function stroke(x1,y1,x2,y2,c,w=2){
    pen.beginPath();pen.moveTo(x1,y1);pen.lineTo(x2,y2);pen.strokeStyle=c;pen.lineWidth=w;pen.stroke()
  }
  const edge=pen.createLinearGradient(0,-48,180,555)
  const [light,dark]=wood[ctx.theme?.board]||wood.walnut
  ;[dark,light,dark,light,dark].forEach((c,i)=>edge.addColorStop(i/4,c))
  rect(-46,-46,W+92,H+92,46,'#20170e')
  rect(-44,-44,W+88,H+84,44,edge)
  rect(-23,-23,W+46,H+46,18,'#ad9263')
  rect(-21,-21,W+42,H+42,16,'#163d2e')
  rect(-16,-16,W+32,H+32,10,'#29805e')
  for(let i=1;i<8;i++){
    if(i!==4){disk(i*125,-32,3.2,'#f4deaa');disk(i*125,H+32,3.2,'#f4deaa')}
    if(i<4){disk(-32,i*125,3.2,'#f4deaa');disk(W+32,i*125,3.2,'#f4deaa')}
  }
  const felt=pen.createRadialGradient(465,138,10,465,180,630)
  felt.addColorStop(0,'#248a65');felt.addColorStop(1,'#0a5a43')
  pen.shadowColor='#05231ebb';pen.shadowOffsetY=5;pen.shadowBlur=12
  rect(0,0,W,H,6,felt)
  pen.shadowColor='transparent';pen.shadowBlur=0;pen.shadowOffsetY=0
  for(const [x,y] of pockets) {
    disk(x,y,pyramid?29:35,'#241e14','#a88851')
    disk(x,y,pyramid?24:31,'#090910','#151416')
  }
  stroke(W*.25,0,W*.25,H,'#d5f9de33',1.6)
  disk(750,250,4,'#d3f3d45e')
  if(pyramid)stroke(W/2,30,W/2,H-30,'#d5f9de33',1.5)
  if(ready && cue){
    const dx=Math.cos(aim),dy=Math.sin(aim)
    let l=1200,target=null
    for(const b of balls) {
      if(b.id===cue.id)continue
      const vx=b.x-cue.x,vy=b.y-cue.y,t=vx*dx+vy*dy,cross=vx*dy-vy*dx
      if(t<=0 || Math.abs(cross)>=D)continue
      const touch=t-Math.sqrt(D*D-cross*cross)
      if(touch<l){l=touch;target=b}
    }
    const rail=Math.min((dx<0?R-cue.x:W-R-cue.x)/dx,(dy<0?R-cue.y:H-R-cue.y)/dy)
    if(rail<l){l=rail;target=null}
    const x=cue.x+dx*l,y=cue.y+dy*l
    pen.setLineDash([7,7]);stroke(cue.x,cue.y,x,y,'#fffbdabf',2.1);pen.setLineDash([])
    disk(x,y,R,'#fff4','#fffac3')
    if(target){
      const dot=(target.x-x)*dx+(target.y-y)*dy
      const k=Math.min(6,Math.max(.7,power*.09))
      const ox=(target.x-x)*k,oy=(target.y-y)*k
      stroke(target.x,target.y,target.x+ox,target.y+oy,'#ffd872',3)
      stroke(x,y,x+(D*dx-(target.x-x)*dot/D)*k,y+(D*dy-(target.y-y)*dot/D)*k,'#fff9',2)
    }
    pen.save()
    pen.beginPath();pen.roundRect(-40,-40,W+80,H+80,42);pen.clip()
    pen.translate(cue.x,cue.y);pen.rotate(aim)
    const offset=26+.22*power
    stroke(-offset-245,2,-offset,2,'#0004',11)
    stroke(-offset-245,0,-offset,0,'#f4d59d',7)
    stroke(-offset-245,0,-offset-175,0,'#471b0e',10)
    stroke(-offset-175,0,-offset-157,0,'#cc963d',9)
    stroke(-offset-7,0,-offset,0,'#8db7b9',8)
    pen.restore()
  }
  for(const b of balls) {
    pen.save();pen.translate(b.x,b.y)
    if(vertical)pen.rotate(-Math.PI/2)
    const id=b.id,base=pyramid?(id?'#fff6dc':'#c34b27'):palette[id>8?id-8:id]
    disk(1.5,3.1,R+.8,'#0005')
    disk(0,0,R,id>8 && !pyramid?'#faf0d3':base)
    pen.save();pen.clip()
    if(!pyramid && id>8)rect(-R,-8,R*2,16,0,base)
    if(id){
      disk(0,0,8.3,'#fffbe7')
      pen.fillStyle='#1a1712';pen.font='bold 13px system-ui';pen.textAlign='center';pen.textBaseline='middle'
      pen.fillText(String(id),0,.7)
    }
    const glaze=pen.createRadialGradient(-4,-6,1,-3,-3,17)
    glaze.addColorStop(0,'#ffffff75');glaze.addColorStop(.32,'#ffffff0d');glaze.addColorStop(.72,'#00000005');glaze.addColorStop(1,'#0008')
    disk(0,0,R,glaze)
    pen.restore()
    disk(-6,-7,2.3,'#fffb')
    if(ready && cue?.id===id)disk(0,0,R+4,null,'#ffd683')
    pen.restore()
  }
}
export function render(root,v,ctx) {
  const ui=ctx.ui,pyramid=v.variant==='pyramid',penalty=v.phase==='penalty'
  const t=(ru,en)=>ctx.lang==='en'?en:ru
  const reset=ui.shots!==v.shots || ui.variant!==v.variant || ui.phase!==v.phase
  const animate=ui.shots===v.shots-1 && !!v.last && !matchMedia('(prefers-reduced-motion: reduce)').matches
  if(reset){
    Object.assign(ui,{shots:v.shots,variant:v.variant,phase:v.phase,power:v.shots?60:100,
      cue:v.balls[0]?.id??0,hand:null,placing:false,aim:0})
    if(!pyramid)ui.cue=0
    if(v.shots && v.winner===null && !penalty)ui.aim=legal(v)[0]?.angle||0
  }
  const groups=[t('Открытый стол','Open table'),t('Сплошные','Solids'),t('Полосатые','Stripes')]
  const note=penalty?t('Снимите штрафной шар','Take a penalty ball'):!v.shots?t('Разбой','Break'):v.hand?t('Биток с руки','Ball in hand'):pyramid?t('Можно бить любым шаром','Any ball can be the cue ball'):target(v)===8?t('Восьмёрка','Eight ball'):groups[v.groups[v.turn]]
  const fouls={miss:t('нет контакта','no contact'),break:t('разбой','break'),wrong:t('чужой шар','wrong ball'),scratch:t('биток в лузе','scratch'),rail:t('нет борта','rail required')}
  const status=v.last?.foul && (penalty||v.hand)?t('Фол','Foul')+' · '+fouls[v.last.foul]+' · ':''
  const current=ctx.active && v.winner===null
  const choice=(pyramid && !!v.shots)?`<label>${penalty?t('Шар','Ball'):t('Биток','Cue')}<select data-choice>${v.balls.map(b=>'<option value="'+b.id+'" '+(ui.cue===b.id?'selected':'')+'>№'+b.id+'</option>').join('')}</select></label>`:''
  root.innerHTML=`<style>${poolCSS}</style><div class="poolGame"><div class="pg-wrap">
    <canvas width="1644" height="894" tabindex="0" class="pg-table" aria-label="${t('Прицел мышью или стрелками. Пробел для удара.','Aim with pointer or arrow keys. Space to shoot.')}"></canvas></div>
    <div class="pg-info"><div class="pg-note" aria-live="polite">${v.score.join(' ∶ ')} · ${status+note}</div>
    ${current?`<div class="pg-row">${choice}
    ${penalty?'':`<button data-fine="-1" aria-label="${t('Влево','Left')}">−</button><output data-angle></output><button data-fine="1" aria-label="${t('Вправо','Right')}">+</button>
    ${v.hand?`<button data-move>${t('Поставить биток','Move cue ball')}</button>`:''}
    </div><div class="pg-row">
    <label>${t('Сила','Power')}<input type="range" min="1" max="100" step="1" value="${ui.power}"><output data-power></output></label>`}
    <button class="primary pg-shot">${penalty?t('Снять','Take'):t('Удар','Shoot')}</button></div>`:''}</div></div>`
  const canvas=root.querySelector('canvas'),btn=root.querySelector('.pg-shot'),choose=root.querySelector('[data-choice]')
  const slider=root.querySelector('input'),help=root.querySelector('.pg-note')
  const findCue=()=>ui.hand||v.balls.find(b=>b.id===ui.cue)
  let busy=animate
  function repaint(){
    if(current && !penalty){
      root.querySelector('[data-angle]').textContent=((ui.aim*180/Math.PI+360)%360).toFixed(1)+'°'
      root.querySelector('[data-power]').textContent=ui.power+'%'
    }
    const balls=ui.hand?v.balls.map(b=>b.id===0?ui.hand:b):v.balls
    drawTable(canvas,v,ctx,balls,findCue(),ui.aim,ui.power,current && !penalty && !ui.placing)
  }
  if(animate){
    const frames=simulate(v.last.from,v.last.a,v.variant,true).frames
    if(btn)btn.disabled=true
    const start=performance.now(),duration=Math.min(1060,frames.length*11)
    const paint=now=>{
      if(!canvas.isConnected)return
      const elapsed=now-start
      if(elapsed>=duration){busy=false;if(btn)btn.disabled=false;repaint();return}
      const i=clamp(Math.floor(frames.length*elapsed/duration),0,frames.length-1)
      drawTable(canvas,v,ctx,frames[i],null,0,0,false)
      requestAnimationFrame(paint)
    }
    paint(start)
  } else repaint()
  if(!current)return
  function adjust(delta) {ui.aim=(ui.aim+delta)%TAU;repaint()}
  if(choose)choose.onchange=()=>{ui.cue=+choose.value;repaint()}
  if(slider)slider.oninput=()=>{ui.power=+slider.value;repaint()}
  root.querySelectorAll('[data-fine]').forEach(b=>{b.onclick=()=>adjust(+b.dataset.fine*Math.PI/1800)})
  if(v.hand)root.querySelector('[data-move]').onclick=()=>{
    ui.placing=!ui.placing
    help.textContent=ui.placing?t('Коснитесь свободного места','Tap an empty spot'):note
    repaint()
  }
  function pointer(e) {
    if(busy)return
    const bounds=canvas.getBoundingClientRect(),vertical=bounds.height>bounds.width
    const u=(e.clientX-bounds.left)/bounds.width,f=(e.clientY-bounds.top)/bounds.height
    const x=(vertical?f:u)*1096-48,y=(vertical?1-u:f)*596-48
    if(ui.placing) {
      if(validSpot(x,y,v.balls,0)){
        ui.hand={id:0,x,y};ui.placing=false;help.textContent=note;repaint()
      } else help.textContent=t('Выберите свободное место','Choose an empty spot')
      return
    }
    const pick=v.balls.slice().sort((a,b)=>dist({x,y},a)-dist({x,y},b))[0]
    if(choose && dist(pick,{x,y})<=21 && e.type==='pointerdown'){
      ui.cue=pick.id
      choose.value=String(pick.id)
      if(penalty)help.textContent=note+' №'+pick.id
    } else if(!penalty)ui.aim=angle(findCue(),{x,y})
    repaint()
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointer(e)}
  canvas.onpointermove=e=>{if(e.buttons && !ui.placing && !penalty)pointer(e)}
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Enter'].includes(e.key))return
    e.preventDefault()
    if(busy)return
    if(e.key===' '||e.key==='Enter'){btn.click();return}
    if(penalty)return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')adjust((e.key==='ArrowRight'?1:-1)*Math.PI/(e.shiftKey?1800:180))
    else {ui.power=clamp(ui.power+(e.key==='ArrowUp'?1:-1),1,100);slider.value=String(ui.power);repaint()}
  }
  btn.onclick=()=>{
    if(busy)return
    const a=penalty?{type:'penalty',id:ui.cue}:{type:'shoot',cue:ui.cue,power:ui.power,angle:ui.aim}
    if(!penalty && ui.hand)Object.assign(a,{x:ui.hand.x,y:ui.hand.y})
    ctx.send(a)
  }
}
