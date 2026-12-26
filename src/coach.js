import {games} from './games.js'

// All analysis runs in the worker on the same seat-filtered snapshot as the UI.
// Compare consequences only for perfect-information positions with no new roll.
export function advice(id,s,played=null){
 const g=games[id],action=g.bot(structuredClone(s),6,Math.random,250)
 const after=id==='chess'||id==='checkers'||id==='nardy'&&action.type==='move'||id==='pool'
  ?g.apply(structuredClone(s),action):null
 const label=['ru','en'].map(l=>g.label(action,l,after))
 if(!played)return {label,action}
 const p=s.turn,q=1-p
 const explain=(ru,en)=>({label,reason:[ru,en]})
 if(after?.winner===p)return explain('Этот ход сразу приносит победу.','This move wins immediately.')
 if(id==='chess'){
  const count=v=>games.chess.legal(v).length
  const mate=v=>games.chess.legal(v).find(a=>games.chess.apply(v,a).reason==='mate')
  const loss=mate(played)
  if(loss&&!mate(after)){
   const reply=games.chess.apply(played,loss).history.at(-1)
   return explain('После вашего хода у соперника есть мат в один ход — '+reply+'. Предложенный ход его предотвращает.','Your move allows mate in one with '+reply+'. The suggestion prevents it.')
  }
  const wc=count(after),pc=count(played)
  const line=label[0].includes('+')?['Шах. ','Check. ']:label[0].includes('x')?['Взятие. ','Capture. ']:['','']
  return explain(line[0]+'Число легальных ответов после вашего хода — '+pc+', после хода тренера — '+wc+'. Поиск учитывает материал и безопасность короля.',line[1]+'Legal replies after your move · '+pc+'. After the suggestion · '+wc+'. The search weighs material and king safety.')
 }
 if(id==='nardy'){
  if(!after)return explain('Счёт матча '+s.score.join('–')+', куб ×'+s.cube+'. До броска результат костей неизвестен.','Match score '+s.score.join('–')+', cube ×'+s.cube+'. The dice are unknown before rolling.')
  const metrics=v=>{
   let distance=v.bar[p]*25,blocked=0,single=0
   for(let i=0;i<24;i++){
    const n=v.pts[p?(v.variant==='long'?(i+12)%24:23-i):i]*(p?-1:1)
    if(n>0)distance+=n*(24-i)
    if(n>=(v.variant==='long'?1:2))blocked++
    if(n===1)single++
   }
   return [distance,blocked,single,v.bar[q],v.off[p]]
  }
  const keys=[['До финиша в очках','Pips to go'],['Закрытые пункты','Blocked points'],['Одиночные шашки','Single checkers'],['Соперник на баре','Opposing checkers on the bar'],['Снятые шашки','Checkers off']]
  const a=metrics(played),b=metrics(after)
  const data=[0,1].map(l=>a.map((n,i)=>n!==b[i]&&(i!==2||s.variant==='short')?keys[i][l]+' '+n+' → '+b[i]:'').filter(Boolean).join(' · '))
  if(data[0])return explain('Ваш ход и вариант тренера. '+data[0]+'.','Your move compared with the suggestion. '+data[1]+'.')
  return explain('Снято '+b[4]+', до финиша '+b[0]+' очков. При одинаковом темпе тренер сравнивает блокады и возможные ответы.','Off '+b[4]+', pips to go '+b[0]+'. With equal progress the engine compares blocks and replies.')
 }
 if(id==='checkers'){
  const give=s.variant==='giveaway'
  const replies=v=>games.checkers.legal(v).reduce((n,m)=>Math.max(n,m.take.length),0)
  return explain('Взято шашек за ход — '+played.last.take.length+', в предложенной серии — '+after.last.take.length+'. За ответ соперник может снять до '+replies(after)+'. '+(give?'В поддавках выгодно отдать свои шашки.':'Проверьте, останется ли дамка под ударом.'),'Captures played · '+played.last.take.length+'. Suggested route · '+after.last.take.length+'. Maximum reply captures · '+replies(after)+'. '+(give?'Giving away pieces helps in this variant.':'Check whether a king is exposed.'))
 }
 if(id==='poker'){
  const cost=Math.min(s.stacks[p],Math.max(s.bet,...s.bets)-s.bets[p]),pot=s.paid.reduce((a,b)=>a+b,0)
  const equity=Math.round(100*cost/(pot+cost||1))+'%'
  return explain('В банке '+pot+', доплата '+cost+'. Без будущих ставок для колла нужно около '+equity+' банка с учётом доплаты. Оценка не учитывает отдельные побочные банки.','Pot '+pot+', call '+cost+'. With no future bets a call needs about '+equity+' equity, ignoring separate side pots.')
 }
 if(id==='domino'){
  const count=s.hands[p].length
  return explain('На руке '+count+', в базаре '+s.stock+'. '+(action.c!=null?'Эта кость снимает с руки '+(Math.floor(action.c/7)+action.c%7)+' очков.':'Ход зависит от доступных концов цепочки.'),'Tiles in hand '+count+', in stock '+s.stock+'. '+(action.c!=null?'This tile removes '+(Math.floor(action.c/7)+action.c%7)+' pips from your hand.':'Play depends on the open ends.'))
 }
 if(id==='durak'){
  const trumps=s.hands[p].filter(c=>(c&3)===s.trump).length
  return explain('Козырей на руке '+trumps+', карт в колоде '+s.stock+'. '+(action.c!=null&&(action.c&3)===s.trump?'Этот вариант расходует козырь.':'Вариант сохраняет имеющиеся козыри.'),'Trumps in hand '+trumps+', cards in stock '+s.stock+'. '+(action.c!=null&&(action.c&3)===s.trump?'This play spends a trump.':'This play saves your trumps.'))
 }
 if(id==='sea'){
  const marks=s.boards[q].filter(v=>v===2).length
  return explain('Осталось кораблей '+s.remaining[q].length+', открытых попаданий '+marks+'. '+(marks?'Проверьте продолжение раненого корабля.':'Бот оценивает размещения оставшихся кораблей.'),'Ships left '+s.remaining[q].length+', unresolved hits '+marks+'. '+(marks?'Follow up on a hit.':'The search considers possible ship positions.'))
 }
 if(id==='pool'){
  const line=v=>v.last?.foul?['фол','foul']:['забито '+(v.last?.pots?.length||0),'potted '+(v.last?.pots?.length||0)]
  return explain('Ваш удар — '+line(played)[0]+'. Модель тренера — '+line(after)[0]+'.','Your shot · '+line(played)[1]+'. Simulated shot · '+line(after)[1]+'.')
 }
 return {label}
}
