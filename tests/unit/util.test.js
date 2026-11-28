const test = require('node:test');
const assert = require('node:assert/strict');
require('../../data/machine.js');
require('../../js/util.js');
const U = globalThis.LGT.util;

test('times read the way a baker says them', () => {
  assert.equal(U.fmtMinutes(205), '3 h 25 min');
  assert.equal(U.fmtMinutes(180), '3 h');
  assert.equal(U.fmtMinutes(50), '50 min');
  assert.equal(U.fmtMinutes(null), '');
  assert.deepEqual(U.splitMinutes(205), { h: '3', m: '25' });
  assert.equal(U.joinMinutes('3', '25'), 205);
  assert.equal(U.joinMinutes('', '45'), 45);
  assert.equal(U.joinMinutes('', ''), null);
});

test('amounts show as fractions and parse to numbers', () => {
  assert.equal(U.prettyAmount('1/2'), '½');
  assert.equal(U.prettyAmount('2 7/8'), '2⅞');
  assert.equal(U.prettyAmount('1 1/4'), '1¼');
  assert.equal(U.prettyAmount('400'), '400');
  assert.equal(U.prettyAmount('3.25'), '3.25');
  assert.equal(U.prettyAmount('1 tbsp + 1/2 tsp'), '1 tbsp + ½ tsp');
  assert.equal(U.prettyAmount('1 1/2 tbsp + 1/2 tsp'), '1½ tbsp + ½ tsp');
  assert.equal(U.prettyAmount('5/9'), '5/9', 'a fraction with no glyph is left alone');
  assert.equal(U.parseAmount('2 7/8'), 2.875);
  assert.equal(U.parseAmount('2⅞'), 2.875);
  assert.equal(U.parseAmount('½'), 0.5);
  assert.equal(U.parseAmount('1.5'), 1.5);
  assert.equal(U.parseAmount('1 tbsp + 1 tsp'), null);
  assert.equal(U.parseAmount(''), null);
});

test('ingredients are labelled for the recipe card', () => {
  assert.equal(U.ingredientName({ group: 'flour', type: 'Bread' }), 'Bread flour');
  assert.equal(U.ingredientName({ group: 'flour', type: 'Rye flour' }), 'Rye flour');
  assert.equal(U.ingredientName({ group: 'water', type: '' }), 'Water');
  assert.equal(U.ingredientName({ group: 'dairy', type: 'Butter' }), 'Butter');
  assert.equal(U.ingredientName({ group: 'other', type: 'Honey' }), 'Honey');
  assert.equal(U.ingredientDetail({ group: 'yeast', type: 'Instant', note: 'or 2 1/4 tsp active dry yeast' }),
    'Instant, or 2 1/4 tsp active dry yeast');
  assert.equal(U.amountLabel({ amount: '2 7/8', unit: 'cup' }), '2⅞ cups');
  assert.equal(U.amountLabel({ amount: '1/2', unit: 'cup' }), '½ cup');
  assert.equal(U.amountLabel({ amount: '1.5', unit: 'cup' }), '1.5 cups');
  assert.equal(U.amountLabel({ amount: '1', unit: '' }), '1');
  assert.equal(U.amountLabel({ amount: '1 tbsp + 1 tsp', unit: '' }), '1 tbsp + 1 tsp');
});

test('a blank recipe starts with flour, water, yeast and salt, all in grams', () => {
  const rows = U.emptyRecipe().ingredients.map((i) => [i.group, i.type, i.unit]);
  assert.deepEqual(rows, [['flour', 'AP', 'g'], ['water', 'Room temp', 'g'], ['yeast', 'Instant', 'g'], ['salt', '', 'g']]);
  assert.equal(U.newIngredient('sugar').type, 'Sugar');
  assert.equal(U.newIngredient('sugar').unit, 'g');
  assert.deepEqual([U.newIngredient('other', 'Egg').amount, U.newIngredient('other', 'Egg').unit], ['1', '']);
  assert.deepEqual(U.GROUPS, ['flour', 'water', 'dairy', 'yeast', 'salt', 'sugar', 'egg', 'other']);
  assert.equal(U.newIngredient('dairy').type, 'Milk');
  assert.equal(U.newIngredient('dairy').unit, 'g');
  assert.deepEqual(U.DEFAULT_TYPES.water, ['Room temp', 'Lukewarm', 'Warm', 'Hot']);
  assert.equal(U.UNITS[0], 'g');
});

test('water can be lukewarm, warm or hot', () => {
  assert.equal(U.ingredientName({ group: 'water', type: '' }), 'Water');
  assert.equal(U.ingredientName({ group: 'water', type: 'Lukewarm' }), 'Lukewarm water');
  assert.equal(U.ingredientName({ group: 'water', type: 'Hot water' }), 'Hot water');
  const ing = (type) => ({ ingredients: [{ group: 'water', type, amount: '300', unit: 'g' }] });
  assert.notEqual(U.recipeKey(ing('Warm')), U.recipeKey(ing('Hot')), 'a different temperature is a different tweak');
});

test('salt has its own row, and salt saved as an "other" ingredient moves into it', () => {
  assert.equal(U.ingredientName({ group: 'salt' }), 'Salt');
  assert.deepEqual(U.cleanIngredient({ group: 'other', type: ' salt ', amount: '1/2', unit: 'tbsp' }),
    { group: 'salt', type: '', amount: '1/2', unit: 'tbsp', note: '' });
  assert.deepEqual(U.cleanIngredient({ group: 'other', type: 'Sea salt flakes', amount: '1', unit: 'tsp' }).group, 'other');
  const old = { ingredients: [{ group: 'other', type: 'Salt', amount: '8', unit: 'g' }] };
  const now = { ingredients: [{ group: 'salt', type: '', amount: '8', unit: 'g' }] };
  assert.equal(U.recipeKey(old), U.recipeKey(now), 'old entries still match the same tweak');
});

