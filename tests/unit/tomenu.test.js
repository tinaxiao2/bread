const test = require('node:test');
const assert = require('node:assert/strict');
require('../../js/util.js');
require('../../js/platform.js');
require('../../js/tomenu.js');
const { toMenu, util } = globalThis.LGT;

const HEAD = ['added', 'id', 'name', 'label', 'flag', 'link', 'imported'];
const line = (id, name, dates, o = {}) => ({ id, name, parent: o.parent || '', flag: o.flag || '',
  breads: dates.map((date) => ({ date })), baked: dates.some(Boolean) });

test('each baked recipe not in the tab yet gets a row, first baked first, in the header\'s order', () => {
  const rows = toMenu.rowsToAdd([HEAD, ['2026-01-01', 'a', 'Old one', '', '', '', '2026-01-02']], [
    line('a', 'Old one', ['2026-01-01']),
    line('b', 'Naan', ['2026-03-01'], { flag: 'IN', parent: 'Flatbreads' }),
    line('c', 'Plan only', ['']),
    line('d', 'Challah', ['2026-02-01', ''])
  ], 'https://claude.ai/artifact/abc#gallery', '2026-04-01', util);
  assert.deepEqual(rows, [
    ['2026-04-01', 'd', 'Challah', '', '', 'https://claude.ai/artifact/abc#recipe-d', ''],
    ['2026-04-01', 'b', 'Naan', 'Flatbreads', '🇮🇳', 'https://claude.ai/artifact/abc#recipe-b', '']
  ]);
});

test('columns are found by name, and a tab without an id column gets nothing', () => {
  const rows = toMenu.rowsToAdd([['name', 'id', 'extra']], [line('a', 'Bagels', ['2026-01-01'])], '', '2026-04-01', util);
  assert.deepEqual(rows, [['Bagels', 'a', '']]);
  assert.deepEqual(toMenu.rowsToAdd([['name']], [line('a', 'Bagels', ['2026-01-01'])], '', 'x', util), []);
  assert.deepEqual(toMenu.rowsToAdd([], [line('a', 'Bagels', ['2026-01-01'])], '', 'x', util), []);
});

test('a link is only made from an https address', () => {
  const [row] = toMenu.rowsToAdd([HEAD], [line('a', 'Bagels', ['2026-01-01'])], 'javascript:alert(1)', 'x', util);
  assert.equal(row[5], '');
});

test('the hash that opens a recipe', () => {
  assert.equal(toMenu.hashFor('k3x'), 'recipe-k3x');
  assert.equal(toMenu.idFromHash('#recipe-k3x'), 'k3x');
  assert.equal(toMenu.idFromHash('#recipes'), '');
  assert.equal(toMenu.idFromHash('#recipe-a/b'), '');
});
