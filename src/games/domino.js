import {list,sum,pick,next,shuffle,local,range,names,table,validAction} from './table.js'

export const title=['Домино','Dominoes']
export const variants={classic:['Классическое','Classic'],goat:['Козёл','Goat']}
export const seats=[2,4]
export function options(variant,lang){
  const t=local(lang),partners=[[1,t('Пары 1+3 и 2+4','Teams 1+3 and 2+4')],[0,t('Каждый за себя','Individual')]]
  const result=[{key:'teams',label:t('При четырёх местах','With four seats'),values:variant==='goat'?partners:partners.reverse()}]
  if(variant==='classic')result.push({key:'target',label:t('До победы','Target'),values:[[1,t('Одна сдача','One deal')],[50,'50'],[100,'100'],[150,'150']]})
  return result
}
export function rules(variant,lang){
  const t=local(lang)
  return t('Двойной шестёрочный комплект из 28 костей. К любому концу цепочки приставьте совпадающую половину. Если хода нет, берите с базара до первой подходящей кости. Если базар пуст, пропустите ход. В парной игре партнёры сидят напротив, их очки складываются. Сдача заканчивается при выходе или «рыбе», когда все пропустили ход. При «рыбе» выигрывает меньшая сумма на руках. ',
    'Double-six set of 28 tiles. Match a half to either open end. If blocked, draw from the boneyard until you can play. Pass if it is empty. Partners sit opposite and combine points. A deal ends when a player goes out or everyone passes. Lowest pip total wins a blocked deal. ')+
    (variant==='goat'?t('Козёл. По семь костей, начинает младший дубль от 1–1, затем 0–0, иначе старшая кость. В следующей сдаче начинает вышедший или закрывший рыбу. Выигравший не пишет штраф, остальные записывают остаток на руках. Одинокий 0–0 стоит 10. Пока счёт не открыт, штрафы копятся до 13, победа их обнуляет. При равенстве на рыбе нет записи. При 101 штрафном очке у любого игрока побеждает наименьший счёт.',
      'Goat. Seven tiles each. Lowest double from 1–1 opens, then 0–0, otherwise highest tile. Winner or player who blocked opens the next deal. All losers add remaining pips as penalties. A lone 0–0 counts 10. Initial penalties accumulate to 13 and clear on a win before then. A tied block scores nothing. Once anyone reaches 101, lowest score wins.'):
    t('Классическое. Вдвоём по семь костей, иначе по пять. Начинает старший дубль либо самая дорогая кость. Победитель получает сумму точек соперников. При равенстве на рыбе очков нет. Играйте одну сдачу или до выбранного числа очков.',
      'Classic. Seven tiles each heads-up, otherwise five. Highest double or highest tile opens. Winner scores opponents’ pips. A tied block scores nothing. Play one deal or reach the chosen target.'))
}
// Canonical tile id = 7 * smaller end + larger end. Chain stores oriented ends.
const tiles=list(49).filter(c=>Math.floor(c/7)<=c%7)
const a=c=>Math.floor(c/7)
const b=c=>c%7
const pips=c=>a(c)+b(c)
const tileId=([x,y])=>7*Math.min(x,y)+Math.max(x,y)
const has=(c,v)=>a(c)===v||b(c)===v
const ends=s=>s.chain.length?[s.chain[0][0],s.chain.at(-1)[1]]:[]
const ids=s=>list(s.n)
const live=s=>ids(s).filter(i=>!s.left[i])
const groups=s=>s.teams?[0,1]:live(s)
const team=(s,i)=>s.teams?i%2:i
const following=(s,i)=>next(s,i,j=>!s.left[j])
function opening(s){
  const order=c=>a(c)===b(c)?100+(s.variant==='goat'?(c===0?0:7-a(c)):a(c)):pips(c)+b(c)/10
  s.required=s.hands.flat().sort((x,y)=>order(y)-order(x))[0]
  s.turn=s.hands.findIndex(h=>h.includes(s.required))
}
function deal(s,rng){
  const deck=shuffle(tiles.slice(),rng)
  s.round++;s.phase='play';s.chain=[];s.passes=[];s.dead=[];s.missing=ids(s).map(()=>[])
  const count=s.variant==='goat'||s.n===2?7:5
  s.hands=ids(s).map(i=>s.left[i]?[]:deck.splice(-count).sort((x,y)=>x-y))
  s.deck=deck
  s.required=null
  if(s.variant!=='goat'||s.round===1)opening(s)
  return s
}
export function create(o={},rng=Math.random){
  const n=range(o.n,2,4),goat=o.variant==='goat'
  return deal({n,variant:goat?'goat':'classic',target:goat?101:range(o.target,1,150,1),
    teams:n===4&&!!(o.teams??goat),left:Array(n).fill(false),quit:[],scores:Array(n).fill(0),pending:Array(n).fill(0),
    round:0,winner:null,previous:null},rng)
}
export function view(s,seat){
  const {deck,hands,dead,required,...common}=s
  return {...common,hands:hands.map((h,i)=>i===seat?h.slice():[]),stock:deck.length,counts:hands.map(h=>h.length),
    required:seat===s.turn?required:null}
}
export function legal(s){
  if(s.winner!==null)return []
  if(s.phase==='break')return [{type:'next'}]
  const h=s.hands[s.turn],moves=[]
  if(!h.length)return []
  const [l,r]=ends(s)
  for(const c of h){
    if(l==null){
      if(s.required==null||s.required===c)moves.push({type:'play',c,side:'start'})
    }else{
      if(has(c,l))moves.push({type:'play',c,side:'left'})
      if(has(c,r)&&l!==r)moves.push({type:'play',c,side:'right'})
    }
  }
  if(!moves.length)moves.push({type:(s.stock??s.deck.length)?'draw':'pass'})
  return moves
}
function finish(s,winningTeams){
  const value=i=>(s.variant==='goat'?1:-1)*s.scores[team(s,i)]
  s.winners=winningTeams.length===1?live(s).filter(i=>team(s,i)===winningTeams[0]):[]
  s.winner=s.winners[0]??-1
  s.places=s.winners.concat(live(s).filter(i=>!s.winners.includes(i)).sort((i,j)=>value(i)-value(j)),s.quit.slice().reverse())
  s.phase='over'
  return s
}
function settle(s,fish){
  const goat=s.variant==='goat',all=groups(s),totals=Array(s.n).fill(0)
  for(const i of live(s)){
    const h=s.hands[i]
    totals[team(s,i)]+=goat&&h.length===1&&h[0]===0?10:sum(h.map(pips))
  }
  const low=Math.min(...all.map(i=>totals[i]))
  const winners=fish?all.filter(i=>totals[i]===low):[team(s,s.turn)]
  if(winners.length===1){
    const w=winners[0]
    if(goat){
      for(const i of all){
        if(i===w){s.pending[i]=0;continue}
        s.pending[i]+=totals[i]
        if(s.scores[i]>0||s.pending[i]>=13){s.scores[i]+=s.pending[i];s.pending[i]=0}
      }
    }else s.scores[w]+=sum(totals)-totals[w]
  }
  s.previous={fish,winners,totals,round:s.round}
  if(!goat&&s.target===1)return finish(s,winners)
  if(all.some(i=>s.scores[i]>=s.target)||s.round>=120){
    const top=(goat?Math.min:Math.max)(...all.map(i=>s.scores[i]))
    return finish(s,all.filter(i=>s.scores[i]===top))
  }
  s.phase='break'
  if(fish)s.turn=s.last
  return s
}
function orient(c,side,chain){
  const x=a(c),y=b(c)
  if(side==='start')return [x,y]
  if(side==='left')return chain[0][0]===x?[y,x]:[x,y]
  return chain.at(-1)[1]===x?[x,y]:[y,x]
}
function play(s,m){
  const i=s.turn,h=s.hands[i]
  if(m.type==='draw'){
    s.missing[i]=[]
    h.push(s.deck.pop())
    return s
  }
  if(m.type==='pass'){
    s.missing[i]=[...new Set(s.missing[i].concat(ends(s)))]
    s.passes.push(i)
    if(s.passes.length===live(s).length)return settle(s,true)
  }else{
    h.splice(h.indexOf(m.c),1)
    const piece=orient(m.c,m.side,s.chain)
    if(m.side==='left')s.chain.unshift(piece)
    else s.chain.push(piece)
    s.passes=[];s.last=i;s.required=null
    if(!h.length)return settle(s,false)
  }
  s.turn=following(s,i)
  return s
}
export function apply(s,m,rng=Math.random){
  if(!validAction(m,legal(s)))throw Error('Invalid domino action')
  return m.type==='next'?deal(s,rng):play(s,m)
}
export function timeout(s,rng=Math.random){return apply(s,legal(s)[0],rng)}
export function leave(s,i){
  if(!Number.isInteger(i)||i<0||i>=s.n||s.winner!==null||s.left[i])return s
  s.left[i]=true;s.quit.push(i);s.dead.push(...s.hands[i]);s.hands[i]=[]
  if(s.teams)return finish(s,[1-i%2])
  if(live(s).length===1)return finish(s,live(s))
  if(s.turn===i)s.turn=following(s,i)
  if(s.last===i)s.last=following(s,i)
  if(s.phase==='break')return s
  if(s.required!=null)opening(s)
  s.passes=s.passes.filter(j=>j!==i)
  if(s.passes.length===live(s).length)return settle(s,true)
  return s
}