test('a stored recipe is trimmed, ordered and free of blank rows', () => {
  const r = U.cleanRecipe({
    name: '  Milk bread ',
    ingredients: [
      { group: 'other', type: 'Salt', amount: '1', unit: 'tsp', _k: 'k9', unsure: true },
      { group: 'dairy', type: 'Milk', amount: '', unit: 'cup' },
      { group: 'flour', type: 'Bread', amount: ' 3 ', unit: 'cup' },
      { group: 'other', type: 'Melted butter', amount: '', unit: '' },
      { group: 'other', type: 'Sugar', amount: '', unit: 'g', _auto: true },
      { group: 'nonsense', type: 'Seeds', amount: '2', unit: 'handfuls' }
    ],
    bake: { programs: ['1'], size: '1.5', minutes: '205', added: '' },
    link: 'example.com/recipe', parent: '  french bread '
  });
  assert.equal(r.name, 'Milk bread');
  assert.deepEqual(r.ingredients, [
    { group: 'flour', type: 'Bread', amount: '3', unit: 'cup', note: '' },
    { group: 'salt', type: '', amount: '1', unit: 'tsp', note: '' },
    { group: 'other', type: 'Melted butter', amount: '', unit: '', note: '' },
    { group: 'other', type: 'Seeds', amount: '2', unit: '', note: '' }
  ], 'a row that was only offered (Sugar) and never given an amount is dropped; one she named is kept');
  assert.deepEqual(r.bake, { programs: [1], size: '1.5', crust: '', minutes: 205, added: null, reason: '', proof: ['machine'], proofMinutes: null, proofOvernight: false, extraProofs: [], ovenTemp: null, ovenMinutes: null });
  assert.equal(r.link, 'https://example.com/recipe');
  assert.equal(r.parent, 'french bread');
});

test('a label is part of a recipe but does not make a new tweak', () => {
  const base = { ingredients: [{ group: 'flour', type: 'AP', amount: '400', unit: 'g' }] };
  assert.equal(U.recipeKey(Object.assign({ parent: 'french bread' }, base)), U.recipeKey(base));
  assert.equal(U.isEmptyRecipe({ parent: 'french bread' }), false, 'attaching alone is worth keeping');
  const v1 = Object.assign({ id: 'v1', name: 'herb loaf' }, U.cleanRecipe(base));
  assert.deepEqual(U.planRecipeSave({ draft: Object.assign({ parent: 'french bread' }, base), line: [v1], base: v1, others: 0 }),
    { action: 'update', id: 'v1' }, 'filing it under a label from a form filled from that recipe saves it');
});

test('links are only ever https', () => {
  assert.equal(U.safeLink('https://a.example/x'), 'https://a.example/x');
  assert.equal(U.safeLink('http://a.example/x'), 'https://a.example/x');
  assert.equal(U.safeLink('a.example/x'), 'https://a.example/x');
  assert.equal(U.safeLink('javascript:alert(1)'), '');
  assert.equal(U.safeLink('my notebook'), '');
  assert.equal(U.safeLink(''), '');
});

test('entries saved before programs could be combined still read correctly', () => {
  // one program, with time added by hand: that was the Bake program
  assert.deepEqual(U.cleanBake({ program: 2, size: '1.5', minutes: 255, added: 10, reason: 'too light' }),
    { programs: [2, 12], size: '1.5', crust: '', minutes: 255, added: 10, reason: 'too light', proof: ['machine'], proofMinutes: null, proofOvernight: false, extraProofs: [], ovenTemp: null, ovenMinutes: null });
  // a reason left behind with no added time is dropped
  assert.deepEqual(U.cleanBake({ program: 8, minutes: 90, added: null, reason: 'too light' }),
    { programs: [8], size: '', crust: '', minutes: 90, added: null, reason: '', proof: ['machine'], proofMinutes: null, proofOvernight: false, extraProofs: [], ovenTemp: null, ovenMinutes: null });
  assert.deepEqual(U.cleanBake({ program: null }).programs, []);
  assert.deepEqual(U.cleanBake({ programs: [1, 1, 99, '12'] }).programs, [1, 12], 'duplicates and unknown programs go');
  // the same bake reads the same whichever way it was stored
  const ing = [{ group: 'flour', type: 'AP', amount: '3', unit: 'cup' }];
  assert.equal(U.recipeKey({ ingredients: ing, bake: { program: 2, added: 10 } }),
    U.recipeKey({ ingredients: ing, bake: { programs: [2, 12], added: 10 } }));
});

test('a recipe with nothing entered is recognised as empty', () => {
  assert.equal(U.isEmptyRecipe(U.emptyRecipe()), true, 'the blank form, with its starting rows untouched');
  assert.equal(U.isEmptyRecipe({ name: 'Only a name' }), true);
  const withFlour = U.emptyRecipe(); withFlour.ingredients[0].amount = '3';
  assert.equal(U.isEmptyRecipe(withFlour), false);
  assert.equal(U.isEmptyRecipe({ bake: { programs: [1] } }), false);
  assert.equal(U.isEmptyRecipe({ source: 'Mom' }), false);
});

test('names match apart from capitals and spacing', () => {
  assert.equal(U.nameKey('French Bread'), U.nameKey('  french   bread '));
  assert.notEqual(U.nameKey('french bread'), U.nameKey('french breads'));
  assert.equal(U.nameKey(''), '');
});

