import {list,rank,suit,sum,pick,next,shuffle,local,range,names,card,table,validAction} from './table.js'

export const title=['Покер','Poker']
export const variants={holdem:['Техасский холдем','Texas Hold’em'],omaha:['Омаха хай','Omaha High']}
export const seats=[2,9]
export function options(variant,lang){
  const t=local(lang), menu=(key,label,values)=>({key,label,values:values.map(v=>[v,String(v)])})
  return [{key:'mode',label:t('Формат','Format'),values:[['free',t('Свободная игра','Free play')],['tournament',t('Турнир','Tournament')]]},
    menu('stack',t('Фишки','Chips'),[1000,500,2000,5000]),
    {key:'blind',label:t('Блайнды','Blinds'),values:[20,10,50,100].map(v=>[v,v/2+' / '+v])},
    menu('timer',t('Секунд на ход','Seconds per move'),[30,15,60,90]),
    menu('hands',t('Раздач в свободной игре','Free play hands'),[1,5,10,20]),
    menu('growth',t('Турнир · удвоение каждые N раздач','Tournament · hands per level'),[5,3,10,20])]
}
export function rules(v,lang){
  const t=local(lang)
  return (v==='omaha'?t('Омаха хай. Четыре закрытые карты. Для комбинации обязательны ровно две свои и три общие. ','Omaha High. Four hole cards. Use exactly two hole cards and three community cards. '):t('Холдем. Две закрытые карты. Выберите лучшие пять из семи, можно играть доску. ','Hold’em. Two hole cards. Make the best five of seven, including playing the board. '))+
  t('Безлимитная игра. До флопа первым ходит игрок после большого блайнда, затем каждый круг начинает первый активный после дилера D. Вдвоём дилер ставит малый блайнд. Минимальное повышение равно последнему полному повышению. Короткий олл-ин сам по себе не возобновляет право повышать. По времени — чек или пас. Кнопка «Сдаться» сбрасывает карты даже после олл-ина и завершает участие в матче. На вскрытии сравниваются старшая карта, пара, две пары, тройка, стрит, флеш, фулл-хаус, каре, стрит-флеш. Каждый банк делят только его участники, нечётная фишка идёт первому победителю после D. В свободной игре вне раздачи можно бесплатно восстановить стек. Побеждает лучший чистый результат за выбранное число раздач. Турнир идёт до одного оставшегося игрока с удвоением блайндов. Все фишки виртуальные, без денежной ценности.',
    'No limit. Action starts after the big blind before the flop and after the dealer D on later streets. Heads-up D posts the small blind. Minimum raise is the last full increment. A short all-in alone does not reopen betting. Timeout checks or folds. Resigning folds the hand even after an all-in and ends your participation in the match. Hands from low to high are high card, pair, two pair, trips, straight, flush, full house, quads and straight flush. Only eligible players share each pot, odd chips go clockwise after D. In free play top up for free between hands. Best net result after the selected hands wins. In tournaments blinds double until one player remains. Virtual chips have no monetary value.')
}

