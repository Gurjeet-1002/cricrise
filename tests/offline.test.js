const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { stamp } = require('../tools/stamp.js');

const root = join(__dirname, '..');
const worker = readFileSync(join(root, 'sw.js'), 'utf8');

test('the offline copy is up to date (if not, run: node tools/stamp.js)', () => {
  assert.ok(worker === stamp(), 'Run: node tools/stamp.js');
});

test('every script and style is saved for offline use', () => {
  for (const file of readdirSync(root).filter((name) => /\.(js|css)$/.test(name) && name !== 'sw.js')) {
    assert.ok(worker.includes(`  '${file}',`), file);
  }
});
