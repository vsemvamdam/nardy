import {grid,coord,disc} from './wood.js'
import {checkerIndex} from './checker-index.js'
import endgames from './draughts-endings.js'

export const title=['Шашки','Draughts'], variants={russian:['Русские','Russian'],international:['Международные 10×10','International 10×10'],giveaway:['Поддавки','Giveaway']},seats=[2,2]
export function rules(v,lang){
  const intl=v==='international', give=v==='giveaway'
  return lang==='en'?
    (give?'Win by losing all your pieces or having no legal move. ':'Win by capturing or blocking all opposing pieces. ')+
    'White starts. Men step diagonally forward, jump in either direction. Kings slide diagonally and land on any empty square beyond the captured piece. Captures are compulsory. Tap each landing in turn. Jumped pieces block until the chain ends. '+
    (intl?'Choose a route taking the most pieces. A man crowns only if it finishes on the far rank. The kings-only limit is 25 moves each. Against a lone king, with at least one king, three pieces get 16 moves each, one or two get five.':
      'Choose any complete capture. A man reaching the far rank becomes a king immediately, even mid-jump. Draw after 15 quiet king moves each. Against a lone king, three or more kings get 15 moves. Two pieces or fewer including a king get five, as do three with a king against a king on the long diagonal. With kings on both sides and 4–5 or 6–7 pieces, the limit without capture or promotion is 30 or 60 moves respectively.')+
    ' Threefold repetition is a draw.':
    (give?'Выиграйте, отдав все свои шашки или оставшись без хода. ':'Для победы заберите или заприте все шашки соперника. ')+
    'Белые начинают. Простые ходят по диагонали вперёд, бьют в обе стороны. Дамка ходит по всей диагонали и может встать на любое свободное поле за побитой шашкой. Бить обязательно. Выбирайте поля приземления по порядку. Побитые шашки убираются только в конце серии. '+
    (intl?'Нужно взять максимум шашек. Превращение в дамку только при завершении хода на последнем ряду. Лимит ходов одними дамками без взятия — по 25. Против одной дамки у трёх фигур с дамкой есть по 16 ходов, у одной или двух с дамкой — по пять.':
      'Выбирайте любую полную серию. Простая становится дамкой сразу при достижении последнего ряда, в том числе посреди боя. Ничья через 15 тихих ходов каждой стороны одними дамками. Три и более дамки против одной имеют 15 ходов, до двух фигур с дамкой против одной дамки или три с дамкой против дамки на большой дороге — пять. При дамках с обеих сторон и 4–5 или 6–7 фигурах без взятия и превращения даётся 30 или 60 ходов соответственно.')+
    ' Троекратное повторение даёт ничью.'
}
const key=(b,t)=>t+String.fromCharCode(...b.map(v=>v+67))
const sign=t=>t?-1:1
export const view=s=>s
export function create({variant='russian'}={}) {
  const size=variant==='international'?10:8, rows=size/2-1
  const board=Array.from({length:size*size},(_,i)=>{
    const r=Math.floor(i/size), c=i%size
    return (r+c)%2?r<rows?-1:r>=size-rows?1:0:0
  })
  return {board,size,n:2,variant,turn:0,last:null,winner:null,seen:[key(board,0)],quiet:0,stable:0,limit:0,elapsed:0}
}
const diagonals=[[-1,1],[-1,-1],[1,1],[1,-1]]
const crown=(i,n,p)=>p>0?i<n:i>=n*(n-1)
function generate(b,n,t){
  const me=sign(t),jumps=[],steps=[],inside=(x,y)=>x>=0&&x<n&&y>=0&&y<n
  // Keep captured pieces on the board as blockers for the rest of the route.
  const path=[],take=[]
  function capture(i,king) {
    let next=false
    for(const [dx,dy] of diagonals){
      let x=i%n+dx,y=Math.floor(i/n)+dy
      if(king)while(inside(x,y)&&!b[y*n+x]){x+=dx;y+=dy}
      const enemy=y*n+x
      if(!inside(x,y)||b[enemy]*me>=0||take.includes(enemy))continue
      x+=dx;y+=dy
      while(inside(x,y)&&!b[y*n+x]){
        next=true
        const landing=y*n+x
        path.push(landing);take.push(enemy)
        capture(landing,king||(n===8&&crown(landing,n,me)))
        path.pop();take.pop()
        if(!king)break
        x+=dx;y+=dy
      }
    }
    if(!next&&take.length)jumps.push({size:n,path:path.slice(),take:take.slice(),king:king||crown(i,n,me)})
  }
  for(let i=0;i<b.length;i++){
    const val=b[i]*me
    if(val<=0)continue
    const king=val===2
    b[i]=0;path.push(i);capture(i,king);path.pop();b[i]=me*val
    if(jumps.length)continue
    for(const [dx,dy] of diagonals){
      if(!king&&dy!==-me)continue
      let x=i%n+dx,y=Math.floor(i/n)+dy
      while(inside(x,y)&&!b[y*n+x]){
        const j=y*n+x
        steps.push({size:n,path:[i,j],take:[],king:king||crown(j,n,me)})
        if(!king)break
        x+=dx;y+=dy
      }
    }
  }
  if(!jumps.length)return steps
  if(n===8)return jumps
  const max=jumps.reduce((a,m)=>Math.max(a,m.take.length),0)
  return jumps.filter(m=>m.take.length===max)
}
export const legal=s=>s.winner===null?generate(s.board.slice(),s.size,s.turn):[]
export const label=a=>a?.path?.map(i=>coord(i,a.size)).join(a.take.length?'×':'–')||''
function after(board,m) {
  const b=board.slice(), p=Math.sign(b[m.path[0]])
  b[m.path[0]]=0
  for(const i of m.take)b[i]=0
  b[m.path.at(-1)]=p*(m.king?2:1)
  return b
}
// IDF §7.2 and FMJD §6. One count per side, starting after the
// material configuration is established. A decisive last move wins.
function ending(board,n) {
  const count=[0,0],kings=[0,0],road=[false,false]
  for(let i=0;i<board.length;i++){
    const v=board[i], t=+(v<0)
    if(!v)continue
    count[t]++
    if(Math.abs(v)===2){kings[t]++;if(i%n+Math.floor(i/n)===n-1)road[t]=true}
  }
  if(!kings[0]||!kings[1])return {limit:0,strong:-1,stableLimit:0}
  const total=count[0]+count[1], weak=count[0]===1?0:1,strong=1-weak
  const stableLimit=n===8&&total>=4?(total<=5?60:total<=7?120:0):0
  let limit=0
  if(count[weak]===1) {
    if(count[strong]<=2)limit=5
    else if(count[strong]===3&&(n===10||road[weak]))limit=n===10?16:5
    else if(n===8&&kings[strong]>=3)limit=15
  }
  return {limit,strong:n===10||total===2?-1:strong,stableLimit}
}
export function apply(s,a){
  if(!Array.isArray(a?.path))throw Error('Invalid route')
  const m=legal(s).find(m=>m.path.length===a.path.length&&m.path.every((v,i)=>v===a.path[i]))
  if(!m||a.size!==m.size||a.king!==m.king||!Array.isArray(a.take)||m.take.length!==a.take.length||!m.take.every((v,i)=>v===a.take[i]))throw Error('Illegal draughts move')
  const board=after(s.board,m),turn=1-s.turn,seen=m.take.length?[]:s.seen.slice(), k=key(board,turn)
  seen.push(k)
  const wasKing=Math.abs(s.board[m.path[0]])===2
  const quiet=wasKing&&!m.take.length?s.quiet+1:0
  const stable=m.take.length||(!wasKing&&m.king)?0:s.stable+1
  const {limit,strong,stableLimit}=ending(board,s.size)
  // Two different material configurations may both carry a five-move
  // limit. A capture establishing a new ending starts its own count.
  const elapsed=limit&&limit===s.limit&&!m.take.length?(s.elapsed+Number(strong<0||strong===s.turn)):0
  let winner=null,reason=''
  if(!generate(board,s.size,turn).length){winner=s.variant==='giveaway'?turn:s.turn;reason='blocked'}
  else if(seen.filter(v=>v===k).length>=3){winner=-1;reason='repeat'}
  else if(quiet>=(s.size===10?50:30)||stableLimit&&stable>=stableLimit||limit&&elapsed>=limit*(strong<0?2:1)){winner=-1;reason='limit'}
  return {...s,board,turn,last:m,quiet,stable,limit,elapsed,seen,winner,reason}
}
function evaluate(b,n,turn,give){
  let score=0
  for(let i=0;i<b.length;i++){
    const v=b[i]
    if(!v)continue
    const x=i%n,y=Math.floor(i/n),adv=v>0?n-y-1:y
    const center=n-1-Math.abs(x-(n-1)*.5)-Math.abs(y-(n-1)*.5)
    score+=Math.sign(v)*(Math.abs(v)===2?320+center*2:
      100+adv*3+(adv===n-2?16:0)+(adv===0?9:0)+center)
  }
  return score*sign(turn)*(give?-1:1)
}
const stop=Symbol()
function solvePair(s,moves){
  let best=-Infinity,choice=moves[0]
  for(const m of moves){
    const child=apply(s,m)
    let score=0
    if(child.winner!==null){
      score=child.winner===-1?0:child.winner===s.turn?100:-100
    }else{
      // The table is normalized to the next player. Prefer the shortest
      // win or longest defense, subject to the current draw countdown.
      const index=checkerIndex(child.board,child.turn)
      const value=endgames[s.variant].charCodeAt(index)-77
      const left=child.limit?2*child.limit-child.elapsed:Infinity
      if(value&&Math.abs(value)-1<=left)score=-Math.sign(value)*(100-Math.abs(value))
    }
    if(score>best){best=score;choice=m}
  }
  return choice
}
export function bot(s,level,rng=Math.random,budgetMs=100){
  const end=Date.now()+budgetMs,fast=budgetMs<=1, moves=legal(s)
  if(moves.length===1||level===1)return moves[Math.floor(rng()*moves.length)]
  if(level>=5&&checkerIndex(s.board,s.turn)>=0)return solvePair(s,moves)
  const n=s.size,give=s.variant==='giveaway'
  let remaining=(fast?[0,0,50,100,180,380,1100]:[0,0,100,500,3000,11000,80000])[level]
  const cache=new Map()
  const rank=m=>m.take.length*4+Number(m.king)
  const search=(board,t,d,alpha,beta,ply)=>{
    if(--remaining<0||(!fast&&!(remaining%32)&&Date.now()>=end))throw stop
    const k=d>1?key(board,t)+'/'+d:''
    if(k&&cache.has(k))return cache.get(k)
    const ms=generate(board,n,t)
    if(!ms.length)return (give?1:-1)*(50000-ply)
    if(d<=0&&(!ms[0].take.length||level<3))return evaluate(board,n,t,give)
    const lower=alpha
    let best=-Infinity
    if(ms.length>1)ms.sort((a,b)=>rank(b)-rank(a))
    for(const m of ms){
      const v=-search(after(board,m),1-t,d-1,-beta,-alpha,ply+1)
      if(v>best)best=v
      if(best>=beta)return best
      if(best>alpha)alpha=best
    }
    if(k&&best> -49000&&best<49000&&best>lower)cache.set(k,best)
    return best
  }
  const scored=moves.map(m=>({m,board:after(s.board,m),v:0}))
  for(const c of scored)c.v=evaluate(c.board,n,s.turn,give)+[0,0,130,34,14,4,0][level]*rng()
  scored.sort((a,b)=>b.v-a.v)
  if(level===2){
    // Notice an immediate forced reply, without evaluating its continuations.
    if(rng()<.34){
      for(const c of scored){
        const replies=generate(c.board,n,1-s.turn)
        c.v+=replies.length?(give?1:-1)*80*replies[0].take.length:(give?-50000:50000)
      }
      scored.sort((a,b)=>b.v-a.v)
    }
    return scored[0].m
  }
  if(level<6&&rng()<[0,0,0,.2,.1,.036][level])return moves[Math.floor(rng()*moves.length)]
  for(let depth=1;depth<=[0,0,1,2,4,6,12][level];depth++){
    try {
      let alpha=-Infinity
      for(const c of scored){
        c.v=-search(c.board,1-s.turn,depth-1,-Infinity,-alpha,1)
        if(c.v>alpha)alpha=c.v
      }
    }catch(e){if(e!==stop)throw e;break}
    scored.sort((a,b)=>b.v-a.v)
    if(scored[0].v>49000)break
  }
  return scored[0].m
}
export function render(root,s,ctx){
  const {ui}=ctx,en=ctx.lang==='en',n=s.size,tag=key(s.board,s.turn)
  if(!ctx.active||ui.tag!==tag){ui.tag=tag;ui.route=[]}
  const all=ctx.active?legal(s):[],path=ui.route,depth=path.length
  const choices=all.filter(m=>path.every((v,i)=>m.path[i]===v))
  const last=s.last?.path||[],b=s.board.slice()
  if(depth>1){
    const val=b[path[0]]
    b[path[0]]=0
    b[path.at(-1)]=n===8&&path.some(i=>crown(i,n,val))?Math.sign(val)*2:val
  }
  const text=depth>1?path.map(i=>coord(i,n)).join('×'):
    all[0]?.take.length?(en?'Capture required':'Взятие обязательно'):(label(s.last)||(en?'White moves first':'Белые начинают'))
  const actions=depth&&choices[0]?.take.length?
    choices.map((m,i)=>'<button data-route="'+i+'">'+label(m)+'</button>').join(''):''
  grid(root,ctx,{n,cells:b.map(disc),available:all.map(m=>m.path[0]),targets:depth?choices.map(m=>m.path[depth]):[],
    names:b.map(v=>v?((v>0?['Белые','White']:['Чёрные','Black'])[+en]+' '+(Math.abs(v)===2?['дамка','king']:['шашка','man'])[+en]):''),
    selected:path,last:depth?[]:last,route:depth?path:(last.length>2?last:[]),footer:'<span>'+text+'</span>'+actions,
    tap(i){
      const hit=choices.find(m=>m.path[depth]===i)
      if(hit){
        if(hit.path.length===depth+1){ui.route=[];ctx.send(hit);return}
        path.push(i)
      }else ui.route=path[0]===i?[]:[i]
      ctx.redraw()
    }})
  for(const b of root.querySelectorAll('[data-route]'))b.onclick=()=>{ui.route=[];ctx.send(choices[Number(b.dataset.route)])}
}
