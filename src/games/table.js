// Card ids are rank-major. The last 36 ids also form a Durak pack.
export const list = n => Array.from({ length:n }, (_,i)=>i)
export const rank = c => 2 + (c >> 2)
export const suit = c => c & 3
export const face = c => ['2','3','4','5','6','7','8','9','10','J','Q','K','A'][rank(c)-2]
export const marks = ['♣','♦','♥','♠']
export const cardName = c => face(c) + marks[suit(c)]
export const range = (x,a,b,d=a) => Number.isInteger(x) && x>=a && x<=b ? x : d
export const pick = (a,rng) => a[Math.floor(rng()*a.length)]
export const sum = a => a.reduce((tot,v)=>tot+v,0)
export const local = lang => (ru,en)=>lang==='en'? en:ru
export function shuffle(a,rng){
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
export function next(s,from,ok) {
  for(let j=1;j<=s.n;j++) { const i=(from+j)%s.n; if(ok(i))return i }
  return -1
}
export function validAction(a,legal){
  if(!a || typeof a!=='object' || Array.isArray(a))return false
  return legal.some(m=>Object.keys(a).length===Object.keys(m).length && Object.keys(m).every(k=>m[k]===a[k]))
}
export function names(ctx,i){
  const name=ctx.names?.[i]
  return typeof name==='string' ? name.slice(0,18).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';') : local(ctx.lang)('Место ','Seat ')+(i+1)
}

const woods={
  walnut:['#61381f','#351c12','#9f6b3f'], marble:['#e0e1d9','#647879','#f3ebd7'],
  obsidian:['#31343a','#10151a','#486169'], gold:['#997038','#54310a','#e5c370'],
  carbon:['#25282f','#0d0e10','#484f60'], carved:['#84442c','#401d10','#bd835a']
}
const palette = k => typeof k==='string' && Object.hasOwn(woods,k)? woods[k] : woods.walnut
export function table(ctx,body,extra=''){
  const [wood,dark,edge]=palette(ctx.theme?.board)
  const [back,deep,line]=palette(ctx.theme?.cards)
  return `<style>
  .felt{--cw:clamp(38px,min(13vw,8.5dvh),78px);--ch:calc(1.44 * var(--cw));--gold2:#f4d38f;--ink:#fff6df;box-sizing:border-box;text-align:center;color:var(--ink);font:400 clamp(14px,1.65vw,16px)/1.25 system-ui,sans-serif;max-width:100%;font-variant-numeric:tabular-nums}
  .felt *{box-sizing:border-box}
  .felt .surface{isolation:isolate;position:relative;background:repeating-linear-gradient(105deg,transparent 0 3px,#00000008 3px 4px),radial-gradient(ellipse at 50% 36%,#18644e,#0c4839 58%,#092c27);border:clamp(5px,1vw,11px) solid ${wood};box-shadow:0 0 0 1px ${edge},0 3px 0 1px ${dark},inset 0 0 0 1px #cdb579b8,inset 0 0 24px #022922,0 9px 13px #0004;border-radius:clamp(22px,5vw,52px);margin:4px 3px 10px;padding:clamp(9px,1.6vw,18px)}
  .felt .line{display:flex;align-items:center;justify-content:center;gap:clamp(4px,1vw,10px);flex-wrap:wrap}
  .felt .gold{color:var(--gold2)}
  .felt .caption{font-size:.9em;color:#e1d7be}
  .felt .controls{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin-top:8px}
  .felt .controls button{min-height:42px;min-width:44px;font-size:1em;padding:7px 13px;white-space:nowrap}
  .felt .vcard,.felt button.vcard{display:inline-flex;position:relative;flex-shrink:0;flex-direction:column;gap:0;align-items:flex-start;justify-content:space-between;width:var(--cw);height:var(--ch);min-height:0;min-width:0;border-radius:calc(var(--cw) * .105);box-shadow:0 2px 5px #001e1c7a,inset 0 0 0 1px #0002;background:linear-gradient(120deg,#fffef9,#f2ecda);color:#202632;padding:calc(var(--cw)*.075);font:700 calc(var(--cw)*.35)/1 Georgia,serif;letter-spacing:-.04em;border:0;transition:transform .15s;vertical-align:middle}
  .felt .vcard.red{color:#b32d35}
  .felt .vcard i{display:block;font:normal calc(var(--cw)*.66)/1 Georgia,serif;align-self:flex-end}
  .felt .vcard:not(.ghost,.back)::before{content:attr(data-suit);font:normal calc(var(--cw)*.29)/1 Georgia,serif;position:absolute;top:9%;right:9%}
  .felt .vcard:not(.ghost,.back)::after{content:"";position:absolute;inset:4%;border:1px solid #86693c22;border-radius:calc(var(--cw)*.074);pointer-events:none}
  .felt .vcard:not(.ghost,.back) i{align-self:center;margin:auto}
  .felt .mini .vcard::before,.felt .mini .vcard::after{display:none}
  .felt .vcard.back{background:repeating-linear-gradient(45deg,transparent 0 6px,#fff2 6px 7px),repeating-linear-gradient(-45deg,transparent 0 6px,#fff2 6px 7px),radial-gradient(ellipse at center,${back},${deep});box-shadow:0 2px 5px #0005,inset 0 0 0 2px #eadfc9,inset 0 0 0 4px ${line};color:#f7e0b3;align-items:center;justify-content:center}
  .felt .vcard.ghost{border:1px dashed #f0dfaf70;background:#001b181c;box-shadow:none}
  .felt button:focus-visible{outline:3px solid #f6d494;outline-offset:3px}
  .felt b{font-weight:650}
  @media(max-height:500px){.felt{--cw:clamp(32px,9dvh,48px)}.felt .surface{padding:8px;margin-bottom:6px}.felt .controls{margin-top:4px}.felt .controls button{min-height:36px}}
  @media(prefers-reduced-motion:reduce){.felt .vcard{transition:none}}
  ${extra}
  </style><div class="felt">${body}</div>`
}
export function card(c,attrs=''){
  if(c==null)return '<span class="vcard ghost"></span>'
  if(c<0)return '<span class="vcard back">V</span>'
  const tag=attrs?'button':'span'
  return `<${tag} class="vcard ${[1,2].includes(suit(c))?'red':''}" ${attrs} data-suit="${marks[suit(c)]}" aria-label="${cardName(c)}"><span>${face(c)}</span><i>${marks[suit(c)]}</i></${tag}>`
}
