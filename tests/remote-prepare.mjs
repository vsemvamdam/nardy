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

const key=Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAxOGrvKJb1QWz6Z4D1k7lsOwdwNBnA/IIyodsglwYRKh/nqwOpzV91/VrSR8wWU1prOxtZu3phyMCVpvCY7hqW8+WdBUs7UQPLCsM9fia1P3dzrzTjlZzjFQcRaf4Pf00RVpQPkTr1r/6bNTxZuQ3W+QEWUKq8vQR+CzswfcPsjbrOaJGY8Irp/GM5aeteSYIs4Le3b9bwp89ed/AkVcdlGDdZjW19BrrrrBTQzYheYSKRNq5tMLUMBvMF22fpH9pzaT5qzneOpmMVZNz75OzCqWFvi2KHnLTR3AYdVWdizspXnX5Uvlx30Toft8tNEPH1KiRk/8w1tBVRB0QtaPYllVBONLAYbquZHFnvi9clP5jqrIwoP7EpJ5cU7UmkBggH7MS3fFuEI4kxClN6sa+nUb0z8cCHcaP/ejc+fescc+/q2RAYpmHC5i0/o9quS7piDaJaN406hcIClerJtJZbfbKsZaIe5ao0tjKJgy1iMN50OmR5GsxHpwZBoJYwuZ/AgMBAAE=','base64')
const sealed=publicEncrypt({key,type:'spki',format:'der',oaepHash:'sha256'},Buffer.from(JSON.stringify({code,token:peers[1]})))
console.log('IOSROOM_SEALED '+sealed.toString('base64'))
