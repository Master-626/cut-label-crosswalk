import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';import {analyze} from '../src/engine.mjs';
test('saved workbench decisions → printed shop packet; stale session cannot be printed',()=>{
const root=fileURLToPath(new URL('../',import.meta.url)),dir=mkdtempSync(path.join(tmpdir(),'crosswalk-session-'));
try{const c=JSON.parse(readFileSync(path.join(root,'examples/case.json'))),initial=analyze(c);c.assignments=[{tag:'R-01',to:'42',reviewer:'Demo reviewer',note:'Sample bench check',sourceId:initial.sourceId}];
const {sourceId,auditId}=analyze(c),job={format:'cut-label-job',version:1,case:c,sourceId,auditId},file=path.join(dir,'job.json'),out=path.join(dir,'packet.html');
writeFileSync(file,JSON.stringify(job));const print=dest=>spawnSync(process.execPath,[path.join(root,'tools/print-handoff.mjs'),file,dest],{encoding:'utf8'});
const r=print(out);assert.equal(r.status,0,r.stderr);assert.match(readFileSync(out,'utf8'),/Sample bench check/);
job.case.assignments=[];writeFileSync(file,JSON.stringify(job));const stale=print(out+'.bad');assert.equal(stale.status,2);assert.match(stale.stderr,/fingerprints/);assert.ok(!existsSync(out+'.bad'));
}finally{rmSync(dir,{force:true,recursive:true})}});
