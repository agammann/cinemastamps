import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {secureKeplerToml} from '../scripts/secure-kepler-toml.mjs';
import {repairTestExcludeWindows} from '../scripts/repair-test-exclude-windows.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(new URL('../package.json', import.meta.url));
const pluginDir = path.dirname(require.resolve('@amazon-devices/eslint-plugin-kepler/package.json'));
const pollution = '[a.b]\ny = 1\n[a.b.y.__proto__.__proto__]\ncinemastampsPolluted = "yes"\n';
const quotedPollution = '"b.c" = 1979-05-27T07:32:00Z\n[[\'"b\']]\n["b.c"]\n__proto__.__proto__.cinemastampsPolluted = "yes"\n';
const nesting = 'value=' + '['.repeat(3000) + '1' + ']'.repeat(3000);
const validManifest = readFileSync(path.join(root, 'manifest.toml'), 'utf8');
const privilege = 'com.amazon.device-messaging.privilege.access';

test('Kepler manifest lint still enforces privileges and rejects unsafe TOML', () => {
  const fixture = mkdtempSync(path.join(root, '.manifest-security-'));
  const check = manifest => {
    writeFileSync(path.join(fixture, 'manifest.toml'), manifest);
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import {createRequire} from 'node:module';
      const require = createRequire(${JSON.stringify(path.join(root, 'package.json'))});
      const plugin = require('@amazon-devices/eslint-plugin-kepler');
      const rule = Object.values(plugin.rules).find(rule => rule.meta?.docs?.description ===
        'Checks that APIs requiring permissions have proper manifest.toml entries');
      if (!rule) throw new Error('Kepler privilege rule is missing');
      const linter = new (require('eslint').Linter)();
      const messages = linter.verify("import messaging from '@amazon-devices/kepler-amazon-device-messaging';", {
        languageOptions: {ecmaVersion: 2022, sourceType: 'module'},
        plugins: {kepler: {rules: {privileges: rule}}},
        rules: {'kepler/privileges': 'error'},
      });
      console.log(JSON.stringify({messages: messages.map(message => message.message),
        polluted: Object.prototype.cinemastampsPolluted ?? null}));
    `], {cwd: fixture, encoding: 'utf8', timeout: 5000});
    return JSON.parse(output.trim());
  };
  try {
    assert.equal(check(`[[needs.privilege]]\nid = "${privilege}"`).messages.length, 0);
    for (const manifest of [validManifest, '[invalid', pollution, quotedPollution, nesting]) {
      const result = check(manifest);
      assert.equal(result.messages.length, 1);
      assert.match(result.messages[0], /requires the \[\[needs.privilege\]\]/);
      assert.equal(result.polluted, null);
    }
  } finally {
    rmSync(fixture, {recursive: true, force: true});
  }
});

test('both embedded TOML entry points use the patched parser', () => {
  const toml = require('toml');
  const expected = JSON.parse(JSON.stringify(toml.parse(validManifest)));
  assert.equal(expected.package.id, 'com.agammann.cinemastamps.native');
  assert.equal(expected.needs.module.length, 6);
  for (const bundle of ['dist/index.js', 'dist/formatters/default.js']) {
    const source = readFileSync(path.join(pluginDir, bundle), 'utf8');
    const entry = source.match(/1293:(e=>\{e.exports=require\("toml"\)\})/);
    assert.ok(entry, `${bundle} must bridge its parser`);
    const module = {exports: {}};
    vm.runInNewContext(`(${entry[1]})(module)`, {module, require}, {timeout: 1000});
    assert.equal(module.exports, toml);
    assert.deepEqual(JSON.parse(JSON.stringify(module.exports.parse(validManifest))), expected);
    assert.throws(() => module.exports.parse(pollution));
    assert.throws(() => module.exports.parse(quotedPollution));
    assert.equal(Object.prototype.cinemastampsPolluted, undefined);
    assert.throws(() => module.exports.parse(nesting), error => !(error instanceof RangeError));
  }
});

test('manifest builder uses the fixed parser without changing ordinary privileges', () => {
  const fixture = mkdtempSync(path.join(root, '.builder-security-'));
  try {
    const file = path.join(fixture, 'manifest.toml');
    const probe = manifest => {
      writeFileSync(file, manifest);
      return JSON.parse(execFileSync(process.execPath, ['-e', `
        const {createRequire} = require('node:module');
        const req = createRequire(${JSON.stringify(path.join(root, 'package.json'))});
        const builder = req('@amazon-devices/kepler-module-manifest-builder/dist/src/utils/compatibility-utils.js');
        try { console.log(JSON.stringify({privileges: builder.getPrivilegesFromManifest(${JSON.stringify(file)}), polluted: Object.prototype.cinemastampsPolluted ?? null})); }
        catch (error) { console.log(JSON.stringify({error: error.message, polluted: Object.prototype.cinemastampsPolluted ?? null})); }
      `], {encoding: 'utf8', timeout: 5000}).trim());
    };
    assert.deepEqual(probe(`[[needs.privilege]]\nid = "${privilege}"`), {privileges: [privilege], polluted: null});
    const result = probe(quotedPollution);
    assert.match(result.error, /Error parsing toml/);
    assert.equal(result.polluted, null);
  } finally {
    rmSync(fixture, {recursive: true, force: true});
  }
});

test('fixed TOML bounds resource-heavy inputs and documents integer behavior', () => {
  const toml = require('toml');
  assert.equal(toml.parse('value = 9007199254740991').value, Number.MAX_SAFE_INTEGER);
  assert.throws(() => toml.parse('value = 9007199254740992'), /cannot be represented losslessly/i);
  const child = execFileSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const {createRequire} = require('node:module');
    const parser = createRequire(${JSON.stringify(path.join(root, 'package.json'))})('toml');
    const docs = [Array.from({length: 10000}, (_, i) => '[[table' + i + ']]').join('\\n'),
      'a.' .repeat(1000) + 'z = 1', 'x = 0x' + 'f'.repeat(100000)];
    assert.doesNotThrow(() => parser.parse(docs[0]));
    assert.doesNotThrow(() => parser.parse(docs[1]));
    assert.throws(() => parser.parse(docs[2]));
  `], {encoding: 'utf8', timeout: 10000});
  assert.equal(child, '');
});

