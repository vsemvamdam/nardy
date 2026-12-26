// Runtime methods of the pinned js-chess-engine 2.4.6. Search.d.ts marks its
// hooks private, but Search.js implements them as ordinary prototype methods.
export interface RawMove {from:number;to:number;promotion?:string;piece:string;flags:number;captured?:string}
export interface RawBoard {
 _moves(): RawMove[]
 _board:({color:string;type:string}|null)[]
 turn():string
}
export class SearchAdapter {
 constructor(cacheMB:number)
 nodesSearched:number
 negamax(...args:unknown[]):number
 quiescence(...args:unknown[]):number
 findBestMove(board:unknown,depth:number,level:number,cache:boolean):{move:{from:number;to:number}}|undefined
}