const handsRu=['Старшая карта','Пара','Две пары','Тройка','Стрит','Флеш','Фулл-хаус','Каре','Стрит-флеш']
const handsEn=['High card','Pair','Two pair','Trips','Straight','Flush','Full house','Quads','Straight flush']
const unit=1<<20
function straight(mask) {
  if(mask&16384)mask|=2
  let x=mask & (mask<<1) & (mask<<2) & (mask<<3) & (mask<<4)
  return x ? 31-Math.clz32(x):0
}
function top(mask,n) {
  let value=0
  for(let i=0;i<n;i++){
    const r=31-Math.clz32(mask)
    value=value*16+r
    mask^=1<<r
  }
  return value
}
// One category nibble, then five ranks in descending tie-break priority.
export function evaluate(cards){
  let single=0,pair=0,trips=0,quads=0
  const suits=[0,0,0,0],counts=[0,0,0,0]
  for(let i=0;i<cards.length;i++){
    const c=cards[i],b=1<<rank(c),f=suit(c)
    quads|=trips&b;trips|=pair&b;pair|=single&b;single|=b
    suits[f]|=b;counts[f]++
  }
  let flush=0
  for(let i=0;i<4;i++)if(counts[i]>=5)flush=suits[i]
  const sf=straight(flush)
  if(sf)return 8*unit+sf
  if(quads)return 7*unit+top(quads,1)*16+top(single^quads,1)
  if(trips){
    const r=top(trips,1),other=pair^(1<<r)
    if(other)return 6*unit+r*16+top(other,1)
  }
  if(flush)return 5*unit+top(flush,5)
  const str=straight(single)
  if(str)return 4*unit+str
  if(trips)return 3*unit+top(trips,1)*256+top(single^trips,2)
  if(pair&(pair-1)){
    const two=top(pair,2)
    return 2*unit+two*16+top(single^(1<<(two>>4))^(1<<(two&15)),1)
  }
  if(pair)return unit+top(pair,1)*4096+top(single^pair,3)
  return top(single,5)
}
export function best(hole,board){
  if(hole.length===2)return evaluate(hole.concat(board))
  let value=-1
  const five=[0,0,0,0,0]
  for(let a=0;a<3;a++)for(let b=a+1;b<4;b++){
    five[0]=hole[a];five[1]=hole[b]
    for(let c=0;c<board.length-2;c++)for(let d=c+1;d<board.length-1;d++)for(let e=d+1;e<board.length;e++){
      five[2]=board[c];five[3]=board[d];five[4]=board[e]
      value=Math.max(value,evaluate(five))
    }
  }
  return value
}

