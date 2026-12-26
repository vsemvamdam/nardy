import * as nardy from './games/nardy.js'
import * as chess from './games/chess.js'
import * as checkers from './games/checkers.js'
import * as poker from './games/poker.js'
import * as durak from './games/durak.js'
import * as domino from './games/domino.js'
import * as sea from './games/sea.js'
import * as pool from './games/pool.js'
export const games = {nardy,chess,checkers,poker,durak,domino,sea,pool}
export const ids=Object.keys(games)
export const levels=[['Новичок','Beginner'],['Любитель','Amateur'],['Опытный','Advanced'],['Мастер','Master'],['Гроссмейстер','Grandmaster'],['Непобедимый','Invincible']]
export function config(id,opts={},bots=[]){
 if(!Object.hasOwn(games,id)) throw Error('game')
 const g=games[id],variant=Object.hasOwn(g.variants,opts.variant)?opts.variant:Object.keys(g.variants)[0]
 const n=Number.isInteger(opts.n)&&opts.n>=g.seats[0]&&opts.n<=g.seats[1]?opts.n:g.seats[0]
 let o={variant,n}
 for(let {key,values} of g.options?.(variant,'ru')||[]) o[key]=values.find(([v])=>v===opts[key])?.[0]??values[0][0]
 return {id,opts:o,bots:Array.from({length:n},(_,i)=>Number.isInteger(bots[i])&&bots[i]>=1&&bots[i]<=6?bots[i]:0)}
}
export const secret=id=>['poker','durak','sea','domino'].includes(id)
export const systemRandom=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296
export const uid=()=>crypto.randomUUID().replaceAll('-','')

