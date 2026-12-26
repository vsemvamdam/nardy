// Evaluate the resolved value. In pinned Playwright a Promise object itself
// satisfies waitForFunction, including when its awaited result is false.
export async function waitMedia(page,predicate,arg,{timeout=24000,polling=200}={}){
 const until=Date.now()+timeout
 do{
  const result=await page.evaluate(predicate,arg)
  if(result)return result
  await page.waitForTimeout(polling)
 }while(Date.now()<until)
 throw Error('Timed out waiting for incoming media after '+timeout+' ms')
}