const indices=s=>list(s.n)
const canAct=(s,i)=>!s.folded[i]&&s.stacks[i]>0
const contenders=s=>indices(s).filter(i=>!s.folded[i])
const advance=(s,i)=>next(s,i,j=>!s.left[j]&&s.stacks[j]>0)
const callTo=s=>Math.max(s.bet,...s.bets)
const put=(s,i,v)=>{
  const chips=Math.min(v,s.stacks[i])
  s.stacks[i]-=chips
  s.bets[i]+=chips
  s.paid[i]+=chips
}
export function create(o={},rng=Math.random){
  const n=range(o.n,2,9),stack=range(o.stack,20,100000,1000),blind=range(o.blind,2,1000,20)
  const s={n,variant:o.variant==='omaha'?'omaha':'holdem',mode:o.mode==='tournament'?'tournament':'free',
    timer:range(o.timer,5,180,30),stack,blind,growth:range(o.growth,1,50,5),hands:range(o.hands,1,50,1),
    hand:0,stacks:Array(n).fill(stack),buyins:Array(n).fill(stack),left:Array(n).fill(false),
    eliminated:[],dealer:Math.floor(rng()*n),winner:null,net:Array(n).fill(0)}
  return deal(s,rng)
}
function deal(s,rng){
  if(s.hand){
    // In heads-up play the button is also the small blind. Rotate the big
    // blind first so the last big blind never has to post twice in a row
    // when the previous dealer or small blind has been eliminated.
    const headsUp=indices(s).filter(i=>!s.left[i]&&s.stacks[i]>0).length===2
    s.dealer=headsUp?advance(s,advance(s,s.bbSeat)):advance(s,s.dealer)
  }
  s.hand++
  const deck=shuffle(list(52),rng)
  s.phase='play'
  s.bb=s.mode==='free'?s.blind:Math.min(s.stack*s.n,s.blind*2**Math.min(20,Math.floor((s.hand-1)/s.growth)))
  s.board=[];s.pots=[];s.scores=[];s.gains=[]
  s.folded=s.stacks.map((v,i)=>!v||s.left[i])
  s.holes=s.folded.map(f=>f?[]:deck.splice(- (s.variant==='omaha'?4:2)))
  s.deck=deck
  s.paid=Array(s.n).fill(0)
  s.bets=Array(s.n).fill(0)
  s.seen=Array(s.n).fill(-1)
  s.bet=s.lastRaise=s.bb
  s.sbSeat=contenders(s).length===2?s.dealer:advance(s,s.dealer)
  s.bbSeat=advance(s,s.sbSeat)
  put(s,s.sbSeat,Math.floor(s.bb/2)); put(s,s.bbSeat,s.bb)
  return proceed(s,s.bbSeat)
}
function community(s){
  s.board.push(...s.deck.splice(s.board.length?-1:-3))
}
function proceed(s,after){
  while(contenders(s).length>1){
    const active=indices(s).filter(i=>canAct(s,i))
    if(active.length===1)s.bet=Math.max(...s.bets)
    const turn=next(s,after,i=>canAct(s,i)&&(s.bets[i]<s.bet||(active.length>1&&s.seen[i]<0)))
    if(turn>=0){s.turn=turn;return s}
    if(s.board.length===5)break
    community(s)
    s.bet=0;s.bets.fill(0);s.seen.fill(-1);s.lastRaise=s.bb
    after=s.dealer
  }
  return settle(s)
}
// Layers include dead money. A one-player layer returns an uncalled bet.
// For odd pots pay one extra chip clockwise starting left of the button.
export function split(paid,folded,scores,dealer){
  const pots=[],gains=paid.map(()=>0),n=paid.length
  const ids=list(n).map(j=>(dealer+j+1)%n)
  let prev=0
  for(const cap of [...new Set(paid)].sort((a,b)=>a-b)){
    if(!cap)continue
    const contributors=ids.filter(i=>paid[i]>=cap)
    const size=(cap-prev)*contributors.length
    let eligible=contributors.filter(i=>!folded[i])
    if(contributors.length===1)eligible=contributors
    else if(!eligible.length)eligible=ids.filter(i=>!folded[i])
    const max=Math.max(...eligible.map(i=>scores[i]))
    const winners=eligible.filter(i=>scores[i]===max)
    winners.forEach((i,j)=>{gains[i]+=Math.floor(size/winners.length)+(j<size%winners.length?1:0)})
    pots.push({size,winners,refund:contributors.length===1})
    prev=cap
  }
  return {pots,gains}
}
function settle(s){
  const reveal=contenders(s).length>1
  s.scores=s.holes.map((h,i)=>reveal&&!s.folded[i]?best(h,s.board):-1)
  const {gains,pots}=split(s.paid,s.folded,s.scores,s.dealer)
  s.pots=pots;s.gains=gains
  const initial=s.stacks.map((v,i)=>v+s.paid[i])
  gains.forEach((v,i)=>{s.stacks[i]+=v;s.net[i]=s.stacks[i]-s.buyins[i]})
  s.paid.fill(0);s.bets.fill(0);s.bet=0
  const gone=indices(s).filter(i=>!s.eliminated.includes(i)&&(s.left[i]||(!s.stacks[i]&&s.mode==='tournament')))
  s.eliminated.push(...gone.sort((a,b)=>initial[a]-initial[b]))
  const available=indices(s).filter(i=>!s.eliminated.includes(i))
  if(available.length<2 || (s.mode==='free'&&s.hand>=s.hands) || s.hand>=500)return finish(s)
  s.phase='break'
  s.queue=available.filter(i=>s.mode==='free'&&s.stacks[i]<s.stack)
  if(!s.queue.length)s.queue.push(advance(s,s.dealer))
  s.turn=s.queue[0]
  return s
}
function finish(s){
  const values=s.mode==='free'?s.net:s.stacks
  const live=indices(s).filter(i=>!s.eliminated.includes(i)).sort((a,b)=>values[b]-values[a])
  s.places=live.concat(s.eliminated.slice().reverse())
  s.winners=live.filter(i=>values[i]===values[live[0]])
  s.winner=s.winners.length===1?live[0]:-1
  if(s.winner<0)s.winners=[]
  s.phase='over'
  return s
}

