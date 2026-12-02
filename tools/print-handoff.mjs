#!/usr/bin/env node
// Render only a review packet from a fresh audit; never edit or print a replacement part label.
import {spawnSync} from 'node:child_process';import {writeFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
const [input,output,...extra]=process.argv.slice(2);
if(!input||!output||extra.length){console.error('Usage: node tools/print-handoff.mjs case.json new-packet.html');process.exit(2)}
const r=spawnSync(process.execPath,[fileURLToPath(new URL('../cli.mjs',import.meta.url)),'audit',input],{encoding:'utf8',maxBuffer:64*1024*1024});
if(r.status!==0){console.error(r.stderr||'Audit failed. No packet was written.');process.exit(2)}
const a=JSON.parse(r.stdout),h=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pre=x=>'<pre>'+h(JSON.stringify(x,null,2))+'</pre>';
let text='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Tag rack handoff</title><style>body{max-width:950px;margin:2rem auto;padding:0 1rem;background:#f8f2e6;color:#392b1f;font:16px/1.5 system-ui}header{border-top:8px solid #523526}h1,h2{font-family:Georgia,serif}h1{font-size:3rem;margin:.1em 0}small,code{overflow-wrap:anywhere}article{background:#fffbf2;border:1px solid #c7b79b;margin:1em 0;padding:1rem}pre{white-space:pre-wrap;overflow-wrap:anywhere}h2{margin:0}@media print{body{background:white}article{break-inside:avoid}details{display:block}}</style><header><p>WOODSHOP / PHYSICAL TAG RECONCILIATION</p><h1>Tag rack handoff</h1><p>Review evidence, not replacement labels. An allocation refers to one counted piece; verify the physical stock before changing a tag.</p></header>';
text+='<p>'+h(a.title)+' · '+a.rows.length+' physical tag records · '+a.rows.filter(r=>r.status==='allocated').length+' allocated · scope: '+h(a.scope)+'</p><small>Audit: '+h(a.auditId)+'<br>Source: '+h(a.sourceId)+'</small><h2>New demand and remaining capacity</h2><table><thead><tr><th>Revised group</th><th>Required</th><th>Assigned</th><th>Still needed</th></tr></thead><tbody>'+a.demand.map(d=>'<tr><td>#'+h(d.to)+' '+h(d.name)+'</td><td>'+h(d.quantity)+'</td><td>'+h(d.allocated)+'</td><td>'+h(d.remaining)+'</td></tr>').join('')+'</tbody></table><details><summary>Full demand evidence</summary>'+pre(a.demand)+'</details>';
for(const row of a.rows){
 const chosen=row.assignment;
 text+='<article><small>'+h(row.status)+' / '+h(row.stage)+'</small><h2>'+h(row.tag)+'</h2><p>Old #'+h(row.old)+' '+h(row.before?.name)+' &nbsp;→&nbsp; '+(chosen?'Revised #'+h(chosen.to):'No recorded allocation')+'</p><p>'+h(row.evidence.reason)+'</p>';
 if(chosen)text+='<p><b>Checked by '+h(chosen.reviewer)+'</b>: '+h(chosen.note)+'</p>';
 if(row.evidence.issues.length)text+='<ul>'+row.evidence.issues.map(i=>'<li>'+h(i)+'</li>').join('')+'</ul>';
 if(row.candidates.length)text+='<p>Revised list comparisons:</p><ul>'+row.candidates.map(c=>'<li>#'+h(c.to)+' '+h(c.name)+' · CSV line '+h(c.line)+' · '+(c.eligible?'compatible fields; '+(c.available?'capacity open':'capacity occupied'):h([...c.differences,...c.unknowns].join('; ')))+'</li>').join('')+'</ul>';
 text+='<details><summary>Allocation, comparisons and original row evidence</summary>'+pre(row)+'</details></article>';
}
try{await writeFile(output,text+'\n',{flag:'wx'});console.log('Wrote review packet:',output)}catch(err){console.error(err.message);process.exitCode=2}
