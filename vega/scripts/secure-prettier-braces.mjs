import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const bundles = [
  {
    file: 'index.mjs',
    original: 'efa4ff19afa80e7e5531273138ffe61dd0749d36c14a5299dfc742d5e2363171',
    patched: '6242e02a06ad3d8f5d168f9823fc081b1394447cadb5a44f1d07a24b6ad12d39',
    pattern: /var require_braces = __commonJS\(\{\n  "node_modules\/braces\/index\.js"\(exports, module\) \{[\s\S]*?\n  \}\n\}\);/g,
    replacement: 'var require_braces = () => require("braces");',
  },
  {
    file: 'bin/prettier.cjs',
    original: '9fe2ddfe1e45b37300579ec494ae46e41432331682534e69c66515ac91161a63',
    patched: '62044626bd321ca567b08c221dc9f2d1e16625d2bb0e72f568420e422b642fc5',
    pattern: /  if \(shouldEnableExperimentalCli\(\)\) \{\n    return dynamicImport\("\.\.\/internal\/experimental-cli\.mjs"\)\.then\(\n[\s\S]*?\n  \}/g,
    replacement: [
      '  if (shouldEnableExperimentalCli()) {',
      '    console.error("The experimental Prettier CLI is disabled until its glob implementation is reviewed for Vega.");',
      '    process.exitCode = 1;',
      '    return Promise.resolve();',
      '  }',
    ].join('\n'),
  },
];
const digest = content => createHash('sha256').update(content).digest('hex');

export function securePrettierBraces(
  directory = path.dirname(require.resolve('prettier/package.json')),
) {
  if (JSON.parse(readFileSync(path.join(directory, 'package.json'))).version !== '3.10.1') {
    throw new Error('Prettier changed; review the braces bridge before installing.');
  }
  const local = createRequire(path.join(directory, 'package.json'))('braces/package.json');
  if (local.name !== '@cinemastamps/braces' || local.version !== '3.0.3-cinemastamps.1') {
    throw new Error('Prettier requires the repository-local bounded braces implementation.');
  }
  // The Node library and default CLI share index.mjs. The experimental CLI
  // uses a different glob engine, so the launcher rejects that opt-in.
  // Validate both files before writing either, including repeat installations.
  const updates = bundles.map(bundle => {
    const target = path.join(directory, bundle.file);
    const content = readFileSync(target, 'utf8');
    const hash = digest(content);
    if (hash === bundle.patched) return {target, content, changed: false};
    if (hash !== bundle.original || [...content.matchAll(bundle.pattern)].length !== 1) {
      throw new Error(`Unrecognized Prettier bundle: ${bundle.file}`);
    }
    const patched = content.replace(bundle.pattern, bundle.replacement);
    if (digest(patched) !== bundle.patched) throw new Error(`Unexpected braces bridge output: ${bundle.file}`);
    return {target, content: patched, changed: true};
  });
  for (const update of updates) if (update.changed) writeFileSync(update.target, update.content);
  return updates.filter(update => update.changed).length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Prettier braces bridge verified (${securePrettierBraces()} bundles updated).`);
}