export function view(s,seat){
  const {deck,holes,...common}=s
  return {...common,holes:holes.map((h,i)=>i===seat||s.scores[i]>=0?h.slice():[])}
}
function limits(s){
  const i=s.turn,bet=callTo(s),max=s.bets[i]+s.stacks[i],min=bet+s.lastRaise
  const reopen=s.seen[i]===-1||bet-s.seen[i]>=s.lastRaise
  return {bet,max,min,raise:reopen&&max>bet&&indices(s).some(j=>j!==i&&canAct(s,j))}
}
export function legal(s){
  if(s.winner!==null)return []
  const i=s.turn
  if(s.phase==='break'){
    const moves=[{type:'next'}]
    if(s.mode==='free'&&s.stacks[i]<s.stack)moves.push({type:'refill'})
    return moves
  }
  const {bet,max,min,raise}=limits(s)
  const moves=bet>s.bets[i]?[{type:'fold'},{type:'call'}]:[{type:'check'}]
  if(raise){
    const pot=sum(s.paid)+bet-s.bets[i]
    const amounts=[min,bet+Math.floor(pot/2),bet+pot,max]
    for(const to of new Set(amounts))if(to>=min&&to<max)moves.push({type:'raise',to})
    moves.push({type:'allin'})
  }
  return moves
}
function nextHand(s,rng){
  s.queue=s.queue.filter(i=>!s.left[i])
  if(s.queue.length){s.turn=s.queue[0];return s}
  if(indices(s).filter(i=>!s.left[i]&&s.stacks[i]>0).length<2)return finish(s)
  return deal(s,rng)
}
export function apply(s,a,rng=Math.random){
  if(s.winner!==null)throw Error('Game over')
  const i=s.turn
  if(s.phase==='break'){
    if(!validAction(a,legal(s)))throw Error('Invalid action')
    if(a.type==='refill'){
      s.buyins[i]+=s.stack-s.stacks[i]
      s.stacks[i]=s.stack
    }
    s.queue.shift()
    return nextHand(s,rng)
  }
  const {bet,max,min,raise}=limits(s)
  if(a?.type==='raise'){
    if(!raise||!Number.isSafeInteger(a.to)||a.to<min||a.to>=max||Object.keys(a).length!==2)throw Error('Invalid raise')
  } else if(!validAction(a,legal(s)))throw Error('Invalid action')
  if(a.type==='fold')s.folded[i]=true
  if(a.type==='call')put(s,i,bet-s.bets[i])
  if(a.type==='raise'||a.type==='allin'){
    const to=a.type==='raise'?a.to:max
    put(s,i,to-s.bets[i])
    s.lastRaise=Math.max(s.lastRaise,to-bet)
    s.bet=to
  }
  s.seen[i]=s.bet
  return proceed(s,i)
}
export function timeout(s,rng=Math.random){
  return apply(s,legal(s)[0],rng)
}
export function leave(s,i,rng=Math.random){
  if(s.winner!==null||!Number.isInteger(i)||i<0||i>=s.n||s.left[i])return s
  s.left[i]=true
  if(!s.eliminated.includes(i))s.eliminated.push(i)
  if(s.phase==='break')return nextHand(s,rng)
  // A deliberate match resignation (unlike a disconnect) releases the
  // player's claim to every pot even if they have no chips left to act.
  s.folded[i]=true
  return proceed(s,(s.turn+s.n-1)%s.n)
}

