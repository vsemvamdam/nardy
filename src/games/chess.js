import { Chess } from 'chess.js'
import { Search } from 'js-chess-engine/dist/ai/Search.js'
import { parseFEN } from 'js-chess-engine/dist/utils/fen.js'
import { indexToSquare } from 'js-chess-engine/dist/utils/conversion.js'
import { grid,coord } from './wood.js'
import {endgameIndex} from './endgame-index.js'
import kqk from './kqk.js'
import krk from './krk.js'

export const title=['Шахматы','Chess'], variants={classic:['Классические','Standard']}, seats=[2,2]
export function options(_,lang) {
  const en=lang==='en'
  return [{key:'clock',label:en?'Time control':'Контроль времени',values:[
    ['600+5',en?'Rapid · 10+5':'Рапид · 10+5'],['60+0',en?'Bullet · 1+0':'Пуля · 1+0'],
    ['120+1',en?'Bullet · 2+1':'Пуля · 2+1'],['180+2',en?'Blitz · 3+2':'Блиц · 3+2'],
    ['300+0',en?'Blitz · 5+0':'Блиц · 5+0'],['900+10',en?'Rapid · 15+10':'Рапид · 15+10'],
    ['1800+0',en?'Rapid · 30+0':'Рапид · 30+0'],['3600+30',en?'Classical · 60+30':'Классика · 60+30']]}]
}
export function rules(_,lang) {
  return lang==='en'?
    'White moves first. Select a piece and a marked destination. Protect your king and checkmate the other. Castle by moving the king two squares if neither piece has moved and the king does not cross, start or finish under attack. En passant is available for one reply to a two-square pawn advance. Choose your promotion on the final rank. Stalemate, insufficient material, threefold repetition or 50 moves by each side without a pawn move or capture draw automatically. The clock adds seconds after each move. A flag fall loses unless the opponent cannot mate.':
    'Белые начинают. Выберите фигуру и отмеченное поле. Цель — поставить мат. Для рокировки сдвиньте короля на два поля. Король и ладья не должны были ходить, а начальное, промежуточное и конечное поля короля не могут быть под ударом. Взять на проходе можно только сразу после двойного хода пешки. На последней горизонтали выберите фигуру для превращения. Пат, нехватка материала для мата, троекратное повторение или 50 ходов каждой стороны без взятия и без хода пешкой дают ничью автоматически. Добавление начисляется после хода. Падение флага означает поражение, если у соперника есть материал для мата.'
}
export const view=s=>s
export function create({clock='600+5'}={}) {
  const c=new Chess()
  return {variant:'classic',clock,n:2,turn:0,fen:c.fen(),winner:null,history:[],seen:[c.hash()],last:null}
}
const square=v=>'abcdefgh'[v&7]+(8-(v>>4))
const index=x=>(8-Number(x[1]))*8+'abcdefgh'.indexOf(x[0])
// Pinned chess.js 1.4.0 generates legal 0x88 moves without formatting SAN.
// Format SAN once, when the move is committed. The public API validates it again.
const action=m=>m.promotion?{from:square(m.from),to:square(m.to),promotion:m.promotion}:{from:square(m.from),to:square(m.to)}
export function legal(s) {
  return s.winner===null?(/** @type {import('../search').RawBoard} */ (/** @type {unknown} */ (new Chess(s.fen))))._moves().map(action):[]
}
export function apply(s,a) {
  if(s.winner!==null||!a||!['from','to'].every(k=>typeof a[k]==='string'&&/^[a-h][1-8]$/.test(a[k]))||
    a.promotion!==undefined&&!['q','r','b','n'].includes(a.promotion))throw Error('Illegal chess move')
  const c=new Chess(s.fen), m=c.move({from:a.from,to:a.to,promotion:a.promotion})
  if(m.promotion!==a.promotion)throw Error('Illegal promotion')
  const seen=m.captured||m.piece==='p'?[]:s.seen.slice()
  const fen=c.fen(), key=new Chess(fen).hash()
  seen.push(key)
  const reason=c.isCheckmate()?'mate':c.isStalemate()?'stalemate':c.isInsufficientMaterial()?'material':
    c.isDrawByFiftyMoves()?'fifty':seen.filter(k=>k===key).length>=3?'repeat':''
  return {...s,fen,turn:1-s.turn,seen,history:s.history.concat(m.san),last:{from:m.from,to:m.to},
    winner:reason==='mate'?s.turn:reason?-1:null,reason}
}
export function timeout(s){
  if(s.winner!==null)return s
  const c=new Chess(s.fen), pieces=c.board().flat().filter(x=>x&&x.type!=='k')
  const own=pieces.filter(x=>x.color!==c.turn()), others=pieces.filter(x=>x.color===c.turn())
  const unable=c.isInsufficientMaterial()||!own.length||
    own.length===1&&own[0].type==='n'&&others.every(x=>x.type==='q')||
    own.every(x=>x.type==='b')&&pieces.every(x=>['b','q','r'].includes(x.type))&&
      new Set(pieces.filter(x=>x.type==='b').map(x=>c.squareColor(x.square))).size===1
  return {...s,winner:unable?-1:1-s.turn,reason:unable?'material':'flag'}
}
export const label=(a,_lang,after)=>after?.history?.at(-1)||(a?.from?a.from+'–'+a.to+(a.promotion?'='+a.promotion.toUpperCase():''):'')
export function pgn(s) {
  const result=s.winner===null?'*':s.winner===-1?'1/2-1/2':s.winner===0?'1-0':'0-1'
  return '[Event "VSEM Games"]\n[Site "?"]\n[Date "????.??.??"]\n[Round "-"]\n[White "?"]\n[Black "?"]\n[Result "'+result+'"]\n[TimeControl "'+s.clock+'"]\n\n'+
    s.history.map((m,i)=>(i%2?'':(i/2+1)+'. ')+m).concat(result).join(' ')+'\n'
}
const limit=Symbol('deadline')
const RuntimeSearch=/** @type {typeof import('../search').SearchAdapter} */ (/** @type {unknown} */ (Search))
class BoundedSearch extends RuntimeSearch {
  end=Infinity
  maxNodes=Infinity
  tick(){
    if(this.nodesSearched>=this.maxNodes||(!(this.nodesSearched%32)&&Date.now()>=this.end))throw limit
  }
  negamax(...args){this.tick();return super.negamax(...args)}
  quiescence(...args){this.tick();return super.quiescence(...args)}
}
const value={q:900,r:500,b:330,n:320,p:100,k:20000}
function quick(c,m,l,rng,lone) {
  const gain=(value[m.captured]||0)+(m.promotion?value[m.promotion]-100:0)
  const x=m.to&7,y=m.to>>4
  const central=7-Math.abs(3.5-x)-Math.abs(3.5-y)
  let v=gain+central*5+(m.flags&96?60:0)
  if(l>2||lone) {
    c._makeMove(m)
    if(lone){
      const replies=c._moves().length
      const friendly=c._kings[m.color], enemy=c._kings[c.turn()]
      const dist=Math.max(Math.abs((friendly&7)-(enemy&7)),Math.abs((friendly>>4)-(enemy>>4)))
      v-=replies*88+dist*62
      if(!replies)v=c.isCheck()?1e6:-1e5
    }
    if(c.isCheck()&&c.isCheckmate())v=1e6
    else if(l>2&&c.isAttacked(square(m.to),c.turn()))v-=value[m.promotion||m.piece]*.86
    else if(c.isCheck())v+=26
    c._undoMove()
  }
  return v+rng()*[0,0,165,125,44,8,0][l]
}
// Three-man endgames. Read the generated table after each legal candidate.
// The strong side minimizes distance. The lone king seeks a draw by capture,
// repetition or stalemate, then maximizes distance to exhaust the move clock.
function ending(c,moves,s){
  const extras=c._board.filter(p=>p&&p.type!=='k')
  if(extras.length!==1||!['q','r'].includes(extras[0].type))return null
  const {color,type}=extras[0],table=type==='q'?kqk:krk
  const defending=color!==c.turn(),other=color==='w'?'b':'w'
  const flat=sq=>(sq>>4)*8+(sq&7)
  const repeats=new Set()
  const seen=new Set()
  for(const hash of s.seen){
    if(seen.has(hash))repeats.add(hash)
    seen.add(hash)
  }
  function distance(){
    const p=c._board.findIndex(x=>x?.type===type)
    if(p<0)return Infinity
    const i=endgameIndex(flat(c._kings[other]),flat(c._kings[color]),flat(p))
    const value=table.charCodeAt(i)-65
    if(value===1)return 0
    if(!value||repeats.has(c.hash()))return Infinity
    return 2*(value-1)
  }
  function attack(){
    let best=Infinity
    for(const reply of c._moves()){
      c._makeMove(reply)
      best=Math.min(best,1+distance())
      c._undoMove()
    }
    return best
  }
  let best=defending?-Infinity:Infinity,choice=moves[0]
  for(const m of moves){
    c._makeMove(m)
    const plies=defending?(m.captured||repeats.has(c.hash())?Infinity:attack()):distance()
    c._undoMove()
    if(defending?plies>best:plies<best){best=plies;choice=m}
  }
  return action(choice)
}
export function bot(s,level,rng=Math.random,budgetMs=100){
  const start=Date.now(), c=/** @type {import('../search').RawBoard} */ (/** @type {unknown} */ (new Chess(s.fen))), moves=c._moves()
  if(level===1||moves.length===1)return action(moves[Math.floor(rng()*moves.length)])
  if(level>=5){
    const solved=ending(c,moves,s)
    if(solved)return solved
  }
  // For tiny reproducible tournaments keep a deterministic node quota per level.
  const lone=!c._board.some(p=>p&&p.color!==c.turn()&&p.type!=='k')
  let best=null,bv=-Infinity
  for(const m of moves){
    const score=quick(c,m,level,rng,lone)
    if(score>bv){best=action(m);bv=score}
  }
  if(level<4||bv>=1e6||lone||level===4&&rng()<.28||level===5&&rng()<.08)return best
  const board=parseFEN(s.fen), fast=budgetMs<=1
  const engine=new BoundedSearch(fast?0:.5)
  engine.end=fast?Infinity:start+budgetMs
  engine.maxNodes=(fast?[0,0,0,0,110,255,500]:[0,0,0,0,1500,9000,150000])[level]
  for(let depth=1;depth<=[0,0,0,0,2,4,9][level];depth++){
    try {
      const result=engine.findBestMove(board,depth,level-3,!fast&&level>=5)
      if(!result?.move)break
      const {from,to}=result.move,source=indexToSquare(from).toLowerCase(),target=indexToSquare(to).toLowerCase()
      const m=moves.find(x=>square(x.from)===source&&square(x.to)===target&&(!x.promotion||x.promotion==='q'))
      if(m)best=action(m)
    } catch(e){if(e!==limit)throw e;break}
  }
  return best
}
const paths={
 p:'M19 23a9 9 0 1 1 10 0Q28 31 35 36H13Q20 31 19 23Z',
 r:'M12 8h5v6h5V8h4v6h5V8h5v12l-5 4 2 12H15l2-12-5-4Z M13 20H35 M17 24H31',
 n:'M12 36Q13 29 23 23L21 21 12 25 8 20 16 10 16 5 22 9Q37 10 36 36Z M18 15l1-1 M24 13Q31 16 31 30',
 b:'M15 29C6 20 19 13 24 7 29 13 42 20 33 29L36 36H12Z M14 29H34 M29 13L23 21',
 q:'M10 14l7 8 1-13 6 11 6-11 1 13 7-8-5 16v6H15v-6Z M15 30H33',
 k:'M24 4v12 M19 9h10 M24 18Q11 8 10 20C9 26 15 28 15 36H33C33 28 39 26 38 20Q37 8 24 18Z M24 18V28 M15 30H33'
}
const piece=(t,black)=>'<svg class="vg-piece" aria-hidden="true" viewBox="0 0 48 48"><g fill="var(--'+(black?'dark':'light')+'-man)" stroke="'+(black?'#f3d7a2':'#3a2417')+'" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[t]+'"/><path d="M13 35Q9 37 9 41H39Q39 37 35 35Z"/><path d="M13 39H35" stroke="#ae803e" stroke-width="1"/></g></svg>'
const names={p:['пешка','pawn'],r:['ладья','rook'],k:['король','king'],q:['ферзь','queen'],b:['слон','bishop'],n:['конь','knight']}
const outcomes={mate:['Мат','Checkmate'],flag:['Время вышло','Flag fell'],stalemate:['Пат','Stalemate'],material:['Нет материала для мата','Insufficient material'],repeat:['Троекратное повторение','Repetition'],fifty:['Правило 50 ходов','50-move rule']}
export function render(root,s,ctx) {
  const {ui,send,active}=ctx,en=+(ctx.lang==='en'), c=new Chess(s.fen), board=c.board().flat()
  if(ui.fen!==s.fen||!active){ui.fen=s.fen;ui.pick=null;ui.promote=null}
  const moves=active?legal(s):[], options=moves.filter(m=>index(m.from)===ui.pick)
  const check=c.isCheck()
  const promotion=ui.promote?options.filter(m=>m.to===ui.promote):[]
  const foot=promotion.length?promotion.map(m=>'<button data-promote="'+m.promotion+'">'+names[m.promotion][en]+'</button>').join(''):
    '<span>'+(outcomes[s.reason]?.[en]||[s.history.at(-1),check?(en?'Check':'Шах'):''].filter(Boolean).join(' · '))+'</span><button data-pgn>PGN</button>'
  grid(root,ctx,{n:8,cells:board.map(p=>p?piece(p.type,p.color==='b'):''),
    names:board.map(p=>p?((p.color==='b'?['Чёрные','Black']:['Белые','White'])[en]+' '+names[p.type][en]):''),
    last:s.last?[index(s.last.from),index(s.last.to)]:[],selected:[ui.pick],footer:foot,
    available:moves.map(m=>index(m.from)),targets:options.map(m=>index(m.to)),
    check:check?board.findIndex(p=>p?.type==='k'&&p.color===c.turn()):-1,
    tap(i){
      const opts=options.filter(m=>m.to===coord(i,8))
      if(opts.length===1){ui.pick=null;send(opts[0]);return}
      if(opts.length>1)ui.promote=opts[0].to
      else{ui.pick=ui.pick===i?null:i;ui.promote=null}
      ctx.redraw()
    }})
  for(const b of root.querySelectorAll('[data-promote]'))b.onclick=()=>send(promotion.find(m=>m.promotion===b.dataset.promote))
  const btn=root.querySelector('[data-pgn]')
  if(btn)btn.onclick=()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([pgn(s)],{type:'application/x-chess-pgn'}))
    link.download='VSEM-Games.pgn'
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  }
}
