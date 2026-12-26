// Original miniature illustrations. Each instance owns a local set of paint servers.
let serial=0
const range=n=>Array.from({length:n},(_,i)=>i)
const gold=['#fff2bb','#d2a45c','#89602d','#e4b869']
const ink=['#59605b','#212424','#090d11','#191c20']
const cream=['#fffdf0','#faebca','#d5b58b','#a47752']
const wood=['#eca762','#9c532b','#5c2717','#99542c']
function ramp(id,colors,radial=false) {
  const tag=radial?'radialGradient':'linearGradient'
  return '<'+tag+' id="@'+id+'" '+(radial?'cx="32%" cy="18%" r="82%"':'x1="10%" y1="0%" x2="85%" y2="100%"')+'>'+
    colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</'+tag+'>'
}
const u=id=>'url(#@'+id+')'
const defs=()=>`<defs>
  ${ramp('gold',gold)}${ramp('wood',wood)}${ramp('ink',ink)}${ramp('cream',cream)}
  ${ramp('dark',['#777e79','#393c39','#16191a','#101114'],true)}
  ${ramp('ivory',['#fffefa','#ffeecc','#ecd2a4','#b8895b'],true)}
  ${ramp('red',['#ff8265','#c12b24','#6f141c','#ba3730'])}
  ${ramp('green',['#8cbaa1','#46867c','#103834','#174b42'])}
  ${ramp('card',['#fffef6','#fff9e8','#deccae'])}
  ${ramp('ocean',['#9fcec1','#438384','#225567','#112e3c'])}
  <filter id="@blur" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="@shadow" x="-35%" y="-40%" width="170%" height="190%"><feDropShadow dx="1" dy="3.2" stdDeviation="3" flood-color="#060b08" flood-opacity=".52"/></filter>
  <pattern id="@cross" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 0L12 12M12 0L0 12" stroke="#e2c28b" stroke-width=".7"/><circle cx="6" cy="6" r="1.5" fill="#fbe2a3"/></pattern>
  <path id="@spade" d="M0-26 C-6-14-24-9-24 4C-24 17-9 21-3 10Q-3 21-10 24H10Q3 21 3 10C9 21 24 17 24 4C24-9 6-14 0-26Z"/>
  <path id="@heart" d="M0 23C-5 13-24 3-24-10C-24-27-7-27 0-16C7-27 24-27 24-10C24 3 5 13 0 23Z"/>
  <path id="@diamond" d="M0-26Q7-10 21 0Q7 10 0 26Q-7 10-21 0Q-7-10 0-26Z"/>
  <path id="@club" d="M0-26C-13-26-16-11-9-6C-26-9-30 15-15 17Q-6 18-3 10Q-3 21-9 24H9Q3 21 3 10Q6 18 15 17C30 15 26-9 9-6C16-11 13-26 0-26Z"/>
  <path id="@crown" d="M-18-10L-8 0L0-15L8 0L18-10L14 9H-14Z M-14 12H14V16H-14Z"/>
  </defs>`
