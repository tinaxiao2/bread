const test = require('node:test');
const assert = require('node:assert/strict');
require('../../data/machine.js');
require('../../js/util.js');
require('../../js/platform.js');
require('../../js/importer.js');
require('../../js/inbox.js');
const { inbox, machine } = globalThis.LGT;

const HEAD = ['added', 'type', 'name', 'recipe', 'images', 'source', 'link', 'notes', 'imported'];
const RECIPE = JSON.stringify({
  ingredients: [
    { group: 'flour', type: 'Bread', amount: '300', unit: 'g', note: '' },
    { group: 'water', type: 'Warm', amount: '180', unit: 'g', note: '' },
    { group: 'yeast', type: 'Starter', amount: '60', unit: 'g', note: '' },
    { group: 'salt', type: '', amount: '6', unit: 'g', note: '' }
  ],
  ovenTemp: 450, ovenMinutes: 40, crust: 'dark', method: 'Mix.\nRise.\nBake.'
});

test('rows are keyed by the header, numbered as in the sheet, and only waiting ones are offered', () => {
  const rows = inbox.rowsOf([
    HEAD,
    ['2026-01-01', 'recipe', 'Sample loaf', RECIPE, '', '', '', '', 'example'],
    ['2026-01-02', 'recipe', 'Test boule', RECIPE, 'a.jpg, b.jpg', 'Reddit', 'https://example.com/r', '', ''],
    [],
    ['2026-01-03', 'bake', 'Done one', RECIPE, '', '', '', '', '2026-01-04']
  ]);
  assert.equal(rows.length, 3);
  const waiting = rows.filter(inbox.waiting);
  assert.deepEqual(waiting.map((r) => r.row), [3]);
  assert.deepEqual(inbox.imageNames(waiting[0]), ['a.jpg', 'b.jpg']);
});

test('a row becomes a reading the Check recipe form understands', () => {
  const [row] = inbox.rowsOf([HEAD, ['2026-01-02', 'recipe', 'Test boule', RECIPE, '', 'Reddit', 'https://example.com/r', '', '']]);
  const r = inbox.readingOf(row, machine);
  assert.equal(r.name, 'Test boule');
  assert.equal(r.variants.length, 1);
  assert.equal(r.variants[0].ingredients.length, 4);
  assert.equal(r.ovenTemp, 450);
  assert.equal(r.crust, 'dark');
  assert.equal(r.method, 'Mix.\nRise.\nBake.');
  assert.equal(r.source, 'Reddit');
  assert.equal(r.link, 'https://example.com/r');
});

test('a row with a name but no readable recipe still comes in; only https links are kept', () => {
  const [row] = inbox.rowsOf([HEAD, ['', 'recipe', 'Just a name', 'not json', '', '', 'javascript:alert(1)', '', '']]);
  const r = inbox.readingOf(row, machine);
  assert.equal(r.name, 'Just a name');
  assert.equal(r.variants[0].ingredients.length, 0);
  assert.equal(r.link, '');
});

test('columns are lettered as in a spreadsheet', () => {
  assert.equal(inbox.column(0), 'A');
  assert.equal(inbox.column(8), 'I');
  assert.equal(inbox.column(26), 'AA');
});
