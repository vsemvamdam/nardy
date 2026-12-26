import {publicEncrypt} from 'node:crypto'
import {randomBytes} from 'node:crypto'
import {appendFileSync} from 'node:fs'
const token=()=>randomBytes(32).toString('hex')
const peers=[token(),token()]
async function api(i,data){
 const res=await fetch('https://nardy-video-chef.ichefi.chatgpt.site/api/vsem',{method:'POST',headers:{'X-Vsem':peers[i],'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!res.ok)throw Error('temporary game '+res.status)
 return res.json()
}
const password=token()
const {code}=await api(0,{op:'create',id:'chess',opts:{clock:'3600+30'},bots:[0,0],password})
const {rated,seat}=await api(1,{op:'join',code,password})
if(rated||seat!==1)throw Error('not a test room')
const pair=Buffer.from(JSON.stringify({peers,code,salt:token()})).toString('base64')
appendFileSync(process.env.GITHUB_OUTPUT,'pair='+pair+'\n')

const key=Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA45PzHGqPfvTUr7X2wnF2wB6u+qa1BnF7OyOPxXcwotmO/2wjAusuB7kiTKYfNIqbQa4EPYViRkWJxNlc/EPHFnXSAIeJ6pcXPuzHnZzScDp7bEL31J4bTyEYaob3NV3UcgRpyLCB9OqG+VF9OGA+/MYQl3DIjzAloF56iEkQpHG2TIAkbaohtOqpdRHfrU64Itqohnu+oKXBJAdIPjiLTGJo9K59e2ISE3Qs3qWtcIhYVEwBcHABQ/qWolSD0oUUG1kZpnzwlqg8796+vMvIOeqouoSLUpru1qWlRnpHdjq+zzQ8dKp5MN7SA55ATchVGuYsJwDjFskVOt1up3nXrMxi9qRTafGufeKWimJgKpjeFkM5N87AZIzqerr48Kdk8yNxKEKcwQo1PWnPjPPRYqPGmWdHmlEAFmVIxs6IAJdukwkUlt7QmZBbPQzroAUCu1Goc0zMmHZkYlg/4BZLNMYlMYWQeo549hqFNGHIwLz5ihOvYSSkVm0xi1oGIVNZAgMBAAE=','base64')
const sealed=publicEncrypt({key,type:'spki',format:'der',oaepHash:'sha256'},Buffer.from(JSON.stringify({code,token:peers[1]})))
console.log('IOSROOM_SEALED '+sealed.toString('base64'))
