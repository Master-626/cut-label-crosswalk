import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {analyze} from '../src/engine.mjs';
import {handoffCsv} from '../src/handoff.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const demo = () => JSON.parse(readFileSync(new URL('../examples/case.json', import.meta.url), 'utf8'));

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'crosswalk csv '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const input = demo();
  const write = (name, value) => writeFileSync(path.join(dir, name), JSON.stringify(value));
  write('bench case.json', input);
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {
    cwd: dir, encoding: 'utf8', maxBuffer: 48 * 1024 * 1024
  });
  return {dir, input, write, run};
}

test('CLI keeps default JSON bytes and exposes the same CSV handoff on stdout', t => {
  const {input, run} = fixture(t), report = analyze(input);
  const original = run('audit', 'bench case.json');
  const explicit = run('audit', 'bench case.json', '--format', 'json');
  const csv = run('audit', 'bench case.json', '--format', 'csv');
  for (const result of [original, explicit, csv]) {
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
  }
  assert.equal(original.stdout, JSON.stringify(report, null, 2) + '\n');
  assert.equal(explicit.stdout, original.stdout);
  assert.equal(csv.stdout, handoffCsv(report));
  assert.match(run('--help').stdout, /--format json\|csv/);
});

test('CSV --out writes before reporting findings and never overwrites a case or handoff', t => {
  const {dir, input, run} = fixture(t), report = analyze(input);
  const result = run('audit', 'bench case.json', '--out', 'shift copy.csv', '--format', 'csv', '--fail-on-findings');
  assert.equal(result.status, 3, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(readFileSync(path.join(dir, 'shift copy.csv'), 'utf8'), handoffCsv(report));
  for (const target of ['bench case.json', 'shift copy.csv']) {
    const file = path.join(dir, target), before = readFileSync(file);
    const retry = run('audit', 'bench case.json', '--format', 'csv', '--out', target);
    assert.equal(retry.status, 2);
    assert.deepEqual(readFileSync(file), before);
  }
  const stdout = run('audit', 'bench case.json', '--format', 'csv', '--fail-on-findings');
  assert.equal(stdout.status, 3);
  assert.equal(stdout.stdout, handoffCsv(report));
});

test('missing --out paths cannot consume another option or fall back to stdout', t => {
  const {dir, run} = fixture(t);
  for (const format of ['json', 'csv']) {
    for (const options of [['--out'], ['--out', ''], ['--out', '--fail-on-findings'], ['--out', '--format', 'csv']]) {
      const result = run('audit', 'bench case.json', '--format', format, ...options);
      assert.equal(result.status, 2, JSON.stringify(options));
      assert.match(result.stderr, /--out expects a nonempty output path/);
      assert.equal(result.stdout, '');
      assert.deepEqual(readdirSync(dir), ['bench case.json']);
    }
  }
  // A literal basename beginning with two hyphens can still be specified explicitly.
  const explicit = run('audit', 'bench case.json', '--format', 'csv', '--out', './--handoff.csv');
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.ok(existsSync(path.join(dir, '--handoff.csv')));
});

test('CSV output accepts relative source files and self-contained saved sessions', t => {
  const {dir, input, write, run} = fixture(t), report = analyze(input);
  const files = {...input};
  for (const field of ['baseline', 'candidate', 'stock', 'assignments']) {
    const value = files[field], name = field + ' source.txt';
    writeFileSync(path.join(dir, name), typeof value === 'string' ? value : JSON.stringify(value));
    delete files[field];
    files[field + 'File'] = name;
  }
  write('source files.json', files);
  write('saved session.json', {format: 'cut-label-job', version: 1, case: input,
    sourceId: report.sourceId, auditId: report.auditId});
  for (const name of ['source files.json', 'saved session.json']) {
    const result = run('audit', name, '--format', 'csv');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, handoffCsv(report));
  }
});

test('invalid formats, malformed input and stale sessions fail before CSV output is created', t => {
  const {dir, input, write, run} = fixture(t), report = analyze(input);
  const args = [
    ['audit', 'bench case.json', '--format', 'xml'],
    ['audit', 'bench case.json', '--format'],
    ['audit', 'bench case.json', '--format', 'csv', '--format', 'json']
  ];
  for (const arguments_ of args) {
    // Place --out first so a missing final --format value remains a missing value.
    const result = run(...arguments_.slice(0, 2), '--out', 'failed.csv', ...arguments_.slice(2));
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /format/);
    assert.ok(!existsSync(path.join(dir, 'failed.csv')));
  }
  write('stale session.json', {format: 'cut-label-job', version: 1, case: {...input, title: 'Changed'},
    sourceId: report.sourceId, auditId: report.auditId});
  writeFileSync(path.join(dir, 'bad case.json'), '{');
  for (const name of ['stale session.json', 'bad case.json']) {
    const result = run('audit', name, '--format', 'csv', '--out', 'failed.csv');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.ok(!existsSync(path.join(dir, 'failed.csv')));
    if (name.startsWith('stale')) assert.match(result.stderr, /fingerprints/);
  }
});

test('a fully allocated case exits zero with --fail-on-findings for both output formats', t => {
  const {input, write, run} = fixture(t);
  input.candidate = input.baseline;
  const sourceId = analyze(input).sourceId;
  input.assignments = input.stock.map(stock => ({tag: stock.tag, to: stock.old,
    reviewer: 'Reviewer', note: 'Confirmed the tagged piece.', sourceId}));
  write('complete case.json', input);
  assert.equal(analyze(input).counts.allocated, input.stock.length);
  for (const format of ['json', 'csv']) {
    const result = run('audit', 'complete case.json', '--format', format, '--fail-on-findings');
    assert.equal(result.status, 0, result.stderr);
  }
});