const group=(transform,body,more='')=>`<g transform="${transform}" ${more}>${body}</g>`
const drop='filter="url(#@shadow)"'
const shadow=(x=150,y=151,rx=98)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="10" fill="#020803" opacity=".58" filter="url(#@blur)"/>`
function man(x,y,r,black,king=false){
  return group(`translate(${x} ${y}) scale(${r/25})`,`
    <ellipse cy="8" rx="25" ry="14" fill="#190e08" opacity=".5"/>
    <path d="M-25 0A25 14 0 0 1 25 0V7A25 14 0 0 1-25 7Z" fill="${u(black?'ink':'cream')}" stroke="${black?'#16100d':'#ab7346'}"/>
    <path d="M-25 4A25 14 0 0 0 25 4" stroke="${black?'#51514b':'#bb864f'}" fill="none"/>
    <ellipse rx="25" ry="14" fill="${u(black?'dark':'ivory')}" stroke="${black?'#686658':'#fff6d6'}" stroke-width=".95"/>
    <ellipse rx="19.5" ry="10.7" fill="none" stroke="${black?'#151717':'#bf915e'}"/>
    <ellipse cy=".7" rx="18.8" ry="10" fill="none" stroke="${black?'#8f8d7d':'#fff2ce'}" opacity=".63"/>
    ${king?'<use href="#@crown" transform="scale(.69 .45)" fill="url(#@gold)" stroke="#83501c"/>':''}`)
}
const pips={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[1,1],[0,0]],4:[[-1,-1],[1,1],[1,-1],[-1,1]],5:[[-1,-1],[1,1],[1,-1],[-1,1],[0,0]],6:[[-1,-1],[1,1],[1,-1],[-1,1],[-1,0],[1,0]]}
function dots(n,r=4,g=11,color='#221916') {
  return pips[n]?.map(([x,y])=>`<circle cx="${x*g}" cy="${y*g}" r="${r}" fill="${color}"/>`).join('')||''
}
function cube(x,y,a,red=false) {
  return group(`translate(${x} ${y}) rotate(${a})`,`
    <path d="M-17-17H17L23-12V16L17 22H-13Q-18 22-18 16Z" fill="${u(red?'red':'cream')}"/>
    <rect x="-19" y="-19" width="37" height="37" rx="7" fill="${u(red?'red':'card')}" stroke="${red?'#ffab87':'#ffefd7'}"/>
    ${dots(red?3:5,3.1,9.8,red?'#ffefca':'#332116')}`,drop)
}
function nardy() {
  const board=`<rect x="-8" y="-8" width="224" height="178" rx="5" fill="url(#@wood)" stroke="#4d1d0c" stroke-width="3"/>
    <rect x="-6" y="-6" width="220" height="174" rx="5" fill="none" stroke="#f4bb7d"/>
    <rect width="208" height="162" fill="url(#@cream)" stroke="#452514" stroke-width="3"/>
    ${range(12).map(i=>`<path d="M${i*17.333} 0h17.333l-8.667 74Z M${i*17.333} 162h17.333l-8.667-74Z" fill="${i%2?'#bd5939':'#462a24'}" stroke="#f3c179" stroke-width=".5"/>`).join('')}
    <rect x="100" y="-3" width="8" height="168" fill="url(#@wood)" stroke="#5b280e"/>
    ${[8,64,127].map(y=>`<rect x="99" y="${y}" width="10" height="13" rx="2" fill="url(#@gold)"/>`).join('')}
    ${[[0,4],[2,2],[7,3],[8,2],[11,4]].map(([i,n])=>range(n).map(j=>man(9+i*17.33,9+j*16,8.5,i%2)).join('')).join('')}
    ${[[0,1],[2,2],[3,3],[6,1],[10,1],[11,4]].map(([i,n])=>range(n).map(j=>man(9+i*17.33,153-j*16,8.5,!(i%2))).join('')).join('')}`
  return shadow()+group('matrix(.95 .115 -.31 .72 72 16)',`
    <rect x="-9" y="4" width="226" height="176" rx="6" fill="#482214" stroke="#75401b"/>
    <path d="M-6 175H217" stroke="#ad7340" stroke-width="2"/>${board}`,drop)+
    man(69,144,27,true)+man(69,136,27,true)+man(98,145,25,false)+cube(201,130,-20)+cube(239,139,13,true)
}
function baseBoard() {
  return group('matrix(1.05 .18 -.96 .36 149 60)',`
    <path d="M-8-8H116V116L131 132H8L-8 116Z" fill="#502b18"/>
    <rect x="-7" y="-7" width="122" height="122" fill="url(#@wood)" stroke="#efbb75" stroke-width="2"/>
    ${range(36).map(i=>`<rect x="${i%6*18}" y="${Math.floor(i/6)*18}" width="18.2" height="18.2" fill="${(i+Math.floor(i/6))%2?'#ebc990':'#68341f'}"/>`).join('')}`)
}
function checkers(){
  return shadow()+baseBoard()+man(137,75,18,false)+man(213,93,18,false)+man(56,110,18,true)+man(93,121,18,true)+
    man(165,128,35,false)+man(165,118,35,false)+man(165,108,35,false,true)+
    range(6).map(i=>man(106,92-i*9,31,true,i===5)).join('')+
    range(4).map(i=>man(218,136-i*11,33,true,i===3)).join('')+
    group('translate(90 130) rotate(-60) scale(1.51 2.52)',man(0,0,22,false,true),drop)
}
function chess(){
  const knight=`
    <path d="M-38 0Q-35-17-23-20L-17-26H20L28-20Q37-16 39 0Z" fill="url(#@cream)" stroke="#985c34"/>
    <path d="M-29-26Q-29-45-9-65L-10-74L-26-66L-32-59Q-41-58-48-69L-43-80L-27-107L-29-122L-17-117L-8-127L-4-117Q33-111 36-56L30-25Z" fill="url(#@cream)" stroke="#815437" stroke-width="1.5"/>
    <path d="M-12-114Q17-104 15-75Q15-50-11-31Q11-55 7-82Q4-104-12-114" fill="#fff8d9"/>
    <path d="M-5-117Q26-111 27-62L22-34L32-32Q46-110-5-117" fill="#a5734c"/>
    ${range(8).map(i=>`<path d="M${15+Math.min(i*2,12)} ${-105+i*8}l12 8" stroke="#53331f" stroke-width="2" opacity=".63"/>`).join('')}
    <path d="M-22-96L-11-99Q-14-90-22-96" fill="#40281a"/><circle cx="-17" cy="-96" r="1.7" fill="#150d09"/>
    <path d="M-40-75L-36-73M-44-66L-35-64M-15-71Q-5-76-11-85" fill="none" stroke="#83532e" stroke-width="2.8" stroke-linecap="round"/>
    <rect x="-32" y="-32" width="66" height="8" rx="4" fill="url(#@gold)" stroke="#855631"/>
    <ellipse cy="-1" rx="40" ry="7" fill="#885033"/>
    <rect x="-41" y="-12" width="82" height="12" rx="6" fill="url(#@cream)" stroke="#b88d5a"/>
    <rect x="-38" y="-15" width="76" height="4" rx="2" fill="url(#@gold)"/>`
  const rook=`
    <path d="M-30 0V-5Q-17-22-20-57L-27-69H28L20-57Q17-22 31-5V0Z" fill="url(#@ink)" stroke="#896c49"/>
    <path d="M-28-64L-33-89H-21V-79H-10V-91H10V-79H21V-89H33L28-64Z" fill="url(#@ink)" stroke="#947752"/>
    <path d="M-13-56Q-12-21-20-14" fill="none" stroke="#b0b9ad" opacity=".6" stroke-width="3"/>
    ${[-65,-14].map(y=>`<rect x="-30" y="${y}" width="60" height="6" rx="3" fill="url(#@gold)"/>`).join('')}
    <ellipse cy="1" rx="39" ry="6" fill="#111"/>
    <rect x="-39" y="-9" width="78" height="12" rx="6" fill="url(#@ink)" stroke="#777360"/>`
  return shadow()+baseBoard()+group('translate(187 119) scale(.97)',rook,drop)+group('translate(111 143) scale(1.02)',knight,drop)
}
function card(x,y,angle,face,suit) {
  const red=suit==='heart'||suit==='diamond',color=red?'#be2d29':'#192825'
  const corner=`<text x="12" y="23" text-anchor="middle" fill="${color}" font-size="21" font-weight="bold" font-family="Georgia,serif">${face}</text><use href="#@${suit}" transform="translate(12 34) scale(.245)" fill="${color}"/>`
  const front=face?`${corner}${group('translate(83 120) rotate(180)',corner)}
    <use href="#@${suit}" transform="translate(41.5 60) scale(1.06)" fill="${color}"/>
    ${!red?'<use href="#@'+suit+'" transform="translate(41.5 60) scale(.82)" fill="none" stroke="#d5ae6b" stroke-width="1.5"/>':''}`:
    `<rect x="4" y="4" width="75" height="112" rx="4" fill="#173e48"/><rect x="7" y="7" width="69" height="106" rx="4" fill="url(#@cross)" stroke="#eac57e"/>
    <ellipse cx="41.5" cy="60" rx="24" ry="30" fill="#173e48" stroke="#f4d393" stroke-width="2"/><use href="#@crown" transform="translate(41.5 60) scale(.9)" fill="url(#@gold)"/>`
  return group(`translate(${x} ${y}) rotate(${angle} 41.5 98)`,`
    <rect y="3" width="83" height="120" rx="6" fill="#b2986b"/>
    <rect width="83" height="120" rx="6" fill="url(#@card)" stroke="#fffae9"/>${front}`,drop)
}
function chip(x,y,color) {
  return group(`translate(${x} ${y}) scale(1 .55)`,`
    <path d="M-28 0A28 28 0 0 1 28 0V11A28 28 0 0 1-28 11Z" fill="${u(color)}" stroke="#421c12"/>
    <path d="M-27 7V18M-17 21V32M0 28V39M17 21V32M27 7V18" stroke="#ead7b0" stroke-width="4"/>
    <circle r="28" fill="${u(color)}" stroke="#efe0bd"/>
    <circle r="24" stroke-dasharray="9.425" stroke="#fff0cf" stroke-width="7" fill="none"/>
    <circle r="17" fill="none" stroke="#f3d999" stroke-width="1.3"/>
    <use href="#@spade" transform="scale(.43)" fill="#f6d698"/>`)
}
function poker(){
  return shadow()+card(74,33,-22,'A','spade')+card(112,26,12,'A','heart')+
    range(6).map(i=>chip(208,125-6*i,'green')).join('')+
    range(3).map(i=>chip(174,143-6*i,'red')).join('')+chip(121,143,'ink')
}
function durak(){
  return shadow()+card(73,41,-32)+card(93,33,-14,'Q','diamond')+card(117,25,8,'K','club')+card(135,32,30,'A','heart')
}
function tile(x,y,a,top,bottom,black=false){
  const pip=black?'#fae2b6':'#192320'
  return group(`translate(${x} ${y}) rotate(${a})`,`
    <path d="M-26-53H26L32-44V56L25 61H-21L-28 53Z" fill="${u(black?'ink':'wood')}" stroke="#40241b"/>
    <rect x="-28" y="-54" width="56" height="108" rx="7" fill="${u(black?'dark':'card')}" stroke="${black?'#8a826d':'#fff3cb'}" stroke-width="1.5"/>
    <path d="M-24 0H24" fill="none" stroke="${black?'#0e1114':'#97775b'}" stroke-width="2.4"/>
    <path d="M-23 1.5H23" fill="none" stroke="#fdf5d8" opacity=".5"/>
    <circle r="4" fill="url(#@gold)" stroke="#7f552e"/>
    ${group('translate(0 -27)',dots(top,5,13,pip))}${group('translate(0 27)',dots(bottom,5,13,pip))}`,drop)
}
function domino(){
  return shadow()+tile(97,87,-24,6,4,true)+tile(161,78,15,5,2)+tile(184,128,72,3,6)
}
function sea(){
  const turret=(x,y,k=1)=>group(`translate(${x} ${y}) scale(${k})`,`
    <path d="M-19-1L-12-16L10-17L18-1Z" fill="url(#@ocean)" stroke="#173032"/>
    <path d="M-12-16L-3-21L15-20L10-17Z" fill="#f5eed6"/>
    <path d="M-11-13L-48-24M-5-16L-43-29" stroke="#b7ccbd" stroke-width="4" stroke-linecap="round"/>
    <path d="M-11-11L-48-22M-5-14L-43-27" stroke="#355959" stroke-width="1.8"/>`)
  return shadow()+`
    <path d="M25 131Q44 144 64 130Q88 122 106 135Q119 141 149 129Q182 120 207 134Q227 143 276 130Q251 157 216 154Q154 172 63 153Z" fill="url(#@ocean)"/>
    <g filter="url(#@shadow)">
    <path d="M154 86V14M128 66H180M130 39H178M113 87L154 19L203 89" stroke="#cae5dc" stroke-width="2" fill="none"/>
    <path d="M154 18Q164 13 178 19L191 15L185 21L192 27Q180 32 166 27L154 29Z" fill="url(#@red)"/>
    <path d="M138 62L144 38H165L174 62Z" fill="url(#@ocean)"/>
    <path d="M121 106L124 64L143 56L176 63L179 100Z" fill="url(#@ocean)"/>
    <path d="M124 64L143 56L144 106L121 106Z" fill="#8ab1ab"/>
    <path d="M122 68L142 62L177 67V74L142 69L122 75Z" fill="#162f37"/>
    ${range(6).map(i=>`<path d="M${127+i*9} ${68-Math.min(i,2)+Math.max(i-2,0)}v8" stroke="#c7dad0" stroke-width="2"/>`).join('')}
    <path d="M176 102L189 68L209 72L207 105Z" fill="url(#@ocean)"/>
    <path d="M187 72L209 76L212 64L192 60Z" fill="url(#@ink)"/>
    <path d="M82 117L89 85L136 81L143 115Z" fill="url(#@ocean)"/>
    <path d="M88 86L110 78L134 81L113 88Z" fill="#dfebd9"/>
    <path d="M40 99L102 96L257 110L203 129L83 126Z" fill="url(#@cream)" stroke="#dfca99"/>
    ${turret(96,102)}${group('translate(216 108) scale(-.72 .72)',turret(0,0))}
    <path d="M34 96Q95 115 260 109L242 136L75 147Z" fill="url(#@ocean)" stroke="#142f33" stroke-width=".8"/>
    <path d="M34 96L95 113L75 147Z" fill="#86adac"/>
    <path d="M34 96Q90 115 260 109" stroke="#e4ebd1" fill="none" stroke-width="2.3"/>
    <path d="M63 130L245 129L239 140L78 148Z" fill="#822f25"/>
    ${range(9).map(i=>`<circle cx="${99+i*16}" cy="120" r="2.7" fill="#173536" stroke="#7c9892"/>`).join('')}
    </g>
    <path d="M31 137L66 146L52 131L68 137L64 123Q75 133 90 136L86 128Q109 145 133 139Q157 133 183 142L175 133Q207 147 239 132Q266 124 277 132Q253 131 238 143Q211 155 189 149Q167 143 144 152Q121 160 107 151Q73 153 31 137" fill="url(#@ocean)"/>
    <path d="M31 136L66 146L52 131L70 137L64 123Q78 143 110 139M124 147Q150 136 178 145M189 140Q209 149 236 135Q255 125 271 130M54 155Q67 150 90 155M126 159Q148 152 165 155M191 156Q216 160 240 151" fill="none" stroke="#d6efdd" stroke-width="2.7" stroke-linecap="round"/>`
}
function ball(x,y,r,color,id,angle) {
  return group(`translate(${x} ${y}) rotate(${angle}) scale(${r/50})`,`
    <circle r="50" fill="${u(color)}" stroke="#f7ffe1" stroke-opacity=".23"/>
    ${id===9?'<path d="M-40-30A50 50 0 0 1 40-30Q0-48-40-30M-40 30A50 50 0 0 0 40 30Q0 48-40 30" fill="url(#@cream)"/>':''}
    ${id?`<circle cx="4" cy="-2" r="23" fill="url(#@card)"/><text x="4" y="11" text-anchor="middle" fill="#181818" font-family="Arial,sans-serif" font-size="37" font-weight="bold">${id}</text>`:''}
    <ellipse cx="-14" cy="-35" rx="18" ry="5" transform="rotate(-10)" fill="#fff" opacity=".45"/>
    <ellipse cx="-33" cy="-21" rx="4" ry="7" transform="rotate(13)" fill="#fff" opacity=".8"/>
    <path d="M-45 11Q-35 41-9 44" stroke="#fff" stroke-opacity=".23" stroke-width="2.2" fill="none"/>`,drop)
}
function pool(){
  return shadow()+`<defs>${ramp('blackBall',['#555d62','#252930','#0e1014','#06070a','#191c22'],true)}
  ${ramp('yellowBall',['#ffe581','#ebb52b','#cb7a10','#985416'],true)}
  ${ramp('redBall',['#ff9065','#e03521','#aa171b','#601016'],true)}</defs>
  <path d="M41 97L250 11L254 24L44 101Z" fill="url(#@cream)" stroke="#a77c49"/>
  <path d="M42 99L52 95" stroke="#70a6ae" stroke-width="6"/>`+
   ball(183,80,41,'redBall',3,17)+ball(107,76,43,'yellowBall',9,-28)+ball(212,125,32,'ivory',0,10)+ball(143,113,49,'blackBall',8,-15)
}
const games={nardy,chess,checkers,poker,durak,domino,sea,pool}
export function art(id) {
  if(!Object.hasOwn(games,id))return ''
  const key='vga'+(++serial)+'-'
  return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 180" width="100%" height="100%" aria-hidden="true" focusable="false">'+defs()+games[id]()+'</svg>').replaceAll('@',key)
}