test('the install bridge is repeatable and refuses changed bundles before writing', () => {
  assert.equal(secureKeplerToml(), 0);
  const fixture = mkdtempSync(path.join(root, '.bridge-security-'));
  try {
    writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({version: '0.1.16'}));
    mkdirSync(path.join(fixture, 'dist/formatters'), {recursive: true});
    const main = readFileSync(path.join(pluginDir, 'dist/index.js'), 'utf8');
    const formatter = readFileSync(path.join(pluginDir, 'dist/formatters/default.js'), 'utf8');
    const original = main.replace('1293:e=>{e.exports=require("toml")}',
      '1293:(e,t,r)=>{var s=r(5546),n=r(2708);e.exports={parse:function(e){var t=s.parse(e.toString());return n.compile(t)}}}');
    writeFileSync(path.join(fixture, 'dist/index.js'), original);
    writeFileSync(path.join(fixture, 'dist/formatters/default.js'), formatter + '\nchanged');
    assert.throws(() => secureKeplerToml(fixture), /Unrecognized Kepler ESLint bundle/);
    assert.equal(readFileSync(path.join(fixture, 'dist/index.js'), 'utf8'), original);
    writeFileSync(path.join(fixture, 'dist/formatters/default.js'), formatter);
    assert.equal(secureKeplerToml(fixture), 1);
    assert.equal(secureKeplerToml(fixture), 0);
    writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({version: '0.1.17'}));
    assert.throws(() => secureKeplerToml(fixture), /Kepler ESLint changed/);
  } finally {
    rmSync(fixture, {recursive: true, force: true});
  }
});

test('test-exclude path bridge is idempotent and refuses unrecognized files', () => {
  assert.equal(repairTestExcludeWindows(), 0);
  const fixture = mkdtempSync(path.join(root, '.exclude-compat-'));
  try {
    const target = path.join(fixture, 'index.js');
    const installed = readFileSync(require.resolve('test-exclude'), 'utf8');
    const original = installed.replace(
      "        if (path.sep !== '/') pathToCheck = pathToCheck.split(path.sep).join('/');\n\n", '',
    );
    const outside = path.join(fixture, 'is-outside-dir-win32.js');
    const installedOutside = readFileSync(require.resolve('test-exclude/is-outside-dir-win32'), 'utf8');
    const originalOutside = "'use strict';\n\nconst path = require('path');\nconst minimatch = require('minimatch');\n\nconst dot = { dot: true };\n\nmodule.exports = function(dir, filename) {\n    return !minimatch(path.resolve(dir, filename), path.join(dir, '**'), dot);\n};\n";
    writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({version: '6.0.0'}));
    writeFileSync(target, original);
    writeFileSync(outside, originalOutside + '\nchanged');
    assert.throws(() => repairTestExcludeWindows(fixture), /Unrecognized test-exclude/);
    assert.equal(readFileSync(target, 'utf8'), original);
    writeFileSync(outside, originalOutside);
    assert.equal(repairTestExcludeWindows(fixture), 2);
    assert.equal(readFileSync(target, 'utf8'), installed);
    assert.equal(readFileSync(outside, 'utf8'), installedOutside);
    assert.equal(repairTestExcludeWindows(fixture), 0);
    writeFileSync(target, original + '\nchanged');
    assert.throws(() => repairTestExcludeWindows(fixture), /Unrecognized test-exclude/);
    assert.equal(readFileSync(target, 'utf8'), original + '\nchanged');
    writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({version: '6.0.1'}));
    assert.throws(() => repairTestExcludeWindows(fixture), /test-exclude changed/);
  } finally {
    rmSync(fixture, {recursive: true, force: true});
  }
});

