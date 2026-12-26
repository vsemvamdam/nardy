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
