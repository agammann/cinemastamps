'use strict';

const path = require('node:path');
const engine = require('glob-engine');
const {braceExpand} = require('minimatch-engine');

const slash = value => process.platform === 'win32' ? value.replace(/\\/g, '/') : value;

function inside(parent, target) {
  const relative = path.relative(parent, target);
  return relative === '..' || relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative) ? null : relative;
}

function optionsForEngine(options = {}) {
  const adapted = {...options};
  delete adapted.nonull;
  delete adapted.sync;

  if (options.ignore) {
    const cwd = path.resolve(options.cwd || process.cwd());
    const root = path.resolve(options.root || path.parse(cwd).root);
    const ignores = Array.isArray(options.ignore) ? options.ignore : [options.ignore];
    const rules = ignores.flatMap(ignore => {
      if (typeof ignore !== 'string') return [ignore];
      const fromRoot = path.isAbsolute(ignore) ? inside(root, ignore) : null;
      // glob 14 anchors absolute ignores at root. Remove a known literal
      // prefix, then preserve both literal braces in path names and intended
      // brace alternatives from the caller's ignore pattern.
      const pattern = fromRoot === null ? slash(ignore) : `/${slash(fromRoot)}`;
      const candidates = [pattern];
      if (path.isAbsolute(ignore) && fromRoot === null) {
        // An absolute ignore outside root still matches a glob 7 absolute
        // result, including a sibling reached through a relative `..` glob.
        const relative = path.relative(cwd, ignore);
        if (!path.isAbsolute(relative)) candidates.push(slash(relative || '.'));
      }
      return candidates.flatMap(candidate => [candidate, ...expandBounded(candidate, options)]);
    });
    const ignoreOptions = {...adapted, cwd, root, nobrace: true};
    delete ignoreOptions.ignore;
    const scurryCwd = new engine.Glob('*', ignoreOptions).scurry.cwd;
    adapted.ignore = new engine.Ignore([...new Set(rules)], ignoreOptions, scurryCwd);
  }

  return adapted;
}

function expandBounded(pattern, options) {
  const expanded = braceExpand(pattern, {
    nobrace: options.nobrace,
    braceExpandMax: 10_001,
  });
  if (expanded.length > 10_000) throw new RangeError('glob brace expansion exceeds 10000 patterns');
  return expanded;
}

function patterns(pattern, options) {
  return options.nonull ? expandBounded(pattern, options) : [pattern];
}

function finish(groups, expanded, options) {
  const all = groups.flatMap((matches, i) =>
    matches.length ? matches.map(slash) : options.nonull ? [expanded[i]] : []);
  const unique = options.nounique ? all : [...new Set(all)];
  return options.nosort ? unique : unique.sort((a, b) => a.localeCompare(b, 'en'));
}

function globSync(pattern, options = {}) {
  const expanded = patterns(pattern, options);
  const adapted = optionsForEngine(options);
  return finish(expanded.map(item => engine.globSync(item, adapted)), expanded, options);
}

async function globAsync(pattern, options = {}) {
  const expanded = patterns(pattern, options);
  const adapted = optionsForEngine(options);
  const groups = await Promise.all(expanded.map(item => engine.glob(item, adapted)));
  return finish(groups, expanded, options);
}

function glob(pattern, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  options ||= {};

  if (options.sync) {
    if (callback) throw new TypeError('callback provided to sync glob');
    return globSync(pattern, options);
  }

  const task = globAsync(pattern, options);
  if (typeof callback === 'function') {
    task.then(matches => callback(null, matches), callback);
    return;
  }
  return task;
}

glob.sync = globSync;
glob.glob = glob;
glob.hasMagic = (pattern, options = {}) =>
  engine.hasMagic(pattern, {...options, magicalBraces: true});

module.exports = glob;
