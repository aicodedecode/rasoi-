// Node tests for the recipe photos: tools/photos.json says, for every recipe, either which Wikimedia Commons photo
// it uses (with author, licence and source, all freely licensed) or why it keeps its SVG plate; the files exist,
// are the right size and stay small.
// Run: node tests/photos.test.js
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

let passed = 0;
function t(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; }
}

// ---------------------------------------------------------------- photos.json
const recipes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/recipes.json'), 'utf8')).recipes;
const photos = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/photos.json'), 'utf8'));
const FREE = /^(CC0|Public domain|CC BY(-SA)? [0-9.]+)$/;

t('every recipe has a photo or a listed fallback (never both)', () => {
  for (const r of recipes) {
    const p = !!photos.photos[r.slug], f = !!photos.fallback[r.slug];
    assert.ok(p !== f, r.slug + (p ? ' has both' : ' has neither'));
  }
  assert.strictEqual(Object.keys(photos.photos).length + Object.keys(photos.fallback).length, recipes.length);
});
t('most recipes have a real photo', () => assert.ok(Object.keys(photos.photos).length >= 80, String(Object.keys(photos.photos).length)));
t('fallbacks say why', () => { for (const [s, why] of Object.entries(photos.fallback)) assert.ok(typeof why === 'string' && why.length > 20, s); });
for (const [slug, p] of Object.entries(photos.photos)) {
  t('photo credit complete: ' + slug, () => {
    assert.ok(/^File:/.test(p.file), 'file');
    assert.ok(p.page.startsWith('https://commons.wikimedia.org/wiki/File:'), 'Commons source page');
    assert.ok(p.author && p.author.length > 1 && !/No machine-readable/.test(p.author), 'author: ' + p.author);
    assert.ok(FREE.test(p.license), 'licence allowed: ' + p.license);
    if (/^CC BY/.test(p.license)) assert.ok(/^https?:\/\/creativecommons\.org\/licenses\/by(-sa)?\//.test(p.license_url), 'licence link: ' + p.license_url);
    for (const f of [slug + '-800.webp', slug + '-400.webp', slug + '-og.jpg']) {
      const fp = path.join(ROOT, 'assets/photos', f);
      assert.ok(fs.existsSync(fp), 'file ' + f);
      assert.ok(fs.statSync(fp).size <= 80 * 1024, f + ' under 80 KB');
    }
  });
}
t('no photo is used for two recipes', () => {
  const files = Object.values(photos.photos).map(p => p.file);
  assert.strictEqual(new Set(files).size, files.length);
});
t('WebP files really are 800x600 and 400x300 WebP', () => {
  const dims = b => { // VP8 / VP8L / VP8X headers
    assert.strictEqual(b.toString('ascii', 0, 4), 'RIFF'); assert.strictEqual(b.toString('ascii', 8, 12), 'WEBP');
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    const bits = b.readUInt32LE(21); return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  };
  const slug = Object.keys(photos.photos)[0];
  assert.deepStrictEqual(dims(fs.readFileSync(path.join(ROOT, 'assets/photos', slug + '-800.webp'))), [800, 600]);
  assert.deepStrictEqual(dims(fs.readFileSync(path.join(ROOT, 'assets/photos', slug + '-400.webp'))), [400, 300]);
});

console.log(`photos: ${passed} passed` + (process.exitCode ? ', FAILURES above' : ''));
