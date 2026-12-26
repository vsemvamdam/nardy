import {list,rank,suit,pick,next,shuffle,local,range,names,card,table,validAction,cardName,marks} from './table.js'

export const title=['Дурак','Durak']
export const variants={throw:['Подкидной','Throw-in'],transfer:['Переводной','Transfer']}
export const seats=[2,6]
export function rules(v,lang){
  const t=local(lang)
  return t('В колоде 36 карт. Первый ход у владельца младшего козыря. Ходите по часовой стрелке. Атаку можно отбить старшей картой той же масти или козырем. Козырь бьётся только старшим козырем. ',
    '36 cards. Lowest trump leads clockwise. Beat a card with a higher card of its suit or any trump. Only a higher trump beats a trump. ')+
  (v==='transfer'?t('До первой защиты можно перевести атаку картой того же достоинства, если у следующего игрока достаточно карт. ','Before covering, transfer the attack with the same rank if the next defender has enough cards. '):'')+
  t('Подкидывайте достоинства со стола по очереди, не более шести атак и не больше карт, чем было на руке у защищающегося. Если он берёт, можно подкинуть ещё. После отбоя ходит защитник, после взятия — следующий игрок. Добирают до шести начиная с первого нападавшего, защитник последним. Когда колода пуста, выходите из игры с пустой рукой. Последний с картами проигрывает. Одновременный выход последних игроков или тройное повторение дают ничью.',
    'Take turns throwing in any rank on the table, up to six attacks or the initial defender hand size. More cards can follow a take. The defender leads after a successful defense, otherwise the next player leads. Draw to six starting with the first attacker, defender last. With an empty deck players go out when their hand is empty. Last with cards loses. Simultaneous final exits or threefold repetition draw.')
}
const ids=s=>list(s.n)
const onTable=s=>s.pairs.flatMap(p=>p.cover==null?[p.attack]:[p.attack,p.cover])
const hasCards=(s,i)=>!s.left[i]&&s.hands[i].length>0
const successor=(s,i)=>next(s,i,j=>hasCards(s,j))
const ordered=(h,trump)=>h.sort((a,b)=>weight(a,trump)-weight(b,trump))
const weight=(c,trump)=>rank(c)+(suit(c)===trump?12:0)+suit(c)/10
const covers=(a,c,trump)=>suit(a)===suit(c)?rank(c)>rank(a):suit(c)===trump
export function create(o={},rng=Math.random){
  const n=range(o.n,2,6),deck=shuffle(list(36).map(c=>c+16),rng),bottom=deck[0],trump=suit(bottom)
  const hands=list(n).map(()=>ordered(deck.splice(-6),trump))
  const known=hands.map(h=>h.includes(bottom)?[bottom]:[])
  const lowest=hands.map(h=>h.find(c=>suit(c)===trump)??99)
  const lead=lowest.indexOf(Math.min(...lowest))
  const s={n,variant:o.variant==='transfer'?'transfer':'throw',deck,bottom,trump,hands,known,
    left:Array(n).fill(false),out:[],quit:[],discard:[],round:0,dead:[],winner:null,repeats:{}}
  return begin(s,lead)
}
function begin(s,lead){
  s.turn=s.lead=s.first=lead
  s.def=successor(s,lead)
  s.cap=Math.min(6,s.hands[s.def].length)
  s.pairs=[];s.pass=[];s.taking=false;s.round++
  if(s.deck.length===0){
    const k=lead+':'+s.hands.map(h=>h.join(',')).join('|')
    s.repeats[k]=(s.repeats[k]||0)+1
    if(s.repeats[k]>=3||s.round>=160)return finish(s,true)
  }
  return s
}
function finish(s,draw=false){
  s.places=s.out.concat(ids(s).filter(i=>!s.out.includes(i)&&!s.left[i]).sort((a,b)=>s.hands[a].length-s.hands[b].length),s.quit.slice().reverse())
  s.winner=draw?-1:s.places[0]
  s.winners=draw?[]:s.out.length?s.out.slice():[s.winner]
  return s
}
export function view(s,seat){
  const {hands,deck,repeats,dead,...common}=s
  return {...common,hands:hands.map((h,i)=>seat===i?h.slice():[]),counts:hands.map(h=>h.length),stock:deck.length}
}
export function legal(s){
  if(s.winner!==null)return []
  const i=s.turn,h=s.hands[i],counts=s.counts||s.hands.map(h=>h.length)
  if(!h.length)return []
  if(i===s.def){
    const actions=[{type:'take'}]
    const dst=next(s,i,j=>!s.left[j]&&counts[j]>0)
    const transfer=s.variant==='transfer'&&s.pairs.every(p=>p.cover===null)&&dst!==i&&s.pairs.length<Math.min(6,counts[dst])
    for(const c of h){
      if(transfer&&rank(c)===rank(s.pairs[0].attack))actions.push({type:'transfer',c})
      for(const p of s.pairs)if(p.cover===null&&covers(p.attack,c,s.trump))actions.push({type:'cover',c,target:p.attack})
    }
    return actions
  }
  if(!s.pairs.length)return h.map(c=>({type:'attack',c}))
  const ranks=onTable(s).map(rank)
  return [{type:'pass'},...h.filter(c=>s.pairs.length<s.cap&&ranks.includes(rank(c))).map(c=>({type:'attack',c}))]
}
function endRound(s){
  const pile=onTable(s)
  if(s.taking&&!s.left[s.def]){
    s.hands[s.def].push(...pile)
    s.known[s.def].push(...pile)
  }else s.discard.push(...pile)
  const order=ids(s).map(j=>(s.first+j)%s.n).filter(i=>i!==s.def)
  order.push(s.def)
  for(const i of order){
    if(s.left[i]||s.out.includes(i))continue
    const h=s.hands[i]
    while(h.length<6&&s.deck.length){
      const c=s.deck.pop()
      h.push(c)
      if(c===s.bottom)s.known[i].push(c)
    }
    ordered(h,s.trump)
    if(!h.length)s.out.push(i)
  }
  s.pairs=[]
  const still=ids(s).filter(i=>hasCards(s,i))
  if(still.length<=1)return finish(s,!still.length)
  return begin(s,!s.taking&&hasCards(s,s.def)?s.def:successor(s,s.def))
}
function route(s,after){
  if(!s.taking&&s.pairs.some(p=>p.cover===null)){s.turn=s.def;return s}
  const i=next(s,after,j=>j!==s.def&&hasCards(s,j)&&!s.pass.includes(j))
  if(i<0||s.pairs.length>=s.cap)return endRound(s)
  s.turn=i
  return s
}
export function apply(s,a){
  if(!validAction(a,legal(s)))throw Error('Invalid Durak action')
  return play(s,a)
}
function play(s,a){
  const i=s.turn,c=a.c
  if(c!=null){
    s.hands[i].splice(s.hands[i].indexOf(c),1)
    s.known[i]=s.known[i].filter(k=>k!==c)
    s.pass=[]
  }
  if(a.type==='pass'){s.pass.push(i);return route(s,i)}
  if(a.type==='take')s.taking=true
  if(a.type==='transfer'){
    s.lead=i
    s.def=successor(s,i)
    s.cap=Math.min(6,s.hands[s.def].length)
  }
  if(a.type==='transfer'||a.type==='attack')s.pairs.push({attack:c,cover:null})
  if(a.type==='cover')s.pairs.find(p=>p.attack===a.target).cover=c
  return route(s,(s.lead+s.n-1)%s.n)
}
export function timeout(s){
  return apply(s,legal(s)[0])
}
export function leave(s,i){
  if(!Number.isInteger(i)||i<0||i>=s.n||s.winner!==null||s.left[i]||s.out.includes(i))return s
  s.quit.push(i);s.left[i]=true;s.dead.push(...s.hands[i]);s.hands[i]=[];s.known[i]=[]
  const active=ids(s).filter(j=>!s.left[j]&&!s.out.includes(j))
  if(active.length<=1)return finish(s)
  if(!s.pairs.length){
    const lead=s.lead===i?successor(s,i):s.lead
    return begin(s,lead)
  }
  if(i===s.def){s.taking=true;return endRound(s)}
  return s.turn===i?route(s,i):s
}

