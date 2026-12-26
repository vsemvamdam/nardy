// Render the brand mark at installation sizes without a browser or a native tool.
import fs from 'node:fs'
import png from 'pngjs'
const hex=[[50,7],[88,28],[88,72],[50,93],[12,72],[12,28],[50,7]]
const lines=[hex,[[12,28],[50,50],[88,28]],[[50,50],[50,93]],[[24,46],[32,70],[41,56]]]
const edges=lines.flatMap(l=>l.slice(1).map(([x,y],i)=>[...l[i],x-l[i][0],y-l[i][1]]))
const dots=[[50,28,5],[63,70,4],[77,49,4],[70,60,4]]
function ink(x,y){
 for(const [a,b,r] of dots)if((x-a)**2+(y-b)**2<=r*r)return true
 for(const [a,b,u,v] of edges){
  const t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v)))
  if((x-a-t*u)**2+(y-b-t*v)**2<=4)return true
 }
 return false
}
for(const width of [180,192,512]){
 const icon=new png.PNG({width,height:width}),scale=width/100
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  let n=0
  for(let j=0;j<3;j++)for(let i=0;i<3;i++)if(ink((x+(i+0.5)/3)/scale,(y+(j+0.5)/3)/scale))n++
  const offset=(y*width+x)*4
  icon.data.set([9+224*n/9,46+153*n/9,41+91*n/9,255],offset)
 }
 fs.writeFileSync('dist/'+(width===180?'touch':'icon-'+width)+'.png',png.PNG.sync.write(icon))
}
