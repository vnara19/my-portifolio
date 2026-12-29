/** Place the actual single-line label box a constant distance from the ring edge. */
export function distributionLabelBox(angle:number,width:number,height:number,outerRadius=228,gap=10){
 const cosine=Math.cos(angle),sine=Math.sin(angle),distance=outerRadius+gap;
 let low=distance,high=distance+width+height;
 for(let i=0;i<36;i++){
  const radius=(low+high)/2;
  const x=Math.max(0,Math.abs(radius*cosine)-width/2),y=Math.max(0,Math.abs(radius*sine)-height/2);
  if(Math.hypot(x,y)<distance)low=radius;else high=radius;
 }
 return {x:260+high*cosine-width/2,y:260+high*sine-height/2};
}