// Once the stock is exhausted heads-up, the other hand follows exactly
// from public discards. Search only reconstructions of that observation.
function infer(s){
  const visible=new Set([...s.hands.flat(),...onTable(s),...s.discard,...s.known.flat()])
  if(s.stock&&s.bottom!=null)visible.add(s.bottom)
  return list(36).map(i=>i+16).filter(c=>!visible.has(c))
}
function solve(s,actions,unknown,level,budgetMs){
  const me=s.turn,other=next(s,me,i=>s.counts[i]>0)
  const init={...s,deck:[],repeats:{},hands:s.hands.map((h,i)=>i===other?[...s.known[i],...unknown]:h)}
  delete init.counts
  const quick=budgetMs<=1,stop=Date.now()+Math.max(1,budgetMs-2)
  const limit=quick?(level===6?72:18):level===6?16000:2400
  let nodes=0
  const expired=()=>nodes>=limit||(!quick&&Date.now()>=stop)
  function search(x,d,alpha,beta){
    nodes++
    // The first player out is the displayed winner, but everyone who
    // empties their hand escapes the last-place loss, even after seat 3+.
    if(x.winner!==null)return x.winner===-1?0:x.winners.includes(me)?500+d:-500-d
    if(!d||expired()){
      const v=i=>x.hands[i].reduce((p,c)=>p+1.8-weight(c,x.trump)/20,0)
      return v(other)-v(me)+(x.def===me?-1:1)*.75
    }
    const maximize=x.turn===me
    let best=maximize?-Infinity:Infinity
    for(const a of legal(x)){
      const value=search(play(structuredClone(x),a),d-1,alpha,beta)
      if(maximize){best=Math.max(best,value);alpha=Math.max(alpha,best)}
      else{best=Math.min(best,value);beta=Math.min(beta,best)}
      if(alpha>=beta||expired())break
    }
    return best
  }
  let answer=actions[0]
  for(let depth=1;depth<=(level===6?36:12)&&!expired();depth++){
    let best=-Infinity,choice=answer,base=-Infinity
    for(const a of actions){
      const v=search(play(structuredClone(init),a),depth-1,best,Infinity)
      if(expired())return answer
      if(a===answer)base=v
      if(v>best){best=v;choice=a}
    }
    if(best>=500||base<=-500||(!quick&&depth>=5))answer=choice
    if(best>=500)break
  }
  return answer
}
export function bot(s,level,rng=Math.random,budgetMs=100){
  const moves=legal(s)
  if(moves.length<2)return moves[0]
  if(level===1||rng()<[0,0,.32,.18,.105,.037,0][level])return pick(moves,rng)
  const h=s.hands[s.turn],unknown=infer(s)
  const score=m=>{
    if(m.type==='pass')return level>=3&&s.stock>6?-17:-60
    if(m.type==='take')return level>=4&&s.stock>6?-21:-60
    let v=-weight(m.c,s.trump)
    if(level>=3){
      const copies=h.filter(c=>rank(c)===rank(m.c)).length-1
      if(m.type==='attack')v+=copies*(s.stock<4?5:2)
      if(m.type==='transfer')v+=10
      if(m.type==='cover')v-=copies*1.6
    }
    if(level>=4&&m.type==='attack'&&!s.taking){
      const known=s.known[s.def]
      const prob=unknown.filter(c=>covers(m.c,c,s.trump)).length/Math.max(1,unknown.length)
      const forced=known.some(c=>covers(m.c,c,s.trump))?0:(1-prob)**Math.max(0,s.counts[s.def]-known.length)
      v+=forced*(s.stock?6:20)
      if(s.variant==='transfer'&&known.some(c=>rank(c)===rank(m.c)))v-=4
      if(level>=5&&s.stock<10&&!known.some(c=>suit(c)===suit(m.c)&&rank(c)>rank(m.c))){
        const same=unknown.filter(c=>suit(c)===suit(m.c)&&rank(c)>rank(m.c)).length
        v+=2*(1-same/Math.max(1,unknown.length))**s.counts[s.def]
      }
    }
    if(level>=5&&m.type==='attack'&&s.taking&&!s.stock)v+=4
    if(level>=5&&m.type==='cover'){
      const danger=s.known.flatMap((k,i)=>s.turn===i?[]:k).filter(c=>rank(c)===rank(m.c)).length
      v-=danger*2
      if(s.pairs.some(p=>rank(p.attack)===rank(m.c)))v+=1.5
      if(level===6){
        const remaining=s.pairs.filter(p=>p.cover===null&&p.attack!==m.target)
        const possible=(pairs,hand)=>!pairs.length||hand.some(c=>covers(pairs[0].attack,c,s.trump)&&possible(pairs.slice(1),hand.filter(d=>d!==c)))
        if(!possible(remaining,h.filter(c=>c!==m.c)))v-=70
      }
    }
    return v
  }
  const sorted=moves.map(m=>[m,score(m)]).sort((a,b)=>b[1]-a[1]).map(pair=>pair[0])
  if(level>=5&&!s.stock&&!s.quit.length&&s.counts.filter(Boolean).length===2&&
      s.counts.reduce((a,b)=>a+b)<=(level===6?18:10))return solve(s,sorted,unknown,level,budgetMs)
  return sorted[0]
}
export function label(a,lang){
  const t=local(lang)
  return ({take:t('Беру','Take'),pass:t('Пас','Pass'),transfer:t('Перевод ','Transfer ')+cardName(a.c),attack:cardName(a.c),cover:cardName(a.c)+t(' бьёт ',' beats ')+cardName(a.target)})[a.type]||''
}
export function render(root,s,ctx){
  const t=local(ctx.lang),me=ctx.seat,moves=ctx.active?legal(s):[],h=s.hands[me]||[]
  const step=s.taking?t('Подкинуть','Throw in'):s.turn===s.def?t('Защита','Defend'):s.pairs.length?t('Подкинуть','Throw in'):t('Атака','Attack')
  const selected=moves.filter(a=>a.c!=null&&a.c===ctx.ui.durak)
  const opponents=ids(s).filter(i=>i!==me).map(i=>`<div class="drPlayer ${s.turn===i?'drAct':''}"><b>${names(ctx,i)}</b>
    <span>${s.left[i]?t('Вышел','Left'):s.out.includes(i)?'✓':(i===s.def?'♢ ':'')+'▣ '+s.counts[i]}</span></div>`).join('')
  const pairs=s.pairs.map(p=>`<span class="drPair">${card(p.attack)}${p.cover===null?'':card(p.cover)}</span>`).join('')
  const hand=h.map(c=>{
    const available=moves.some(a=>a.c===c)
    return `<span class="${available?'drCan':''} ${selected.length&&ctx.ui.durak===c?'drChosen':''}">${card(c,available?'data-dc="'+c+'"':'')}</span>`
  }).join('')
  const buttons=(selected.length?selected:moves.filter(a=>a.c==null)).map(a=>`<button class="${a.c!=null?'primary':''}" data-da="${moves.indexOf(a)}">${label(a,ctx.lang)}</button>`).join('')
  root.innerHTML=table(ctx,`
    <div class="surface drTable">
      <div class="line">${opponents}</div>
      <div class="line drInfo caption">
        <span class="${s.trump===1||s.trump===2?'drRed':'gold'}">${t('Козырь','Trump')} ${s.stock?cardName(s.bottom):marks[s.trump]}</span>
        <span>${t('Колода','Stock')} ${s.stock}</span>
        <span>${t('Отбой','Discard')} ${s.discard.length}</span>
      </div>
      <div class="line drPlay">
        ${pairs||`<span class="drDeck">${s.stock?card(-1)+card(s.bottom):'<b class="gold">'+marks[s.trump]+'</b>'}</span>`}
      </div>
      <div class="line"><span class="gold">${s.winner===null?step+' · '+s.pairs.length+'/'+s.cap:t('Итог','Result')}</span>${s.taking?t('Берёт','Taking'):''}</div>
    </div>
    <div class="drHand ${h.length>6?'drMany':''}">${hand}</div>
    ${buttons?'<div class="controls">'+buttons+(selected.length?'<button data-cancel>'+t('Назад','Back')+'</button>':'')+'</div>':''}`,
    `.felt .drPlayer{display:flex;align-items:center;gap:5px;border-radius:15px;padding:6px 10px;background:#052822;border:1px solid #fff2;max-width:100%}
    .felt .drPlayer b{max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .felt .drPlayer span{color:#ecd1a0}
    .felt .drAct{background:#594423;border-color:#edcb87}
    .felt .drInfo{margin:10px 0}.felt .drRed{color:#ffaea5}
    .felt .drPlay{min-height:calc(var(--ch) * 1.5);margin:8px auto 14px;max-width:760px}
    .felt .drPair{display:flex;align-items:flex-start;height:calc(var(--ch) * 1.42)}
    .felt .drPair .vcard+.vcard{margin-left:calc(var(--cw)*-.65);margin-top:calc(var(--ch)*.4);transform:rotate(6deg)}
    .felt .drDeck{display:flex;align-items:center;font-size:2em}.felt .drTrump{display:grid;place-items:center;border-radius:50%;width:2.2em;height:2.2em;border:1px solid #d9c59080;box-shadow:0 0 0 5px #08292455,0 0 0 6px #d9c59055;font:normal 1.35em Georgia}
    .felt .drDeck .vcard:last-child{transform:rotate(18deg);margin-left:calc(var(--cw)*-.22)}
    .felt .drHand{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;padding-top:8px}
    .felt .drHand .drCan>.vcard{box-shadow:0 0 0 2px #ebc977,0 4px 10px #0007;cursor:pointer}
    .felt .drHand .drCan>.vcard:hover,.felt .drHand .drChosen>.vcard{transform:translateY(-6px);box-shadow:0 0 0 3px #98eeca}
    .felt .drMany{--cw:clamp(36px,min(11vw,7dvh),66px);--ch:calc(var(--cw)*1.38);max-height:calc(var(--ch)*2 + 36px);overflow:auto;padding-bottom:8px}
    @media(max-width:500px){.felt .drTable{--cw:clamp(32px,10vw,49px);--ch:calc(var(--cw)*1.45)}.felt .drPlayer{padding:5px 7px;font-size:13px}.felt .drHand{gap:5px}.felt .drPlayer b{max-width:90px}}
    @media(max-height:500px){.felt .drPlay{margin:2px auto;min-height:64px}.felt .drInfo{margin:3px 0}}`)
  root.querySelectorAll('[data-dc]').forEach(btn=>{btn.onclick=()=>{
    const c=Number(btn.dataset.dc),choices=moves.filter(a=>a.c===c)
    if(choices.length===1){ctx.ui.durak=null;ctx.send(choices[0])}
    else{ctx.ui.durak=c;ctx.redraw()}
  }})
  root.querySelectorAll('[data-da]').forEach(btn=>{btn.onclick=()=>{ctx.ui.durak=null;ctx.send(moves[Number(btn.dataset.da)])}})
  const cancel=root.querySelector('[data-cancel]')
  if(cancel)cancel.onclick=()=>{ctx.ui.durak=null;ctx.redraw()}
}
