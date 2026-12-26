// The call is tied to room membership, independent of the current game.
// TURN REST credentials follow https://github.com/coturn/coturn/wiki/turnserver .
import {check} from './table.js'
const sessionId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
const ttl=90000
export function activeCall(r,id,now){
 const member=r.members[id]
 return member?.call && (r.callSeats||r.seats).includes(id) && now-member.callAt<ttl ? member.call : null
}
function validIceUrl(url){
 if(typeof url!=='string')return false
 const m=/^(stun|turn|turns):([a-z0-9.-]+|\[[a-f0-9:]+\])(?::([0-9]{1,5}))?(?:\?transport=(tcp|udp))?$/i.exec(url)
 if(!m||m[3]&&(+m[3]<1||+m[3]>65535))return false
 if(m[1].toLowerCase()==='stun'&&m[4])return false
 return !(m[1].toLowerCase()==='turns'&&m[4]?.toLowerCase()==='udp')
}
export async function iceServers(env,id,now){
 if(!env.ICE_SERVERS_JSON&&env.defaultIce){
  // Keep the existing provider and its short-lived credentials. Offer both
  // UDP 443 and TURN over TLS to clients behind restrictive mobile networks.
  const relay='staticauth.openrelay.metered.ca'
  return (await env.defaultIce()).map(server=>{
   const urls=[].concat(server.urls)
   if(!urls.includes('turn:'+relay+':80'))return server
   return {...server,urls:[...new Set([...urls,'turn:'+relay+':443','turn:'+relay+':80?transport=tcp','turns:'+relay+':443?transport=tcp'])]}
  })
 }
 // A stale URL or incomplete secret must not prevent an otherwise usable
 // direct call. Each deployment may provide multiple independent relays.
 const direct=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}]
 if(!env.ICE_SERVERS_JSON)return direct
 let config
 try{config=JSON.parse(env.ICE_SERVERS_JSON)}catch{return direct}
 if(!Array.isArray(config))return direct
 const accepted=config.filter(s=>{
  if(!s||typeof s!=='object')return false
  const urls=[].concat(s.urls)
  if(!urls.length||!urls.every(validIceUrl))return false
  if(!urls.some(u=>/^turns?:/i.test(u)))return !s.sharedSecret
  return s.sharedSecret!==undefined?typeof s.sharedSecret==='string'&&s.sharedSecret.length>0:typeof s.username==='string'&&s.username&&typeof s.credential==='string'&&s.credential
 })
 if(!accepted.length)return direct
 return Promise.all(accepted.map(async server=>{
  const {urls,sharedSecret}=server
  if([].concat(urls).every(u=>/^stun:/i.test(u)))return {urls}
  if(!sharedSecret)return {urls,username:server.username,credential:server.credential}
  const enc=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',enc.encode(sharedSecret),{name:'HMAC',hash:'SHA-1'},false,['sign'])
  const username=Math.floor(now/1000+3600)+':'+id.slice(0,12)
  const signed=await crypto.subtle.sign('HMAC',key,enc.encode(username))
  return {urls,username,credential:btoa(String.fromCharCode(...new Uint8Array(signed)))}
 }))
}
export function updateCall(r,id,d,now) {
 const member=r.members[id]
 if(d.session!==null) {
  check((r.callSeats||r.seats).includes(id)&&sessionId(d.session))
  if(d.heartbeat)check(member.call===d.session,'stale')
 } else check(member.call===d.previous,'stale')
 // Expired descriptions must also disappear on a heartbeat, even after
 // the last peer has gone offline without sending a hangup.
 r.signals=r.signals.filter(x=>now-x.at<30000 && (d.session===member.call||x.from!==id&&x.to!==id))
 member.call=d.session
 member.callAt=now
 member.video=!!d.session && d.video===true
 member.audio=!!d.session && d.audio===true
}
export function receiveSignal(r,id,d,now) {
 const from=activeCall(r,id,now),session=activeCall(r,d.to,now)
 check(sessionId(from) && sessionId(session) && id!==d.to && d.session===from && d.target===session,'stale')
 const p=d.payload
 check(p && sessionId(p.link) && ['offer','answer','retry'].includes(p.type))
 if(p.type!=='retry')check(typeof p.sdp==='string' && p.sdp.startsWith('v=0') && p.sdp.length<15500)
 // ICE candidates are batched into one SDP per direction. A newer description
 // replaces the previous one so 36 concurrent pairs fit in the room record.
 r.signals=r.signals.filter(x=>now-x.at<30000 && !(x.from===id&&x.to===d.to))
 const payload={type:p.type,link:p.link,sdp:p.type==='retry'?undefined:p.sdp}
 r.signals.push({from:id,to:d.to,source:from,session,payload,num:++r.media,at:now})
}
export function inbox(r,id,cursor,blocked,now){
 const session=activeCall(r,id,now)
 return session?r.signals.filter(x=>x.num>cursor && x.to===id && x.session===session &&
   !blocked.includes(x.from) && now-x.at<30000 && x.source===activeCall(r,x.from,now)):[]
}
