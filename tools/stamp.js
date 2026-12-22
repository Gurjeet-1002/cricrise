// Fills in the list of files and the version in sw.js. Run it after changing the app:
//   node tools/stamp.js
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, '..', file));

function stamp() {
  const linked = [...read('index.html').toString().matchAll(/(?:src|href)="([^"#:]+)"/g)].map((found) => found[1]);
  const icons = JSON.parse(read('manifest.webmanifest')).icons.map((icon) => icon.src);
  const files = [...new Set(['index.html', ...linked, ...icons])].sort();
  const blank = read('sw.js').toString()
    .replace(/const FILES = \[[^\]]*\];/, 'const FILES = [];')
    .replace(/const VERSION = '[^']*';/, "const VERSION = '';");
  const hash = createHash('sha256').update(blank);
  for (const file of files) hash.update(`\n${file}\n`).update(read(file));
  const list = files.map((file) => `  '${file}',\n`).join('');
  return blank.replace('const FILES = [];', `const FILES = [\n${list}];`)
    .replace("const VERSION = '';", `const VERSION = '${hash.digest('hex').slice(0, 12)}';`);
}

if (require.main === module) writeFileSync(join(__dirname, '..', 'sw.js'), stamp());
module.exports = { stamp };