test('where a bread\'s recipe is saved', () => {
  const make = (id, water, extra) => Object.assign(U.cleanRecipe(Object.assign({
    name: 'french bread',
    ingredients: [{ group: 'flour', type: 'AP', amount: '3', unit: 'cup' }, { group: 'water', amount: water, unit: 'cup' }],
    bake: { programs: [2], size: '1.5', minutes: 255 }, source: 'Booklet'
  }, extra)), { id });
  const v1 = make('v1', '1 1/4'), v2 = make('v2', '1 1/2');
  const copy = (r, patch) => Object.assign(JSON.parse(JSON.stringify(r)), patch);
  const plan = (o) => U.planRecipeSave(Object.assign({ line: [], current: null, base: null, others: 0 }, o));

  assert.deepEqual(plan({ draft: copy(v1) }), { action: 'create', basedOn: null }, 'started from nothing: a new recipe');
  assert.deepEqual(plan({ draft: U.emptyRecipe() }), { action: 'none' }, 'nothing entered: no card');

  // started from a recipe (Bake again, Bake this, Use recipe): its tweaks are the ones to match
  assert.deepEqual(plan({ draft: copy(v1), line: [v1, v2], base: v2 }), { action: 'keep', id: 'v1' }, 'same ingredients: that tweak');
  assert.deepEqual(plan({ draft: make('x', '2'), line: [v1, v2], base: v2 }), { action: 'create', basedOn: 'v2' }, 'different ingredients: the next tweak');
  assert.deepEqual(plan({ draft: U.emptyRecipe(), line: [v1, v2], base: v1 }), { action: 'keep', id: 'v1' }, 'nothing entered: the tweak it started from');

  // typing the same ingredients must not wipe a tweak's method or source
  assert.deepEqual(plan({ draft: copy(v1, { source: '', method: '' }), line: [v1, v2], base: v2 }), { action: 'keep', id: 'v1' });
  // editing them in a form filled from that tweak does change them
  assert.deepEqual(plan({ draft: copy(v1, { source: 'Booklet, p. 14' }), line: [v1], base: v1 }), { action: 'update', id: 'v1' });

  // editing a bread
  assert.deepEqual(plan({ draft: make('x', '2'), line: [v1], current: v1, base: v1, others: 0 }),
    { action: 'update', id: 'v1' }, 'the only bread on its tweak: edit it in place');
  assert.deepEqual(plan({ draft: make('x', '2'), line: [v1], current: v1, base: v1, others: 2 }),
    { action: 'create', basedOn: 'v1' }, 'others share it: the next tweak');

  // a different reason for the added time is not a different bake
  const a = make('a', '1', { bake: { programs: [1, 12], size: '1.5', minutes: 205, added: 5, reason: 'crust browning' } });
  const b = copy(a, {}); b.bake.reason = 'pale top';
  assert.equal(U.recipeKey(a), U.recipeKey(b));
});

test('lines that differ between two variations are found', () => {
  const base = { ingredients: [{ group: 'flour', type: 'AP', amount: '3', unit: 'cup' }, { group: 'water', amount: '1.25', unit: 'cup' }] };
  const other = { ingredients: [{ group: 'flour', type: 'AP', amount: '3', unit: 'cup' }, { group: 'water', amount: '1.75', unit: 'cup' },
    { group: 'other', type: 'Honey', amount: '1', unit: 'tbsp' }] };
  assert.deepEqual(U.changedLines(base, other), [false, true, true]);
  assert.deepEqual(U.changedLines(base, base), [false, false]);
});

test('ratings average only what was rated', () => {
  assert.equal(U.rating({ ratings: { crust: 4, crumb: 5, taste: 5 } }).toFixed(1), '4.7');
  assert.equal(U.rating({ ratings: { crust: 4, crumb: 0, taste: 0 } }), 4);
  assert.equal(U.rating({ ratings: { crust: 0, crumb: 0, taste: 0 } }), null);
  assert.equal(U.rating({}), null);
});

