import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze} from '../src/engine.mjs';
import {handoffCsv} from '../src/handoff.mjs';

const demo = () => JSON.parse(readFileSync(new URL('../examples/case.json', import.meta.url), 'utf8'));
const columns = ['record', 'physical_tag', 'old_part', 'stage', 'status', 'new_part',
  'reviewer', 'note', 'quantity', 'allocated', 'open', 'evidence_json', 'source_id', 'audit_id'];

// An independent reader for this all-quoted format; embedded record breaks stay in the cell.
function readCsv(text) {
  assert.equal(text.charCodeAt(0), 0xFEFF);
  const cell = /"((?:[^"]|"")*)"(,|\r\n|$)/gy;
  const rows = [], row = [];
  let offset = 1;
  while (offset < text.length) {
    cell.lastIndex = offset;
    const match = cell.exec(text);
    assert.ok(match, 'Expected a quoted field at offset ' + offset);
    row.push(match[1].replaceAll('""', '"'));
    offset = cell.lastIndex;
    if (match[2] !== ',') rows.push(row.splice(0));
  }
  assert.equal(row.length, 0);
  return rows;
}

test('CSV handoff preserves evidence, identities and accepted decisions across quoted Unicode cells', () => {
  const input = demo();
  input.stock[0].tag = '机架-01';
  input.assignments = [{tag: '机架-01', to: '42', reviewer: 'Zoë',
    note: 'Checked "left", then right.\r\n边缘已复核。', sourceId: analyze(input).sourceId}];
  const report = analyze(input), original = JSON.stringify(report), text = handoffCsv(report);
  assert.deepEqual([...Buffer.from(text).subarray(0, 3)], [0xEF, 0xBB, 0xBF]);
  const [header, ...records] = readCsv(text);
  assert.deepEqual(header, columns);
  assert.equal(records.length, report.rows.length + report.demand.length);
  assert.ok(records.every(record => record.length === columns.length));
  const tags = records.filter(record => record[0] === 'tag');
  const demand = records.filter(record => record[0] === 'demand');
  assert.equal(tags.length, report.rows.length);
  assert.equal(demand.length, report.demand.length);
  for (const [index, record] of tags.entries()) {
    const tag = report.rows[index];
    assert.deepEqual(record.slice(1, 8), [tag.tag, tag.old, tag.stage, tag.status, tag.to ?? '',
      tag.assignment?.reviewer ?? '', tag.assignment?.note ?? '']);
    assert.deepEqual(record.slice(8, 11), ['', '', '']);
    assert.deepEqual(JSON.parse(record[11]), {before: tag.before, candidates: tag.candidates, details: tag.evidence});
  }
  for (const [index, record] of demand.entries()) {
    const item = report.demand[index];
    assert.equal(record[5], item.to);
    assert.deepEqual(record.slice(8, 11), [item.quantity, item.allocated, item.remaining].map(String));
    assert.deepEqual(JSON.parse(record[11]), item);
  }
  assert.ok(records.every(record => record[12] === report.sourceId && record[13] === report.auditId));
  assert.equal(JSON.stringify(report), original, 'Export must not alter the analysis');
});

test('spreadsheet formula prefixes stay inert while quotes, commas and multiline text round-trip', () => {
  const unsafe = ['=1+1', '+SUM(A1:A2)', '-1', '@SUM(A1)', '  =1', '\tvalue', '\rvalue', '\nvalue'];
  const safe = ['plain', 'quoted "tag", 雪', 'two\r\nlines', '0012'];
  const values = [...unsafe, ...safe];
  const report = {sourceId: 'source', auditId: 'audit', demand: [], rows: values.map(tag => ({
    tag, old: '07', stage: 'cut', status: 'ready', to: null, before: null, candidates: [], evidence: {},
    assignment: {reviewer: tag, note: tag}
  }))};
  const [, ...records] = readCsv(handoffCsv(report));
  for (const [index, record] of records.entries()) {
    const expected = index < unsafe.length ? "'" + values[index] : values[index];
    for (const field of [1, 6, 7]) assert.equal(record[field], expected);
    assert.equal(record[2], '07');
    assert.equal(record[5], '');
  }
});

test('an empty physical rack still exports all remaining demand, including unknown quantities', () => {
  const input = demo();
  input.stock = [];
  input.candidate = input.candidate.replace('42;Window shelf;1;', '42;Window shelf;unknown;');
  const report = analyze(input), [, ...records] = readCsv(handoffCsv(report));
  assert.equal(records.length, report.demand.length);
  assert.ok(records.every(record => record[0] === 'demand'));
  assert.deepEqual(records[0].slice(8, 11), ['', '0', '']);
  assert.equal(JSON.parse(records[0][11]).quantity, null);
  assert.ok(JSON.parse(records[0][11]).issues.length > 0);
});