function starting(h){
  let best=0,second=0
  for(let i=0;i<h.length-1;i++)for(let j=i+1;j<h.length;j++){
    const a=rank(h[i]),b=rank(h[j]),pair=a===b
    const v=pair?.52+a*.024:.15+(a+b)*.018+(suit(h[i])===suit(h[j])?.055:0)+(Math.abs(a-b)===1?.035:0)
    if(v>best){second=best;best=v}else if(v>second)second=v
  }
  return h.length===2?best:(best+second)/2
}
// Sample unknown holdings without replacement. Range weights depend only
// on observed commitments and public cards, never on the live deck.
function equity(s,rng,level,budgetMs){
  const me=s.holes[s.turn], rivals=contenders(s).filter(i=>i!==s.turn)
  const all=list(52).filter(c=>!me.includes(c)&&!s.board.includes(c))
  const size=me.length,fast=budgetMs<=1
  const trials=(fast?[0,0,0,7,11,21,42]:[0,0,0,48,180,560,2800])[level]
  const stop=Date.now()+Math.max(1,budgetMs-2)
  const pressure=rivals.map(i=>Math.min(.7,Math.max(0,Math.log2(Math.max(1,s.paid[i]/s.bb))*.105)))
  let points=0,count=0
  while(count<trials){
    if(!fast&&count>0&&Date.now()>=stop)break
    const deck=all.slice(),draw=()=>{
      const j=Math.floor(rng()*deck.length),v=deck[j]
      deck[j]=deck[deck.length-1]
      deck.length--
      return v
    }
    const villains=[]
    for(let j=0;j<rivals.length;j++){
      let h
      for(let attempt=0;;attempt++){
        h=Array.from({length:size},draw)
        if(level<5||attempt>=level-4||pressure[j]<=0)break
        const str=starting(h)
        if(str>=.48+pressure[j]*.3 || rng()>=pressure[j])break
        if(level>=6&&s.board.length>=3&&best(h,s.board)>=2*unit)break
        deck.push(...h)
      }
      villains.push(h)
    }
    const board=s.board.slice()
    while(board.length<5)board.push(draw())
    const mine=best(me,board)
    let share=1
    for(const h of villains){
      const v=best(h,board)
      if(v>mine){share=0;break}
      if(v===mine)share++
    }
    points+=share?1/share:0;count++
  }
  // Shrink the accelerated estimate toward neutral to mitigate sampling noise.
  const prior=fast?3:1
  return (points+prior/(rivals.length+1))/(count+prior)
}
export function bot(s,level,rng=Math.random,budgetMs=100){
  const moves=legal(s)
  if(s.phase==='break')return moves.at(-1)
  if(!moves.length)return null
  const find=t=>moves.find(m=>m.type===t)
  const hold=find('check')||find('call'),fold=find('fold')||hold
  if(level===1)return pick(moves,rng)
  const i=s.turn,me=s.holes[i],cost=Math.min(s.stacks[i],s.bet-s.bets[i])
  const size=contenders(s).length
  const pot=sum(s.paid.map(v=>Math.min(v,s.paid[i]+s.stacks[i])))
  const odds=cost/(pot+cost)
  if(level===2){
    const strong=s.board.length?best(me,s.board)>=unit:starting(me)>.48
    if(!strong&&cost>s.bb&&rng()<.55)return fold
    return strong&&rng()<.35?find('raise')||hold:hold
  }
  if(level<6&&rng()<[0,0,0,.13,.065,.018][level])return pick(moves,rng)
  const eq=equity(s,rng,level,budgetMs)
  const late=s.dealer===i
  const edge=eq-1/size
  const caution=s.board.length<5&&level>=4?(.04+(late?0:.02)):0
  if(cost&&eq<odds+caution)return fold
  if(cost>s.bb&&level>=5&&s.board.length===0&&edge<-.09&&odds>.20)return fold
  const value=edge>(level>=5?.12:.20)||eq>.78
  const semi=level>=5&&late&&cost===0&&eq>.30&&s.board.length<5&&size<=3&&s.bet===0
  if(value||semi){
    const {max,min,raise}=limits(s)
    if(!raise)return hold
    const fraction=eq>.82?.90:level>=4?.65:.5
    const want=Math.max(min,s.bet+Math.floor((pot+cost)*fraction))
    if(max<=want || (max-want<=s.bb*2&&value))return find('allin')
    return moves.filter(m=>m.type==='raise').sort((a,b)=>Math.abs(a.to-want)-Math.abs(b.to-want))[0]||hold
  }
  return hold
}