function heuristic(s,m,level){
  const i=s.turn,h=s.hands[i],rest=h.filter(c=>c!==m.c)
  const part=orient(m.c,m.side,s.chain)
  const [l,r]=ends(s)
  const open=m.side==='start'?part:m.side==='left'?[part[0],r]:[l,part[1]]
  let v=pips(m.c)+(a(m.c)===b(m.c)?3:0)
  if(level>=3){
    const choices=rest.filter(c=>open.some(x=>has(c,x))).length
    v+=choices*2.8-(choices===0?8:0)
    if(s.variant==='goat'&&m.c===0)v+=6
    if(level===3&&open[0]===open[1]&&choices)v+=3
  }
  if(level>=4){
    const other=following(s,i),voids=s.missing[other]
    const publicTiles=s.chain.map(tileId).concat(h)
    const remain=tiles.filter(c=>!publicTiles.includes(c)&&open.some(x=>has(c,x))&&!voids.some(x=>has(c,x)))
    v+=remainingBonus(remain.length,s.counts?.[other]??s.hands[other].length)*(level===4?.58:1)
    if(s.teams){
      const mate=(i+2)%s.n
      if(open.every(x=>s.missing[mate].includes(x)))v-=8
    }
    if(open[0]===open[1]&&rest.some(c=>has(c,open[0])))v+=3
    if(level===6){
      const total=28-publicTiles.length,held=s.counts[other]
      let block=1
      for(let k=0;k<held;k++)block*=Math.max(0,total-k-remain.length)/(total-k)
      v+=block*(rest.length<=2?10:5)
      if(rest.length===1&&open.every(x=>!has(rest[0],x)))v-=9
    }
  }
  return v
}
function remainingBonus(n,opponentCount){return n?Math.max(0,9-n)*1.1:opponentCount===1?22:14}
function sample(s,rng,unknown){
  const h=s.hands.map(t=>t.slice()),rest=unknown.slice()
  const others=live(s).filter(i=>i!==s.turn).sort((x,y)=>s.missing[y].length-s.missing[x].length)
  // Retain all publicly proven voids from passes. A draw clears that inference.
  shuffle(rest,rng)
  for(const i of others){
    for(let j=0;j<s.counts[i];j++){
      const k=rest.findIndex(c=>!s.missing[i].some(x=>has(c,x)))
      if(k<0)return null
      h[i].push(rest.splice(k,1)[0])
    }
  }
  const state={...s,deck:rest.slice(0,s.stock),hands:h}
  delete state.counts;delete state.stock
  return state
}
function payoff(s,teamId){
  if(s.phase!=='play'){
    const wins=s.previous.winners
    if(wins.length!==1)return 0
    return (wins[0]===teamId?1:-1)*(40+sum(s.previous.totals)/4)
  }
  let v=0
  for(const i of live(s)){
    const power=s.hands[i].length*2+sum(s.hands[i].map(pips))*.11
    v+=(team(s,i)===teamId?-1:1/(groups(s).length-1))*power
  }
  return v
}
function search(s,id,depth,alpha,beta,expired){
  if(!depth||s.phase!=='play'||expired())return payoff(s,id)
  const max=team(s,s.turn)===id
  let value=max?-Infinity:Infinity
  for(const m of legal(s)){
    const score=search(play(structuredClone(s),m),id,depth-1,alpha,beta,expired)
    if(max){value=Math.max(value,score);alpha=Math.max(alpha,value)}
    else{value=Math.min(value,score);beta=Math.min(beta,value)}
    if(alpha>=beta||expired())break
  }
  return value
}
export function bot(s,level,rng=Math.random,budgetMs=100){
  const actions=legal(s)
  if(actions.length<=1)return actions[0]
  if(level===1||rng()<[0,0,.43,.225,.14,.065,0][level])return pick(actions,rng)
  const choices=actions.map(m=>({m,h:heuristic(s,m,level),sum:0})).sort((x,y)=>y.h-x.h)
  if(level<5)return choices[0].m
  const visible=s.chain.map(tileId).concat(s.hands[s.turn]),unknown=tiles.filter(c=>!visible.includes(c))
  const id=team(s,s.turn),quick=budgetMs<=1,stop=Date.now()+Math.max(1,budgetMs-2)
  let count=0
  const expired=()=>!quick&&Date.now()>=stop
  const exact=!s.stock&&s.n===2
  const iterations=exact?1:quick?(level===5?1:3):(level===5?24:120)
  for(let sampleId=0;sampleId<iterations&&!expired();sampleId++){
    const hand=sample(s,rng,unknown)
    if(!hand)continue
    const scores=[]
    for(const opt of choices){
      const state=play(structuredClone(hand),opt.m)
      if(exact){
        const depth=quick?(level===6?4:2):level===6?30:7
        scores.push(search(state,id,depth,-Infinity,Infinity,expired))
      }else{
        const depth=quick?(level===5?2:6):(level===5?6:32)
        for(let k=0;k<depth&&state.phase==='play'&&!expired();k++){
          const options=legal(state)
          if(options.length>1)options.sort((x,y)=>heuristic(state,y,3)-heuristic(state,x,3))
          play(state,options[0])
        }
        scores.push(payoff(state,id))
      }
      if(expired())break
    }
    if(expired())break
    choices.forEach((c,i)=>{c.sum+=scores[i]})
    count++
  }
  if(count){
    const score=c=>c.sum/count+c.h*(exact?0:quick?(level===5?2.0:1.2):level===5?.75:.3)
    choices.sort((x,y)=>score(y)-score(x))
  }
  return choices[0].m
}
export function label(m,lang){
  const t=local(lang)
  if(m.type==='play')return a(m.c)+'–'+b(m.c)+(m.side==='left'?t(' слева',' left'):m.side==='right'?t(' справа',' right'):'')
  return ({pass:t('Пас','Pass'),draw:t('Базар','Draw'),next:t('Новая сдача','Next deal')})[m.type]||''
}

