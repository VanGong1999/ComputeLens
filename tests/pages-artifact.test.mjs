import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForArtifact} from '../scripts/wait-pages-artifact.mjs';
test('Pages waits for metadata visibility and ignores older attempts',async()=>{
 let calls=0,pauses=0;
 const a=await waitForArtifact({name:'pages-2',list:async()=>({artifacts:++calls<3?[{name:'pages-1',id:1}]:[{name:'pages-1',id:1},{name:'pages-2',id:2,expired:false}]}),sleep:async()=>{pauses++;}});
 assert.equal(a.id,2);assert.equal(calls,3);assert.equal(pauses,2);
});
test('Pages does not accept expired or duplicated artifacts and bounds retries',async()=>{
 await assert.rejects(waitForArtifact({name:'pages',list:async()=>({artifacts:[{name:'pages',expired:true}]}),sleep:async()=>{},retries:2}),/not available/);
 await assert.rejects(waitForArtifact({name:'pages',list:async()=>({artifacts:[{name:'pages'},{name:'pages'}]}),sleep:async()=>{}}),/Multiple/);
});
