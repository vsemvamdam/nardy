// Optimistic multi-record transactions. A conflicting revision deliberately trips the
// primary key in the same atomic D1 batch, rolling back snapshots AND profile updates.
export const schema='CREATE TABLE IF NOT EXISTS vsem (k TEXT PRIMARY KEY NOT NULL, v TEXT NOT NULL, rev INTEGER NOT NULL)'
export async function atomic(db,fn){
 for(let attempt=0;attempt<5;attempt++){
  const versions=new Map(),cache=new Map(),writes=new Map()
  const tx={
   async get(key){
    if(cache.has(key))return cache.get(key)
    const row=await db.prepare('SELECT v,rev FROM vsem WHERE k=?').bind(key).first()
    versions.set(key,row?.rev||0)
    const val=row?JSON.parse(row.v):null
    cache.set(key,val)
    return val
   },
   put(key,val){cache.set(key,val);writes.set(key,val)},
   async leaderboard(score){
    // Rank before LIMIT, so a player is never omitted because of their id.
    const sql="SELECT json_extract(p.v,'$.name') AS name, rating.value AS score "+
      "FROM vsem p, json_each(p.v,'$.ratings') rating "+
      "WHERE p.k>='p/' AND p.k<'p/~' AND json_extract(p.v,'$.private')=0 AND rating.key=? "+
      "ORDER BY rating.value DESC,p.k LIMIT 100"
    return (await db.prepare(sql).bind(score).all()).results
   },
   async list(prefix){
    return (await db.prepare('SELECT v FROM vsem WHERE k>=? AND k<? ORDER BY k LIMIT 500').bind(prefix,prefix+'~').all()).results.map(r=>JSON.parse(r.v))
   }
  }
  const result=await fn(tx)
  if(!writes.size)return result
  const batch=[]
  for(const [k,v] of writes){
   const rev=versions.get(k)
   if(!rev)batch.push(db.prepare('INSERT INTO vsem(k,v,rev) VALUES(?,?,1)').bind(k,JSON.stringify(v)))
   else{
    batch.push(db.prepare('INSERT INTO vsem(k,v,rev) SELECT k,v,rev FROM vsem WHERE k=? AND rev<>?').bind(k,rev))
    batch.push(db.prepare('UPDATE vsem SET v=?,rev=rev+1 WHERE k=? AND rev=?').bind(JSON.stringify(v),k,rev))
   }
  }
  try{await db.batch(batch);return result}catch(e){if(!/unique|constraint/i.test(String(e)))throw e}
 }
 throw Error('stale')
}
