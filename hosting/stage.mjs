import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const packageDir = (await readdir('node_modules/.pnpm')).find(n => n.startsWith('miniflare@'));
const { Miniflare } = await import(pathToFileURL(resolve(`node_modules/.pnpm/${packageDir}/node_modules/miniflare/dist/src/index.js`)).href);
const workerFiles = (await readdir('dist/server', { recursive: true })).filter(p => /\.(m?js)$/.test(p));
const ordered = ['index.js', ...workerFiles.filter(p => p !== 'index.js')];
// Match the published Worker: static assets are served before application routes.
const mf = new Miniflare({ modules: ordered.map(p => ({ type: 'ESModule', path: resolve('dist/server', p) })), modulesRoot: resolve('dist/server'), compatibilityDate: '2026-05-15', compatibilityFlags: ['nodejs_compat'], d1Databases: ['DB'], assets: { directory: resolve('dist/client'), binding: 'ASSETS', routerConfig: { has_user_worker: true } }, cf: false });
const db = await mf.getD1Database('DB');
const journal = JSON.parse(await readFile('drizzle/meta/_journal.json', 'utf8'));
for (const migration of journal.entries) {
 const sql = await readFile('drizzle/'+migration.tag+'.sql', 'utf8');
 for(const s of sql.replaceAll('--> statement-breakpoint','').split(';').map(v=>v.trim()).filter(Boolean))await db.prepare(s).run()
}
const page=await mf.dispatchFetch('https://nardy.test/')
const html=await page.text()
assert.match(html,/VSEM Games/)
assert.ok(html.includes('club.js?v=1.0.1'))
const status=await mf.dispatchFetch('https://nardy.test/api/vsem')
assert.equal((await status.json()).version,'1.0.1')
for(const file of ['touch.png','icon-192.png','icon-512.png','club.js?v=1.0.1','club.css?v=1.0.1','local-worker.js?v=1.0.1']){
 const asset=await mf.dispatchFetch('https://nardy.test/'+file)
 assert.equal(asset.status,200,file)
 assert.ok((await asset.arrayBuffer()).byteLength>300)
}
const req=async(token,op,data={})=>{
 const res=await mf.dispatchFetch('https://nardy.test/api/vsem',{method:'POST',headers:{'Content-Type':'application/json','X-Vsem':token.repeat(64)},body:JSON.stringify({op,...data})})
 const value=await res.json()
 assert.equal(res.status,200,value.error)
 return value
}
for(const id of ['nardy','chess','checkers','poker','durak','domino','sea','pool']){
 const {code}=await req('1','create',{id,opts:{n:2}})
 if(id==='chess')assert.ok((await req('1','ice',{code})).some(x=>String(x.urls).includes('turn:')))
 await req('2','join',{code})
 await req('3','join',{code,watch:true})
 await req('1','ready',{code,match:null})
 const r=await req('2','ready',{code,match:null})
 assert(r.view&&r.seat===1)
 const observer=await req('3','poll',{code})
 assert.equal(observer.seat,-1)
 assert.equal(observer.view.winner,null)
 const over=await req('1','resign',{code,seq:0,match:r.match})
 assert.notEqual(over.view.winner,null)
 console.log('D1 verified',id)
}
console.log('stage PASS')
await mf.dispose()
