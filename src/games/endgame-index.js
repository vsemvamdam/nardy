// Reflect the lone king into the triangle 0 <= rank <= file <= 3.
// Positions symmetric across its diagonal may occupy two equal slots.
export function endgameIndex(defender,king,piece) {
 const mirror=(defender%8>=4?7:0)|(defender>=32?56:0)
 const d=defender^mirror,k=king^mirror,p=piece^mirror
 const x=d%8,y=d>>3
 const transpose=i=>(i%8)*8+(i>>3)
 return x>=y?((x*(x+1)/2+y)*64+k)*64+p:((y*(y+1)/2+x)*64+transpose(k))*64+transpose(p)
}