const dots=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
function half(v){
  return `<span class="dmHalf">${dots[v].map(n=>`<i style="grid-area:${Math.floor(n/3)+1}/${1+n%3}"></i>`).join('')}</span>`
}
function tile(x,y,clickable=false,c=0){
  const tag=clickable?'button':'span'
  return `<${tag} aria-label="${x}–${y}" class="dmTile" ${clickable?'data-tile="'+c+'"':''}>${half(x)}${half(y)}</${tag}>`
}
export function render(root,s,ctx){
  const t=local(ctx.lang),me=ctx.seat,moves=ctx.active?legal(s):[]
  const selected=moves.filter(a=>a.type==='play'&&a.c===ctx.ui.domino)
  const players=ids(s).map(i=>{
    const j=team(s,i)
    const caption=s.left[i]?t('Вышел','Left'):'▣ '+s.counts[i]+' · '+s.scores[j]+(s.pending[j]?' +'+s.pending[j]:'')
    return `<div class="dmPlayer ${s.turn===i&&s.winner===null?'dmCurrent':''}"><b>${s.teams?(j?'B':'A')+' · ':''}${i===me?t('Вы','You'):names(ctx,i)}</b><span>${caption}</span></div>`
  }).join('')
  const [l,r]=ends(s)
  const hand=(s.hands[me]||[]).map(c=>tile(a(c),b(c),moves.some(m=>m.c===c),c)).join('')
  const controls=(selected.length?selected:moves.filter(m=>m.type!=='play')).map(m=>
    `<button data-dm="${moves.indexOf(m)}" class="primary">${label(m,ctx.lang)}</button>`).join('')
  const board=s.chain.map(([x,y])=>tile(x,y)).join('')
  const last=s.previous
  const score=last&&s.phase!=='play'?'<div class="caption">'+(last.fish?t('Рыба','Blocked'):t('Остаток','Pips'))+' · '+
    groups(s).map(i=>(s.teams?(i?'B':'A'):names(ctx,i))+' '+last.totals[i]).join(' / ')+'</div>':''
  root.innerHTML=table(ctx,`
    <div class="surface dmTable">
      <div class="line">${players}</div>
      <div class="dmHeader caption">#${s.round} ${s.target>1?' · '+t('Цель ','Target ')+s.target:''}
        · ${t('Базар','Boneyard')} ${s.stock}</div>
      <div class="dmChain">${board||'<div class="dmStack">'+tile(0,0)+tile(0,0)+tile(0,0)+'</div>'}</div>
      ${s.chain.length?`<div class="line gold">${t('Слева','Left')} <strong>${l}</strong> · <strong>${r}</strong> ${t('Справа','Right')}</div>`:''}
      ${score}
    </div>
    <div class="line dmHand ${s.hands[me]?.length>7?'dmMany':''}">${hand}</div>
    ${controls?'<div class="controls">'+controls+(selected.length?'<button data-dismiss>'+t('Назад','Back')+'</button>':'')+'</div>':''}`,
    `.felt .dmTable{--half:clamp(20px,min(4vw,4.4dvh),34px)}
    .felt .dmPlayer{padding:7px 12px;border:1px solid #ffffff30;border-radius:13px;background:#042721ce;max-width:48%}
    .felt .dmPlayer b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:135px}
    .felt .dmCurrent{border-color:#e3be75;background:#553f1e}
    .felt .dmPlayer span{color:var(--gold2);display:block;margin-top:2px}
    .felt .dmHeader{margin:9px 0 0}
    .felt .dmChain{display:flex;align-items:center;justify-content:center;align-content:center;flex-wrap:wrap;gap:6px 2px;min-height:clamp(112px,21dvh,240px);margin:6px auto;max-width:820px}
    .felt .dmTile,.felt button.dmTile{display:inline-flex;align-items:center;justify-content:center;gap:0;background:linear-gradient(150deg,#fffff2,#ded1b3);border-radius:calc(var(--half)*.15);box-shadow:inset 0 0 0 1px #33271150,0 2px 0 #a7946f,0 3px 5px #00221bb8;padding:0;min-width:0;min-height:0;border:0;overflow:hidden}
    .felt .dmHalf{width:var(--half);height:var(--half);display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);place-items:center;padding:10% 5%}
    .felt .dmChain .dmHalf{padding:5%}
    .felt .dmHalf+.dmHalf{border-left:1px solid #795a36}
    .felt .dmHalf i{background:#211f1d;border-radius:100%;width:calc(var(--half)*.195);height:calc(var(--half)*.195);box-shadow:inset 0 1px 1px #0008}
    .felt .dmChain:has(.dmStack){flex-direction:column;gap:16px}.felt .dmStack .dmTile{display:flex;background:repeating-linear-gradient(45deg,transparent 0 3px,#ffffff14 3px 4px),linear-gradient(160deg,#462e20,#865438);box-shadow:inset 0 0 0 1px #c1985d,0 2px 5px #001a177a}
    .felt .dmStack .dmTile+.dmTile{margin-top:calc(var(--half)*-.62);margin-left:calc(var(--half)*.5)}
    .felt .dmStack .dmTile:last-child{margin-left:var(--half)}
    .felt .dmHand{--half:clamp(35px,min(11.5vw,6.5dvh),56px);margin-top:14px;gap:clamp(5px,1vw,10px);padding:4px 2px 8px}
    .felt .dmHand .dmTile{flex-direction:column}
    .felt .dmHand .dmHalf{padding:10%}
    .felt .dmHand .dmHalf+.dmHalf{border-left:0;border-top:1px solid #795a36}
    .felt .dmHand button.dmTile{position:relative;top:-4px;box-shadow:0 0 0 2px #efc97f,0 3px 5px #0006;cursor:pointer}
    .felt .dmHand span.dmTile{opacity:.74}
    .felt .dmHand button.dmTile:is(:hover,:focus-visible){transform:translateY(-4px);outline:2px solid #98eeca}
    .felt .dmMany{--half:clamp(32px,min(9vw,5dvh),48px);max-height:calc(var(--half)*4 + 36px);overflow:auto}
    @media(max-width:500px){.felt .dmPlayer{font-size:13px;padding:4px 6px}.felt .dmPlayer b{max-width:90px}.felt .dmTable{--half:clamp(19px,5.2vw,24px)}}
    @media(max-height:500px){.felt .dmChain{min-height:72px}.felt .dmPlayer{padding:4px 7px}.felt .dmHeader{margin-top:3px}.felt .dmHand{margin-top:4px;--half:30px}}`)
  root.querySelectorAll('[data-tile]').forEach(btn=>{btn.onclick=()=>{
    const c=Number(btn.dataset.tile),choices=moves.filter(m=>m.c===c)
    if(choices.length<2){ctx.ui.domino=null;ctx.send(choices[0])}
    else{ctx.ui.domino=c;ctx.redraw()}
  }})
  root.querySelectorAll('[data-dm]').forEach(btn=>{btn.onclick=()=>{ctx.ui.domino=null;ctx.send(moves[Number(btn.dataset.dm)])}})
  const cancel=root.querySelector('[data-dismiss]')
  if(cancel)cancel.onclick=()=>{ctx.ui.domino=null;ctx.redraw()}
}
