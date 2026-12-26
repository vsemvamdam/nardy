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

const key=Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAq2o2ZMO8pUDUpp5qP+yc+FIEWQLdoFAezxEKWkoFEqLW7XxbpdaBKiPYx2YfJkS3QLbUj1yHHXZtVUEE+o+yKsJ4pT+tlTMyeT0lF1PMjK+MrhnYW1nCgnuzFUmvlDXz+jS/tDued8+uJ9+0Mh1ZyODuOUUEG7bzqkhqfn7AIpl/RB8UqW18YbGTSJhDoN/sQYpwTMc35DIP8H0pPQzwzLOvr1k36QtGT8fCMXKCusgZSEFf5FT1t/WgyQ5zK9uxXaQuq81plX+8YyJaUHxj+arYAWqvRS1qFqJ7fSDZaj6mXdCvwUiuN77yJQERQm8S4mplCR/JSZWpQSrN0jdUkbcWklfREJsATBSD+9qTC4U/zQjDB1jsLqK4LTJZYdHaidxtw36moVIOyGsOQ5UOka0YM6tRMaqq4mLniAwIiCxR0LrHt29wo83fufdKFryGX5v8bzCZ+GZlU4hJj77fgkKAMMTjf/0okV1mf8zQW0QFwRbiHn9rXHjDKtQ8faBPAgMBAAE=','base64')
const sealed=publicEncrypt({key,type:'spki',format:'der',oaepHash:'sha256'},Buffer.from(JSON.stringify({code,token:peers[1]})))
console.log('IOSROOM_SEALED '+sealed.toString('base64'))
