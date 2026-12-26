import {uid} from './games.js'
export const $=/** @type {<K extends string>(id: K) => K extends 'panel' ? HTMLDialogElement : K extends 'start' ? HTMLButtonElement : HTMLElement & Partial<Pick<HTMLInputElement,'checked'|'files'|'select'|'value'>>} */ (id=>document.getElementById(id))
export const read=(k,f)=>{try{return JSON.parse(localStorage.getItem('vg:'+k))??f}catch{return f}}
export const save=(k,v)=>{try{localStorage.setItem('vg:'+k,JSON.stringify(v))}catch{toast('Storage unavailable')}}
export const lang=read('lang','ru'),en=lang==='en'
export const T=(ru,english)=>en?english:ru, tr=pair=>pair[+en]
document.documentElement.lang=lang
document.title=T('VSEM Games · Все за одним столом','VSEM Games · All at one table')
export const pref=read('pref',{sound:true,vibrate:false,angle:0,name:localStorage.getItem('nardy-name')||T('Гость','Guest'),theme:{},xp:0,wins:0,credit:0,inventory:[],badges:[],series:0,history:[]})
export const store=()=>save('pref',pref)
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const icons={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 cup:'M7 3h10v7a5 5 0 0 1-10 0z M7 5H3q0 7 5 7M17 5h4q0 7-5 7M12 15v5M7 21h10',
 ranks:'M3 20V10h5v10H3ZM10 20V4h5v16h-5ZM17 20v-7h4v7Z',
 shop:'M4 8h16l1 13H3ZM8 10V6a4 4 0 0 1 8 0v4',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
 group:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20a7 6 0 0 1 14 0M16 4q6 2 0 8m2 3q4 1 4 5',
 key:'M14 14a6 6 0 1 0-4-4l-8 8v4h4v-3h3v-3h3ZM17 7h.1',
 world:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2a16 16 0 0 1 0 20 16 16 0 0 1 0-20Z',
 plus:'M12 5v14M5 12h14', close:'M5 5l14 14M5 19 19 5',
 gear:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M9 3l-1 2-3 .5-2 4L5 12l-2 2.5 2 4 3 .5 1 2h6l1-2 3-.5 2-4-2-2.5 2-2.5-2-4-3-.5-1-2Z',
 home:'M3 10l9-8 9 8v11h-6v-7H9v7H3Z',
 log:'M3 12a9 9 0 1 0 2-6M3 3v5h5M12 7v6l4 2',
 link:'M10 14l4-4M8 10l-4 4a4.2 4.2 0 0 0 6 6l4-4M16 14l4-4a4.2 4.2 0 0 0-6-6l-4 4',
 chat:'M3 4h18v13H9l-6 4ZM7 10h10',book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 play:'M6 3v18l14-9Z',flag:'M5 22V3c5-4 9 4 15 0v11c-6 4-10-4-15 0',
 star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z'}
export const icon=i=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'
export const btn=(id,label,cls='',ic='')=>'<button type="button" id="'+id+'" class="'+cls+'">'+(ic?icon(ic):'')+label+'</button>'
export const ib=(id,label,ic)=>'<button class="bare" id="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(ic)+'</button>'
export const options=(values,v)=>values.map(([x,label])=>'<option value="'+esc(x)+'" '+(String(x)===String(v)?'selected':'')+'>'+esc(label)+'</option>').join('')
export const select=(id,label,values,v)=>'<label>'+esc(label)+'<select id="'+id+'">'+options(values,v)+'</select></label>'
export const check=(id,label,value=false)=>'<label class="switch"><input id="'+id+'" type="checkbox" '+(value?'checked':'')+'>'+label+'</label>'
// WebKit can retain the previous orientation's media rules until the next
// interaction when the board uses size containment. Re-evaluate its containing
// block on rotation without recreating the board, focus or the video elements.
window.addEventListener('resize',()=>{
 document.body.style.width='min(100%, '+window.innerWidth+'px)'
})
const panel=$('panel')
panel.setAttribute('aria-labelledby','panelTitle')
export function popup(title,body){
 // Preserve the selected field when changing modes or adding seats. Replacing
 // the dialog content also resets WebKit's native scroll position and focus.
 const trigger=panel.open && panel.contains(document.activeElement)?document.activeElement.id:''
 const top=panel.scrollTop
 document.body.append(toastEl)
 toastEl.hidden=true
 panel.innerHTML='<div class="row between"><h2 id="panelTitle">'+title+'</h2>'+ib('closePanel',T('Закрыть','Close'),'close')+'</div><div class="stack">'+body+'</div>'
 const start=$('start')
 if(start){
  const bar=document.createElement('div')
  bar.className='startBar'
  start.replaceWith(bar)
  bar.append(start)
  panel.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('chosen'))))
 }
 const restore=trigger && trigger!=='closePanel' && $(trigger)
 if(!panel.open)panel.showModal()
 panel.scrollTop=restore?top:0
 if(restore && panel.contains(restore)){
  restore.focus({preventScroll:true})
  restore.scrollIntoView({block:'nearest'})
 }
 $('closePanel').onclick=close
}
export function close(){panel.close()}
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
export const on=(id,fn,type='click')=>$(id)?.addEventListener(type,async e=>{try{await fn(e)}catch(error){fail(error)}})
let timer
export function toast(s){
 let el=$('toast')
 if(panel.open)panel.append(el)
 else document.body.append(el)
 el.hidden=false;el.textContent=s;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,3400)
}
const toastEl=$('toast')
panel.addEventListener('close',()=>{document.body.append(toastEl);toastEl.hidden=true})
const errors={turn:['Сейчас ход другого игрока','Wait for your turn'],illegal:['Этот ход невозможен','Illegal move'],rate:['Повторите чуть позже','Please wait'],stale:['Позиция изменилась','Position changed'],denied:['Действие недоступно','Action unavailable'],locked:['Вход закрыт','Room is locked'],password:['Проверьте пароль','Check password'],missing:['Комната или партия не найдена','Room or game not found'],full:['Добавьте свободное место для участника','Add an open seat for the player'],finished:['Партия завершена','Game finished'],large:['Слишком большой файл','File too large'],late:['Регистрация закрыта','Registration closed']}
export const fail=e=>toast(tr(errors[e.message]||['Не удалось выполнить действие. Проверьте соединение.','Action failed. Check your connection.']))
const guest=read('guest',null)||uid()+uid()
save('guest',guest)
export async function api(op,data={}){
 const res=await fetch('/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':guest},body:JSON.stringify({name:pref.name,...data,op}),signal:AbortSignal.timeout(15000)})
 const value=await res.json()
 if(!res.ok)throw Error(value.error)
 return value
}
let ac
export function sound(){
 if(pref.vibrate)navigator.vibrate?.(16)
 if(!pref.sound)return
 try{
  ac??=new AudioContext()
  const a=ac.createOscillator(),gain=ac.createGain()
  a.type='triangle';a.frequency.value=540;a.frequency.exponentialRampToValueAtTime(115,ac.currentTime+.07)
  gain.gain.value=.105;gain.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.09)
  a.connect(gain).connect(ac.destination);a.start();a.stop(ac.currentTime+.1)
 }catch{}
}
const callbacks=new Map()
let worker
export function local(op,data={}){
 if(!worker){
  worker=new Worker('/local-worker.js?v=1.0.1',{type:'module'})
  worker.onmessage=({data:d})=>{let job=callbacks.get(d.key);callbacks.delete(d.key);if(job)d.error?job.reject(Error(d.error)):job.resolve(d.result)}
  worker.onerror=()=>{for(let x of callbacks.values())x.reject(Error('worker'));callbacks.clear();worker.terminate();worker=null}
 }
 return new Promise((resolve,reject)=>{const key=uid();callbacks.set(key,{resolve,reject});worker.postMessage({key,op,data})})
}
export const paints={walnut:['Орех','Walnut','#945a36'],marble:['Мрамор','Marble','#dae0d4'],obsidian:['Обсидиан','Obsidian','#484455'],gold:['Золото','Gold','#eac46c'],carbon:['Карбон','Carbon','#374849'],carved:['Резное дерево','Carved wood','#c8844b']}
export const avatar=(theme=pref.theme)=>'<span class="avatar" style="background:linear-gradient(135deg,'+(paints[theme.avatar]?.[2]||'#836442')+',#1b1b1e);border-color:'+(paints[theme.frame]?.[2]||'var(--gold)')+'">'+icon(theme.avatar==='gold'?'star':'user')+'</span>'

