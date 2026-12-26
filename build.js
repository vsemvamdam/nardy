import {build} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
fs.mkdirSync('dist',{recursive:true})
fs.cpSync('public','dist',{recursive:true})
const opts={bundle:true,format:'esm',target:'es2022',logLevel:'info',minify:true,legalComments:'inline'}
await build({...opts,entryPoints:{club:'src/client.js','local-worker':'src/local-worker.js'},outdir:'dist',splitting:true,chunkNames:'lib-[hash]'})
await build({...opts,entryPoints:['src/server.js'],outfile:'dist/server.mjs',platform:'browser'})
const texts=[]
for(const dep of ['chess.js','js-chess-engine','qrcode','dijkstrajs','pngjs']){
 const dir='node_modules/'+dep,lic=fs.readdirSync(dir).find(x=>/^licen[cs]e/i.test(x))
 if(!lic)throw Error(dep)
 texts.push(dep+'\n'+fs.readFileSync(path.join(dir,lic),'utf8'))
}
fs.writeFileSync('dist/licenses.txt',texts.join('\n\n'))
console.log('VSEM Games v1.0.2')

await import('./make-icons.js')
