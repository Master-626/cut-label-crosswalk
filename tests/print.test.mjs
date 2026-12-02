import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
test('printable handoff is an evidence packet, created once from a fresh audit',()=>{
 const d=mkdtempSync(path.join(tmpdir(),'tag-packet-')),f=path.join(d,'packet.html');try{
 let args=[fileURLToPath(new URL('../tools/print-handoff.mjs',import.meta.url)),fileURLToPath(new URL('../examples/case.json',import.meta.url)),f];let p=spawnSync(process.execPath,args,{encoding:'utf8'});assert.equal(p.status,0,p.stderr);
 let text=readFileSync(f,'utf8');assert.match(text,/Tag rack handoff/);assert.ok(text.includes('remaining capacity')&&text.includes('not replacement labels'));
 assert.equal(spawnSync(process.execPath,args).status,2);assert.equal(readFileSync(f,'utf8'),text)
 }finally{rmSync(d,{recursive:true,force:true})}
});
