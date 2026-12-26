import {games,config,ids} from './games.js'
import {WEEK} from './cup.js'
import {season,scoreKey,costs,owns} from './social.js'
import {$,pref,store,esc,btn,select,check,popup,on,toast,api,T,tr,lang,avatar,paints,icon} from './ui.js'
const rank=n=>T(['Ученик','Искатель','Знаток','Тактик','Стратег','Эксперт','Мастер','Гроссмейстер','Чемпион','Легенда'],['Apprentice','Explorer','Specialist','Tactician','Strategist','Expert','Master','Grandmaster','Champion','Legend'])[Math.max(0,Math.min(9,Math.floor((n-900)/100)))]
const badge={start:['Дебют','Debut'],first:['Первая победа','First win'],streak:['Три подряд','Hat trick'],ten:['Десять побед','Ten wins'],cup:['Обладатель кубка','Cup winner']}
const titles={start:['Завсегдатай','Regular'],first:['Победитель','Winner'],streak:['На волне','On a roll'],ten:['Мастер стола','Table master'],cup:['Чемпион недели','Weekly champion']}
export async function syncClub(){
 const p=await api('profile')
 pref.name=p.name
 const localTheme=Object.fromEntries(Object.entries(pref.localTheme||{}).filter(([,m])=>owns(pref,m)))
 pref.theme={...p.theme,...localTheme}
 store()
 if($('profile'))$('profile').innerHTML=avatar()+'<span class="clip">'+esc(pref.name)+'</span>'
 return p
}
export async function profile(home,join,replay){
 const p=await syncClub(),friends=await api('friends')
 const all=[...p.history,...pref.history].sort((a,b)=>b.when-a.when)
 const xp=p.xp+pref.xp,badges=[...new Set([...pref.badges,...p.badges])]
 const rivals=new Map()
 for(let h of p.history)h.ids.forEach((id,i)=>{if(id&&i!==h.seat&&!rivals.has(id))rivals.set(id,h.names[i])})
 const entries=Array.from(rivals)
 const auth=location.hostname==='127.0.0.1'||location.hostname==='localhost'?'':'<a class="btn" target="_top" href="/'+(p.account?'signout':'signin')+'-with-chatgpt?return_to=%2F">'+T(p.account?'Выйти из аккаунта':'Войти через ChatGPT',p.account?'Sign out':'Sign in with ChatGPT')+'</a>'
 const recent=items=>items.map(h=>btn('r'+h.match,esc(tr(games[h.id].title))+' · '+(h.draw?T('Ничья','Draw'):h.win?T('Победа','Won'):T('Поражение','Lost'))+' · '+new Date(h.when).toLocaleDateString(lang),'','log')).join('')
 popup(T('Мой профиль','Profile'),'<div class="row">'+avatar()+'<div class="grow"><strong>'+esc(p.name)+'</strong>'+(titles[p.title]?' · '+tr(titles[p.title]):'')+' · '+T('Уровень ','Level ')+(1+Math.floor(xp/200))+' · '+xp+' XP<br><small>'+T('Побед ','Wins ')+(p.wins+pref.wins)+' · '+T('Серия ','Streak ')+Math.max(p.series,pref.series)+'</small></div></div>'+
 (badges.length?'<div class="row gold">'+badges.map(x=>icon('star')+' '+tr(badge[x])).join(' ')+'</div>':'')+
 '<div class="stack box"><label>'+T('Имя за столом','Display name')+'<input id="name" type="text" maxlength="24" value="'+esc(p.name)+'"></label>'+select('title',T('Титул','Title'),[['',T('Без титула','No title')],...p.badges.filter(k=>titles[k]).map(k=>[k,tr(titles[k])])],p.title||'')+check('private',T('Скрыть из рейтинга и закрыть заявки','Hide from rankings and disable requests'),p.private)+btn('saveProfile',T('Сохранить','Save'),'primary')+auth+(p.canTransfer?btn('transfer',T('Перенести гостевой прогресс','Import guest progress')):'')+'</div>'+
 '<h3>'+T('Друзья','Friends')+'</h3>'+friends.map((x,i)=>'<div class="row between">'+esc(x.name)+(x.request?btn('friend'+i,T('Принять','Accept')):icon('group'))+'</div>').join('')+
 '<small>ID · '+p.id+'</small><div class="row"><input type="text" id="friendId" class="grow" placeholder="ID">'+btn('add',T('Добавить','Add'))+'</div>'+
 p.inbox.map((x,i)=>btn('in'+i,esc(x.from)+' · '+x.code,'','link')).join('')+
 (p.blocked.length?'<h3>'+T('Блокировки','Blocked')+'</h3>'+p.blocked.map((x,i)=>btn('un'+i,T('Снять · ','Unblock · ')+x.slice(0,10))).join(''):'')+
 (entries.length?'<h3>'+T('Недавние соперники','Recent opponents')+'</h3>'+entries.slice(0,12).map(([id,name],i)=>btn('rival'+i,esc(name)+' · '+p.history.filter(x=>x.ids.includes(id)).length)).join(''):'')+
 '<h3>'+T('Мои партии','My games')+'</h3><div class="stack" id="records">'+(recent(all)||'<small>'+T('Сыграйте первую партию','Play your first match')+'</small>')+'</div>')
 const refresh=()=>profile(home,join,replay)
 on('saveProfile',async()=>{const out=await api('save',{name:$('name').value,private:$('private').checked,title:$('title').value});pref.name=out.name;store();home()})
 on('transfer',async()=>{await api('transfer');await refresh()})
 on('add',async()=>{await api('friend',{target:$('friendId').value.trim()});toast(T('Заявка отправлена','Request sent'))})
 friends.forEach((x,i)=>on('friend'+i,async()=>{await api('friend',{target:x.id});await refresh()}))
 p.inbox.forEach((x,i)=>on('in'+i,()=>join(x.code)))
 p.blocked.forEach((target,i)=>on('un'+i,async()=>{await api('block',{target});await refresh()}))
 const bind=()=>all.forEach(h=>on('r'+h.match,()=>replay(h)))
 entries.slice(0,12).forEach(([id],i)=>on('rival'+i,()=>{$('records').innerHTML=recent(all.filter(h=>h.ids?.includes(id)));bind();$('records').scrollIntoView()}))
 bind()
}
export async function leaderboard(){
 const p=await api('profile'),now=Date.now()
 const menu=[]
 for(let id of ids)for(let [variant,name] of Object.entries(games[id].variants)){
  const g=games[id],opts=g.options?.(variant,lang)
  for(let n=g.seats[0];n<=g.seats[1];n++){
   const opt=opts?.find(x=>['clock','mode'].includes(x.key)||id==='nardy'&&x.key==='target'||id==='domino'&&n===4&&x.key==='teams')
   for(let [v,label] of opt?.values||[['','']]){
   const c=config(id,{variant,n,[opt?.key]:v})
   menu.push([scoreKey(c,now),[tr(g.title),tr(name),label,g.seats[1]>2?n:''].filter(Boolean).join(' · ')])
   }
  }
 }
 popup(T('Рейтинг','Rankings'),select('category',T('Сезон ','Season ')+season(now),menu,menu[0][0])+'<div class="stack" id="leaders"></div><small>'+T('Учитываются только подбор и турниры. В дуэлях действует Elo, за общим столом — средний результат парных сравнений по местам.','Only ranked games and tournaments count. Elo for duels, average pairwise placement score at larger tables.')+'</small>')
 const load=async()=>{
  const key=$('category').value,rows=await api('leaderboard',{key})
  if(!$('leaders')||$('category').value!==key)return
  const mine=p.ratings[key]
  $('leaders').innerHTML=(mine?'<div class="gold">'+T('Ваш ранг · ','Your rank · ')+rank(mine)+' · '+mine+'</div>':'')+(rows.map((x,i)=>'<div class="row between player"><strong>'+(i+1)+'. '+esc(x.name)+'</strong><span>'+rank(x.score)+' · '+x.score+'</span></div>').join('')||'<p>'+T('Рейтинговых партий пока нет.','No ranked games yet.')+'</p>')
 }
 on('category',load,'change');await load()
}
export async function cup(join,start=undefined,previous=false){
 const [p,t]=await Promise.all([api('profile'),api('cup',{start})])
 const signed=t.roster.some(x=>x.id===p.id)
 const reasons={game:['Победа','Won'],walkover:['Неявка','No-show'],time:['Время вышло','Flag fell'],bye:['Без соперника','Bye'],draw:['Ничья · раньше подана заявка','Draw · earlier registration']}
 const pairs=t.rounds.flat()
 popup(T('Кубок недели','Weekly cup'),'<h3>'+T('Шахматы · блиц 5+0','Chess · blitz 5+0')+'</h3><div class="gold">'+new Date(t.start).toLocaleString(lang)+' · '+t.roster.length+' / 16</div><p>'+T('Пять минут на подтверждение. При ничьей или общей неявке проходит тот, кто зарегистрировался раньше. При двух и более участниках чемпион получает 300 очков и 500 XP.','Check in within five minutes. Earlier registration breaks ties and mutual no-shows. With at least two players the champion earns 300 points and 500 XP.')+'</p>'+
 (t.start>t.now?btn('register',signed?T('Снять заявку','Withdraw'):T('Зарегистрироваться','Register'),'primary'):'')+
 (t.done?'<b>'+(t.champion?T('Победитель · ','Winner · ')+esc(t.champion.name):T('Заявок не было','No entries'))+'</b>':'<small id="cupCountdown"></small>')+
 t.rounds.map((round,i)=>'<h3>'+T('Раунд ','Round ')+(i+1)+'</h3>'+round.map(pair=>'<div class="box">'+pair.players.map(x=>esc(x.name)).join(' × ')+(pair.winner?' · '+esc(pair.winner.name)+'<br><small>'+tr(reasons[pair.reason])+'</small>':'<br>'+T('Вход до ','Check in by ')+new Date(pair.due).toLocaleTimeString(lang)+(pair.code?btn('pair'+pairs.indexOf(pair),T('Войти','Enter'),'primary'):''))+'</div>').join('')).join('')+
 btn('refresh',T('Обновить','Refresh'))+btn('otherWeek',previous?T('Текущая неделя','Current week'):T('Прошлая неделя','Previous week')))
 on('otherWeek',()=>cup(join,previous?undefined:t.start-WEEK,!previous))
 on('refresh',()=>cup(join,start,previous));on('register',async()=>{await api(signed?'withdraw':'register');await cup(join)})
 pairs.forEach((x,i)=>on('pair'+i,()=>join(x.code)))
 const el=$('cupCountdown'),received=Date.now(),me=pairs.find(x=>x.code&&!x.winner)
 if(!el)return
 const due=me?.due||t.start
 let last=received,wasPositive=due>t.now
 const countdown=async()=>{
  if(!el.isConnected||!$('panel').open)return
  const now=Date.now(),left=Math.ceil((due-t.now-now+received)/1000)
  const clock=Math.floor(left/3600)+':'+String(Math.floor(left/60)%60).padStart(2,'0')+':'+String(left%60).padStart(2,'0')
  el.textContent=left>0?(me?T('До конца регистрации на матч · ','Check-in closes in '):T('До начала · ','Starts in '))+clock:T('Турнир идёт','Tournament in progress')
  if(!document.hidden&&(now-last>=15000||left<=0&&wasPositive)){
   last=now;wasPositive=left>0
   try{
    const fresh=await api('cup',{start:t.start})
    if(!el.isConnected||!$('panel').open)return
    if(fresh.done||fresh.roster.length!==t.roster.length||JSON.stringify(fresh.rounds)!==JSON.stringify(t.rounds)){
     await cup(join,start,previous)
     return
    }
   }catch{/* The refresh button is available when connectivity returns. */}
  }
  setTimeout(countdown,1000)
 }
 countdown()
}
const categories={board:['Доски','Boards'],pieces:['Фигуры','Pieces'],dice:['Кубики','Dice'],cards:['Рубашки','Card backs'],avatar:['Аватары','Avatars'],frame:['Рамки','Frames']}
export async function shop(home){
 const p=await syncClub().catch(()=>({badges:[],credit:0,wins:0,inventory:[]}))
 let cat='board',material=pref.theme[cat]||'walnut'
 function show(){
  const inventory=new Set(['walnut','marble',...pref.inventory,...p.inventory])
  if(pref.wins+p.wins>0)inventory.add('carved')
  if(p.premium)Object.keys(paints).forEach(x=>inventory.add(x))
  const cost=costs[material]
  const localCredit=Math.max(0,pref.credit-(pref.spent||0)),owned=inventory.has(material)
  const onServer=p.id&&(owns(p,material)||!owned&&p.credit>=cost)
  const credit=onServer?p.credit:localCredit
  const theme={...pref.theme,[cat]:material}
  const color=paints[material][2]
  let preview=avatar(theme)
  if(cat==='board')preview='<div style="width:160px;height:110px;border:8px solid '+color+';background:repeating-conic-gradient('+color+' 0 25%,#dfc99a 0 50%) 50% / 48px 48px"></div>'
  if(cat==='cards')preview='<div style="height:100px;width:68px;border:4px solid ivory;transform:rotate(10deg);border-radius:9px;background:repeating-linear-gradient(45deg,transparent 0 5px,#fff3 6px 7px),'+color+'"></div>'
  if(cat==='pieces'||cat==='dice')preview='<div style="width:86px;height:86px;background:linear-gradient(135deg,#fff5,transparent),'+color+';border:2px solid #e4c081;border-radius:'+(cat==='dice'?'15px':'50%')+';text-align:center;font:56px/80px Georgia;color:'+(material==='marble'?'#18271f':'#fff6d6')+'">'+(cat==='dice'?'⚄':'♞')+'</div>'
  popup(T('Магазин','Shop'),'<div class="row between"><b class="gold">'+T('В сети · ','Online · ')+p.credit+' / '+T('На устройстве · ','On device · ')+localCredit+'</b><small>'+T('Инвентарь · ','Inventory · ')+inventory.size+' / 6</small></div>'+select('kind',T('Оформление','Appearance'),Object.entries(categories).map(([k,v])=>[k,tr(v)]),cat)+'<div class="preview">'+preview+'</div><div class="fields">'+Object.entries(paints).map(([key,v])=>btn(key,'<i class="swatch" style="background:'+v[2]+'"></i>'+tr(v)+(inventory.has(key)?' ✓':''),material===key?'chosen':'')).join('')+'</div>'+
  btn('equip',owned?T('Применить','Equip'):T('Получить за ','Unlock for ')+cost,'primary')+'<small>'+(onServer?T('Сохраняется в профиле. ','Saved to your profile. '):T('Сохраняется на этом устройстве. ','Saved on this device. '))+T('Орех и мрамор доступны сразу. Резное дерево открывается за первую победу. Очки за игру не связаны с фишками.','Walnut and marble are included. Win a game to unlock carved wood. Points are separate from chips.')+'</small>'+(p.premium?'<b>VSEM Premium · Test</b>':''))
  on('kind',()=>{cat=$('kind').value;material=pref.theme[cat]||'walnut';show()},'change')
  for(let key of Object.keys(paints))on(key,()=>{material=key;show()})
  on('equip',async e=>{
   if(!owned&&credit<cost)return toast(T('Недостаточно очков','Not enough points'))
   const category=cat,choice=material,button=e.currentTarget
   button.disabled=true
   try{
    pref.localTheme??={}
    if(onServer){
     await api('unlock',{category,material:choice})
     delete pref.localTheme[category]
    }else{
     if(!owned){pref.spent=(pref.spent||0)+cost;pref.inventory.push(choice)}
     pref.localTheme[category]=choice
    }
    pref.theme[category]=choice;store();home()
   }finally{button.disabled=false}
  })
 }
 show()
}
