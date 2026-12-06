import test from 'node:test';
import assert from 'node:assert/strict';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(new URL('../package.json', import.meta.url));
const glob = require('glob');
const slash = value => process.platform === 'win32' ? value.replace(/\\/g, '/') : value;

test('absolute ignores survive literal braces in cwd and root', async () => {
  const base = mkdtempSync(path.join(tmpdir(), 'cinemastamps-glob-'));
  const plain = path.join(base, 'plain');
  const braced = path.join(base, 'root{7,8}');
  const outside = path.join(base, 'outside');
  try {
    for (const directory of [plain, braced, outside]) {
      mkdirSync(directory);
      writeFileSync(path.join(directory, 'keep.txt'), 'keep');
      writeFileSync(path.join(directory, 'skip.log'), 'skip');
    }

    for (const cwd of [plain, braced]) {
      for (const explicitRoot of [false, true]) {
        for (const absolute of [false, true]) {
          const options = {cwd, absolute, ignore: [path.join(cwd, 'skip.log')]};
          if (explicitRoot) options.root = cwd;
          const expected = [absolute ? slash(path.join(cwd, 'keep.txt')) : 'keep.txt'];
          assert.deepEqual(glob.sync('*', options), expected);
          assert.deepEqual(await promisify(glob)('*', options), expected);
        }
      }
      assert.deepEqual(glob.sync('*', {cwd, ignore: ['skip.log']}), ['keep.txt']);
      assert.deepEqual(glob.sync('*', {cwd, ignore: [path.join(outside, 'skip.log')]}),
        ['keep.txt', 'skip.log']);
    }

    for (const absolute of [false, true]) {
      const options = {
        cwd: braced,
        root: base,
        absolute,
        ignore: ['/root{7,8}/skip.log'],
      };
      const expected = [absolute ? slash(path.join(braced, 'keep.txt')) : 'keep.txt'];
      assert.deepEqual(glob.sync('*', options), expected);
      assert.deepEqual(await promisify(glob)('*', options), expected);
    }

    const sub = path.join(braced, 'sub');
    const sibling = path.join(braced, 'other');
    mkdirSync(sub);
    mkdirSync(sibling);
    writeFileSync(path.join(sibling, 'keep.txt'), 'keep');
    writeFileSync(path.join(sibling, 'skip.log'), 'skip');
    for (const absolute of [false, true]) {
      for (const ignore of [path.join(sibling, 'skip.log'), '/root{7,8}/other/skip.log']) {
        const options = {cwd: sub, root: base, absolute, ignore: [ignore]};
        const expected = [absolute ? slash(path.join(sibling, 'keep.txt')) :
          slash(path.join('..', 'other', 'keep.txt'))];
        assert.deepEqual(glob.sync('../other/*', options), expected);
        assert.deepEqual(await promisify(glob)('../other/*', options), expected);
      }
    }

    for (const name of ['root7', 'root8']) {
      const directory = path.join(base, name, 'other');
      mkdirSync(directory, {recursive: true});
      writeFileSync(path.join(directory, 'keep.txt'), 'keep');
      writeFileSync(path.join(directory, 'skip.log'), 'skip');
    }
    const expanded = glob.sync('root*/other/*', {
      cwd: base,
      root: base,
      ignore: ['/root{7,8}/other/skip.log'],
    });
    assert.equal(expanded.some(file => file.endsWith('skip.log')), false);
    assert.equal(expanded.length, 3);

    const plainSub = path.join(plain, 'sub');
    const plainSibling = path.join(plain, 'other');
    mkdirSync(plainSub);
    mkdirSync(plainSibling);
    writeFileSync(path.join(plainSibling, 'keep.txt'), 'keep');
    writeFileSync(path.join(plainSibling, 'skip.log'), 'skip');
    for (const absolute of [false, true]) {
      const options = {
        cwd: plainSub,
        root: plainSub,
        absolute,
        ignore: [path.join(plainSibling, 'skip.log')],
      };
      const expected = [absolute ? slash(path.join(plainSibling, 'keep.txt')) :
        slash(path.join('..', 'other', 'keep.txt'))];
      assert.deepEqual(glob.sync('../other/*', options), expected);
      assert.deepEqual(await promisify(glob)('../other/*', options), expected);
    }
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});

test('installed legacy glob consumers keep their current calls', async () => {
  const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  for (const [location, metadata] of Object.entries(lock.packages)) {
    if (!location.endsWith('/glob')) continue;
    assert.ok(metadata.resolved === 'vendor/glob-compat' || metadata.version === '14.0.7',
      `${location} must use the adapter or patched glob`);
  }
  assert.equal(lock.packages['node_modules/glob-engine'].version, '14.0.7');

  const consumers = [
    'react-native', '@react-native/codegen', 'rimraf', 'shelljs',
    'test-exclude', 'temp/node_modules/rimraf',
  ];
  for (const consumer of consumers) {
    const fromConsumer = createRequire(path.join(root, 'node_modules', consumer, 'package.json'));
    assert.equal(fromConsumer('glob'), glob, `${consumer} must use the adapter`);
  }

  const base = mkdtempSync(path.join(tmpdir(), 'cinemastamps-glob-callers-'));
  try {
    writeFileSync(path.join(base, 'keep.txt'), 'keep');
    writeFileSync(path.join(base, 'film.podspec'), 'film');
    writeFileSync(path.join(base, 'remove-a.tmp'), 'a');
    writeFileSync(path.join(base, 'remove-b.tmp'), 'b');

    assert.deepEqual(glob.sync('*.podspec', {cwd: base}), ['film.podspec']);
    assert.deepEqual(glob.sync('missing{A,B}.txt', {cwd: base, nonull: true}),
      ['missingA.txt', 'missingB.txt']);
    assert.equal(glob.hasMagic('missing{A,B}.txt'), true);
    assert.equal(glob.hasMagic('keep.txt'), false);
    assert.throws(() => glob.sync('{1..10001}', {cwd: base, nonull: true}), RangeError);

    const shell = require('shelljs');
    assert.ok(shell.ls(path.join(base, '*.txt')).some(file => file.endsWith('keep.txt')));
    const TestExclude = require('test-exclude');
    const exclude = new TestExclude({cwd: base, include: ['**/*.txt'], extension: ['.txt']});
    assert.deepEqual(exclude.globSync(), ['keep.txt']);
    assert.deepEqual(await exclude.glob(), ['keep.txt']);

    const rimraf = require('rimraf');
    await new Promise((resolve, reject) => rimraf(path.join(base, 'remove-*.tmp'), error =>
      error ? reject(error) : resolve()));
    assert.equal(existsSync(path.join(base, 'remove-a.tmp')), false);
    assert.equal(existsSync(path.join(base, 'remove-b.tmp')), false);
    assert.equal(existsSync(path.join(base, 'keep.txt')), true);
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});