export function label(a,lang){
  const t=local(lang)
  return ({fold:t('Пас','Fold'),call:t('Колл','Call'),check:t('Чек','Check'),allin:t('Олл-ин','All-in'),raise:t('До ','Raise to ')+a.to,next:t('Дальше','Next'),refill:t('Пополнить','Top up')})[a.type]||''
}
export function render(root,s,ctx){
  const t=local(ctx.lang),me=ctx.seat,moves=ctx.active?legal(s):[]
  const scores=ctx.lang==='en'?handsEn:handsRu
  const stage=s.phase==='play'?({0:t('Префлоп','Pre-flop'),3:t('Флоп','Flop'),4:t('Тёрн','Turn'),5:t('Ривер','River')})[s.board.length]:t('Итог','Result')
  const shown=i=>s.holes[i].map(c=>card(c)).join('')
  const shortName=i=>{
    const text=ctx.names?.[i]
    if(typeof text!=='string'||s.n<=4)return names(ctx,i)
    if(text.startsWith('Бот · ')||text.startsWith('Bot · '))return t('Бот ','Bot ')+(i+1)
    return names(ctx,i)
  }
  const others=indices(s).filter(i=>i!==me).map(i=>{
    const badge=s.dealer===i?'D':s.sbSeat===i?'SB':s.bbSeat===i?'BB':''
    const status=s.left[i]?t('Вышел','Left'):s.folded[i]?t('Пас','Fold'):s.scores[i]>=0?scores[Math.floor(s.scores[i]/unit)]:s.bets[i]?'● '+s.bets[i]:s.stacks[i]?'':t('Олл-ин','All-in')
    return `<div class="pp ${s.turn===i&&s.winner==null?'current':''} ${s.folded[i]?'dropped':''}">
      <div><b>${badge?'<em>'+badge+'</em> ':''}${shortName(i)}</b> <strong>${s.stacks[i]}</strong></div>
      ${s.holes[i].length?'<div class="line mini">'+shown(i)+'</div>':''}<small>${status}</small></div>`
  }).join('')
  let controls=''
  for(let j=0;j<moves.length;j++){
    const m=moves[j]
    if(m.type==='raise')continue
    const v=m.type==='call'?Math.min(s.bet-s.bets[me],s.stacks[me]):m.type==='allin'?s.stacks[me]+s.bets[me]:m.type==='refill'?s.stack-s.stacks[me]:0
    const gold=['call','check','next'].includes(m.type)
    controls+=`<button data-m="${j}" class="${gold?'primary':''}">${label(m,ctx.lang)}${v?' '+v:''}</button>`
  }
  if(moves.some(m=>m.type==='raise')){
    const {min,max}=limits(s)
    controls+=`<div class="line"><label class="line">${t('До','To')} <input type="number" inputmode="numeric" aria-label="${t('Повысить до','Raise to')}" min="${min}" max="${max-1}" required step="1" value="${min}"></label>
      <button class="praise">${t('Повысить','Raise')}</button></div>`
  }
  const pots=s.pots.map(p=>(p.refund?t('Возврат ','Return '):'')+p.size+' · '+p.winners.map(i=>names(ctx,i)).join(', ')).join(' / ')
  root.innerHTML=table(ctx,`
    <div class="surface poker">
      <div class="line caption">#${s.hand}${s.mode==='free'?'/'+s.hands:''} · ${stage} · ${Math.floor(s.bb/2)} / ${s.bb}</div>
      <div class="pplayers" style="--cols:${Math.max(1,Math.min(s.n-(me>=0?1:0),s.n>7?4:3))}">${others}</div>
      <div class="line board">${list(5).map(j=>card(s.board[j])).join('')}</div>
      <div class="line gold pot"><i></i> ${s.phase==='play'?t('Банк ','Pot ')+sum(s.paid):pots}</div>
      ${me>=0?`<div class="line"><div class="line">${shown(me)}</div><div>
        <strong>${s.dealer===me?'D · ':''}${t('Вы','You')} · ${s.stacks[me]}</strong>
        <div class="gold">${s.scores[me]>=0?scores[Math.floor(s.scores[me]/unit)]:s.folded[me]?t('Пас','Fold'):s.bets[me]?t('Ставка ','Bet ')+s.bets[me]:''}</div></div></div>`:''}
    </div>
    ${s.phase==='break'&&ctx.active&&s.mode==='free'?`<div class="caption">${t('Между раздачами. Пополнение бесплатно.','Between hands. Top-ups are free.')}</div>`:''}
    ${controls?'<div class="controls">'+controls+'</div>':''}
    <div class="caption">${t('Виртуальные фишки · без денежной ценности','Play chips · no cash value')}</div>`,
    `.felt .pplayers{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:4px;margin:8px auto;max-width:calc(var(--cols)*206px)}
    .felt .pp{background:#061f1cc2;border-radius:12px;border:1px solid #7fb5a650;padding:6px 3px;overflow:hidden;min-width:0}
    .felt .pp b,.felt .pp strong{display:inline-block;max-width:100%;text-overflow:ellipsis;vertical-align:middle;overflow:hidden;white-space:nowrap}
    .felt .pp strong,.felt .pp small{color:var(--gold2)}
    .felt .pp small{display:block;font-size:.9em}
    .felt .pp em{font:700 .8em system-ui;background:#f0dbac;color:#2a2215;padding:1px 4px;border-radius:20px}
    .felt .pp.current{border-color:#f5d58e;background:#574122;box-shadow:0 0 0 1px #f5d58e}
    .felt .pp.dropped{opacity:.68}
    .felt .mini{--cw:clamp(22px,4vw,36px);--ch:calc(var(--cw)*1.3);gap:1px}
    .felt .mini .vcard{font-size:max(11px,calc(var(--cw)*.36))}
    .felt .mini .vcard i{font-size:calc(var(--cw)*.52)}
    .felt .poker .board{margin-top:clamp(8px,2dvh,20px)}
    .felt .poker .line.board{padding:8px 0;border-block:1px solid #ebc9872b}
    .felt .pot{padding:clamp(6px,1.3dvh,16px) 0;font-weight:700}
    .felt .pot>i{width:19px;height:19px;box-shadow:0 2px #8f3834,0 4px #e9bf76;background:#a72e2d;border:3px dashed #fff4cc;border-radius:50%}
    .felt .controls input{width:5.8em;font-size:16px;border-radius:10px;background:#143628;color:var(--ink);border:1px solid #a8996d;padding:8px;min-height:42px}
    .felt .controls+.caption{margin-top:6px}
    @media(max-width:480px){.felt .poker .pp{font-size:13px;padding:3px 2px}.felt .poker .mini{flex-wrap:nowrap;justify-content:center}.felt .mini .vcard+.vcard{margin-left:-6px}.felt .poker .board{flex-wrap:nowrap}.felt .controls button{padding:7px 9px}}
    @media(max-width:370px),(max-height:500px){.felt .poker .line.board{padding:0;border:0}.felt .poker .pplayers{margin-block:3px}.felt .poker .pp{padding-block:2px}}
    @media(max-height:500px){.felt .poker{--cw:32px;--ch:46px}.felt .poker .pp{padding:2px}.felt .poker .pplayers{margin:4px auto}.felt .poker .pot{padding:4px 0}}`)
  root.querySelectorAll('[data-m]').forEach(btn=>{btn.onclick=()=>ctx.send(moves[Number(btn.dataset.m)])})
  const raise=root.querySelector('.praise'),input=root.querySelector('input')
  if(raise){
    raise.onclick=()=>{if(input.reportValidity()&&Number.isSafeInteger(input.valueAsNumber))ctx.send({type:'raise',to:input.valueAsNumber})}
    input.onkeydown=e=>{if(e.key==='Enter')raise.click()}
  }
}
