import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
const script=path.resolve('scripts/vercel-ignore-build.sh');
test('production build gate preserves app releases and manual redeploys while skipping docs-only pushes',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'portfolio-build-gate-'));
 const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim();
 const commit=(file,content)=>{mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});writeFileSync(path.join(dir,file),content);git('add','.');git('-c','user.name=Build Gate Test','-c','user.email=test@example.invalid','commit','-qm',file);return git('rev-parse','HEAD');};
 const check=(previous,environment='production')=>spawnSync('bash',[script],{cwd:dir,env:{...process.env,VERCEL_ENV:environment,VERCEL_GIT_PREVIOUS_SHA:previous},encoding:'utf8'}).status;
 try{
  git('init','-q');const base=commit('src/app.txt','original');
  assert.equal(check(''),1,'first deployment must build');
  assert.equal(check(base),1,'same-commit redeploy must apply settings');
  commit('docs/review.md','documentation');assert.equal(check(base),0,'documentation does not need a deployment');
  assert.equal(check(base,'preview'),0,'preview stays disabled');
  assert.equal(check('bad revision'),1,'unknown revision must build safely');
  const docs=git('rev-parse','HEAD');commit('src/app.txt','new application');
  commit('docs/review.md','updated documentation');assert.equal(check(docs),1,'a later documentation commit cannot hide an unreleased app change');
  const app=git('rev-parse','HEAD');commit('tests/example.test.mjs','test-only');assert.equal(check(app),0,'test-only push does not need deployment');
  commit('vercel.json','{}');assert.equal(check(app),1,'deployment configuration changes must build');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