test('patched dependencies retain caller APIs and reject security triggers', async () => {
  const uuid = require('uuid');
  assert.ok(uuid.validate(uuid.v4()));
  const namespace = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
  for (const create of [uuid.v3, uuid.v5]) {
    assert.throws(() => create('film', namespace, new Uint8Array(8), 4), RangeError);
    assert.equal(create('film', namespace, new Uint8Array(16), 0).length, 16);
  }
  assert.throws(() => uuid.v6({}, new Uint8Array(8), 4), RangeError);
  const merge = require('lodash/merge');
  assert.deepEqual(merge({}, {kepler: {targets: ['tv']}}, {kepler: {appName: 'Cinemastamps'}}),
    {kepler: {targets: ['tv'], appName: 'Cinemastamps'}});
  assert.throws(() => require('lodash').template('', {imports: {'bad,key': 1}}));
  const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json')));
  const engine = lock.packages['node_modules/minimatch-engine'];
  assert.equal(engine.name, 'minimatch');
  assert.equal(engine.version, '11.0.10');
  const compat = lock.packages['node_modules/minimatch'];
  assert.equal(compat.resolved, 'vendor/minimatch-compat');
  for (const [location, metadata] of Object.entries(lock.packages)) {
    if (location.endsWith('/minimatch')) {
      assert.deepEqual(metadata, compat, `${location}: use the repository adapter`);
    }
    if (!metadata.dependencies?.minimatch) continue;
    const consumerManifest = path.join(root, location, 'package.json');
    const consumerRequire = createRequire(consumerManifest);
    const dependency = consumerRequire('minimatch');
    assert.equal(dependency, require('minimatch'), `${location}: resolve the installed adapter`);
    const minimatch = dependency;
    assert.equal(minimatch('film.ts', '**/*.ts'), true);
    assert.equal(minimatch('src/film.tsx', '**/*.{ts,tsx}'), true);
    assert.equal(dependency.defaults({nocase: true})('FILM.TS', '*.ts'), true);
    assert.equal(dependency.filter('*.ts')('film.ts'), true);
    assert.deepEqual(dependency.braceExpand('film.{ts,tsx}'), ['film.ts', 'film.tsx']);
    assert.equal(new dependency.Minimatch('**/*.tsx').match('src/App.tsx'), true);
    assert.equal(minimatch('abab', '*(*(*(a|b)))'), true);
    const child = execFileSync(process.execPath, ['-e', `
      const {createRequire} = require('node:module');
      const requireFrom = createRequire(${JSON.stringify(consumerManifest)});
      const dependency = requireFrom('minimatch');
      const match = typeof dependency === 'function' ? dependency : dependency.minimatch;
      if (match('a'.repeat(50), '*'.repeat(34) + 'z')) process.exit(1);
      if (match('a'.repeat(30) + 'c', '*(*(*(a|b)))')) process.exit(1);
    `], {encoding: 'utf8', timeout: 5000});
    assert.equal(child, '');
  }
  const {default: importedMinimatch, Minimatch} = await import('minimatch');
  assert.equal(importedMinimatch, require('minimatch'));
  assert.equal(Minimatch, importedMinimatch.Minimatch);
  const glob = require('glob');
  assert.ok(glob.sync('src/**/*.tsx', {cwd: root}).includes('src/App.tsx'));
  assert.deepEqual(glob.sync('{.prettier*,app*}', {cwd: root}), ['.prettierrc', 'app.json']);
  assert.deepEqual(glob.sync('src/*.missing{A,B}', {cwd: root, nonull: true}),
    ['src/*.missingA', 'src/*.missingB']);
  const asyncMatches = await new Promise((resolve, reject) => {
    glob('src/**/*.tsx', {cwd: root}, (error, matches) => {
      if (error) reject(error);
      else resolve(matches);
    });
  });
  assert.deepEqual(asyncMatches, glob.sync('src/**/*.tsx', {cwd: root}));
  const matchTasks = require('npm-run-all/lib/match-tasks');
  assert.deepEqual(matchTasks(['build:release', 'test'], ['build:*']), ['build:release']);
  assert.throws(() => matchTasks(['a'.repeat(18) + 'z'], ['*(*(*(a|b)))']), /Task not found/);
  const TestExclude = require('test-exclude');
  assert.equal(new TestExclude({cwd: root, include: ['src/**/*.tsx'], exclude: []})
    .shouldInstrument(path.join(root, 'src/App.tsx')), true);
  assert.equal(new TestExclude({cwd: root, include: ['**/*.tsx'], exclude: []})
    .shouldInstrument(path.resolve(root, '../outside.tsx')), false);
  if (process.platform === 'win32') {
    const outside = require('test-exclude/is-outside-dir-win32');
    assert.equal(outside(root, 'src/App.tsx'), false);
    assert.equal(outside(root, '../outside.tsx'), true);
    const otherDrive = path.parse(root).root.toUpperCase() === 'Z:\\' ? 'Y:\\' : 'Z:\\';
    assert.equal(outside(root, path.join(otherDrive, 'outside.tsx')), true);
  }
  assert.equal(new TestExclude({relativePath: false, extension: [], include: ['*(*(*(a|b)))'], exclude: []})
    .shouldInstrument('a'.repeat(18) + 'z'), false);
});
