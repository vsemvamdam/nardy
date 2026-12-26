// With one piece on each side it suffices to store the mover as White.
// Dark squares are laid out in pairs on both even-width boards.
export function checkerIndex(board,turn){
 const n=board.length,count=n/2
 let own=-1,other=-1
 for(let j=0;j<n;j++){
   const i=turn?n-j-1:j,p=turn?-board[i]:board[i]
   if(!p)continue
   const index=(j>>1)+(Math.abs(p)-1)*count
   if(p>0){if(own>=0)return -1;own=index}
   else{if(other>=0)return -1;other=index}
 }
 return own>=0&&other>=0?own*n+other:-1
}
