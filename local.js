import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {handle} from './src/server.js'
import {sqlite} from './src/sqlite.js'
mkdirSync('.state',{recursive:true})
const db=sqlite(process.env.VSEM_DB||'.state/vsem.sqlite')
const port=+(process.env.PORT||4173)
createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://127.0.0.1:'+port)
 if(url.pathname==='/api/vsem'){
  const chunks=[];let n=0
  for await(const chunk of req){if((n+=chunk.length)>60000){res.writeHead(413);res.end();return}chunks.push(chunk)}
  const response=await handle(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),db,null,{TESTING:true,TEST_PREMIUM:process.env.TEST_PREMIUM,ICE_SERVERS_JSON:process.env.ICE_SERVERS_JSON})
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return
 }
 if(!/^\/[\w.\-]*$/.test(url.pathname))throw Error()
 const path=url.pathname==='/'?'/index.html':url.pathname
 const type={js:'text/javascript',css:'text/css',html:'text/html',webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml',txt:'text/plain'}[path.split('.').pop()]
 if(!type)throw Error()
 let bytes=readFileSync('dist'+path)
 res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache'});res.end(bytes)
 }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))

