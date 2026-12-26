// Optional disposable TURN fixture for isolated browser tests on machines
// without routable ICE host candidates. The ephemeral relay is local only.
// npm install --prefix .cache/ice --ignore-scripts node-turn@0.0.6
// node tests/rtc-stage.js                 (two-way call + end-to-end table)
// PEERS=9 ALL_CAMERAS=1 node tests/rtc-stage.js (nine-way camera call)
// MIXED=webkit node tests/rtc-stage.js (Chromium ↔ WebKit, synthetic devices)
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
const requireFixture=createRequire(resolve('.cache/ice/package.json'))
const Turn=requireFixture('node-turn')
const pass=randomUUID(),port=39786
const relay=new Turn({listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],listeningPort:port,
 authMech:'long-term',credentials:{fixture:pass},debugLevel:'OFF'})
relay.start()
process.env.ICE_SERVERS_JSON=JSON.stringify([{urls:'turn:127.0.0.1:'+port,username:'fixture',credential:pass}])
let ok=false
try {
 if(process.env.MIXED)await import('./rtc-mixed.js')
 else await import('./call-browser.js')
 if(!process.env.PEERS&&!process.env.MIXED) {
  process.env.REQUIRE_RTC='1';process.env.VSEM_DB=':memory:'
  process.env.PORT='4174'
  process.env.VSEM_LOCAL='http://127.0.0.1:'+process.env.PORT
  await import('../local.js')
  await import('./evening.js')
 }
 ok=true
}catch(e){console.error(e.message)}
finally{
 relay.stop()
 process.exit(ok?0:1)
}
