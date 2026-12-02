const engine = require('minimatch-engine');

class Minimatch extends engine.Minimatch {
  constructor(pattern, options) {
    super(pattern, options);

    // glob 7 reads the original segment and passes it to String#match.
    for (const row of this.set) {
      for (const segment of row) {
        if (typeof segment === 'object' && !Object.hasOwn(segment, '_glob')) {
          Object.defineProperties(segment, {
            _glob: { value: segment.pattern },
            [Symbol.match]: {
              value(input) {
                return this.test(input) ? [input] : null;
              },
            },
          });
        }
      }
    }
  }

  mergeRows() {
    // glob 7 indexes matches by the original brace expansion, one row per pattern.
  }
}

function minimatch(file, pattern, options) {
  return engine.minimatch(file, pattern, options);
}

module.exports = Object.assign(minimatch, engine, { Minimatch });
