import {games,ids,config,levels,secret} from './games.js'
import {art} from './art.js'
import {$,read,save,lang,T,tr,pref,store,esc,icon,btn,ib,select,check,popup,close,on,toast,fail,api,sound,local,avatar} from './ui.js'
import {video} from './video.js'
import {grant} from './social.js'
import {syncClub,profile,shop,leaderboard,cup} from './club.js'
import QRCode from 'qrcode'
const app=$('app'),panel=$('panel'),media=$('media')
const gameName=id=>tr(games[id].title)
const level=i=>tr(levels[i-1])
const subjects={
 nardy:['Длинные и короткие','Long & short'],chess:['Классика, блиц, пуля','Classical, blitz, bullet'],checkers:['Три варианта','Three variants'],poker:['Холдем и омаха','Hold’em & Omaha'],durak:['Подкидной и переводной','Throw-in & transfer'],domino:['Классика и «Козёл»','Classic & Goat'],sea:['Два флота','Two fleets'],pool:['Пул-8 и пирамида','8-ball & pyramid']}
let room=null,remote=false,call=null,cursor=0,tick,delay,pending=false,ui={},passed='',received=0,session=0,initialized=false,lastChat=0,offline=false
function reset(){
 session++;pending=false;initialized=false;offline=false
 clearTimeout(delay);clearInterval(tick)
 if(call){call.destroy();call=null;session++}
 media.hidden=true;media.innerHTML='';room=null;remote=false;cursor=0;ui={};passed='';close()
}
function home(){
 reset();history.replaceState(null,'','/')
 const last=read('last',null)
 const legacy=localStorage.getItem('nardy-last')
 app.innerHTML='<header class="top"><div class="topinner"><div class="brand"><img src="/icon.svg" alt="">VSEM <span>Games</span></div><nav>'+
 btn('library',T('Игры','Games'),'bare','grid')+btn('cup',T('Турниры','Tournaments'),'bare','cup')+btn('ranks',T('Рейтинг','Ranks'),'bare','ranks')+btn('shop',T('Магазин','Shop'),'bare','shop')+
 '</nav><div class="user">'+btn('lang',T('RU','EN'),'bare','world')+btn('profile',avatar()+'<span class="clip">'+esc(pref.name)+'</span>','profilebtn')+'</div></div></header>'+
 '<main class="lobby"><section class="intro"><h1>'+T('Все за <em>одним</em> столом','All at <em>one</em> table')+'</h1><div class="row">'+(last?btn('resume',T('Продолжить','Resume'),'','play'):'')+btn('join',T('Войти по коду','Join by code'),'','key')+btn('create',T('Создать стол','Create table'),'primary','plus')+'</div></section>'+
 '<div class="tiles">'+ids.map(id=>{const [a,b]=games[id].seats;return '<button class="tile" id="game-'+id+'"><span class="capacity">'+icon('group')+(a===b?a:a+'–'+b)+'</span><span class="illustration">'+art(id)+'</span><span class="serif">'+gameName(id)+'</span><small>'+tr(subjects[id])+'</small></button>'}).join('')+'</div>'+
 '<footer><a href="/?legacy=1">'+T('Нарды 3D','3D Nardy')+'</a>'+(legacy?'<a href="/?room='+encodeURIComponent(legacy)+'">'+T('Старая партия','Previous game')+'</a>':'')+' · <a href="/licenses.txt">VSEM Games 1.0.2</a> · '+T('Бесплатная игра','Free play')+'</footer></main>'
 ids.forEach(id=>on('game-'+id,()=>setup(id)))
 window.scrollTo(0,0)
 $('profile').setAttribute('aria-label',T('Мой профиль','Profile'))
 on('library',()=>document.querySelector('.tiles').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}))
 on('lang',()=>{save('lang',T('en','ru'));location.reload()})
 on('join',()=>joinForm());on('create',()=>pickGame(false))
 on('profile',()=>profile(home,join,replay));on('shop',()=>shop(home));on('ranks',leaderboard);on('cup',()=>cup(join))
 on('resume',()=>last.code?join(last.code):resume())
}
function pickGame(change){
 popup(T('Выберите игру','Choose a game'),'<div class="fields">'+ids.map(id=>btn('pick-'+id,gameName(id))).join('')+'</div>')
 ids.forEach(id=>on('pick-'+id,()=>setup(id,change?'change':'friend')))
}
function setup(id,mode='bot',prev={},list=[]){
 const g=games[id],change=mode==='change',online=mode==='friend'||change
 const c=config(id,prev),opts=c.opts
 let humans=change?room.seats.filter(Boolean).length:mode==='bot'?1:2
 if(change)opts.n=Math.min(g.seats[1],Math.max(opts.n,humans))
 const bots=Array.from({length:opts.n},(_,i)=>i?list[i]??(i>=humans?2:0):0)
 const savedPassword=mode==='friend'&&prev.variant&&$('mode-friend')?.classList.contains('chosen')?$('pass')?.value||'':''
 const keepRoom=mode==='friend'&&prev.variant&&$('mode-friend')?.classList.contains('chosen')&&$('persistent')?.checked
 const choices=levels.map((label,i)=>[i+1,tr(label)])
 const seats=Array.from({length:g.seats[1]-g.seats[0]+1},(_,i)=>[i+g.seats[0],String(i+g.seats[0])])
 const opt=(g.options?.(opts.variant,lang)||[]).filter(x=>{
  if(id==='domino'&&x.key==='teams')return opts.n===4
  return id!=='poker'||x.key!==(opts.mode==='free'?'growth':'hands')
 })
 const modes=[['bot',T('С ботом','With a bot')],['friend',T('С другом','With a friend')],['local',T('На одном экране','Pass & play')]]
 const tabs=change?'':'<div class="tabs">'+modes.map(([k,n])=>btn('mode-'+k,n,k===mode?'chosen':'')).join('')+'</div>'
 const selects=select('variant',T('Правила','Variant'),Object.entries(g.variants).map(([k,v])=>[k,tr(v)]),opts.variant)+(seats.length>1?select('count',T('Мест','Seats'),seats,opts.n):'')+opt.map(o=>select('opt-'+o.key,o.label,o.values,opts[o.key])).join('')
 popup(gameName(id),tabs+'<div class="fields">'+selects+'</div>'+
 (change&&humans>opts.n?'<small>'+T('После общего согласия за столом останутся первые ','After agreement the first ')+opts.n+T(' игрока. Остальные смогут наблюдать и останутся в звонке.',' players keep their seats. Others can watch and stay in the call.')+'</small>':'')+
 (id==='poker'?'<small>'+T('Только бесплатные фишки без денежной ценности.','Free chips only. No cash value.')+'</small>':'')+
 (opts.n>2?btn('fill',T('Заполнить места ботами','Fill with bots'),'bare','group'):'')+
 '<div class="fields">'+bots.slice(1).map((v,i)=>select('bot'+(i+1),opts.n===2?T('Соперник','Opponent'):T('Место ','Seat ')+(i+2),mode==='bot'?choices:[[0,T('Человек','Human')],...choices],v)).join('')+'</div>'+
 '<small id="power" '+(!bots.includes(6)?'hidden':'')+'>'+T('Максимальная сила. Победа не гарантирована.','Maximum strength. Winning is not guaranteed.')+'</small>'+
 (mode==='friend'?'<label>'+T('Пароль по желанию','Optional password')+'<input id="pass" autocomplete="new-password" type="password" maxlength="64"></label>'+check('persistent',T('Постоянная комната','Permanent room'),keepRoom):'')+
 (!online?check('training',T('Тренировка с подсказками','Practice with hints'),!!prev.training):'')+
 btn('start',change?T('Предложить смену игры','Suggest game'):online?T('Создать комнату','Create room'):T('Начать игру','Play'),'primary start')+
 '<div class="row between">'+btn('rules',T('Правила','Rules'),'bare','book')+(!change?btn('ranked',T('Рейтинговый подбор','Ranked match'),'bare','ranks'):'')+'</div><p id="instructions" hidden></p>')
 if($('pass'))$('pass').value=savedPassword
 const values=()=>({variant:$('variant').value,n:+($('count')?.value||opts.n),training:$('training')?.checked,...Object.fromEntries(opt.map(o=>[o.key,o.values.find(([v])=>String(v)===$('opt-'+o.key).value)[0]]))})
 const botList=()=>bots.map((_,i)=>i?+$('bot'+i).value:0)
 modes.forEach(([m])=>on('mode-'+m,()=>setup(id,m,values())))
 for(let field of ['variant','count','opt-mode'])on(field,()=>setup(id,mode,values(),botList()),'change')
 bots.forEach((_,i)=>on('bot'+i,()=>{$('power').hidden=!botList().includes(6)},'change'))
 on('fill',()=>setup(id,mode,values(),botList().map((x,i)=>i<humans?0:x||2)))
 on('rules',()=>{let el=$('instructions');el.hidden=!el.hidden;el.textContent=g.rules(opts.variant,lang);el.scrollIntoView({block:'nearest'})})
 on('ranked',()=>startRemote('match',{id,opts:values()}))
 on('start',async e=>{
  const conf=config(id,values(),botList()),{n}=conf.opts
  if(mode==='local'&&conf.bots.filter(x=>!x).length<2)return toast(T('Выберите минимум двух людей','Select at least two humans'))
  e.currentTarget.disabled=true
  try{
   if(change){await request('change',{...conf,allowWatching:humans>n});close();return}
   if(online)return await startRemote('create',{...conf,password:$('pass').value,permanent:$('persistent').checked})
   const names=Array.from({length:n},(_,i)=>conf.bots[i]?T('Бот · ','Bot · ')+level(conf.bots[i]):i?T('Игрок ','Player ')+(i+1):pref.name)
   const r=await local('new',{...conf,names,solo:mode==='bot',training:$('training').checked})
   enter(r,false)
  }finally{if($('start'))$('start').disabled=false}
 })
}
function joinForm(code='',locked=false){
 popup(T('Войти за стол','Join table'),'<label>'+T('Код или приглашение','Code or invitation')+'<input type="text" id="code" value="'+esc(code)+'" autocomplete="off" autocapitalize="characters"></label><label>'+T('Пароль комнаты','Room password')+'<input id="password" type="password" maxlength="64" autocomplete="off"></label>'+check('watch',T('Войти зрителем','Watch only'))+btn('enter',T('Войти','Join'),'primary'))
 on('enter',()=>join($('code').value,$('password').value,$('watch').checked))
 $(locked?'password':'code').focus()
}
async function join(input,password='',watch=false){
 const s=String(input).trim()
 const code=(/^https?:/i.test(s)?new URL(s).searchParams.get('table')||new URL(s).searchParams.get('room')||'':s).toUpperCase()
 if(/^[A-Z0-9]{4,8}$/.test(code)){location.href='/?room='+code;return}
 try{await startRemote('join',{code,password,watch})}
 catch(e){if(e.message==='password'){joinForm(code,true);if(password)fail(e);return}throw e}
}
async function startRemote(op,d){const r=await api(op,d);enter(r,true)}
async function resume(){enter(await local('resume'),false)}
function enter(r,online){
 reset();remote=online;room=r;received=Date.now();lastChat=r.chat?.at(-1)?.at||0
 history.replaceState(null,'',online?'/?table='+r.code:'/?local=1')
 app.innerHTML='<header class="playhead">'+ib('back',T('Главная','Home'),'home')+'<div class="grow"><strong id="gameName"></strong> <small id="variantName"></small></div><div class="row">'+(online?btn('share','<span>'+r.code+'</span>','','link')+ib('chat',T('Чат','Chat'),'chat')+ib('manage',T('Участники','Participants'),'group'):'')+ib('settings',T('Настройки','Settings'),'gear')+'</div></header><div id="callSlot"></div><main id="desk"><div id="status"></div><div id="board"></div><div class="actions" id="actions"></div><small id="connection"></small></main>'
 on('back',async()=>{if(room.rated&&!room.cup&&!room.view&&!room.cancelled){await request('cancel');save('last',null)} home()});on('settings',settings);on('share',invite);on('chat',chat);on('manage',people)
 $('share')?.setAttribute('aria-label',T('Пригласить друга · ','Invite friend · ')+r.code)
 $('callSlot').append(media)
 if(remote){media.hidden=false;call=video(media,request,lang,toast)}
 update(r);window.scrollTo(0,0);tick=setInterval(clock,250)
}
async function request(op,data={}){
 const tag=session,r=room
 if(!r)throw Error('missing')
 const d={seq:r.seq,match:r.match,code:r.code,cursor,...data}
 if(remote&&op==='poll')Object.assign(d,{knownRevision:r.revision,viewer:r.me,privacy:r.privacy||0})
 let result=remote?await api(op,d):await local(op,d)
 if(tag!==session||!room||result?.code&&result.code!==room.code)return result
 if(result?.unchanged){
  if(result.revision!==room.revision||result.me!==room.me||result.code!==room.code)return result
  result={...room,...result}
  delete result.unchanged
 }
 if(result?.config&&(result.revision==null||result.revision>=room.revision))update(result)
 return result
}
function schedule(){
 clearTimeout(delay)
 if(!room)return
 const r=room,bot=r.view?.winner===null&&r.config.bots[r.view.turn]
 if(room.cancelled||!remote&&!bot)return
 const tag=session
 delay=setTimeout(async()=>{
  if(tag!==session)return
  if(pending){schedule();return}
  pending=true
  try{await request(remote?'poll':'bot');if(tag===session)offline=false}
  catch(e){if(tag===session){
   if(remote&&['denied','missing','late'].includes(e.message)){
    save('last',null); home();fail(e)
   }else if(!remote&&e.message==='stale'){
    await request('resume').catch(fail)
   }else{offline=remote;if(!remote)fail(e)}
  }}
  finally{if(tag===session){pending=false;schedule()}}
 },remote?(bot?600:offline?3000:1200):r.config.id==='pool'?1800:520)
}
async function act(action){
 const tag=session
 if(pending&&!remote)return
 pending=true
 try{await request('play',{action})}
 catch(e){fail(e);if(remote||e.message==='stale')await request('poll').catch(()=>{})}
 finally{if(tag===session)pending=false}
}
function update(r){
 let prev=room,changed=!initialized||prev.match!==r.match||prev.seq!==r.seq||prev.seat!==r.seat||JSON.stringify(prev.config)!==JSON.stringify(r.config)
 if(!initialized||prev.match!==r.match)ui={}
 if(initialized&&changed)sound()
 received=Date.now();room=r
 save('last',{code:r.code,id:r.config.id})
 if(remote){
  call?.update(r)
  cursor=Math.max(cursor,...(r.signals||[]).map(x=>x.num))
  if(r.chat.at(-1)?.at>lastChat){
   const item=r.chat.at(-1);lastChat=item.at
   if($('chatlog')&&panel.open)showMessages()
   else if(item.id!==r.me)toast(item.name+' · '+(item.msg||T('Фото','Image')))
  }
  if($('members')&&panel.open&&JSON.stringify(r.members)!==JSON.stringify(prev.members))listPeople()
  if($('chatlog')&&panel.open&&prev.privacy!==r.privacy)showMessages()
 }
 if(changed||r.cancelled!==prev.cancelled||r.ready?.join()!==prev.ready?.join()||r.names.join()!==prev.names.join()||r.proposal?.token!==prev.proposal?.token||r.proposal?.votes.length!==prev.proposal?.votes.length)draw()
 if(r.view?.winner!=null&&!remote&&pref.rewarded!==r.match){
  pref.rewarded=r.match
  const win=(r.view.winners||[r.view.winner]).includes(0),drawn=r.view.winner===-1
  grant(pref,win,drawn)
  pref.history.unshift({match:r.match,id:r.config.id,variant:r.config.opts.variant,names:r.names,seq:r.seq,seat:!r.solo&&secret(r.config.id)?-1:0,win,draw:drawn,when:Date.now()})
  pref.history=pref.history.slice(0,40);store()
 }
 initialized=true;clock();schedule()
}
const nameAt=(r,i)=>r.config.bots[i]?T('Бот · ','Bot · ')+level(r.config.bots[i]):r.names[i]||T('Свободно','Open')
const tm=t=>Math.floor(Math.max(0,t)/60000)+':'+String(Math.floor(Math.max(0,t)/1000)%60).padStart(2,'0')
function clock(){
 if(!$('connection')||!room)return
 $('connection').textContent=offline?T('Нет сети. Восстанавливаем соединение…','Offline. Reconnecting…'):''
 const r=room,s=r.view
 if(!s||s.winner!==null){
  r.clocks?.forEach((time,i)=>{if($('time'+i))$('time'+i).textContent=tm(time)})
  return
 }
 let elapsed=Date.now()-received,expired=false
 r.clocks?.forEach((time,i)=>{let t=time-(s.turn===i?elapsed:0);if($('time'+i))$('time'+i).textContent=tm(t);if(t<=0)expired=true})
 if($('remaining')){$('remaining').textContent=tm(r.remaining-elapsed);expired=elapsed>=r.remaining}
 if(expired&&!remote&&!pending){pending=true;request('poll').catch(fail).finally(()=>pending=false)}
}
function draw(){
 const r=room,{id,opts,bots}=r.config,g=games[id],s=r.view,seat=r.seat
 const board=$('board'),actions=$('actions'),status=$('status')
 $('gameName').textContent=gameName(id);$('variantName').textContent=tr(g.variants[opts.variant])
 const done=s?.winner!=null,canPlay=!!s&&!done&&seat===s.turn&&!bots[seat]
 if(r.cancelled){status.textContent=T('Время ожидания истекло','Waiting time expired');board.innerHTML='';actions.innerHTML=btn('leave',T('На главную','Home'));on('leave',home);return}
 if(!s){
  status.textContent=r.rated?T('Рейтинговый стол','Ranked table'):T('Ваш стол','Your table')
  board.innerHTML='<div class="lounge" style="margin:auto"><div class="illustration" style="height:min(22vh,180px)">'+art(id)+'</div>'+r.seats.map((a,i)=>'<div class="player">'+icon(bots[i]?'grid':'user')+'<span class="grow">'+esc(nameAt(r,i))+(a===r.me?T(' · Вы',' · You'):'')+'</span><small>'+(bots[i]||r.ready.includes(a)?T('Готов','Ready'):a?T('Ждём','Waiting'):'')+'</small></div>').join('')+
  (r.waitingUntil?'<small>'+T('Подтвердите участие до ','Check in by ')+new Date(r.waitingUntil).toLocaleTimeString(lang)+'</small>':'')+(seat<0?'<small>'+T('Вы наблюдаете за столом','You are watching')+'</small>':'')+
  (seat>=0&&!r.ready.includes(r.me)?btn('ready',T('Я готов','Ready'),'primary start'):seat>=0?'<p class="gold">'+T('Ожидаем остальных игроков','Waiting for other players')+'</p>':'')+
  (!r.rated?btn('invite',T('Пригласить друга','Invite a friend'),'','link'):'')+'</div>'
  on('invite',invite)
 }else{
  const winners=s.winners||[s.winner],names=Array.from({length:opts.n},(_,i)=>nameAt(r,i))
  const text=done?s.winner<0?T('Ничья','Draw'):T('Победа · ','Winner · ')+winners.map(i=>names[i]).join(' & '):canPlay?r.solo||remote?T('Ваш ход','Your turn'):T('Ходит ','To play · ')+names[seat]:T('Ходит ','To play · ')+names[s.turn]
  status.innerHTML='<span class="gold">'+esc(text)+'</span>'+(r.clocks||[]).map((_,i)=>'<span class="clock '+(s.turn===i?'activeclock':'')+'">'+(i?'● ':'○ ')+'<span id="time'+i+'"></span></span>').join('')+(r.remaining&&!done?'<span class="clock" id="remaining"></span>':'')+(remote&&seat<0?'<small>'+T('Зритель','Spectator')+'</small>':'')
  if(!remote&&r.pass&&seat>=0&&!done&&passed!==r.match+'/'+seat){
   passed=''
   board.innerHTML='<div class="lounge box" style="margin:10vh auto"><h2>'+esc(names[seat])+'</h2><p>'+T('Передайте устройство следующему игроку.','Pass the device to the next player.')+'</p>'+btn('showHand',T('Открыть мою позицию','Show my position'),'primary')+'</div>'
   on('showHand',()=>{passed=r.match+'/'+seat;draw()})
  }else{
   if(seat<0)passed=''
   g.render(board,s,{active:canPlay,seat,lang,send:act,redraw:draw,ui,theme:pref.theme,angle:pref.angle,names})
  }
 }
 const proposal=r.proposal,pendingVote=proposal&&!proposal.votes.includes(r.me)
 const vacant=remote&&r.seats.some((x,i)=>!x&&!bots[i])
 actions.innerHTML=(proposal?'<div class="row box"><span>'+T('Сменить игру на ','Switch to ')+gameName(proposal.config.id)+'? '+(proposal.watching?.length?T('В зрители с сохранением звонка перейдут ','Moving to spectator seats and staying in the call · ')+proposal.watching.map(x=>esc(r.members.find(m=>m.id===x)?.name)).join(', '):'')+'</span>'+(pendingVote&&seat>=0?btn('accept',T('Да','Yes'),'primary')+btn('reject',T('Нет','No')):'<small>'+T('Ждём согласия','Waiting for agreement')+'</small>')+'</div>':'')+
 (done&&(!remote||seat>=0&&!r.rated&&!r.ready.includes(r.me))?btn('again',T('Реванш','Rematch'),'primary','play'):'')+
 (s?btn('log',T('Журнал','Moves'),'','log'):'')+btn('book',T('Правила','Rules'),'bare','book')+
 (canPlay&&r.training?btn('hint',T('Подсказка','Hint'),'','star'):'')+
 (s&&!done&&seat>=0&&!bots[seat]?btn('resign',T('Сдаться','Resign'),'bare','flag'):'')+
 (remote&&!r.rated&&seat>=0?btn('switch',T('Сменить игру','Switch game'),'','grid'):'')+
 (remote&&!r.rated&&(!s||done)&&(seat>=0||vacant)?btn('seat',seat>=0?T('Встать','Stand up'):T('Занять место','Sit down')):'')+
 (remote&&!r.rated&&seat<0&&(!vacant||s&&!done)?'<small>'+T('Все места заняты. Когда место освободится, вы сможете сесть за стол.','The table is full. You can sit down when a seat opens.')+'</small>':'')+
 (done&&remote&&r.ready.includes(r.me)?'<small>'+T('Ждём согласия на реванш','Waiting for rematch')+'</small>':'')
 on('switch',async()=>{await request('poll');if(remote)pickGame(true)});on('ready',()=>request('ready'));on('again',()=>request(remote?'ready':'rematch'))
 on('accept',()=>request('vote',{token:proposal.token,accept:true}));on('reject',()=>request('vote',{token:proposal.token,accept:false}))
 on('seat',()=>request(seat>=0?'stand':'sit'))
 on('resign',()=>{popup(T('Сдаться?','Resign?'),btn('confirm',T('Завершить партию','End game'),'primary'));on('confirm',async()=>{await request('resign');close()})})
 on('book',()=>popup(gameName(id),'<p>'+esc(g.rules(opts.variant,lang))+'</p>'))
 on('log',log);on('hint',async()=>{const a=await local('hint',{id,view:s});if(room?.match===r.match&&room?.seq===r.seq)toast(tr(a.label))})
 clock()
}
function settings(){
 popup(T('Настройки','Settings'),check('sfx',T('Звуки ходов','Move sounds'),pref.sound)+check('vibrate',T('Вибрация','Vibration'),pref.vibrate)+'<label>'+T('Наклон доски · 0° — вид сверху','Board tilt · 0° for top view')+'<input type="range" min="0" max="30" id="angle" value="'+pref.angle+'"></label>'+btn('set',T('Сохранить','Save'),'primary'))
 on('set',()=>{Object.assign(pref,{angle:+$('angle').value,sound:$('sfx').checked,vibrate:$('vibrate').checked});store();close();draw()})
}
function log(){
 const r=room,s=r.view,g=games[r.config.id],done=s.winner!=null
 const stats=r.config.id==='nardy'?s.stats.map((x,i)=>'<div class="box"><strong>'+esc(nameAt(r,i))+'</strong><p>'+T('Броски','Rolls')+' '+x.rolls+' · '+T('Дубли','Doubles')+' '+x.doubles+'</p><small>'+x.hist.map((n,j)=>'⚀⚁⚂⚃⚄⚅'[j]+' '+n).join(' · ')+'</small></div>').join(''):''
 popup(T('Журнал партии','Game log'),stats+'<div class="line">'+r.log.map(x=>btn('log'+x.seq,x.seq+'. '+esc(tr(x.label)))).join('')+'</div>'+
 btn('replay',done?T('Повтор и разбор','Replay & review'):T('Повтор','Replay'),'primary','play')+(g.pgn?btn('pgn',T('Скачать PGN','Export PGN')):''))
 const show=seq=>replay({id:r.config.id,seq:r.seq,seat:!remote&&!r.solo&&secret(r.config.id)?-1:r.seat,match:r.match,code:r.code,done},seq)
 r.log.forEach(x=>on('log'+x.seq,()=>show(x.seq)))
 on('replay',()=>show(0));on('pgn',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([g.pgn(s)],{type:'application/x-chess-pgn'}));a.download='VSEM-Games.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)})
}
async function replay(record,seq=0,orientation={flip:undefined}){
 const {id,seat,match,code}=record,game=games[id]
 const get=pos=>(code?api:local)('frame',{seq:pos,match,code,seat})
 let f=await get(seq)
 const next=seq<record.seq?await get(seq+1):null
 const decision=!['Resigned','Time out','Next game','Next deal','Deploy fleet','Next'].includes(next?.item?.label?.[1])&&!(id==='nardy'&&f.view.phase==='roll'&&games.nardy.legal(f.view).length<2)
 const review=decision&&record.done!==false&&f.view.winner===null&&next&&next.item?.actor===seat&&seat===f.view.turn
 popup(gameName(id)+' · '+seq+' / '+record.seq,'<div class="replay" id="repBoard"></div><div class="row between">'+(seq?btn('prev',T('Назад','Back')):'')+'<span>'+esc(f.item?tr(f.item.label):T('Начало','Start'))+'</span>'+(next?btn('next',T('Далее','Next'),'primary'):'')+'</div>'+
 (review?'<p>'+T('Ваш ход','Your move')+' · '+esc(tr(next.item.label))+'</p>'+btn('analyze',T('Сравнить с тренером','Compare with coach'))+'<p id="coach"></p>':''))
 const surface=$('repBoard')
 const reviewUi={flip:orientation.flip}
 const redraw=()=>{
  if(!surface.isConnected)return
  game.render(surface,f.view,{active:false,seat:f.seat,names:f.names,lang,ui:reviewUi,theme:pref.theme,angle:0,send:()=>{},redraw})
  orientation.flip=reviewUi.flip
 }
 redraw()
 on('prev',()=>replay(record,seq-1,orientation));on('next',()=>replay(record,seq+1,orientation))
 on('analyze',async()=>{
  const el=$('coach')
  el.textContent=T('Сравниваю варианты…','Comparing moves…')
  const alt=await local('hint',{id,view:f.view,played:next.view})
  if(!el.isConnected)return
  $('coach').textContent=(tr(alt.label)===tr(next.item.label)?T('Выбор совпал. ','Same choice. '):T('Вариант тренера · ','Coach suggestion · ')+tr(alt.label)+'. ')+(alt.reason?tr(alt.reason):'')
 })
}
async function invite(){
 const url=location.origin+'/?table='+room.code
 const qr=await QRCode.toDataURL(url,{width:210,margin:2,color:{dark:'#072a24',light:'#fff7df'}})
 popup(T('Приглашение','Invitation'),'<img style="margin:auto;border-radius:12px;max-width:100%" src="'+qr+'" alt="QR"><h2 style="text-align:center">'+room.code+'</h2><input readonly id="url" value="'+esc(url)+'">'+btn('copy',T('Скопировать ссылку','Copy link'),'primary','link')+
 '<a class="btn" target="_blank" rel="noopener noreferrer" href="https://t.me/share/url?url='+encodeURIComponent(url)+'&text='+encodeURIComponent(T('VSEM Games · Все за одним столом','VSEM Games · All at one table'))+'">Telegram</a><div id="friendList" class="stack"></div>')
 on('copy',async()=>{try{await navigator.clipboard.writeText(url);toast(T('Ссылка скопирована','Copied'))}catch{$('url').select()}})
 const friends=(await api('friends')).filter(x=>!x.request)
 if(!$('friendList'))return
 $('friendList').innerHTML=friends.map((p,i)=>btn('invite'+i,esc(p.name),'','user')).join('')
 friends.forEach((p,i)=>on('invite'+i,async()=>{await api('invite',{target:p.id,code:room.code});toast(T('Приглашение отправлено','Invitation sent'))}))
}
function people(){
 popup(T('Участники','Participants'),'<div class="stack" id="members"></div>'+(!room.rated&&room.me===room.host?btn('lock',room.locked?T('Открыть вход','Unlock'):T('Закрыть вход','Lock')):''))
 on('lock',async()=>{await request('lock');people()});listPeople()
}
function listPeople(){
 const r=room
 $('members').innerHTML=r.members.map(({id,name},i)=>'<div class="box stack"><b>'+esc(name)+' · '+(r.seats.includes(id)?T('Игрок','Player'):T('Зритель','Spectator'))+'</b>'+(r.me===id?'':'<div class="row">'+btn('friend'+i,T('В друзья','Add friend'))+btn('block'+i,T('Блокировать','Block'))+btn('report'+i,T('Пожаловаться','Report'))+(!r.rated&&r.me===r.host&&(!r.seats.includes(id)||r.view?.winner!==null)?btn('kick'+i,T('Удалить','Remove')):'')+'</div>')+'</div>').join('')
 r.members.forEach(({id},i)=>{
  for(const op of ['friend','block','report'])on(op+i,async()=>{
   const reason=op==='report'?prompt(T('Опишите нарушение','Describe the issue')):''
   if(op==='report'&&!reason)return
   await api(op,{target:id,reason});toast(T('Готово','Done'))
  })
  on('kick'+i,()=>request('kick',{target:id}))
 })
}
function showMessages(){
 const el=$('chatlog')
 el.innerHTML=room.chat.map(m=>'<div class="box"><strong class="gold">'+esc(m.name)+'</strong> '+esc(m.msg)+(m.image?'<img alt="" src="'+esc(m.image)+'">':'')+'</div>').join('')
 el.scrollTop=el.scrollHeight
}
function chat(){
 popup(T('Чат стола','Table chat'),'<div class="chatlog" id="chatlog"></div><div class="row">'+['👏','👍','❤️','🎲','🤝'].map((x,i)=>btn('emoji'+i,x)).join('')+'</div><div class="row"><input id="msg" maxlength="260" type="text" class="grow" placeholder="'+T('Сообщение','Message')+'">'+btn('submit',T('Отправить','Send'),'primary')+'</div><label>'+T('Фото · JPEG, PNG, WebP до 4 МБ','Image · JPEG, PNG, WebP up to 4 MB')+'<input type="file" accept="image/jpeg,image/png,image/webp" id="image"></label>')
 showMessages()
 for(let i=0;i<5;i++)on('emoji'+i,e=>request('chat',{text:e.currentTarget.textContent}))
 on('submit',async()=>{const text=$('msg').value.trim();if(text){await request('chat',{text});if($('msg')?.value===text)$('msg').value=''}})
 on('msg',e=>{if(e.key==='Enter')$('submit').click()},'keydown')
 on('image',async()=>{
  const file=$('image').files[0]
  if(!file||file.size>4194304||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('large')
  const img=await createImageBitmap(file)
  const c=document.createElement('canvas'),scale=Math.min(160/img.width,160/img.height,1)
  c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close()
  await request('chat',{image:c.toDataURL('image/jpeg',.72)})
 },'change')
}
window.addEventListener('online',()=>{if(remote)request('poll').catch(fail)})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&room)request('poll').catch(fail)})
const initial=new URLSearchParams(location.search)
home()
syncClub().catch(()=>{})
if(initial.has('table'))join(initial.get('table')).catch(fail)
else if(initial.has('local'))resume().catch(fail)

