import fs from 'node:fs'
import path from 'node:path'
const base=process.argv[2]
const host=JSON.parse(fs.readFileSync(path.join(base,'.openai/hosting.json')))
if(host.d1!=='DB'||host.project_id!=='appgprj_6ac7f3986b7481919998b9d114a52237')throw Error('wrong host')
const entries=['club.js','local-worker.js'].map(x=>fs.readFileSync('dist/'+x,'utf8')).join('\n')
for(let file of fs.readdirSync('dist')){
 if(file.startsWith('lib-')&&!entries.includes(file))continue
 if(file==='server.mjs'||file==='index.html')continue
 fs.copyFileSync('dist/'+file,path.join(base,'public',file))
}
fs.writeFileSync(path.join(base,'build/club-html.ts'),'export const clubHTML = '+JSON.stringify(fs.readFileSync('dist/index.html','utf8'))+';\n')
const dest=path.join(base,'app/api/vsem')
fs.mkdirSync(dest,{recursive:true})
fs.copyFileSync('dist/server.mjs',path.join(dest,'server.mjs'))
fs.copyFileSync('hosting/route.ts',path.join(dest,'route.ts'))
let worker=path.join(base,'build/sites-worker.ts'),code=fs.readFileSync(worker,'utf8')
if(!code.includes('clubHTML')){
 code='import { clubHTML } from "./club-html";\n'+code.replace('    let binding =',`    const url = new URL(request.url);
    if (url.pathname === "/" && !url.searchParams.has("legacy") && !url.searchParams.has("room")) {
      return new Response(clubHTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
    }
    let binding =`)
 fs.writeFileSync(worker,code)
}
fs.copyFileSync('hosting/server.d.mts',path.join(dest,'server.d.mts'))
const oldIce=path.join(base,'app/api/ice/route.ts'),relay=path.join(base,'lib/legacy-ice.ts')
if(!fs.existsSync(relay)){
 const existing=fs.readFileSync(oldIce,'utf8')
 const signing=existing.slice(existing.indexOf('    // Public static-auth'),existing.indexOf('  } catch'))
 if(!signing.includes('iceServers: ['))throw Error('Review existing ICE configuration')
 fs.writeFileSync(relay,'export async function legacyIce() {\n'+signing.replace('return json({ iceServers: [','return [').replace('] });','];')+'}\n')
 fs.writeFileSync(oldIce,'import { legacyIce } from "@/lib/legacy-ice";\n'+existing.replace(signing,'    return json({ iceServers: await legacyIce() });\n').replace('return json({ iceServers: JSON.parse(custom) });','return json({ iceServers: JSON.parse(custom).filter((entry: { sharedSecret?: string }) => !entry.sharedSecret) });'))
}
fs.copyFileSync('hosting/stage.mjs',path.join(base,'tests/vsem.test.mjs'))
