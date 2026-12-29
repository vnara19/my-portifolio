import test from 'node:test';
import assert from 'node:assert/strict';
import {distributionLabelBox} from '../../src/modules/portfolio/presentation/distribution-label-layout';
test('short and long single-line labels have the same nearest distance from the ring',()=>{
 for(const angle of [0,.3,1,Math.PI/2,2,Math.PI,4,5])for(const width of [25,75,210]){
  const box=distributionLabelBox(angle,width,17);
  const x=Math.max(box.x-260,0,260-box.x-width),y=Math.max(box.y-260,0,260-box.y-17);
  assert.ok(Math.abs(Math.hypot(x,y)-238)<.00001);
 }
});
