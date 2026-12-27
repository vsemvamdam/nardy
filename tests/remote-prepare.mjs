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

const key=Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAo924eWU4aKUguswIJb+UG4I01iFdDWLv70b2N8eJt9pojmtKrhqLOvP7DdpKFff2ViDpiav9lbqNV7GKBUj3CtIEgmq8ggxfcqHLYC0gxsLfZM5jyi1BTUqiEkLn8O8sQkiVm8qTMcmv4RVJQy3rC2HzIjCTL0G2SXr3/vo0tHpr5HcM2Mn+3zzUjF4GmU99aAAhWNMNgm5BTfJ+IMPKnxSWgrPpoIJd0ig5HyLpRKPKvuIZnRtL/RGfozNWOXDMa9vINH3N95FzJ4KLBPtp7va31njS2EFvVPGoET+2kIjm1hHseZkHsBYp8eAch5sODoNlGY3wfE7ua0eF67RpvKCRefWrEUfeCeqRJtHp4cM8Aj5thPDPDJd+NDO4XVVWW4tKNbHkTYlHxhl5rwthSERln5V7V4fbiTyeMzRrhHkOCjSg1Dj1nJFYVIJZgGZNczW5LWbtJfYE4lvhZlR3KVL9w0a3U0JsKZ7RIrgI2YkfS5qC2DEsNqStQDy+ixtdAgMBAAE=','base64')
const sealed=publicEncrypt({key,type:'spki',format:'der',oaepHash:'sha256'},Buffer.from(JSON.stringify({code,token:peers[1]})))
console.log('IOSROOM_SEALED '+sealed.toString('base64'))
