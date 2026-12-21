// Synthetic labels only. A speaker supplies actual Santali for release.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cardWords } from '../public/story.js';
import { collect, parseCsv } from '../tools/strings-audit.mjs';
const catalog = parseCsv(fs.readFileSync('design/santali-strings.csv', 'utf8')).slice(1);
const keys = new Set(catalog.map(r => r[1]));
for (const { en } of collect().out) {
  assert.doesNotMatch(en, /\bundefined\b|\$\{/, 'spreadsheet contains a broken placeholder');
}
const table = {
  kept: (name, day) => name ? `${name} kept ${day}` : `I kept ${day}`,
  text: (day, n, link) => `card ${day} ${n} ${link}`,
  fin: 'Sohrai complete'
};
assert(keys.has('{a} kept {b}') && keys.has('I kept {b}'));
assert(catalog.some(row => /day \{b\} of Sohrai.*\{c\}/.test(row[1])));
const labels = { '{a} kept {b}': '⟦{b}·{a}⟧', 'I kept {b}': '⟦{b}⟧', 'card {a} {b} {c}': '{b} {a} {c}', 'Sohrai complete': '✓' };
const name = 'A1$&{b}', link = 'https://example.org/?day=3&name=$&';
assert.equal(cardWords(table, 'kept', labels)(name, 'Day'), '⟦Day·A1$&{b}⟧');
assert.equal(cardWords(table, 'kept', labels)('', 'Day'), '⟦Day⟧');
assert.equal(cardWords(table, 'text', labels)('Day', 3, link), '3 Day ' + link);
assert.equal(cardWords(table, 'fin', labels), '✓');
assert.equal(cardWords(table, 'kept', {})(name, 'Day'), name + ' kept Day');
console.log('ok   share-card labels, reordered fields, names, links and fallback');
