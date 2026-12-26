import {DatabaseSync} from 'node:sqlite'
import {schema} from './store.js'
export function sqlite(path=':memory:'){
 const db=new DatabaseSync(path,{timeout:5000})
 db.exec(schema)
 return {
  prepare(sql){
   return {bind(...args){
    let st=db.prepare(sql)
    return {first:()=>st.get(...args),all:()=>({results:st.all(...args)}),run:()=>st.run(...args)}
   }}
  },
  batch(statements){
   db.exec('BEGIN IMMEDIATE')
   try{statements.forEach(st=>st.run());db.exec('COMMIT')}
   catch(e){db.exec('ROLLBACK');throw e}
  },
  close(){db.close()}
 }
}
