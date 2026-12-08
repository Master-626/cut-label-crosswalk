#!/usr/bin/env node
// Repository checks and static build; only Node's standard library is required.
import {spawnSync} from 'node:child_process';
import {copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const ignored = new Set(['.git', 'node_modules', 'dist', '__pycache__', 'test-results']);
const textExtensions = new Set(['.mjs', '.cjs', '.js', '.json', '.html', '.css', '.yml', '.yaml', '.py', '.md']);
const javascriptExtensions = new Set(['.mjs', '.cjs', '.js']);

function filesIn(directory) {
  return readdirSync(directory, {withFileTypes: true})
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    .flatMap(entry => {
      if (ignored.has(entry.name)) return [];
      const file = path.join(directory, entry.name);
      return entry.isDirectory() ? filesIn(file) : entry.isFile() ? [file] : [];
    });
}

function publicFiles() {
  const manifest = JSON.parse(readFileSync(path.join(root, 'runtime.json'), 'utf8'));
  const members = manifest.publicFiles;
  if (!Array.isArray(members) || !members.includes('index.html') || new Set(members).size !== members.length) {
    throw Error('runtime.json: publicFiles must contain index.html and no duplicate paths');
  }
  for (const member of members) {
    if (typeof member !== 'string' || member.includes('\\') || member.includes(':') ||
        member.split('/').some(part => !part || part === '.' || part === '..')) {
      throw Error('runtime.json: invalid public file path ' + JSON.stringify(member));
    }
    const source = path.join(root, member);
    if (!lstatSync(source).isFile()) throw Error('runtime.json: expected a regular file: ' + member);
  }
  return members;
}

function runNode(args) {
  const result = spawnSync(process.execPath, args, {cwd: root, stdio: 'inherit', windowsHide: true});
  if (result.error) throw result.error;
  if (result.signal) throw Error('Node check terminated by ' + result.signal);
  return result.status ?? 1;
}

function lint() {
  let checked = 0;
  for (const file of filesIn(root)) {
    const extension = path.extname(file);
    if (!textExtensions.has(extension)) continue;
    const relative = path.relative(root, file);
    const text = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(file));
    if (/^(?:<{7} |>{7} )/m.test(text)) throw Error(relative + ': unresolved merge-conflict marker');
    if (extension !== '.md' && /[\t ]+\r?$/m.test(text)) throw Error(relative + ': trailing whitespace');
    if (text && !text.endsWith('\n')) throw Error(relative + ': missing final newline');
    if (extension === '.json') {
      try { JSON.parse(text); } catch (error) { throw Error(relative + ': ' + error.message); }
    }
    if (javascriptExtensions.has(extension)) {
      const status = runNode(['--check', file]);
      if (status !== 0) return status;
    }
    checked++;
  }
  publicFiles();
  console.log('Lint passed: ' + checked + ' text files; JavaScript syntax, JSON, whitespace and runtime manifest.');
  return 0;
}

function test() {
  // Expand in JavaScript: Windows cmd.exe does not expand shell globs.
  const tests = filesIn(path.join(root, 'tests')).filter(file => file.endsWith('.test.mjs'));
  if (!tests.length) throw Error('No node:test files found in tests/');
  return runNode(['--test', ...tests]);
}

function build() {
  // Validate all inputs before replacing this command's own output directory.
  const members = [...publicFiles(), 'LICENSE'];
  for (const member of members) readFileSync(path.join(root, member));
  const destination = path.join(root, 'dist', 'web');
  rmSync(destination, {recursive: true, force: true});
  for (const member of members) {
    const target = path.join(destination, member);
    mkdirSync(path.dirname(target), {recursive: true});
    copyFileSync(path.join(root, member), target);
  }
  console.log('Built dist/web: ' + members.length + ' files, including LICENSE. Serve this directory over HTTP.');
  return 0;
}

try {
  const [command, ...extra] = process.argv.slice(2);
  const commands = {lint, test, build};
  if (extra.length || !Object.hasOwn(commands, command)) throw Error('Usage: node tools/check.mjs lint|test|build');
  process.exitCode = commands[command]();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