test('the machine data is complete and consistent', () => {
  const m = globalThis.LGT.machine;
  assert.deepEqual(m.programs.map((p) => p.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const p of m.programs) {
    assert.ok(p.name, 'program ' + p.n + ' has a name');
    assert.ok(p.minutes || p.total, 'program ' + p.n + ' has a time');
    for (const size of Object.keys(p.minutes || {})) assert.ok(m.sizes.some((s) => s.id === size));
  }
  assert.equal(m.programs.filter((p) => p.manual).length, 1, 'one program has its time set by hand');
  assert.equal(U.manualProgram().name, 'Bake');
  // spot checks against the manual's Programs & Timing tables
  assert.equal(U.programMinutes(1, '1.5'), 3 * 60 + 25);
  assert.equal(U.programMinutes(2, '2'), 4 * 60 + 20);
  assert.equal(U.programMinutes(3, '1'), 3 * 60 + 57);
  assert.equal(U.programMinutes(4, '1.5'), 2 * 60 + 3);
  assert.equal(U.programMinutes(4, '2'), null, 'Ultra-Fast has no 2 lb loaf');
  assert.equal(U.programMinutes(6, '1.5'), 2 * 60 + 15);
  assert.equal(U.programMinutes(8), 25, 'Dough is its kneading: its rise is logged as proofing');
  const dough = m.programs.filter((p) => p.n === 8)[0];
  assert.equal(dough.kneading + m.proofMinutes, dough.total, '25 + 65 is the 90 minute cycle');
});

test('what the form offers follows the programs chosen', () => {
  assert.equal(U.sizesFor([]).length, 3, 'any size until a program is chosen');
  assert.deepEqual(U.sizesFor([6]).map((s) => s.id), ['1.5']);
  assert.deepEqual(U.sizesFor([8]), []);
  assert.deepEqual(U.sizesFor([8, 12]), []);
  assert.deepEqual(U.sizesFor([1, 12]).map((s) => s.id), ['1', '1.5', '2'], 'Bake does not narrow the sizes');
  assert.deepEqual(U.sizesFor([1, 4]).map((s) => s.id), ['1', '1.5'], 'only sizes every sized program has');
  assert.equal(U.hasCrust([]), true);
  assert.equal(U.hasCrust([2]), false);
  assert.equal(U.hasCrust([2, 1]), true);
  assert.equal(U.hasManual([1]), false);
  assert.equal(U.hasManual([1, 12]), true);
  assert.equal(U.hasDough([8, 12]), true);
  assert.deepEqual(U.programLabels([8, 12]), ['8 · Dough', '12 · Bake']);
  assert.deepEqual(U.toggleProgram([1], 12), [1, 12]);
  assert.deepEqual(U.toggleProgram([1, 12], 1), [12]);
});

test('time adds up across programs; Bake is timed by hand', () => {
  assert.equal(U.totalMinutes([1], '1.5'), 205);
  assert.equal(U.totalMinutes([1, 12], '1.5'), 205, 'Bake adds nothing by itself');
  assert.equal(U.totalMinutes([8, 12], ''), 25);
  assert.equal(U.totalMinutes([7, 8], ''), 305 + 25);
  assert.equal(U.totalMinutes([12], ''), null);
  assert.equal(U.totalMinutes([1], ''), null, 'no time until a loaf size is chosen');
  assert.equal(U.totalMinutes([], ''), null);
});

test('baking details stay consistent as programs are chosen', () => {
  const start = U.cleanBake({});
  const white = U.withBake(start, { programs: [1] });
  assert.equal(white.minutes, null);
  const sized = U.withBake(white, { size: '1.5' });
  assert.equal(sized.minutes, 205);
  assert.equal(U.withBake(sized, { size: '2' }).minutes, 210);

  const custom = U.withBake(sized, { minutes: 190 });
  assert.equal(U.withBake(custom, { size: '2' }).minutes, 190, 'a time she typed is not overwritten');

  const withBake = U.withBake(sized, { programs: [1, 12] });
  assert.equal(withBake.minutes, 205);
  const added = U.withBake(U.withBake(withBake, { added: 10 }), { reason: 'crust was light' });
  assert.deepEqual([added.added, added.reason], [10, 'crust was light']);
  const without = U.withBake(added, { programs: [1] });
  assert.deepEqual([without.added, without.reason], [null, ''], 'dropping Bake drops the time added with it');

  const gf = U.withBake(U.withBake(sized, { crust: 'dark' }), { programs: [6] });
  assert.deepEqual([gf.size, gf.crust, gf.minutes], ['1.5', 'dark', 135], 'the only size is picked for her');
  const dough = U.withBake(gf, { programs: [8] });
  assert.deepEqual([dough.size, dough.crust, dough.minutes], ['', '', 25]);
  assert.equal(U.withBake(U.withBake(sized, { crust: 'dark' }), { programs: [2] }).crust, '', 'French has no crust colour');
  const none = U.withBake(sized, { programs: [] });
  assert.deepEqual([none.size, none.minutes], ['1.5', null]);
});

test('an entry is dough until a bake is recorded', () => {
  assert.equal(U.isBaked(null), false, 'no baking details at all');
  assert.equal(U.isBaked({}), false);
  assert.equal(U.isBaked({ programs: [8] }), false, 'the Dough program alone');
  assert.equal(U.isBaked({ programs: [7, 8] }), false);
  assert.equal(U.isBaked({ program: 8, minutes: 90 }), false, 'as saved before programs could be combined');
  assert.equal(U.isBaked({ programs: [8, 12] }), true, 'Dough then Bake');
  assert.equal(U.isBaked({ programs: [1] }), true);
  assert.equal(U.isBaked({ programs: [8], ovenTemp: 375 }), true, 'Dough, then the oven');
  assert.equal(U.isBaked({ programs: [], ovenMinutes: 30 }), true);
});

test('proofing: where and how long', () => {
  assert.deepEqual(U.cleanBake({}).proof, ['machine'], 'the bread machine unless she says otherwise');
  assert.deepEqual(U.cleanBake({ proof: [] }).proof, [], 'unless she clears it');
  assert.equal(U.cleanBake({ proofMinutes: '720' }).proofMinutes, 720);
  assert.deepEqual(U.proofLabels(['machine', 'airfryer']), ['Bread machine', 'Air fryer']);
  const ing = [{ group: 'flour', type: 'AP', amount: '400', unit: 'g' }];
  assert.notEqual(U.recipeKey({ ingredients: ing, bake: { proof: ['fridge'] } }), U.recipeKey({ ingredients: ing, bake: {} }),
    'proofing somewhere else is another tweak');
  assert.equal(U.recipeKey({ ingredients: ing, bake: { proof: ['machine'] } }), U.recipeKey({ ingredients: ing, bake: {} }),
    'older entries match a machine proof');
  assert.equal(U.isEmptyRecipe(U.emptyRecipe()), true, 'the default place alone is not a recipe');
  assert.equal(U.isEmptyRecipe({ bake: { proofMinutes: 60 } }), false);
});

test('photos: a list, with the first version\'s single photo still read', () => {
  assert.deepEqual(U.photosOf({ photo: { full: 'a', thumb: 'b' } }), [{ full: 'a', thumb: 'b' }]);
  assert.deepEqual(U.photosOf({ photo: null }), []);
  assert.deepEqual(U.photosOf({ photos: [{ full: 'a' }, null, { full: 'c' }], photo: { full: 'a' } }), [{ full: 'a' }, { full: 'c' }]);
  assert.deepEqual(U.photosOf(null), []);
});

test('ratings can be half stars', () => {
  assert.equal(U.rating({ ratings: { crust: 3.5, crumb: 4.5, taste: 4 } }).toFixed(1), '4.0');
  assert.equal(U.rating({ ratings: { crust: 0.5 } }), 0.5);
});

test('stats arithmetic: flour in grams, time spent, and how they read', () => {
  assert.equal(U.flourGrams({ group: 'flour', amount: '500', unit: 'g' }), 500);
  assert.equal(U.flourGrams({ group: 'flour', amount: '3 1/4', unit: 'cup' }), 390, 'about 120 g a cup');
  assert.equal(U.flourGrams({ group: 'flour', amount: '2', unit: 'tbsp' }), 15);
  assert.equal(U.flourGrams({ group: 'flour', amount: '1 lb', unit: '' }), null, 'no unit: not counted');
  assert.equal(U.flourGrams({ group: 'water', amount: '300', unit: 'g' }), null, 'only flour');
  assert.equal(U.minutesSpent({ programs: [2, 12], minutes: 255, added: 10 }), 265);
  assert.equal(U.minutesSpent({ programs: [8], minutes: 90, proofMinutes: 45, ovenMinutes: 20 }), 155);
  assert.equal(U.minutesSpent({ programs: [8], minutes: 90, proofMinutes: 45, ovenMinutes: 20 }, true), 20, 'a split copy: only its own baking');
  assert.equal(U.minutesSpent(null), 0);
  assert.equal(U.fmtWeight(850), '1.9 lb');
  assert.equal(U.fmtWeight(1360), '3 lb');
  assert.equal(U.fmtWeight(57000), '126 lb');
  assert.equal(U.fmtWeight(0), '0 lb');
  assert.equal(U.fmtSpan(0), '0 min');
  assert.equal(U.fmtSpan(205), '3 h 25 min');
  assert.equal(U.fmtSpan(3000), '2 d 2 h');
  assert.equal(U.fmtSpan(1439), '23 h 59 min');
});

test('anything from Reddit is saved as just "Reddit"', () => {
  for (const s of ['Reddit, r/BreadMachines, comment by Ok_Instruction7805 (OP)', 'reddit', 'r/BreadMachines', 'r/BreadMachines, u/someone', 'u/someone on reddit.com'])
    assert.equal(U.cleanSource(s), 'Reddit', s);
  assert.equal(U.cleanSource('Daily Breads, page 45'), 'Daily Breads, page 45');
  assert.equal(U.cleanSource('  Mom  '), 'Mom');
  assert.equal(U.cleanSource('Bread & Butter, p. 3'), 'Bread & Butter, p. 3', 'not every r/ or u/ inside a word');
  assert.equal(U.cleanRecipe({ source: 'r/Breadit' }).source, 'Reddit');
});

test('tweaks are numbered in roman numerals, from II on in a name', () => {
  assert.deepEqual([1, 2, 3, 4, 9, 14, 40].map(U.roman), ['I', 'II', 'III', 'IV', 'IX', 'XIV', 'XL']);
  assert.equal(U.tweakName('Country White Bread', 1), 'Country White Bread');
  assert.equal(U.tweakName(' Country White Bread ', 3), 'Country White Bread III');
});

test('sweeteners have their own row; some names are read the way she calls them', () => {
  const up = (group, type) => { const i = U.upgradeIngredient({ group, type }); return [i.group, i.type]; };
  assert.deepEqual(up('other', 'Honey'), ['sugar', 'Honey']);
  assert.deepEqual(up('other', 'brown sugar'), ['sugar', 'Brown sugar']);
  assert.deepEqual(up('other', 'Granulated sugar'), ['sugar', 'Granulated sugar']);
  assert.deepEqual(up('other', 'Molasses'), ['sugar', 'Molasses']);
  assert.deepEqual(up('yeast', 'Bread machine yeast'), ['yeast', 'Instant']);
  assert.deepEqual(up('yeast', 'Bread machine'), ['yeast', 'Instant']);
  assert.deepEqual(up('other', 'Canola oil'), ['other', 'Oil']);
  assert.deepEqual(up('other', 'Olive oil'), ['other', 'Olive oil']);
  // a recipe saved the old way is the same tweak as the same recipe saved now
  const old = { ingredients: [{ group: 'other', type: 'Honey', amount: '2', unit: 'tbsp' }, { group: 'yeast', type: 'Bread machine yeast', amount: '3', unit: 'tsp' }] };
  const now = { ingredients: [{ group: 'yeast', type: 'Instant', amount: '3', unit: 'tsp' }, { group: 'sugar', type: 'Honey', amount: '2', unit: 'tbsp' }] };
  assert.equal(U.recipeKey(old), U.recipeKey(now));
  // a row named as a count starts at 1 with no unit, unless something was entered
  assert.deepEqual(U.countedRow({ group: 'other', type: 'Eggs', amount: '', unit: 'g' }), { group: 'other', type: 'Eggs', amount: '1', unit: '' });
  assert.equal(U.countedRow({ group: 'other', type: 'Egg', amount: '2', unit: 'g' }).amount, '2');
});

test('dough timing follows the machine; each place proofed in is a proof of its own', () => {
  // Dough's 90 minutes are 25 of kneading and a 65 minute rise, which is the proof in the machine
  let b = U.withBake(U.cleanBake({}), { programs: [8] });
  assert.equal(b.minutes, 25);
  assert.equal(b.proofMinutes, 65);
  assert.equal(U.minutesSpent(b), 90);
  assert.deepEqual(U.proofSteps(b), [{ place: 'machine', minutes: 65, overnight: false }]);
  // other programs keep their own time; choosing one does not add a proof time
  const white = U.withBake(U.cleanBake({}), { programs: [1], size: '1.5' });
  assert.equal(white.minutes, 205);
  assert.equal(white.proofMinutes, null);

  // tapping another place adds a proof after it, at that place's usual time
  let steps = U.toggleProof(U.proofSteps(b), 'airfryer');
  assert.deepEqual(steps, [{ place: 'machine', minutes: 65, overnight: false }, { place: 'airfryer', minutes: 60, overnight: false }]);
  steps = U.toggleProof(steps, 'fridge');
  assert.deepEqual(steps[2], { place: 'fridge', minutes: null, overnight: true }, 'the fridge is overnight');
  b = U.withBake(b, { steps });
  assert.deepEqual([b.proof, b.proofMinutes, b.proofOvernight], [['machine'], 65, false]);
  assert.deepEqual(b.extraProofs, [{ proof: ['airfryer'], minutes: 60 }, { proof: ['fridge'], minutes: null, overnight: true }]);
  assert.deepEqual(U.proofSteps(U.cleanBake(b)), steps, 'stored and read back the same');
  assert.equal(U.minutesSpent(b), 25 + 65 + 60 + U.OVERNIGHT_MINUTES, 'a night counts as a set number of hours');
  assert.equal(U.OVERNIGHT_MINUTES, 480);
  // tapped again, a place is taken away with its time; the machine tapped back on starts at its own
  steps = U.toggleProof(U.toggleProof(steps, 'machine'), 'airfryer');
  assert.deepEqual(steps, [{ place: 'fridge', minutes: null, overnight: true }]);
  b = U.withBake(b, { steps });
  assert.deepEqual([b.proof, b.proofMinutes, b.proofOvernight, b.extraProofs], [['fridge'], null, true, []]);
  assert.equal(U.isEmptyRecipe({ bake: { proof: ['fridge'], proofOvernight: true } }), false);
  assert.deepEqual(U.toggleProof(steps, 'machine')[1], { place: 'machine', minutes: 65, overnight: false });
  // a time she set is kept when a dough program is chosen afterwards
  b = U.withBake(U.cleanBake({}), { steps: [{ place: 'machine', minutes: 40, overnight: false }] });
  assert.equal(U.withBake(b, { programs: [8] }).proofMinutes, 40);
  b = U.withBake(b, { minutes: 30 });
  assert.equal(U.withBake(b, { steps: U.toggleProof(U.proofSteps(b), 'fridge') }).minutes, 30);

  // how a proof's time reads, and what the scroll offers
  assert.equal(U.fmtProof({ minutes: 65 }), '1 h 5 min');
  assert.equal(U.fmtProof({ minutes: null, overnight: true }), 'Overnight');
  assert.equal(U.fmtProof({ minutes: null }), '');
  const times = U.proofTimes({ minutes: 65 });
  assert.deepEqual([times[0], times[1], times[times.length - 1]], [{ value: '', label: '–' }, { value: '5', label: '5 min' }, { value: 'overnight', label: 'Overnight' }]);
  assert.ok(times.some((t) => t.value === '65') && times.some((t) => t.value === '60') && times.some((t) => t.value === '720'));
  assert.equal(U.proofTimes({ minutes: 47 }).filter((t) => t.value === '47').length, 1, 'a time off the steps is still offered');
  assert.equal(U.proofTimes({ minutes: 47 }).length, times.length + 1);
  assert.deepEqual(times.map((t) => t.value), Array.from(new Set(times.map((t) => t.value))), 'each once');
  assert.equal(U.proofTimeValue({ minutes: 65 }), '65');
  assert.equal(U.proofTimeValue({ minutes: null, overnight: true }), 'overnight');
  assert.deepEqual(U.withProofTime({ place: 'fridge', minutes: null, overnight: true }, '30'), { place: 'fridge', minutes: 30, overnight: false });
  assert.deepEqual(U.withProofTime({ place: 'machine', minutes: 65, overnight: false }, 'overnight'), { place: 'machine', minutes: null, overnight: true });
  assert.deepEqual(U.withProofTime({ place: 'machine', minutes: 65, overnight: false }, ''), { place: 'machine', minutes: null, overnight: false });

  // entries saved before: one proof could list several places, and further proofs had their own
  assert.deepEqual(U.proofSteps({ proof: ['machine', 'fridge'], proofMinutes: 60 }),
    [{ place: 'machine', minutes: 60, overnight: false }, { place: 'fridge', minutes: null, overnight: false }], 'a proof per place; the first keeps the time');
  assert.deepEqual(U.proofSteps({ proof: ['airfryer'], proofMinutes: 60, extraProofs: [{ proof: ['airfryer'], minutes: 60 }, { proof: ['machine'], minutes: 15 }, { proof: [], minutes: null }] }),
    [{ place: 'airfryer', minutes: 60, overnight: false }, { place: 'airfryer', minutes: 60, overnight: false }, { place: 'machine', minutes: 15, overnight: false }],
    'the same place twice is kept; an empty one is dropped');
  assert.deepEqual(U.proofSteps({ proof: [] }), []);
  assert.deepEqual(U.proofSteps({ proof: [], proofMinutes: 45 }), [{ place: '', minutes: 45, overnight: false }], 'a time with no place is kept');
  assert.deepEqual(U.proofSteps({}), [{ place: 'machine', minutes: null, overnight: false }], 'before proofing was logged: the machine');
  const two = U.cleanBake({ programs: [8], minutes: 25, proof: ['fridge'], proofMinutes: 600, extraProofs: [{ proof: ['airfryer'], minutes: 45 }] });
  assert.equal(U.minutesSpent(two), 25 + 600 + 45);
  assert.notEqual(U.recipeKey({ bake: two }), U.recipeKey({ bake: U.cleanBake({ programs: [8], minutes: 25, proof: ['fridge'], proofMinutes: 600 }) }), 'another proof is another tweak');
  assert.equal(U.recipeKey({ bake: { proof: ['machine', 'fridge'], proofMinutes: 60 } }),
    U.recipeKey({ bake: { proof: ['machine'], proofMinutes: 60, extraProofs: [{ proof: ['fridge'], minutes: null }] } }), 'the old shape and the new are the same bake');
  assert.deepEqual([2, 3, 4, 11, 21].map(U.ordinal), ['2nd', '3rd', '4th', '11th', '21st']);
});

test('eggs have a row of their own, with egg wash as a kind', () => {
  assert.deepEqual(U.upgradeIngredient({ group: 'other', type: 'Egg', amount: '1', unit: '' }), { group: 'egg', type: 'Egg', amount: '1', unit: '' });
  assert.equal(U.upgradeIngredient({ group: 'other', type: 'eggs' }).type, 'Egg');
  assert.deepEqual(U.upgradeIngredient({ group: 'other', type: 'egg wash' }), { group: 'egg', type: 'Egg wash' });
  assert.equal(U.upgradeIngredient({ group: 'other', type: 'Egg yolk' }).group, 'other', 'only an egg, or egg wash');
  assert.deepEqual(U.DEFAULT_TYPES.egg, ['Egg', 'Egg wash']);
  assert.equal(U.GROUP_LABEL.egg, 'Egg');
  assert.ok(U.GROUPS.indexOf('egg') > U.GROUPS.indexOf('sugar') && U.GROUPS.indexOf('egg') < U.GROUPS.indexOf('other'));
  assert.deepEqual(U.newIngredient('egg'), { group: 'egg', type: 'Egg', amount: '1', unit: '', note: '', _auto: true }, 'counted: one, with no unit');
  assert.deepEqual([U.newIngredient('egg', 'Egg wash').amount, U.newIngredient('egg', 'Egg wash').unit], ['1', '']);
  assert.equal(U.ingredientName({ group: 'egg', type: 'Egg wash' }), 'Egg wash');
  assert.equal(U.ingredientName({ group: 'egg', type: '' }), 'Egg');
  assert.equal(U.ingredientEmoji('egg'), '\u{1F95A}');
});

test('names are read the way she calls them: milk powder, cinnamon, water', () => {
  const read = (group, type) => { const i = U.upgradeIngredient({ group, type }); return i.group + ':' + i.type; };
  assert.equal(read('dairy', 'Powdered skim milk'), 'dairy:Milk powder');
  assert.equal(read('other', 'Nonfat dry milk'), 'dairy:Milk powder');
  assert.equal(read('other', 'Milk powder'), 'dairy:Milk powder');
  assert.equal(read('other', 'Dry buttermilk'), 'other:Dry buttermilk', 'not the same thing');
  assert.equal(read('dairy', 'Milk'), 'dairy:Milk');
  assert.equal(read('other', 'Ground cinnamon'), 'other:Cinnamon');
  assert.equal(read('other', 'Cinnamon'), 'other:Cinnamon');
  assert.equal(read('other', 'Hot water'), 'water:Hot');
  assert.equal(read('other', 'warm water'), 'water:Warm');
  assert.equal(read('other', 'Water'), 'water:');
  assert.equal(read('other', 'Rose water'), 'other:Rose water', 'an ingredient of its own');
  assert.equal(U.ingredientName(U.upgradeIngredient({ group: 'other', type: 'Hot water' })), 'Hot water');
  assert.deepEqual(U.UNOFFERED, ['Gluten'], 'never offered as a chip, though a recipe may list it');
  assert.equal(read('other', 'Gluten'), 'other:Gluten');
  // a list summed up in a line reads them the same way
  assert.deepEqual(U.ingredientSummary({ ingredients: [{ group: 'dairy', type: 'Powdered skim milk', amount: '15', unit: 'g' }, { group: 'other', type: 'Egg', amount: '1', unit: '' }] }),
    [{ name: 'Milk powder', amount: '15 g' }, { name: 'Egg', amount: '1' }]);
});

test('yeast starts as instant; a second dairy row after milk is butter', () => {
  assert.equal(U.DEFAULT_TYPE.yeast, 'Instant');
  assert.equal(U.newIngredient('yeast').type, 'Instant');
  assert.deepEqual(U.DEFAULT_TYPES.yeast.slice().sort(), ['Active dry', 'Instant']);
  assert.equal(U.nextType([], 'dairy'), 'Milk');
  assert.equal(U.nextType([{ group: 'dairy', type: 'Milk' }], 'dairy'), 'Butter');
  assert.equal(U.nextType([{ group: 'dairy', type: 'milk' }, { group: 'dairy', type: 'Butter' }], 'dairy'), 'Milk');
  assert.equal(U.nextType([{ group: 'dairy', type: 'Butter' }], 'dairy'), 'Milk');
  assert.equal(U.nextType([{ group: 'dairy', type: 'Milk', part: 'tangzhong' }], 'dairy'), 'Milk', 'the tangzhong\'s milk does not count');
  assert.equal(U.nextType([{ group: 'dairy', type: 'Milk' }], 'flour'), 'AP');
});

test('a tangzhong is a part of the dough with rows of its own', () => {
  const rows = U.partRows('tangzhong');
  assert.deepEqual(rows.map((r) => [r.group, r.type, r.amount, r.unit, r.part]), [['flour', 'Bread', '20', 'g', 'tangzhong'], ['dairy', 'Milk', '100', 'g', 'tangzhong']]);
  assert.ok(rows.every((r) => r._hint && r._auto), 'offered, and gray until changed');
  assert.deepEqual(U.partRows('nonsense'), []);
  assert.equal(U.partLabel('tangzhong'), 'Tangzhong');
  assert.equal(U.cleanPart('other'), '');
  const main = [{ group: 'flour', type: 'Bread', amount: '300', unit: 'g' }, { group: 'dairy', type: 'Milk', amount: '110', unit: 'g' }];
  const r = U.cleanRecipe({ name: 'Milk bread', ingredients: main.concat(rows) });
  assert.deepEqual(r.ingredients, [
    { group: 'flour', type: 'Bread', amount: '20', unit: 'g', note: '', part: 'tangzhong' },
    { group: 'dairy', type: 'Milk', amount: '100', unit: 'g', note: '', part: 'tangzhong' },
    { group: 'flour', type: 'Bread', amount: '300', unit: 'g', note: '' },
    { group: 'dairy', type: 'Milk', amount: '110', unit: 'g', note: '' }
  ], 'saved first, each row marked; the rest carry no mark');
  assert.notEqual(U.recipeKey({ ingredients: main.concat(rows) }), U.recipeKey({ ingredients: main }), 'with a tangzhong is another tweak');
  assert.deepEqual(U.changedLines({ ingredients: main }, { ingredients: r.ingredients }), [true, true, false, false]);
  assert.deepEqual(U.ingredientSummary(r).map((x) => x.name + (x.amount ? ' ' + x.amount : '')), ['Tangzhong', 'Bread flour 300 g', 'Milk 110 g'], 'one entry in a summary');
  assert.equal(U.flourGrams(r.ingredients[0]), 20, 'its flour is flour used');
  // one left without an amount is not saved, like any row that was only offered
  const blank = rows.map((x) => Object.assign({}, x, { amount: '' }));
  assert.deepEqual(U.cleanRecipe({ name: 'x', ingredients: blank }).ingredients, []);
});

test('a label\'s default ingredients: kept as rows, offered gray, and only while nothing was entered', () => {
  const kept = U.cleanDefaults([
    { group: 'yeast', type: 'Instant', amount: '3', unit: 'g', _k: 'k1' }, { group: 'other', type: '', amount: '5', unit: 'g' },
    { group: 'flour', type: 'AP', amount: '', unit: 'g', _auto: true }, { group: 'other', type: 'Egg', amount: '1', unit: '' }
  ]);
  assert.deepEqual(kept, [
    { group: 'flour', type: 'AP', amount: '', unit: 'g', note: '' },
    { group: 'yeast', type: 'Instant', amount: '3', unit: 'g', note: '' },
    { group: 'egg', type: 'Egg', amount: '1', unit: '', note: '' }
  ], 'a row with no amount is still a default; one that names nothing is not');
  assert.ok(U.defaultRows(kept).every((r) => r._hint && r._auto));
  assert.equal(U.untouched(U.emptyRecipe().ingredients), true, 'the blank form');
  assert.equal(U.untouched(U.defaultRows(kept)), true, 'another label\'s defaults, not changed');
  assert.equal(U.untouched([{ group: 'flour', type: 'AP', amount: '300', unit: 'g' }]), false);
  assert.equal(U.untouched(U.defaultRows(kept).concat([{ group: 'salt', type: '', amount: '8', unit: 'g' }])), false);
});

test('a bread made everywhere is Global, drawn as a loaf', () => {
  assert.equal(U.cleanFlag('global'), 'GLOBAL');
  assert.equal(U.flagEmoji('GLOBAL'), '\u{1F35E}');
  assert.equal(U.flagName('GLOBAL'), 'Global');
  assert.equal(U.cleanFlag('XX'), '');
});

test('room temperature water is just "Water"', () => {
  assert.equal(U.ingredientName({ group: 'water', type: 'Room temp' }), 'Water');
  assert.equal(U.ingredientName({ group: 'water', type: 'Warm' }), 'Warm water');
  assert.equal(U.ingredientName({ group: 'water', type: '' }), 'Water');
});

test('a new ingredient row has an emoji: its group\'s, or the one its name calls for', () => {
  assert.equal(U.ingredientEmoji('flour'), '\u{1F33E}');
  assert.equal(U.ingredientEmoji('salt'), '\u{1F9C2}');
  for (const g of U.GROUPS.filter((g) => g !== 'other')) assert.ok(U.ingredientEmoji(g), g + ' has one');
  assert.equal(U.ingredientEmoji('other', 'Butter'), '\u{1F9C8}');
  assert.equal(U.ingredientEmoji('other', 'Eggs'), '\u{1F95A}');
  assert.equal(U.ingredientEmoji('other', 'Olive oil'), '\u{1FAD2}');
  assert.notEqual(U.ingredientEmoji('other', 'Oil'), U.ingredientEmoji('other', 'Olive oil'), 'her plain Oil is not olive oil');
  assert.equal(U.ingredientEmoji('other', 'Something new'), '\u{1F944}', 'a spoon for anything else');
  assert.equal(U.ingredientEmoji('other', ''), '', 'nothing for a row with no name yet');
  assert.equal(U.ingredientEmoji('other', '   '), '');
});

test('every program and proofing place has an emoji of its own', () => {
  const programs = globalThis.LGT.machine.programs;
  for (const p of programs) assert.ok(p.emoji, p.name);
  assert.equal(new Set(programs.map((p) => p.emoji)).size, programs.length, 'no two programs share one');
  for (const p of U.PROOF_PLACES) assert.ok(p.emoji, p.label);
});

test('a graph\'s scale: round steps from zero, four at most', () => {
  const ticks = (max, whole) => U.axisTicks(max, whole).ticks;
  assert.deepEqual(ticks(3, true), [0, 1, 2, 3]);
  assert.deepEqual(ticks(5, true), [0, 2, 4, 6]);
  assert.deepEqual(ticks(23, true), [0, 10, 20, 30]);
  assert.deepEqual(ticks(47, true), [0, 20, 40, 60]);
  assert.deepEqual(ticks(365, true), [0, 100, 200, 300, 400]);
  assert.deepEqual(ticks(12.3), [0, 5, 10, 15]);
  assert.deepEqual(ticks(0.7), [0, 0.2, 0.4, 0.6, 0.8], 'no stray decimals');
  assert.deepEqual(ticks(0.7, true), [0, 1], 'whole things are not counted in fractions');
  assert.deepEqual(ticks(0), [0, 1]);
  assert.deepEqual(ticks(null), [0, 1]);
  for (const max of [1, 2, 7, 9, 13, 64, 99, 100, 101, 512, 0.3, 4.4, 8.8]) {
    const a = U.axisTicks(max);
    assert.ok(a.top >= max && a.ticks.length <= 5 && a.ticks[a.ticks.length - 1] === a.top, max + ': ' + JSON.stringify(a));
  }
  // days along the bottom: one apart per day, whatever the month or year
  assert.equal(U.dayNumber('2026-11-28') - U.dayNumber('2026-11-10'), 18);
  assert.equal(U.dayNumber('2027-01-01') - U.dayNumber('2026-12-31'), 1);
  assert.equal(U.dayNumber('2028-03-01') - U.dayNumber('2028-02-28'), 2, 'a leap day');
  assert.equal(U.dayNumber(''), null);
});
