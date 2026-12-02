import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {analyze,inspectList} from '../src/engine.mjs';

const file=process.env.CUT_LABEL_EXPORT_CSV;
const expected='6b045e66d4c11d2aad3318b475775eb69779c93da1a252f77128105cc72396d6';
const hash=b=>createHash('sha256').update(b).digest('hex');

test('EZNESTING native-shape CSV: eight required pieces are not eight observed pieces', {skip:!file},()=>{
  const bytes=readFileSync(file), csv=bytes.toString('utf8');
  assert.equal(bytes.length,746);
  assert.equal(hash(bytes),expected,'Publisher may update its example: see docs/export-control.md');
  assert.equal(csv.charCodeAt(0),0xFEFF);
  const list=inspectList(csv,'mm');
  assert.equal(list.delimiter,';');
  assert.equal(list.items.length,5);
  assert.deepEqual(list.items.map(x=>x.quantity),[2,1,2,2,1]);
  assert.equal(list.items[0].line,2);
  assert.deepEqual(list.items[0].raw,[720,560,18]);
  assert.deepEqual(list.items[0].finished,[720,560,18]);
  assert.ok(list.items.every(x=>x.grain===null));
  const result=analyze({title:'No physical stock: source-shape control',baseline:csv,candidate:csv,
                        unit:'mm',scope:'complete',stock:[],assignments:[]});
  assert.equal(result.rows.length,0);
  assert.equal(result.counts.allocated,0);
  assert.equal(result.demand.length,5);
  assert.equal(result.demand.reduce((sum,g)=>sum+g.quantity,0),8);
  assert.equal(result.demand.reduce((sum,g)=>sum+g.allocated,0),0);
  assert.equal(result.demand.reduce((sum,g)=>sum+g.remaining,0),8);
  assert.equal(hash(readFileSync(file)),expected);
});
