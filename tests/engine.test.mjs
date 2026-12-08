import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {analyze,dimension,inspectList,sha256} from '../src/engine.mjs';

const demo=()=>JSON.parse(readFileSync(new URL('../examples/case.json',import.meta.url),'utf8'));
const row=(q,id='R-01')=>q.rows.find(r=>r.tag===id);
const group=(q,id='42')=>q.demand.find(g=>g.to===id);
const assign=(c,tag,to,over={})=>({tag,to,reviewer:'Jo',note:'Compared marks on the counted piece against the revised bay.',sourceId:analyze(c).sourceId,...over});
const report=(c,...assignments)=>analyze({...c,assignments});
function edit(csv,id,key,value){
  // The generated cabinet fixture uses semicolon cells without embedded separators.
  const l=csv.split('\r\n'),k=l[0].replace(/^\uFEFF/,'').split(';').indexOf(key);
  assert.notEqual(k,-1);const i=l.findIndex(x=>x.startsWith(id+';'));assert.notEqual(i,-1);
  const fields=l[i].split(';');fields[k]=value;l[i]=fields.join(';');return l.join('\r\n');
}
test('cabinet census separates six physical pieces from seven revised demand units',()=>{
  const c=demo(),raw=JSON.stringify(c),q=analyze(c);assert.equal(JSON.stringify(c),raw);
  assert.deepEqual(q.counts,{allocated:0,ready:1,ambiguous:2,blocked:2,unmatched:1});
  assert.equal(q.baselineGroups,5);assert.equal(q.candidateGroups,6);
  assert.equal(q.rows.length,6);assert.equal(q.demand.reduce((n,x)=>n+x.remaining,0),7);
  assert.deepEqual(row(q).evidence.availableIds,['42','43']);
  assert.equal(row(q,'R-03').evidence.availableIds[0],'44');
  assert.equal(row(q,'R-04').candidates[0].differences.join(', '),'Edge Length 1, Edge Length 2');
  assert.deepEqual(row(q,'R-05').candidates[0].differences,['Raw Length','Finished Length']);
  assert.equal(row(q,'R-06').status,'unmatched');
});
test('quantity applies to a group; valid decisions consume one slot, age and release predictably',()=>{
  const c=demo(),s=analyze(c),a=assign(c,'R-01','42'),q=report(c,a),both=report(c,a,assign(c,'R-02','43'));
  assert.equal(row(q).status,'allocated');assert.equal(row(q).to,'42');assert.equal(group(q).remaining,0);
  assert.equal(row(q,'R-02').status,'ready');assert.deepEqual(row(q,'R-02').evidence.availableIds,['43']);
  assert.equal(both.counts.allocated,2);assert.equal(group(both,'43').remaining,0);
  assert.equal(q.sourceId,s.sourceId);assert.notEqual(q.auditId,s.auditId);
  assert.deepEqual(report(c),s,'releasing the decision restores the original rack without editing a list');
});
test('overbooked target holds every competing decision; unrelated shelf-side allocation survives',()=>{
  const c=demo(),as=[assign(c,'R-01','42'),assign(c,'R-02','42'),assign(c,'R-03','44')];
  for(const permutation of [as,[...as].reverse()]){
    const q=report(c,...permutation);for(const id of ['R-01','R-02'])assert.equal(row(q,id).status,'blocked');
    assert.deepEqual([group(q).attempted,group(q).allocated,group(q).remaining],[2,0,1]);
    assert.match(group(q).issues.join(),/overcommitted/);
    assert.equal(row(q,'R-03').status,'allocated');assert.equal(group(q,'44').remaining,1);
  }
});
test('duplicate tag, duplicate decision, overissued old quantity, missing group and stage are holds',()=>{
  let c=demo();c.stock[1].tag=c.stock[0].tag;let q=analyze(c);assert.ok(q.rows.slice(0,2).every(r=>r.status==='blocked'&&r.evidence.reason.includes('Duplicate physical tag')));
  c=demo();q=report(c,assign(c,'R-01','42'),assign(c,'R-01','43'));assert.equal(q.counts.allocated,0);assert.match(row(q).evidence.reason,/Duplicate allocations/);
  c=demo();c.stock.push({tag:'R-07',old:'12',stage:'cut'});q=analyze(c);assert.ok(q.rows.filter(r=>r.old==='12').every(r=>r.status==='blocked'&&r.evidence.reason.includes('overissued')));
  c=demo();c.stock[0].old='999';assert.match(row(analyze(c)).evidence.reason,/not found/);
  c=demo();c.stock[0].stage='planned';assert.match(row(analyze(c)).evidence.reason,/Unknown physical stage/);
  assert.throws(()=>analyze({...c,stock:[{...c.stock[0],quantity:4}]}),/never a quantity/);
});
test('no assignment with stale source, missing reviewed note, wrong geometry or unknown destination',()=>{
  const c=demo(),stamp=assign(c,'R-01','42');for(const revision of [
    {...c,baseline:c.baseline+'\r\n'},{...c,candidate:c.candidate+'\r\n'},{...c,scope:'selection'},
    {...c,title:'revised label'},{...c,unit:'in'},{...c,stock:c.stock.slice(0,5)}
  ]){const r=row(report(revision,stamp));assert.equal(r.status,'blocked');assert.match(r.evidence.reason,/Stale/);}
  for(const over of [{note:''},{reviewer:''},{to:'not a group'},{to:'45'}]){
    const q=report(c,{...stamp,...over});assert.equal(row(q).status,'blocked');assert.equal(q.counts.allocated,0);
  }
  assert.throws(()=>report(c,{...stamp,tag:'NOT-OBSERVED'}),/unknown physical tag/);
});
test('selection absence is a hold, never removal; complete scope alone does not prove suitability',()=>{
  const c=demo();c.scope='selection';const r=row(analyze(c),'R-06');
  assert.equal(r.status,'blocked');assert.match(r.evidence.reason,/incomplete/);
  assert.match(r.evidence.physicalCheck,/no measurements/);
});
test('both raw and finished dimensions, material, four signed edges, two faces, declared grain matter',()=>{
  for(const [field,value] of [['Length - raw','646 mm'],['Width - raw','279 mm'],['Thickness - raw','17 mm'],['Length','641 mm'],['Width','274 mm'],['Thickness','19 mm'],['Material name','Maple veneer ply'],['Edge Length 1',''],['Edge Length 2','Birch tape / 1 mm'],['Edge Width 1','paint'],['Edge Width 2','paint'],['Frontside','seal'],['Backside','seal'],['Grain','width']]){
    const c=demo();c.candidate=edit(c.candidate,'42',field,value);const a=assign(c,'R-01','42');const r=row(report(c,a));assert.equal(r.status,'blocked',field);assert.ok(r.candidates.some(x=>x.to==='42'&&!x.eligible),field);
  }
});
test('accepted singular and plural sheet-good types compare equally without changing source evidence',()=>{
  for(const [oldType,newType] of [
    ['Sheet Goods','Sheet Good'],['Sheet Good','Sheet Goods'],
    ['sHeEt GoOd','SHEET GOODS'],['SHEET GOODS','sheet good'],
    ['sheet goods','SHEET GOODS']
  ]){
    const c=demo();
    c.baseline=edit(c.baseline,'12','Material type',oldType);
    c.candidate=edit(c.candidate,'42','Material type',newType);
    const original=JSON.stringify(c);
    assert.deepEqual(inspectList(c.baseline).items.find(x=>x.id==='12').issues,[]);
    assert.deepEqual(inspectList(c.candidate).items.find(x=>x.id==='42').issues,[]);
    const q=report(c,assign(c,'R-01','42')),r=row(q),target=r.candidates.find(x=>x.to==='42');
    assert.equal(r.status,'allocated',oldType+' → '+newType);
    assert.equal(group(q).remaining,0);
    assert.equal(r.before.type,oldType);
    assert.equal(target.item.type,newType);
    assert.deepEqual(target.differences,[]);
    assert.equal(q.fingerprints.baseline,createHash('sha256').update(c.baseline).digest('hex'));
    assert.equal(q.fingerprints.candidate,createHash('sha256').update(c.candidate).digest('hex'));
    assert.equal(JSON.stringify(c),original);
  }
});
test('sheet-good spelling equivalence does not accept unsupported material types',()=>{
  for(const type of ['Solid Wood','Sheet Metal','Sheet Goodness','sheet-good','Panel','']){
    for(const side of ['baseline','candidate','both']){
      const c=demo();
      if(side!=='candidate')c.baseline=edit(c.baseline,'12','Material type',type);
      if(side!=='baseline')c.candidate=edit(c.candidate,'42','Material type',type);
      const q=report(c,assign(c,'R-01','42'));
      assert.equal(row(q).status,'blocked',side+': '+type);
      assert.match(row(q).evidence.reason,/Material type missing or not a sheet-good panel/);
      assert.equal(group(q).allocated,0);
    }
  }
});
test('missing data is not treated as bare wood or as an explicit grain observation',()=>{
  for(const [key,value] of [['Grain',''],['Grain','constructor'],['Grain','__proto__'],['Grain','maybe'],['Length - raw','~642 mm'],['Frontside','?'],['Edge Length 1','x'],['Quantity','1.5'],['Material type','Solid Wood']]){
    const c=demo();c.candidate=edit(c.candidate,'42',key,value);const q=analyze(c),r=row(q);
    const original=inspectList(c.candidate).items.find(x=>x.id==='42');
    assert.ok(original.issues.length,key);assert.ok(group(q).issues.length,key);
    assert.equal(row(report(c,assign(c,'R-01','42'))).status,'blocked',key);
    if(key==='Grain'||key==='Length - raw'||key==='Quantity'){
      assert.equal(r.status,'blocked','plausible group with unknown fields');
      assert.equal(row(report(c,assign(c,'R-01','43'))).status,'blocked','CLI may not bypass a held ambiguity');
    }
  }
});
test('same part number in two export rows is not a unique destination or old identity',()=>{
  const c=demo();c.candidate=edit(c.candidate,'43','No.','42');let q=report(c,assign(c,'R-01','42'));
  assert.equal(row(q).status,'blocked');assert.ok(q.demand.filter(g=>g.to==='42').every(g=>g.issues.some(x=>x.includes('Nonunique'))));
  c.baseline=edit(c.baseline,'14','No.','12');q=analyze(c);assert.match(row(q).evidence.reason,/not unique/);
});
test('delimiter, native units, BOM and quoted semicolons, quotes, and multiline cells retain source lines',()=>{
  const c=demo(),re=c.baseline.replace('Shelf blank','"Shelf; left\r\n""CL"" rack"');
  let p=inspectList(re,'mm');assert.equal(p.delimiter,';');assert.equal(p.items[0].name,'Shelf; left\r\n"CL" rack');assert.equal(p.items[1].line,4);
  for(const sep of [',','\t']){p=inspectList(c.baseline.replaceAll(';',sep));assert.equal(p.delimiter,sep);assert.deepEqual(p.items[0].raw,[642,276,18]);}
  assert.equal(dimension('1,5 cm'),15);assert.equal(dimension('2','in'),50.8);
  assert.ok(Math.abs(dimension(`1' 2 1/4"`)-361.95)<1e-8);assert.equal(dimension('1/2"'),12.7);
  for(const t of ['-12 mm','12 ± 2','~ 5 mm','1/0"','1/4 mm','0','',null])assert.equal(dimension(t),null);
  assert.throws(()=>inspectList(re.replace('"Shelf; left','"Shelf"broken; left')),/CSV line/);
  assert.throws(()=>inspectList(c.baseline.replace('No.;Designation','No.;No.')),/duplicate column/);
  assert.throws(()=>inspectList('Material;Quantity\nPly;2'),/OpenCutList Parts List/);
});
test('different units with explicit exact equivalence are candidates; swapping a rectangle is not',()=>{
  const c=demo();c.candidate=edit(c.candidate,'42','Length','64.2 cm');
  assert.ok(row(analyze(c)).evidence.eligibleIds.includes('42'));
  for(const [k,n] of [['Length','276 mm'],['Width','642 mm'],['Length - raw','276 mm'],['Width - raw','642 mm']])c.candidate=edit(c.candidate,'42',k,n);
  assert.equal(row(report(c,assign(c,'R-01','42'))).status,'blocked');
});
test('source bytes, including BOM and Unicode, match an independent SHA-256',()=>{
  for(const s of ['', 'abc','résumé 阿 🪚',demo().baseline,'x'.repeat(1025)])assert.equal(sha256(s),createHash('sha256').update(s).digest('hex'));
  const q=analyze(demo());assert.notEqual(q.fingerprints.baseline,q.fingerprints.candidate);assert.equal(q.fingerprints.baseline,createHash('sha256').update(demo().baseline).digest('hex'));
});
