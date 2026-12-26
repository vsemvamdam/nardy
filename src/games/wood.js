// Палитры влияют только на отрисовку. Все фигуры — оригинальные контуры.
const colors={
  walnut:['#edc993','#885131','#fff9e3','#241d19','#f8f2dd'],
  marble:['#f4eee0','#718481','#fff','#293939','#f4f4ef'],
  obsidian:['#bcc5d0','#374156','#f0f6ff','#101526','#373849'],
  gold:['#ffe5a0','#6b3c25','#ffe8a5','#4d2511','#edc15b'],
  carbon:['#bac5c5','#353c3f','#edfff8','#111b1c','#13191a'],
  carved:['#e6ad63','#64412f','#ffdf9b','#482217','#aa663d']
}
const palette=t=>Object.hasOwn(colors,t)?colors[t]:colors.walnut
export function finish(ctx) {
  const {board,pieces,dice}=ctx.theme || {}
  const [a,b]=palette(board), [,,c,d]=palette(pieces), [,,,,e]=palette(dice)
  const tilt=Math.min(Math.max(+ctx.angle||0,0),30)
  return '--ivory:'+a+';--rosewood:'+b+';--light-man:'+c+';--dark-man:'+d+';--die:'+e+';--dot:'+
    (['obsidian','carbon','carved'].includes(dice)?'#fffbd9':'#352514')+';--angle:'+tilt+'deg;'
}
export const texture=`
.vg-wood{box-sizing:border-box;position:relative;background:repeating-linear-gradient(174deg,#ffe19d08 0 1px,transparent 1px 4px,#2216000f 5px 7px,transparent 7px 13px),linear-gradient(113deg,#321708,#946341 17%,#432312 46%,#51280e 70%,#aa6a3b 89%,#36180b);
border:2px solid #ad7849;box-shadow:inset 0 0 0 2px #321807a8,inset 0 0 0 3px #ecc57d80,0 5px 0 #291509,0 12px 22px -10px #000a;border-radius:10px;transform:perspective(1600px) rotateX(var(--angle,0deg));transform-origin:50% 50%;user-select:none}
.vg-wood button.vg-cell{display:grid;place-items:center;position:relative;border:0;outline-offset:-3px;box-shadow:none;text-shadow:none;margin:0;padding:0;border-radius:0;min-height:0;min-width:0;width:100%;height:100%;line-height:1;transform:none;transition:none;filter:none;opacity:1;touch-action:manipulation;font:600 14px/1 system-ui;overflow:visible}
.vg-wood button.vg-cell:focus-visible{outline:3px solid #5fffea;z-index:4}
.vg-man{display:block;position:relative;box-sizing:border-box;aspect-ratio:1;border-radius:50%;width:80%;background:radial-gradient(circle at 40% 20%,#fff3,transparent 48%),linear-gradient(140deg,#fff2,transparent 52%,#0004),var(--light-man);box-shadow:0 1px 0 1px #583716,0 4px 5px #180900a8,inset 0 1px 1px #fff9,inset 0 -2px 1px #0003;font-style:normal}
.vg-man.dark{background:radial-gradient(circle at 40% 20%,#fff2,transparent 46%),linear-gradient(140deg,#fff1,transparent,#0006),var(--dark-man);box-shadow:0 1px 0 1px #090c09,0 4px 5px #180900a8,inset 0 1px 1px #fff7,inset 0 -2px 1px #0008}
.vg-man:before{content:'';position:absolute;inset:12%;border:1px solid #0003;border-radius:100%;box-shadow:0 1px #fff6,inset 0 1px #0003}
.vg-foot{display:flex;gap:.4rem;align-items:center;justify-content:center;flex-wrap:wrap;margin-top:12px;color:var(--text,#fff5dc);font:500 .9rem/1.3 system-ui;font-variant-numeric:tabular-nums}
.vg-foot button{min-height:40px;padding:.5em .85em;font-size:.88rem}
`
const style=`
.vg-grid{display:grid;grid-template-columns:repeat(var(--size),1fr);grid-template-rows:repeat(var(--size),1fr);aspect-ratio:1;width:min(100%,62dvh,650px);margin:auto;padding:clamp(9px,1.8vmin,16px);container-type:inline-size}
.vg-grid button.vg-cell{grid-template-columns:100%;grid-template-rows:100%;background:repeating-linear-gradient(176deg,transparent 0 2px,#00000006 3px 4px,transparent 5px 10px),linear-gradient(116deg,#fff1,#8044100c,#0001),var(--ivory)}
.vg-grid button.vg-cell.shade{background-color:var(--rosewood)}
.vg-grid button.vg-cell.last{box-shadow:inset 0 0 0 20vmin #ffe74e59}
.vg-grid button.vg-cell.pick{box-shadow:inset 0 0 0 20vmin #2af5c482,inset 0 0 0 2px #65ffcb}
.vg-grid button.vg-cell.check{box-shadow:inset 0 0 0 20vmin #c32826b3}
.vg-grid button.vg-cell.dest:after{content:'';position:absolute;box-sizing:border-box;width:30%;aspect-ratio:1;border-radius:100%;background:#026448e0;border:1.5px solid #afffda;box-shadow:0 1px 4px #001a0e78;z-index:2}
.vg-grid button.vg-cell.dest.occupied:after{width:94%;background:none;border:3px solid #74ffc7;box-shadow:0 0 0 2px #003625aa}
.vg-grid button.vg-cell:disabled{cursor:default}
.vg-grid button.vg-cell:not(:disabled):hover{outline:2px solid #f4d483;z-index:1}
.vg-cell small{position:absolute;bottom:3%;right:5%;color:#42210e;font:700 clamp(9px,2.25cqi,14px)/1 system-ui;pointer-events:none}
.vg-cell.shade small{color:#fff3cf}
.vg-cell small.rank{left:4%;right:auto;top:4%;bottom:auto}
.vg-grid button.vg-cell>.vg-man{position:absolute;inset:10%;width:80%;height:80%}
.vg-cell .vg-man svg{position:absolute;inset:16%;width:68%;height:68%;filter:drop-shadow(0 1px 1px #34170180)}
.vg-piece{position:absolute;inset:3%;width:94%;height:94%;filter:drop-shadow(0 2px 1px #0007);pointer-events:none}
.vg-track{position:absolute;inset:clamp(9px,1.8vmin,16px);width:calc(100% - 2 * clamp(9px,1.8vmin,16px));aspect-ratio:1;pointer-events:none;z-index:2}
@media(max-height:510px) and (orientation:landscape){.vg-grid{width:min(100%,65dvh)}.vg-foot{margin-top:8px}.vg-foot button{min-height:32px}}
`
export const coord=(i,n)=>'abcdefghij'[i%n]+(n-Math.floor(i/n))
export const disc=v=>v?'<i class="vg-man'+(v<0?' dark':'')+'">'+(Math.abs(v)===2?
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 8 11 15 16 5 21 15 28 8 25 23H7ZM8 26H24" fill="#f8c858" stroke="#734117" stroke-width="2"/></svg>':'')+'</i>':''
export function grid(root,ctx,{n,selected=[],targets=[],last=[],check=-1,available=[],cells,names,tap,footer='',route=[]}) {
  const flip=ctx.ui.flip??(ctx.seat===1)
  let html='<style>'+texture+style+'</style><div class="vg-wood vg-grid" style="'+finish(ctx)+'--size:'+n+'">'
  const id=x=>flip?n*n-1-x:x
  for(let j=0;j<n*n;j++) {
    const i=id(j), row=Math.floor(j/n),col=j%n, square=coord(i,n)
    const cls=['vg-cell',(row+col)%2?'shade':'',last.includes(i)?'last':'',selected.includes(i)?'pick':'',targets.includes(i)?'dest':'',check===i?'check':'',cells[i]?'occupied':''].join(' ')
    html+='<button type="button" class="'+cls+'" data-square="'+square+'" aria-label="'+square+(names?.[i]?' '+names[i]:'')+'"'+(ctx.active&&(available.includes(i)||targets.includes(i))?'':' disabled')+'>'+cells[i]+
      (col===0?'<small class="rank">'+square.slice(1)+'</small>':'')+(row===n-1?'<small>'+square[0]+'</small>':'')+'</button>'
  }
  if(route.length>1) {
    const points=route.map(i=>(id(i)%n+.5)+','+(Math.floor(id(i)/n)+.5)).join(' ')
    html+='<svg class="vg-track" viewBox="0 0 '+n+' '+n+'" aria-hidden="true"><polyline stroke="#103e31b8" stroke-width=".13" points="'+points+'" fill="none"/><polyline stroke="#91ffce" stroke-width=".07" points="'+points+'" fill="none"/></svg>'
  }
  html+='</div><div class="vg-foot">'+footer+'<button data-flip type="button">'+(ctx.lang==='en'?'Flip board':'Развернуть')+'</button></div>'
  const focused=root.querySelector('.vg-cell:focus-visible')?.dataset.square
  root.innerHTML=html
  const buttons=[...root.querySelectorAll('button.vg-cell')]
  buttons.forEach((b,j)=>{
    b.onclick=()=>tap(id(j))
    b.onkeydown=e=>{
      const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-n,ArrowDown:n}[e.key]
      if(!d)return
      e.preventDefault()
      for(let k=j+d;buttons[k];k+=d)if(!buttons[k].disabled){buttons[k].focus();break}
    }
  })
  if(focused)buttons.find(b=>b.dataset.square===focused&&!b.disabled)?.focus({preventScroll:true})
  root.querySelector('[data-flip]').onclick=()=>{ctx.ui.flip=!flip;ctx.redraw()}
}
