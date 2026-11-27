import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {readPlatformPlan} from '../src/platform-plan.mjs';
import {buildCoverageAudit} from '../src/coverage-audit.mjs';
test('clean checkouts use committed platform requirements without private plan.md',async()=>{
 const path=await mkdtemp(tmpdir()+'/computelens-plan-'),root=pathToFileURL(path+'/');
 try{
  await mkdir(new URL('data/',root));
  await writeFile(new URL('data/platform-plan.txt',root),'GPU 租赁\tAutoDL\tP0');
  assert.match(await readPlatformPlan(root),/AutoDL/);
  await writeFile(new URL('plan.md',root),'local plan');
  assert.equal(await readPlatformPlan(root),'local plan');
 }finally{await rm(path,{recursive:true,force:true});}
});
test('committed requirements retain all 33 plan platforms',async()=>{
 const {readFile}=await import('node:fs/promises');
 const plan=await readFile(new URL('../data/platform-plan.txt',import.meta.url),'utf8');
 const platforms=JSON.parse(await readFile(new URL('../data/platforms.json',import.meta.url),'utf8'));
 const audit=buildCoverageAudit({plan,platforms});
 assert.equal(audit.summary.planRequired,33);assert.equal(audit.summary.planRegistered,33);
});
