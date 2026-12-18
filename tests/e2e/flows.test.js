/* End-to-end flows in a phone-sized browser, against the local stand-in for the artifact
   runtime (dev/claude-stub.js). These prove the app's own behaviour; the real database,
   photo storage and recipe reader only exist in the published artifact. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { start } = require('../../dev/server.js');

let srv, browser;
test.before(async () => { srv = await start(0); browser = await chromium.launch(); });
test.after(async () => { await browser.close(); srv.server.close(); });

async function open(t, o = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1,
    reducedMotion: o.reducedMotion ? 'reduce' : 'no-preference' });
  // web fonts are left out, so the flows run without a network
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  if (o.now) await page.clock.setFixedTime(new Date(o.now));      // the day it is, for what depends on the calendar
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  // celebrations and entrances are held still, except in the flows that are about them
  if (!o.fx) await context.addInitScript(() => { window.__lgtQuiet = true; });
  // the app opens on Recipes by Rating; most flows look at every entry, newest first
  if (!o.fresh) {
    await context.addInitScript(() => {
      if (!localStorage.getItem('lgt-gallery-view')) localStorage.setItem('lgt-gallery-view', 'all');
      if (!localStorage.getItem('lgt-gallery-sort')) localStorage.setItem('lgt-gallery-sort', 'recent');
    });
  }
  if (o.flags) await context.addInitScript((f) => localStorage.setItem('lgt-dev-flags', JSON.stringify(f)), o.flags);
  if (o.inbox) {
    await context.addInitScript((d) => { if (!localStorage.getItem('lgt-dev-inbox')) localStorage.setItem('lgt-dev-inbox', JSON.stringify(d)); }, o.inbox);
  }
  if (o.db) {
    await context.addInitScript((d) => { if (!localStorage.getItem('lgt-dev-db')) localStorage.setItem('lgt-dev-db', JSON.stringify(d)); }, o.db);
  }
  await page.goto(srv.url + '/');
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], 'the page logged errors');
  });
  return page;
}

/** A plain JPEG made in the page, standing in for a photo. */
async function picture(page, color, w = 1200, h = 900) {
  const dataUrl = await page.evaluate(([c, w, h]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = c; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(w * 0.2, h * 0.3, w * 0.6, h * 0.4);
    return canvas.toDataURL('image/jpeg', 0.8);
  }, [color, w, h]);
  return { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') };
}

const field = (page, label) => page.getByLabel(label, { exact: true });
const line = (page, group) => page.locator('.grow', { has: page.locator('> b', { hasText: new RegExp('^' + group + '$') }) });
const program = (page, n, name) => page.getByRole('button', { name: new RegExp('^' + n + '\\s*' + name + '$') });
const chip = (page, name) => page.locator('.addrow').getByRole('button', { name, exact: true });
const save = (page) => page.getByRole('button', { name: 'Save', exact: true }).last().click();
const formGone = (page) => page.locator('.screen .bar').waitFor({ state: 'detached' });
/**
 * The + button, then Bake: the bread form. With recipes saved it opens on the list of them
 * (Bake is for a recipe already there); tapped away here, the form is a blank bread.
 */
async function addBread(page) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Bake' }).click();
  await page.locator('.screen .bar').last().waitFor();
  const sheet = page.locator('.sheet');
  // (with effects on, the page is still opening for a moment, so the tap is tried again)
  for (let i = 0; i < 8 && await sheet.count(); i++) {
    await page.mouse.click(195, 30);
    await page.waitForTimeout(250);
  }
  await sheet.waitFor({ state: 'detached' });
}
/** The time of a proof in a place, by its label: the plain list behind the wheel. */
const proofTime = (page, place) => page.getByLabel(place + ' time', { exact: true });

/** Wait until an image has actually loaded. */
async function loaded(locator) {
  const deadline = Date.now() + 4000;
  const ok = () => locator.evaluate((img) => img.complete && img.naturalWidth > 0);
  let got = await ok();
  while (!got && Date.now() < deadline) { await new Promise((r) => setTimeout(r, 40)); got = await ok(); }
  assert.equal(got, true, 'image loads');
}
/** Wait until a list has exactly n items. */
async function count(locator, n) {
  const deadline = Date.now() + 4000;
  let got = await locator.count();
  while (got !== n && Date.now() < deadline) { await new Promise((r) => setTimeout(r, 40)); got = await locator.count(); }
  assert.equal(got, n);
}

/** Add a photo in the open bread form, so the entry counts as baked. */
async function snap(page) {
  const before = await page.locator('.photos .photo.has').count();
  await field(page, 'Photo').setInputFiles(await picture(page, '#c98a3f'));
  await page.locator('.photos .photo.has').nth(before).waitFor();
}

/** Log a bread on a fresh name, filling every part of the form. */
async function logBread(page, o = {}) {
  await addBread(page);
  await field(page, 'Name').fill(o.name || 'Milk bread');
  if (o.photo !== false) await field(page, 'Photo').setInputFiles(await picture(page, '#c98a3f'));
  await line(page, 'Flour').getByLabel('Amount').fill('400');
  await line(page, 'Water').getByLabel('Type').selectOption('Warm');
  await line(page, 'Water').getByLabel('Amount').fill(o.water || '300');
  await line(page, 'Yeast').getByLabel('Amount').fill('7');
  await line(page, 'Salt').getByLabel('Amount').fill('8');
  await chip(page, 'Dairy').click();
  await line(page, 'Dairy').getByLabel('Amount').fill('30');
  await program(page, 1, 'White').click();
  await page.getByRole('button', { name: '1½ lb' }).click();
  await program(page, 12, 'Bake').click();
  await field(page, 'Added minutes').fill('5');
  await field(page, 'Reason').fill('crust browning');
  await field(page, 'Source').fill('Machine booklet, p. 14');
  await page.getByRole('group', { name: 'Crust' }).getByRole('button', { name: '4 of 5' }).click();
  await page.getByRole('group', { name: 'Crumb' }).getByRole('button', { name: '5 of 5' }).click();
  await page.getByRole('group', { name: 'Taste' }).getByRole('button', { name: '5 of 5' }).click();
  await field(page, 'Comments').fill('Softest one yet.');
  await save(page);
  await formGone(page);
}

test('logs a bread with every field and shows it in the gallery', async (t) => {
  const page = await open(t);
  await logBread(page);
  const tile = page.locator('.gal .tile');
  await count(tile, 1);
  assert.match(await tile.innerText(), /Milk bread/);
  assert.match(await tile.innerText(), /4\.7/);
  await loaded(tile.locator('img'));

  await tile.click();
  const text = await page.locator('.screen').innerText();
  for (const want of ['Milk bread', 'Softest one yet.', 'AP flour', '400 g', 'Warm water', '300 g', 'Milk', '30 g', 'Instant', '7 g',
    'Salt', '8 g', '1 · White', '12 · Bake', '1½ lb', '3 h 25 min', '+5 min', 'crust browning', 'Machine booklet, p. 14']) {
    assert.ok(text.includes(want), 'bread page shows "' + want + '"\n' + text);
  }
  await count(page.locator('.rcard'), 1);
});

test('a new bread starts with flour, water, yeast and salt', async (t) => {
  const page = await open(t);
  await addBread(page);
  assert.deepEqual(await page.locator('.grow > b').allInnerTexts(), ['Flour', 'Water', 'Yeast', 'Salt'], 'no dairy row to begin with');
  for (const g of ['Flour', 'Water', 'Yeast', 'Salt']) assert.equal(await line(page, g).getByLabel('Unit').inputValue(), 'g', g + ' starts in grams');
  assert.equal(await line(page, 'Water').getByLabel('Type').inputValue(), 'Room temp');
  assert.deepEqual(await line(page, 'Water').getByLabel('Type').locator('option').allInnerTexts(), ['Type', 'Room temp', 'Lukewarm', 'Warm', 'Hot', 'Other…']);
  assert.deepEqual(await line(page, 'Yeast').getByLabel('Type').locator('option').allInnerTexts(), ['Type', 'Instant', 'Active dry', 'Other…']);
  assert.equal(await line(page, 'Flour').getByLabel('Type').inputValue(), 'AP');
  assert.equal(await line(page, 'Yeast').getByLabel('Type').inputValue(), 'Instant', 'yeast starts as instant');
  assert.deepEqual(await page.locator('.addrow button').allInnerTexts(), ['Flour', 'Dairy', 'Sugar', 'Egg', 'Tangzhong', 'Other']);

  // sweeteners have their own row, like dairy, and more than one can be added
  await chip(page, 'Sugar').click();
  assert.equal(await line(page, 'Sugar').getByLabel('Type').inputValue(), 'Sugar');
  assert.deepEqual(await line(page, 'Sugar').getByLabel('Type').locator('option').allInnerTexts(), ['Type', 'Sugar', 'Brown sugar', 'Honey', 'Molasses', 'Other…']);
  assert.equal(await line(page, 'Sugar').getByLabel('Unit').inputValue(), 'g');
  assert.equal(await chip(page, 'Sugar').count(), 1);

  // an egg is counted: 1, no unit
  await chip(page, 'Other').click();
  await line(page, 'Other').getByLabel('Ingredient').fill('Egg');
  assert.equal(await line(page, 'Other').getByLabel('Amount').inputValue(), '1');
  assert.equal(await line(page, 'Other').getByLabel('Unit').inputValue(), '');
  await line(page, 'Salt').locator('.rm').click();
  assert.equal(await chip(page, 'Salt').count(), 1, 'salt can be put back');
  await chip(page, 'Salt').click();
  assert.equal(await line(page, 'Salt').getByLabel('Unit').inputValue(), 'g');
});

test('several programs can be chosen; Bake brings the added time', async (t) => {
  const page = await open(t);
  await addBread(page);
  assert.equal(await field(page, 'Added minutes').count(), 0, 'no added time to begin with');
  assert.equal(await field(page, 'Reason').count(), 0);

  await program(page, 1, 'White').click();
  await page.getByRole('button', { name: '1½ lb' }).click();
  assert.equal(await field(page, 'Hours').inputValue() + ':' + await field(page, 'Minutes').inputValue(), '3:25');
  await page.getByRole('button', { name: '2 lb' }).click();
  assert.equal(await field(page, 'Minutes').inputValue(), '30', 'time follows the loaf size');
  assert.equal(await field(page, 'Added minutes').count(), 0);

  await program(page, 12, 'Bake').click();
  assert.equal(await program(page, 1, 'White').getAttribute('aria-pressed'), 'true', 'both stay chosen');
  assert.equal(await program(page, 12, 'Bake').getAttribute('aria-pressed'), 'true');
  assert.equal(await field(page, 'Added minutes').count(), 1);
  assert.equal(await field(page, 'Reason').count(), 1);
  assert.equal(await field(page, 'Hours').inputValue() + ':' + await field(page, 'Minutes').inputValue(), '3:30', 'Bake adds no time of its own');
  await field(page, 'Added minutes').fill('10');
  await field(page, 'Reason').fill('crust was light');

  await program(page, 12, 'Bake').click();
  assert.equal(await field(page, 'Added minutes').count(), 0, 'without Bake the fields go');
  await program(page, 12, 'Bake').click();
  assert.equal(await field(page, 'Added minutes').inputValue(), '', 'and what was typed went with them');

  await program(page, 1, 'White').click();
  await program(page, 8, 'Dough').click();
  assert.equal(await page.getByText('Loaf size').count(), 0, 'a dough program has no loaf size');
  assert.equal(await page.getByText('Crust color').count(), 0);
  assert.equal(await field(page, 'Oven temperature').count(), 1);
  assert.equal(await field(page, 'Hours').inputValue() + ':' + await field(page, 'Minutes').inputValue(), '0:25', 'Dough is its kneading; the rise is the proof');
});

test('an entry with no bake recorded is marked Dough in the gallery', async (t) => {
  const page = await open(t);
  async function quick(name, fill) {
    await addBread(page);
    await field(page, 'Name').fill(name);
    if (fill) await fill();
    await save(page);
    await formGone(page);
  }
  await quick('Just a name');
  await quick('Dough program', async () => { await program(page, 8, 'Dough').click(); });
  await quick('Dough then bake', async () => { await program(page, 8, 'Dough').click(); await program(page, 12, 'Bake').click(); });
  await quick('White loaf', async () => { await program(page, 1, 'White').click(); await page.getByRole('button', { name: '1½ lb' }).click(); });
  await quick('Dough then oven', async () => { await program(page, 8, 'Dough').click(); await field(page, 'Oven temperature').fill('375'); });
  await count(page.locator('.gal .tile'), 5);
  const flagged = await page.locator('.gal .tile', { has: page.locator('.flag') }).locator('.meta b').allInnerTexts();
  assert.deepEqual(flagged.sort(), ['Dough program', 'Just a name']);
  assert.equal(await page.locator('.gal .tile .flag').first().innerText(), 'Dough');
});

test('baking a recipe again lands on its tweak or adds the next, numbered I, II', async (t) => {
  const page = await open(t);
  await logBread(page);

  // Bake again with more water: a new tweak, and the name follows it
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Bake again' }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Milk bread');
  await line(page, 'Water').getByLabel('Amount').fill('320');
  assert.equal(await field(page, 'Name').inputValue(), 'Milk bread II');
  await snap(page);
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  assert.deepEqual(await page.locator('.gal .tile .meta b').allInnerTexts(), ['Milk bread II', 'Milk bread']);

  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 1);
  assert.match(await page.locator('.rc').innerText(), /Baked 2×/);
  await page.locator('.rc .open').click();
  assert.deepEqual(await page.locator('.vhead .label').allInnerTexts(), ['I', 'II']);
  const one = page.locator('.variation').first(), two = page.locator('.variation').nth(1);
  assert.deepEqual(await two.locator('.ings li.diff span').allInnerTexts(), ['Warm water'], 'the line that differs stands out');
  await count(one.locator('.ings li.diff'), 0);

  // the first tweak again, under a name of her own
  await one.getByRole('button', { name: 'Bake this' }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Milk bread');
  await field(page, 'Name').fill('Milk bread, rainy day');
  await snap(page);
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor({ state: 'detached' });
  await count(one.locator('.made .tile'), 2);
  await count(two.locator('.made .tile'), 1);
  assert.match(await one.locator('.vhead').innerText(), /Baked 2×/);

  // a bread page says which tweak it followed
  await two.locator('.made .tile').click();
  assert.equal(await page.locator('.screen').last().locator('.rhead .pill').innerText(), 'II');
  assert.equal(await page.locator('.screen').last().locator('.rhead h3').innerText(), 'Milk bread');
  await page.getByRole('button', { name: 'Back' }).last().click();
  await page.getByRole('button', { name: 'Back' }).click();

  // typing the same name is not enough to join it: that is a recipe of its own
  await addBread(page);
  await field(page, 'Name').fill('Milk bread');
  await line(page, 'Flour').getByLabel('Amount').fill('400');
  await snap(page);
  await save(page);
  await formGone(page);
  await count(page.locator('.rc'), 2);
});

test('a label gathers recipes; arrows step between them', async (t) => {
  const page = await open(t, { db: RANKED });
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  const titled = (name) => page.locator('.rc', { has: page.locator('h3', { hasText: new RegExp('^[^A-Za-z]*' + name + '$') }) });
  assert.match(await titled('Mantou').innerText(), /2 recipes/);
  await titled('Mantou').locator('.open').click();
  assert.equal(await page.locator('.screen h2').innerText(), 'Mantou');
  await count(page.locator('.screen .hero'), 2, 'every photo under the label, at the top');
  await count(page.locator('.screen .dots button'), 2);
  assert.equal(await page.locator('.pager h3').innerText(), 'Milk Mantou', 'opens on the one baked last');
  assert.equal(await page.getByRole('button', { name: 'Previous recipe' }).isDisabled(), true, 'the newest recipe comes first');
  await page.getByRole('button', { name: 'Next recipe' }).click();
  assert.equal(await page.locator('.pager h3').innerText(), 'Mantou');
  assert.equal(await page.getByRole('button', { name: 'Next recipe' }).isDisabled(), true);
  await page.getByRole('button', { name: 'Back' }).click();

  // filing two new recipes under a new label
  async function bread(name, parent) {
    await addBread(page);
    await field(page, 'Name').fill(name);
    if (parent) await parent();
    await line(page, 'Flour').getByLabel('Amount').fill('500');
    await snap(page);
    await save(page);
    await formGone(page);
  }
  await bread('Country White Bread', async () => {
    assert.deepEqual(await field(page, 'Parent').locator('option').allInnerTexts(),
      ['–', 'french bread', 'Mantou', 'New…'], 'only the parents in use, A to Z');
    await field(page, 'Parent').selectOption('__new');
    await field(page, 'Parent').fill('White bread');
    // a label can have its own flag, or the loaf for a bread made everywhere
    assert.deepEqual((await field(page, 'Parent flag').locator('option').allInnerTexts()).slice(0, 2), ['–', '\u{1F35E} Global']);
    await field(page, 'Parent flag').selectOption('GLOBAL');
    assert.equal(await page.locator('.flagpick .fl').last().innerText(), '\u{1F35E}');
    await field(page, 'Parent flag').selectOption('US');
  });
  await bread('Classic White Sandwich Bread', async () => {
    await field(page, 'Parent').selectOption('White bread');
    assert.equal(await field(page, 'Parent flag').inputValue(), 'US');
  });
  // a recipe named like the label is not under it unless it is filed there
  await bread('White bread');
  await count(titled('White bread'), 2);
  const label = titled('White bread').filter({ has: page.locator('.count') });
  await count(label, 1);
  assert.equal(await label.locator('h3 .fl').innerText(), '\u{1F1FA}\u{1F1F8}', 'the label shows its own flag');
  await count(titled('White bread').filter({ hasNot: page.locator('.count') }).locator('h3 .fl'), 0);
  assert.match(await label.innerText(), /Baked 2×[\s\S]*2 recipes/);

  // where they are from: tap a country for its recipes, the ones not baked yet in gray
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const us = page.locator('.countries li', { hasText: 'United States' });
  assert.match(await us.locator('.crow').innerText(), /United States\s+2 \/ 2/, 'the label\'s flag counts for its recipes');
  await us.locator('.crow').click();
  assert.deepEqual(await us.locator('.crecipes button').allInnerTexts(), ['Classic White Sandwich Bread', 'Country White Bread']);
  await us.locator('.crecipes button', { hasText: 'Country White Bread' }).click();
  assert.match(await page.locator('.pager h3').innerText(), /Country White Bread/);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();

  // the parent's name and cover can be edited on its page; everything under it follows
  await titled('Mantou').locator('.open').click();
  assert.match(await page.locator('.screen .hero img').first().getAttribute('src'), /seed11/, 'the newest bake\'s photo first');
  await page.getByRole('button', { name: 'Edit parent' }).click();
  assert.equal(await page.getByRole('radio', { name: 'Cover 1' }).getAttribute('aria-checked'), 'true');
  await page.getByRole('radio', { name: 'Cover 2' }).click();
  await field(page, 'Parent name').fill('Chinese steamed buns');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.locator('.screen h2', { hasText: 'Chinese steamed buns' }).waitFor();
  await count(page.locator('.pager'), 1);
  await page.getByRole('button', { name: 'Back' }).click();
  await count(titled('Mantou'), 0);
  assert.match(await titled('Chinese steamed buns').innerText(), /2 recipes/);
  assert.match(await titled('Chinese steamed buns').locator('.thumb img').getAttribute('src'), /seed10/, 'the chosen cover, after the rename too');
  await titled('Chinese steamed buns').locator('.open').click();
  assert.match(await page.locator('.screen .hero img').first().getAttribute('src'), /seed10/);
  await page.getByRole('button', { name: 'Back' }).click();

  // taking a recipe out of a label gives it its own card
  await label.locator('.open').click();
  assert.equal(await page.locator('.pager h3').innerText(), 'Classic White Sandwich Bread');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await field(page, 'Parent').selectOption('');
  await save(page);
  await page.getByRole('heading', { name: 'Edit recipe' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  await count(titled('Classic White Sandwich Bread'), 1);
  await count(page.locator('.rc .count'), 1);
});

test('half stars, proofing and several photos', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'Name').fill('Overnight loaf');

  // several photos, added in two goes; one removed again
  await field(page, 'Photo').setInputFiles([await picture(page, '#c98a3f'), await picture(page, '#8f5a1e')]);
  await count(page.locator('.photos .photo.has'), 2);
  await field(page, 'Photo').setInputFiles(await picture(page, '#e8a532'));
  await count(page.locator('.photos .photo.has'), 3);
  await page.locator('.photos .photo.has').nth(1).getByRole('button', { name: 'Remove photo' }).click();
  await count(page.locator('.photos .photo.has'), 2);

  // proofing: the machine by default; another place tapped is a row of its own, the fridge overnight
  const place = (n) => page.locator('.field', { hasText: 'Proofing' }).getByRole('button', { name: n, exact: true });
  assert.equal(await place('Bread machine').getAttribute('aria-pressed'), 'true');
  assert.equal(await place('Fridge').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await page.locator('.prow > b').allInnerTexts(), ['Bread machine']);
  assert.equal(await proofTime(page, 'Bread machine').inputValue(), '', 'no time of its own until a dough program is chosen');
  await place('Fridge').click();
  assert.deepEqual(await page.locator('.prow > b').allInnerTexts(), ['Bread machine', 'Fridge']);
  assert.equal(await proofTime(page, 'Fridge').inputValue(), 'overnight');
  assert.equal(await page.locator('.prow', { hasText: 'Fridge' }).locator('.drumface .now').innerText(), 'Overnight');
  await proofTime(page, 'Fridge').selectOption('720');
  await line(page, 'Flour').getByLabel('Amount').fill('500');

  // half stars: the left half of the fourth star is 3½
  await page.getByRole('group', { name: 'Crust' }).getByRole('button', { name: '3½ of 5' }).click();
  await page.getByRole('group', { name: 'Taste' }).getByRole('button', { name: '4½ of 5' }).click();
  await page.getByRole('group', { name: 'Crumb' }).getByRole('button', { name: '4 of 5' }).click();
  assert.equal(await page.getByRole('group', { name: 'Crust' }).getByRole('button', { name: '3½ of 5' }).getAttribute('aria-pressed'), 'true');
  await save(page);
  await formGone(page);

  const tile = page.locator('.gal .tile');
  await count(tile, 1);
  assert.match(await tile.innerText(), /4\.0/);
  await count(tile.locator('.many'), 1);
  await tile.click();
  await count(page.locator('.hero-row .hero'), 2);
  await count(page.locator('.dots button'), 2);
  await loaded(page.locator('.hero-row .hero img').nth(1));
  assert.deepEqual(await page.locator('.scores .stars').evaluateAll((s) => s.map((x) => x.getAttribute('aria-label'))),
    ['3½ of 5', '4 of 5', '4½ of 5']);
  const text = await page.locator('.rcard').innerText();
  for (const want of ['PROOFING', 'Bread machine', 'Fridge', '12 h']) assert.ok(text.includes(want), want + '\n' + text);

  // editing keeps the photos; removing one deletes only that one
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await count(page.locator('.photos .photo.has'), 2);
  assert.equal(await proofTime(page, 'Fridge').inputValue(), '720');
  await page.locator('.photos .photo.has').first().getByRole('button', { name: 'Remove photo' }).click();
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await count(page.locator('.hero-row .hero'), 1);
  await count(page.locator('.dots'), 0);
  await loaded(page.locator('.hero-row .hero img'));
});

test('photos are put in order by dragging; the + stays at the end', async (t) => {
  const page = await open(t);
  // Which colour is each photo? (red, green or blue pictures)
  const colours = (sel) => page.locator(sel).evaluateAll((imgs) => imgs.map((img) => {
    const c = document.createElement('canvas'); c.width = 8; c.height = 8;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 1, 1).data;
    return d[0] > 150 ? 'red' : d[1] > 150 ? 'green' : 'blue';
  }));
  async function settled(sel, n) {
    await count(page.locator(sel), n);
    for (let i = 0; i < n; i++) await loaded(page.locator(sel).nth(i));
  }
  const tiles = page.locator('.photos .photo.has');
  async function mouseDrag(from, to) {
    const a = await tiles.nth(from).boundingBox(), b = await tiles.nth(to).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
  }
  async function touchDrag(from, to) {
    const cdp = await page.context().newCDPSession(page);
    const a = await tiles.nth(from).boundingBox(), b = await tiles.nth(to).boundingBox();
    const pt = (x, y) => ({ touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', Object.assign({ type: 'touchStart' }, pt(a.x + a.width / 2, a.y + a.height / 2)));
    await new Promise((r) => setTimeout(r, 400));                     // hold
    for (let i = 1; i <= 8; i++) {
      const x = a.x + a.width / 2 + (b.x - a.x) * i / 8, y = a.y + a.height / 2 + (b.y - a.y) * i / 8;
      await cdp.send('Input.dispatchTouchEvent', Object.assign({ type: 'touchMove' }, pt(x, y)));
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  await addBread(page);
  await field(page, 'Name').fill('Ordered loaf');
  await field(page, 'Photo').setInputFiles([await picture(page, '#e00000'), await picture(page, '#00d000'), await picture(page, '#0000e0')]);
  await settled('.photos .photo.has img', 3);
  assert.deepEqual(await colours('.photos .photo.has img'), ['red', 'green', 'blue']);
  assert.equal(await page.locator('.photos > *').last().getAttribute('class'), 'photo add', 'the + is last');

  await mouseDrag(2, 0);
  assert.deepEqual(await colours('.photos .photo.has img'), ['blue', 'red', 'green'], 'dragged to the front');
  await count(page.locator('.viewer'), 0, 'letting go does not open the photo');

  await touchDrag(1, 2);
  assert.deepEqual(await colours('.photos .photo.has img'), ['blue', 'green', 'red'], 'held and dragged with a finger');

  // a quick swipe across the photos scrolls; it does not move one
  {
    const cdp = await page.context().newCDPSession(page);
    const a = await tiles.nth(0).boundingBox(), b = await tiles.nth(2).boundingBox();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x + 20, y: a.y + 20 }] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + 20 + (b.x - a.x) * i / 6, y: a.y + 20 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.deepEqual(await colours('.photos .photo.has img'), ['blue', 'green', 'red']);
  }

  // a quick tap still opens the photo
  await tiles.first().getByRole('button', { name: 'Photo 1' }).click();
  await page.locator('.viewer').waitFor();
  await page.locator('.viewer').click();

  await save(page);
  await formGone(page);
  await settled('.gal .tile img', 1);
  assert.deepEqual(await colours('.gal .tile img'), ['blue'], 'the first photo is the cover');
  await page.locator('.gal .tile').click();
  await settled('.hero-row .hero img', 3);
  assert.deepEqual(await colours('.hero-row .hero img'), ['blue', 'green', 'red']);

  // reorder saved photos together with a new one
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await field(page, 'Photo').setInputFiles(await picture(page, '#e00000'));
  await settled('.photos .photo.has img', 4);
  await mouseDrag(3, 1);
  assert.deepEqual(await colours('.photos .photo.has img'), ['blue', 'red', 'green', 'red']);
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await settled('.hero-row .hero img', 4);
  assert.deepEqual(await colours('.hero-row .hero img'), ['blue', 'red', 'green', 'red']);
});

// Recipes made the way the owner's are: some to try, a family whose parent was renamed away.
const RANKED = (() => {
  const r = (name, n, extra) => Object.assign({ name, ingredients: [], bake: {}, method: '', source: '', link: '', parent: '',
    originals: [], basedOn: null, createdAt: n, updatedAt: n }, extra);
  const withFlour = (name, n, extra) => r(name, n, Object.assign({ ingredients: [{ group: 'flour', type: 'AP', amount: String(400 + n), unit: 'g' }] }, extra));
  const b = (name, recipeId, n, date) => ({ name, date, recipeId, photos: [{ full: 'seed' + n, thumb: 'seed' + n }], photo: null, comments: '', notes: { crust: '', crumb: '', taste: '' },
    ratings: { crust: 4, crumb: 4, taste: 4 }, createdAt: n, updatedAt: n });
  return {
    'recipes/t1': r('Challah', 1), 'recipes/t2': r('Croissants', 2), 'recipes/t3': r('Donuts', 3),
    'recipes/m1': withFlour('Mantou', 10, { parent: 'Mantou', line: 'm1', tweak: 1 }),
    'recipes/m2': withFlour('Milk Mantou', 11, { parent: 'Mantou', line: 'm2', tweak: 1 }),
    'recipes/f1': withFlour('baguette', 20, { parent: 'french bread', line: 'f1', tweak: 1 }),
    'recipes/f2': withFlour('baguette', 21, { parent: 'french bread', line: 'f1', tweak: 2 }),
    'breads/1': b('Mantou', 'm1', 10, '2026-11-20'), 'breads/2': b('Milk Mantou', 'm2', 11, '2026-11-21'),
    'breads/3': b('baguette', 'f1', 20, '2026-11-22'), 'breads/4': b('baguette II', 'f2', 21, '2026-11-23'),
    'breads/5': b('Loose loaf', null, 30, '2026-11-24')
  };
})();

test('recipes to try can be ranked by dragging, and the ranking is kept', async (t) => {
  const page = await open(t, { db: RANKED });
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  const names = () => page.locator('.list.ranked .rc h3').allInnerTexts();
  await count(page.locator('.list.ranked .rc'), 3);
  const start = await names();
  const rows = page.locator('.list.ranked .rc');
  async function mouseDrag(from, to) {
    const a = await rows.nth(from).boundingBox(), b = await rows.nth(to).boundingBox();
    await page.mouse.move(a.x + 40, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + 40, a.y + a.height / 2 + 10, { steps: 3 });
    await page.mouse.move(b.x + 40, b.y + b.height / 2, { steps: 10 });
    await page.mouse.up();
  }
  await mouseDrag(2, 0);
  const ranked = [start[2], start[0], start[1]];
  assert.deepEqual(await names(), ranked);
  await count(page.locator('.screen'), 0, 'letting go does not open the recipe');

  // with a finger: hold, then drag
  const cdp = await page.context().newCDPSession(page);
  const a = await rows.nth(0).boundingBox(), b = await rows.nth(2).boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x + 40, y: a.y + a.height / 2 }] });
  await new Promise((r) => setTimeout(r, 400));
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + 40, y: a.y + a.height / 2 + (b.y - a.y) * i / 10 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const after = [ranked[1], ranked[2], ranked[0]];
  assert.deepEqual(await names(), after);

  // kept after a reload, and a new recipe to try joins at the end
  await page.reload();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  assert.deepEqual(await names(), after);
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await page.getByRole('button', { name: 'Type it in' }).click();
  await field(page, 'Name').fill('Pizza');
  await save(page);
  await formGone(page);
  assert.deepEqual(await names(), after.concat(['Pizza']));

  // a tap still opens a recipe
  await rows.first().locator('.open').click();
  await page.locator('.screen h2').waitFor();
  assert.equal(await page.locator('.screen h2').innerText(), after[0]);
});

test('the gallery shows every entry, or one tile per parent recipe', async (t) => {
  const page = await open(t, { db: RANKED });
  const tiles = page.locator('.gal .tile');
  assert.equal(await page.getByRole('tab', { name: 'All' }).getAttribute('aria-selected'), 'true');
  await count(tiles, 5);
  await page.getByRole('tab', { name: 'Recipes' }).click();
  await count(tiles, 2);
  assert.deepEqual((await tiles.locator('.meta b').allInnerTexts()).sort(), ['Mantou', 'french bread'],
    'one tile per label; to-try and recipe-less entries are not shown');
  const mantou = page.locator('.stack', { hasText: 'Mantou' });
  assert.equal(await mantou.locator('.badge').innerText(), '2', 'the count in a bubble');
  await count(mantou.locator('.layer'), 1, 'one card stacked behind for one extra entry');
  await count(page.locator('.stack', { hasText: 'french bread' }).locator('.layer'), 1);
  await tiles.filter({ hasText: 'french bread' }).click();
  await count(page.locator('.variation'), 2);
  await count(page.locator('.pager'), 0, 'one recipe under the label: no arrows');
  assert.equal(await page.locator('.pname').innerText(), 'baguette');
  await page.getByRole('button', { name: 'Back' }).click();

  await page.reload();
  assert.equal(await page.getByRole('tab', { name: 'Recipes' }).getAttribute('aria-selected'), 'true', 'the choice is remembered');
  await page.getByRole('tab', { name: 'All' }).click();
  await count(tiles, 5);
});


test('the Stats tab adds up flour, loaves, the favourite and time', async (t) => {
  const r = (name, n, flour, bake) => ({ name, ingredients: [{ group: 'flour', type: 'AP', amount: flour[0], unit: flour[1] },
    { group: 'water', type: '', amount: '300', unit: 'g' }], bake, method: '', source: '', link: '', parent: '', originals: [],
    basedOn: null, createdAt: n, updatedAt: n });
  const b = (name, recipeId, n, extra) => Object.assign({ name, date: '2026-11-2' + n, recipeId, photos: [{ full: 'seed' + n, thumb: 'seed' + n }], photo: null, comments: '',
    notes: { crust: '', crumb: '', taste: '' }, ratings: { crust: 4, crumb: 4, taste: 4 }, createdAt: n, updatedAt: n }, extra);
  const page = await open(t, { db: {
    'recipes/a': r('Mantou', 1, ['500', 'g'], { programs: [8], minutes: 90, proofMinutes: 30 }),
    'recipes/b': r('sandwich bread', 2, ['3', 'cup'], { program: 1, size: '1.5', minutes: 205 }),
    'breads/1': b('Mantou', 'a', 1), 'breads/2': b('Mantou', 'a', 2),
    'breads/3': b('Mantou', 'a', 3, { splitFrom: '2' }),            // same dough as entry 2
    'breads/4': b('sandwich bread', 'b', 4, { ratings: { crust: 5, crumb: 4.5, taste: 4 } }), 'breads/5': b('Mystery', null, 5)
  } });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const stat = (label) => page.locator('.stat', { has: page.locator('.label', { hasText: new RegExp('^[^A-Za-z]*' + label + '$', 'i') }) });
  // flour: 500 g twice (the split copy shares entry 2's dough) + 3 cups at 120 g
  assert.equal(await stat('Flour used').locator('b').first().innerText(), '3 lb', '1,360 g');
  // tap it for the flour by kind
  await stat('Flour used').locator('.tilehead').click();
  assert.deepEqual(await page.locator('.flours li').allInnerTexts(), ['AP flour\n3 lb']);
  await stat('Flour used').locator('.tilehead').click();
  await count(page.locator('.flours'), 0);
  // Loaves: the recipes by how often they were baked; Recipes: every recipe, the baked ones in brown
  await stat('Loaves').locator('.tilehead').click();
  assert.deepEqual(await page.locator('.tlist button').allInnerTexts(), ['Mantou\n3×', 'sandwich bread\n1×']);
  await stat('Recipes').locator('.tilehead').click();
  await count(page.locator('.flours'), 0);
  assert.deepEqual(await page.locator('.tlist button').allInnerTexts(), ['Mantou', 'sandwich bread']);
  await count(page.locator('.tlist .untried'), 0);
  await page.locator('.tlist button', { hasText: 'sandwich bread' }).click();
  assert.equal(await page.locator('.screen h2').innerText(), 'sandwich bread');
  await page.getByRole('button', { name: 'Back' }).click();
  await stat('Recipes').locator('.tilehead').click();
  assert.equal(await stat('Loaves').locator('b').innerText(), '5');
  assert.equal(await stat('Most baked').locator('b').innerText(), 'Mantou');
  assert.equal(await stat('Most baked').locator('small').innerText(), '3×');
  // time: (90 + 30) twice, nothing more for the split copy, plus 205
  assert.equal(await stat('Time spent').locator('b').innerText(), '7 h 25 min');
  assert.equal(await stat('Highest rated').locator('b').innerText(), 'sandwich bread');
  // ratings: 4 on each Mantou, (5 + 4.5 + 4) / 3 = 4.5 on the sandwich bread; Mystery 4
  assert.equal(await stat('Average rating').locator('b').innerText(), '4.1');
  assert.equal(await stat('Highest rated').locator('.score').innerText(), '4.5');
  for (const label of ['Most baked', 'Highest rated']) {
    const box = await stat(label).locator('.pick').boundingBox();
    assert.ok(box.height < 40, label + ' fits on one line');
  }
  const sizes = await page.locator('.pick b.serif').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontSize));
  assert.equal(sizes[0], sizes[1], 'the two names are the same size');
  await count(page.locator('.countries'), 0, 'no flags yet, so no countries');

  // tapping a name opens its recipe
  await stat('Highest rated').locator('.pick').click();
  assert.equal(await page.locator('.screen h2').innerText(), 'sandwich bread');
  await page.getByRole('button', { name: 'Back' }).click();
  await stat('Most baked').locator('.pick').click();
  assert.equal(await page.locator('.screen h2').innerText(), 'Mantou');
  await page.getByRole('button', { name: 'Back' }).click();

  // an undated entry adds its flour straight away, but is a loaf only once it has a date
  await addBread(page);
  await page.getByRole('button', { name: 'Use recipe' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /sandwich bread/ }).click();
  await page.getByRole('button', { name: 'No date' }).click();
  await save(page);
  await formGone(page);
  assert.equal(await stat('Loaves').locator('b').innerText(), '5');
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.locator('.gal .tile').last().click();                    // undated entries come last
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await field(page, 'Date').fill('2026-11-27');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await stat('Loaves').locator('b').innerText(), '6');
  assert.equal(await stat('Flour used').locator('b').first().innerText(), '3.8 lb', '1,720 g');
});

test('Split marks the copy, so its dough is not counted twice', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'Name').fill('Two ways');
  await line(page, 'Flour').getByLabel('Amount').fill('500');
  await program(page, 8, 'Dough').click();
  await snap(page);
  await save(page);
  await formGone(page);
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Split' }).click();
  await program(page, 12, 'Bake').click();
  await field(page, 'Added minutes').fill('40');
  await snap(page);
  await save(page);
  await page.getByRole('heading', { name: 'Split bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const stat = (label) => page.locator('.stat', { has: page.locator('.label', { hasText: new RegExp('^[^A-Za-z]*' + label + '$', 'i') }) });
  assert.equal(await stat('Loaves').locator('b').innerText(), '2');
  assert.equal(await stat('Flour used').locator('b').first().innerText(), '1.1 lb');
  assert.equal(await stat('Time spent').locator('b').innerText(), '2 h 10 min', '25 min of kneading and 65 in the machine once, plus 40 min of Bake');
});

test('a flag chosen for a recipe shows before its name everywhere', async (t) => {
  const page = await open(t);
  const FR = '\u{1F1EB}\u{1F1F7}', CN = '\u{1F1E8}\u{1F1F3}';
  await addBread(page);
  await field(page, 'Flag').selectOption('FR');
  await field(page, 'Name').fill('baguette');
  await line(page, 'Flour').getByLabel('Amount').fill('500');
  await snap(page);
  await save(page);
  await formGone(page);
  assert.equal(await page.locator('.gal .tile .fl').innerText(), FR);

  // baking it again brings the flag along, on every tweak
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Bake again' }).click();
  assert.equal(await field(page, 'Flag').inputValue(), 'FR');
  await line(page, 'Flour').getByLabel('Amount').fill('480');
  await snap(page);
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  assert.deepEqual(await page.locator('.gal .tile .fl').allInnerTexts(), [FR, FR]);

  await addBread(page);
  await field(page, 'Name').fill('Mantou');
  assert.equal(await field(page, 'Flag').inputValue(), '');
  await field(page, 'Flag').selectOption('CN');
  await line(page, 'Flour').getByLabel('Amount').fill('500');
  await snap(page);
  await save(page);
  await formGone(page);
  assert.equal(await page.locator('.gal .tile', { hasText: 'Mantou' }).locator('.fl').innerText(), CN);

  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  const cards = page.locator('.rc');
  await count(cards, 2);
  assert.equal(await cards.filter({ hasText: 'baguette' }).locator('h3 .fl').innerText(), FR);
  await cards.filter({ hasText: 'baguette' }).locator('.open').click();
  assert.equal(await page.locator('.screen h2 .fl').innerText(), FR);

  // changing the flag on one tweak changes it on the whole recipe
  await page.getByRole('button', { name: 'Edit I', exact: true }).click();
  await field(page, 'Flag').selectOption('');
  await save(page);
  await page.getByRole('heading', { name: 'Edit recipe' }).waitFor({ state: 'detached' });
  await count(page.locator('.screen h2 .fl'), 0);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await count(page.locator('.gal .tile .fl'), 1);

  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await page.locator('.pick .fl').count(), 0);
  assert.deepEqual(await page.locator('.countries .crow').allInnerTexts(), ['\u{1F1E8}\u{1F1F3}\nChina\n1 / 1'], 'recipes baked, of each country\'s recipes');
  const tile = (label) => page.locator('.stat', { has: page.locator('.label', { hasText: new RegExp('^[^A-Za-z]*' + label + '$', 'i') }) }).locator('b').first();
  assert.equal(await tile('Recipes').innerText(), '2', 'every recipe, baked or to try');
  assert.equal(await tile('Countries').first().innerText(), '1');
  assert.equal(await page.locator('.places .lrow .n').innerText(), '1 / 1', 'recipes tried, of all, across countries');

  // a recipe not baked yet counts too, and shows in gray
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await page.getByRole('button', { name: 'Type it in' }).click();
  await field(page, 'Flag').selectOption('CN');
  await field(page, 'Name').fill('Bao');
  await save(page);
  await formGone(page);
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.match(await page.locator('.countries .crow').innerText(), /China\s+1 \/ 2/);
  assert.equal(await page.locator('.places .lrow .n').innerText(), '1 / 2');
  await page.locator('.stat .tilehead', { hasText: /Recipes/i }).click();
  assert.deepEqual(await page.locator('.tlist .untried').allInnerTexts(), ['\u{1F1E8}\u{1F1F3}Bao'], 'not baked yet: gray');
  await page.locator('.stat .tilehead', { hasText: /Recipes/i }).click();
  await page.locator('.countries .crow').click();
  assert.deepEqual(await page.locator('.crecipes button').allInnerTexts(), ['Bao', 'Mantou']);
  assert.deepEqual(await page.locator('.crecipes .untried').allInnerTexts(), ['Bao']);
  await page.locator('.crecipes .untried').click();
  assert.match(await page.locator('.screen h2').innerText(), /Bao$/);
});

test('an entry dated "–" is a plan; giving it a date makes it baked', async (t) => {
  const page = await open(t);
  // a bread with baking steps, dated "–"
  await addBread(page);
  await field(page, 'Name').fill('Everyday white loaf');
  await line(page, 'Flour').getByLabel('Amount').fill('400');
  await program(page, 1, 'White').click();
  await page.getByRole('button', { name: 'No date' }).click();
  assert.equal(await field(page, 'Date').inputValue(), '');
  assert.equal(await page.getByRole('button', { name: 'No date' }).getAttribute('aria-pressed'), 'true');
  await snap(page);                                                   // a photo alone does not make it baked
  await save(page);
  await formGone(page);
  assert.match(await page.locator('.gal .tile .meta small').innerText(), /^–$/);

  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 0, 'not under Baked');
  await page.getByRole('tab', { name: /To try/ }).click();
  await count(page.locator('.rc'), 1);
  assert.doesNotMatch(await page.locator('.rc').innerText(), /Baked/);
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.getByRole('tab', { name: 'Recipes' }).click();
  await count(page.locator('.gal .tile'), 0);
  await page.getByRole('tab', { name: 'All' }).click();

  // giving it a date makes it baked
  await page.locator('.gal .tile').click();
  assert.equal(await page.locator('.screen .date').innerText(), '–');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await field(page, 'Date').fill('2026-11-27');
  assert.equal(await page.getByRole('button', { name: 'No date' }).getAttribute('aria-pressed'), 'false');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /Baked/ }).click();
  assert.match(await page.locator('.rc').innerText(), /Baked 1×/);

  // and "–" takes it back
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'No date' }).click();
  assert.equal(await field(page, 'Date').inputValue(), '');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 0);
});

test('the gallery can be sorted by most recent, most baked, rating, name or country', async (t) => {
  const r = (name, n) => ({ name, ingredients: [{ group: 'flour', type: 'AP', amount: '500', unit: 'g' }], bake: { programs: [1], size: '1.5', minutes: 205 },
    method: '', source: '', link: '', parent: '', originals: [], basedOn: null, createdAt: n, updatedAt: n });
  const b = (name, rid, n, date, stars) => ({ name, date, recipeId: rid, photos: [{ full: 'seed' + n, thumb: 'seed' + n }], comments: '',
    notes: { crust: '', crumb: '', taste: '' }, ratings: { crust: stars, crumb: stars, taste: stars }, createdAt: n, updatedAt: n });
  const page = await open(t, { db: {
    'recipes/a': r('apple loaf', 1), 'recipes/z': Object.assign(r('Zopf', 2), { flag: 'CH' }), 'recipes/m': Object.assign(r('Mantou', 3), { flag: 'CN' }),
    'breads/1': b('Mantou', 'm', 1, '2026-11-10', 3), 'breads/2': b('Mantou', 'm', 2, '2026-11-12', 2),
    'breads/3': b('Zopf', 'z', 3, '2026-11-20', 5), 'breads/4': b('apple loaf', 'a', 4, '2026-11-15', 0)
  } });
  const names = () => page.locator('.gal .tile .meta b').evaluateAll((els) => els.map((el) => {
    const c = el.cloneNode(true); c.querySelectorAll('.fl').forEach((f) => f.remove()); return c.textContent.trim();
  }));
  const sortBy = async (v) => { await field(page, 'Filter by').selectOption(v); };

  assert.equal(await page.locator('.sortby span').innerText(), 'Most recent');
  assert.deepEqual(await names(), ['Zopf', 'apple loaf', 'Mantou', 'Mantou']);
  await sortBy('baked');
  assert.equal(await page.locator('.sortby span').innerText(), 'Most baked');
  assert.deepEqual(await names(), ['Mantou', 'Mantou', 'Zopf', 'apple loaf']);
  await sortBy('rating');
  assert.deepEqual(await names(), ['Zopf', 'Mantou', 'Mantou', 'apple loaf'], 'unrated last');
  await sortBy('az');
  assert.deepEqual(await names(), ['apple loaf', 'Mantou', 'Mantou', 'Zopf'], 'capitals do not matter');

  await page.getByRole('tab', { name: 'Recipes' }).click();
  assert.deepEqual(await names(), ['apple loaf', 'Mantou', 'Zopf']);
  await sortBy('baked');
  assert.deepEqual(await names(), ['Mantou', 'Zopf', 'apple loaf']);
  await sortBy('rating');
  assert.deepEqual(await names(), ['Zopf', 'Mantou', 'apple loaf']);

  await sortBy('country');
  assert.deepEqual(await names(), ['Mantou', 'Zopf', 'apple loaf'], 'China, Switzerland, then no flag');
  await page.getByRole('tab', { name: 'All' }).click();
  assert.deepEqual(await names(), ['Mantou', 'Mantou', 'Zopf', 'apple loaf']);
  await page.getByRole('tab', { name: 'Recipes' }).click();
  await sortBy('rating');

  await page.reload();
  assert.equal(await page.locator('.sortby span').innerText(), 'Rating', 'the choice is remembered');
  assert.deepEqual(await names(), ['Zopf', 'Mantou', 'apple loaf']);
});

test('ties in Most baked and Rating go to the better rated, the more baked, then the most recent with a photo', async (t) => {
  const r = (name, n) => ({ name, ingredients: [{ group: 'flour', type: 'AP', amount: '500', unit: 'g' }], bake: { programs: [1], size: '1.5', minutes: 205 },
    method: '', source: '', link: '', parent: '', originals: [], basedOn: null, createdAt: n, updatedAt: n });
  const b = (name, rid, n, date, stars, photo = true) => ({ name, date, recipeId: rid, photos: photo ? [{ full: 'seed' + n, thumb: 'seed' + n }] : [], comments: '',
    notes: { crust: '', crumb: '', taste: '' }, ratings: { crust: stars, crumb: stars, taste: stars }, createdAt: n, updatedAt: n });
  const db = {};
  'abcdefg'.split('').forEach((k, i) => { db['recipes/' + k] = r(k.toUpperCase(), i + 1); });
  Object.assign(db, {
    'breads/1': b('A1', 'a', 1, '2026-11-02', 4), 'breads/2': b('A2', 'a', 2, '2026-11-03', 3),
    'breads/3': b('B1', 'b', 3, '2026-11-04', 5), 'breads/4': b('B2', 'b', 4, '2026-11-05', 0),
    'breads/5': b('C', 'c', 5, '2026-11-20', 4), 'breads/6': b('D', 'd', 6, '2026-11-22', 4),
    'breads/7': b('E', 'e', 7, '2026-11-25', 4, false),
    'breads/8': b('F', 'f', 8, '2026-11-01', 0), 'breads/9': b('G', 'g', 9, '2026-11-30', 0, false)
  });
  const page = await open(t, { db });
  const names = () => page.locator('.gal .tile .meta b').allInnerTexts();
  const sortBy = (v) => field(page, 'Filter by').selectOption(v);
  await count(page.locator('.gal .tile'), 9);
  await sortBy('baked');
  assert.deepEqual(await names(), ['B1', 'A1', 'A2', 'B2', 'D', 'C', 'E', 'F', 'G']);
  await sortBy('rating');
  assert.deepEqual(await names(), ['B1', 'A1', 'D', 'C', 'E', 'A2', 'B2', 'F', 'G']);
  await page.getByRole('tab', { name: 'Recipes' }).click();
  assert.deepEqual(await names(), ['B', 'A', 'D', 'C', 'E', 'F', 'G']);
  await sortBy('baked');
  assert.deepEqual(await names(), ['B', 'A', 'D', 'C', 'E', 'F', 'G']);
});

test('each place proofed in is a row with its own time, set on a wheel', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'Name').fill('Overnight rolls');
  await line(page, 'Flour').getByLabel('Amount').fill('500');
  await program(page, 8, 'Dough').click();
  assert.equal(await field(page, 'Hours').inputValue() + ':' + await field(page, 'Minutes').inputValue(), '0:25', 'kneading');
  assert.equal(await proofTime(page, 'Bread machine').inputValue(), '65', 'the rise in the machine');
  const place = (n) => page.locator('.field', { has: page.locator('> .label', { hasText: /^Proofing$/ }) }).getByRole('button', { name: n, exact: true });
  const rows = () => page.locator('.prow').evaluateAll((list) => list.map((r) => r.querySelector('b').textContent + ' ' + r.querySelector('.drumface .now').textContent));

  // another place tapped adds a row after it, at that place's usual time; there is no separate second proof
  await place('Air fryer').click();
  assert.deepEqual(await rows(), ['Bread machine 1 h 5 min', 'Air fryer 1 h']);
  await place('Fridge').click();
  assert.deepEqual(await rows(), ['Bread machine 1 h 5 min', 'Air fryer 1 h', 'Fridge Overnight']);
  await count(page.getByRole('button', { name: 'Add proof' }), 0);
  assert.equal(await field(page, 'Hours').inputValue() + ':' + await field(page, 'Minutes').inputValue(), '0:25');
  // tapped again, a place goes with its row
  await place('Bread machine').click();
  assert.deepEqual(await rows(), ['Air fryer 1 h', 'Fridge Overnight']);

  // the time opens a wheel: the choice resting in the middle is the one chosen
  await page.locator('.prow', { hasText: 'Air fryer' }).locator('.drumface').click();
  const sheet = page.locator('.sheet');
  assert.equal(await sheet.locator('h2').innerText(), 'Air fryer');
  const wheel = sheet.getByRole('listbox', { name: 'Air fryer time' });
  assert.equal(await wheel.locator('.wopt.on').innerText(), '1 h');
  assert.deepEqual([await wheel.locator('.wopt').first().innerText(), await wheel.locator('.wopt').last().innerText()], ['–', 'Overnight'], 'Overnight is on the wheel');
  const row = await wheel.locator('.wopt').first().evaluate((el) => el.offsetHeight);
  assert.equal(Math.round(await wheel.evaluate((el) => el.scrollTop) / row), 12, 'it opens on the time it has');
  await wheel.evaluate((el, h) => { el.scrollTop = 9 * h; }, row);              // turned to the ninth step: 45 min
  await page.locator('.prow', { hasText: 'Air fryer' }).locator('.drumface .now', { hasText: /^45 min$/ }).waitFor();
  await wheel.getByRole('option', { name: '50 min', exact: true }).click();     // or a choice tapped
  await page.locator('.prow', { hasText: 'Air fryer' }).locator('.drumface .now', { hasText: /^50 min$/ }).waitFor();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await sheet.waitFor({ state: 'detached' });
  assert.deepEqual(await rows(), ['Air fryer 50 min', 'Fridge Overnight']);

  await save(page);
  await formGone(page);
  await page.locator('.gal .tile').click();
  const card = await page.locator('.bake').innerText();
  assert.match(card, /PROOFING\s+Air fryer\s+50 min/i);
  assert.match(card, /2ND PROOF\s+Fridge\s+Overnight/i);
  // and it reads back the same
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.deepEqual(await rows(), ['Air fryer 50 min', 'Fridge Overnight']);
  assert.equal(await proofTime(page, 'Fridge').inputValue(), 'overnight');
});

test('proofs saved before read as a row per place', async (t) => {
  const bake = (more) => Object.assign({ programs: [8], minutes: 25 }, more);
  const r = (name, n, b) => ({ name, ingredients: [{ group: 'flour', type: 'AP', amount: '500', unit: 'g' }], bake: b, method: '', source: '', link: '', parent: '', flag: '',
    originals: [], basedOn: null, line: 'r' + n, tweak: 1, createdAt: n, updatedAt: n });
  const page = await open(t, { db: {
    'recipes/r1': r('Baguette', 1, bake({ proof: ['machine', 'fridge'], proofMinutes: 60 })),
    'recipes/r2': r('Mantou', 2, bake({ proof: ['airfryer'], proofMinutes: 60, extraProofs: [{ proof: ['airfryer'], minutes: 60 }, { proof: ['machine'], minutes: 15 }] })),
    'breads/1': { name: 'Baguette', date: '2026-11-10', recipeId: 'r1', photos: [], photo: null, comments: '', notes: {}, ratings: {}, createdAt: 1, updatedAt: 1 },
    'breads/2': { name: 'Mantou', date: '2026-11-11', recipeId: 'r2', photos: [], photo: null, comments: '', notes: {}, ratings: {}, createdAt: 2, updatedAt: 2 }
  } });
  await page.locator('.gal .tile', { hasText: 'Baguette' }).click();
  assert.match(await page.locator('.bake').innerText(), /PROOFING\s+Bread machine\s+1 h\s+2ND PROOF\s+Fridge/i, 'one proof that listed two places: a proof each, the first keeping the time');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const rows = () => page.locator('.prow').evaluateAll((list) => list.map((x) => x.querySelector('b').textContent + ' ' + x.querySelector('.drumface .now').textContent));
  assert.deepEqual(await rows(), ['Bread machine 1 h', 'Fridge –']);
  // nothing was changed, so saving keeps it on the same tweak
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await count(page.locator('.rhead .pill'), 0);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('.gal .tile', { hasText: 'Mantou' }).click();
  assert.match(await page.locator('.bake').innerText(), /PROOFING\s+Air fryer\s+1 h\s+2ND PROOF\s+Air fryer\s+1 h\s+3RD PROOF\s+Bread machine\s+15 min/i);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.deepEqual(await rows(), ['Air fryer 1 h', 'Air fryer 1 h', 'Bread machine 15 min'], 'the same place twice stays as it was');
});

test('the country list shows five countries until it is opened', async (t) => {
  const r = (name, n, flag) => ({ name, ingredients: [{ group: 'flour', type: 'AP', amount: '500', unit: 'g' }], bake: { programs: [1], size: '1.5', minutes: 205 },
    method: '', source: '', link: '', parent: '', flag, originals: [], basedOn: null, line: 'r' + n, tweak: 1, createdAt: n, updatedAt: n });
  const db = {};
  // seven countries: China has three recipes, France two, the rest one each
  ['CN', 'CN', 'CN', 'FR', 'FR', 'CH', 'DE', 'IT', 'JP', 'US'].forEach((flag, i) => { db['recipes/' + (i + 1)] = r('Recipe ' + (i + 1), i + 1, flag); });
  const page = await open(t, { db });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const names = () => page.locator('.countries .cname').allInnerTexts();
  assert.deepEqual(await names(), ['China', 'France', 'Germany', 'Italy', 'Japan'], 'the first five in the chosen order');
  assert.equal(await page.locator('.places .cmore').innerText(), '+2');
  assert.equal(await page.locator('.places .lrow .n').innerText(), '0 / 10', 'the count still covers every country');
  await page.locator('.places').getByRole('button', { name: 'Show all' }).click();
  assert.deepEqual(await names(), ['China', 'France', 'Germany', 'Italy', 'Japan', 'Switzerland', 'United States']);
  await page.locator('.places').getByRole('button', { name: 'Show fewer' }).click();
  await count(page.locator('.countries .cname'), 5);
  // the order chosen decides which five
  await field(page, 'Sort countries').selectOption('az');
  assert.deepEqual(await names(), ['China', 'France', 'Germany', 'Italy', 'Japan']);
});

// ---------- achievements and celebrations ----------
// Three loaves from three countries, one of them rated five stars; a German recipe still to try.
const FEATS = (() => {
  const r = (name, n, flag, extra) => Object.assign({ name, ingredients: [{ group: 'flour', type: 'AP', amount: '500', unit: 'g' }], bake: { programs: [1], size: '1.5', minutes: 205 },
    method: '', source: 'Reddit', link: '', parent: '', flag, originals: [], basedOn: null, line: 'r' + n, tweak: 1, createdAt: n, updatedAt: n }, extra);
  const b = (name, rid, n, date, stars) => ({ name, date, recipeId: rid, photos: [{ full: 'seed' + n, thumb: 'seed' + n }], photo: null, comments: '', notes: { crust: '', crumb: '', taste: '' },
    ratings: { crust: stars, crumb: stars, taste: stars }, createdAt: n, updatedAt: n });
  return {
    'recipes/r1': r('Mantou', 1, 'CN'), 'recipes/r2': r('Baguette', 2, 'FR'), 'recipes/r3': r('Cinnamon Rolls', 3, 'US'), 'recipes/r4': r('Soft pretzels', 4, 'DE'),
    'breads/1': b('Mantou', 'r1', 1, '2026-11-10', 3), 'breads/2': b('Baguette', 'r2', 2, '2026-11-12', 4.5), 'breads/3': b('Cinnamon Rolls', 'r3', 3, '2026-11-15', 5)
  };
})();
const EARNED = ['Bakersfield, CA', 'Bing bing', 'Bread-y or not', 'Crumb club', 'Doughpamine', 'In crust we trust', 'Life is pain', 'Loaf at first sight',
  'Rising star', 'Roll with it', 'The best thing since sliced'];

test('achievements are listed on Stats: the earned with their day, the rest with how far along', async (t) => {
  const page = await open(t, { db: FEATS });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const box = page.locator('.awards'), rows = box.locator('.ach');
  assert.equal(await box.locator('.lrow .n').innerText(), '11 / 86', 'earned, of all there are');
  await count(rows, 5);
  assert.deepEqual(await rows.locator('b').allInnerTexts(), ['Roll with it', 'In crust we trust', 'Crumb club', 'Doughpamine', 'The best thing since sliced'],
    'the earned first, the latest on top');
  assert.match(await rows.first().innerText(), /Roll with it\s+Bake rolls\s+Nov 15/);
  assert.equal(await box.locator('.cmore').innerText(), '+81');

  await box.getByRole('button', { name: 'Show all' }).click();
  await count(rows, 86);
  assert.deepEqual((await box.locator('.ach:not(.locked) b').allInnerTexts()).sort(), EARNED);
  const row = (name) => box.locator('.ach', { has: page.locator('b', { hasText: new RegExp('^' + name + '$') }) });
  assert.match(await row('Doughmesticated').innerText(), /Bake 10 loaves\s+3 \/ 10/);
  assert.match(await row('Flour child').innerText(), /Use 5 lb of flour\s+3\.3 \/ 5/);
  assert.match(await row('Eat, pray, loaf').innerText(), /Bake from Italy, India and Southeast Asia\s+0 \/ 3/);
  assert.match(await row('Loafing around').innerText(), /Spend 24 hours baking\s+10 \/ 24/);
  assert.match(await row('Master baker').innerText(), /Earn 25 achievements\s+11 \/ 25/);
  assert.match(await row('Breddit').innerText(), /Bake 10 recipes from Reddit\s+3 \/ 10/);
  assert.match(await row('Gluten tag').innerText(), /Bake a bread from Germany$/);
  assert.equal(await row('Gluten tag').locator('.aemoji').innerText(), '\u{1F1E9}\u{1F1EA}');
  assert.equal(await row('Like naan other').count(), 1, 'the named countries are listed even with no recipe from them');
  await box.getByRole('button', { name: 'Show fewer' }).click();
  await count(rows, 5);

  // baking the German recipe earns its own: it moves up, with the day it was earned
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.locator('.rc').getByRole('button', { name: 'Bake this' }).click();
  await field(page, 'Date').fill('2026-11-20');
  await save(page);
  await formGone(page);
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await box.locator('.lrow .n').innerText(), '12 / 86');
  assert.match(await rows.first().innerText(), /Gluten tag\s+Bake a bread from Germany\s+Nov 20/);
});

test('a bread can be marked as gifted', async (t) => {
  const page = await open(t, { db: FEATS });
  await addBread(page);
  await field(page, 'Name').fill('For the neighbours');
  const gift = page.getByRole('button', { name: 'Gifted', exact: true });
  assert.equal(await gift.getAttribute('aria-pressed'), 'false');
  await gift.click();
  assert.equal(await gift.getAttribute('aria-pressed'), 'true');
  await field(page, 'Date').fill('2026-11-18');
  await snap(page);
  await save(page);
  await formGone(page);

  // the tile and the bread's page carry the gift
  const tile = page.locator('.gal .tile', { hasText: 'For the neighbours' });
  await count(tile.locator('.gift'), 1);
  await count(page.locator('.gal .tile .gift'), 1, 'only the one given away');
  await tile.click();
  await count(page.locator('.screen .date .gift'), 1);

  // a split copy starts ungifted; taking the gift back works too
  await page.getByRole('button', { name: 'Split' }).click();
  assert.equal(await page.getByRole('button', { name: 'Gifted', exact: true }).getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('heading', { name: 'Split bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Gifted', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();

  // it counts towards the gift achievements
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const box = page.locator('.awards');
  await box.getByRole('button', { name: 'Show all' }).click();
  const row = (name) => box.locator('.ach', { has: page.locator('b', { hasText: new RegExp('^' + name + '$') }) });
  assert.match(await row('Givers and bakers').innerText(), /Gift a bread\s+Nov 18/);
  assert.match(await row('Take my bread away').innerText(), /Gift 5 breads\s+1 \/ 5/);

  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await tile.click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Gifted', exact: true }).click();
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await count(page.locator('.screen .date .gift'), 0);
});

test('each photo keeps the stage it was taken at', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'Name').fill('Stage by stage');
  const stages = () => page.locator('.photos .pstage span').allInnerTexts();
  await field(page, 'Photo').setInputFiles(await picture(page, '#d9c7a0'));
  await page.locator('.photos .photo.has').nth(0).waitFor();
  assert.deepEqual(await stages(), ['Kneading'], 'the first photo of a bake');
  await field(page, 'Photo').setInputFiles([await picture(page, '#e3d3ae'), await picture(page, '#e8dcc0')]);
  await page.locator('.photos .photo.has').nth(2).waitFor();
  assert.deepEqual(await stages(), ['Kneading', 'Proofing', 'Proofed']);
  assert.deepEqual(await page.locator('.photos .pstage select').first().locator('option').allInnerTexts(), ['–', 'Kneading', 'Proofing', 'Proofed', 'Baked']);

  // a label can be changed, or taken off
  await page.locator('.photos .pstage select').nth(2).selectOption('bake');
  await page.locator('.photos .pstage select').nth(1).selectOption('');
  assert.deepEqual(await stages(), ['Kneading', '–', 'Baked']);
  await save(page);
  await formGone(page);

  // the bread's page shows each photo's stage
  await page.locator('.gal .tile').click();
  await count(page.locator('.screen .hero'), 3);
  assert.deepEqual(await page.locator('.screen .hero').evaluateAll((els) => els.map((el) => (el.querySelector('.stagechip') || {}).textContent || '')),
    ['Kneading', '', 'Baked']);

  // and they are still there to edit; a fourth photo is the baked loaf
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.deepEqual(await stages(), ['Kneading', '–', 'Baked']);
  await field(page, 'Photo').setInputFiles(await picture(page, '#c98a3f'));
  await page.locator('.photos .photo.has').nth(3).waitFor();
  assert.deepEqual(await stages(), ['Kneading', '–', 'Baked', 'Baked']);
  await page.locator('.photos .pstage select').nth(1).selectOption('proof');
  await page.locator('.photos .pstage select').nth(2).selectOption('proofed');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();

  // all four stages on one bread is an achievement
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await page.locator('.awards').getByRole('button', { name: 'Show all' }).click();
  assert.match(await page.locator('.awards .ach:not(.locked)', { hasText: 'Bake a leg' }).innerText(), /Photograph all 4 stages/);
});

test('what is already earned is celebrated once; a new bread is greeted, and what it earns springs up', async (t) => {
  const page = await open(t, { db: FEATS, fx: true });
  const card = page.locator('.unlock');
  await card.waitFor();
  assert.deepEqual((await card.locator('b').allInnerTexts()).sort(), EARNED, 'the first time: everything earned so far');
  assert.equal(await card.getAttribute('role'), 'status');
  await page.locator('.spark').first().waitFor({ state: 'attached' });
  await page.locator('.rainy').first().waitFor({ state: 'attached' });        // their emoji rain down behind it
  // it does not get in the way: what is beside it can still be tapped, and a tap sends it off
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await page.getByRole('heading', { name: 'Stats' }).waitFor();
  await card.click();
  await card.waitFor({ state: 'detached' });

  // not again, after a reload
  await page.reload();
  await page.locator('.awards').waitFor();
  await page.waitForTimeout(1900);
  await count(card, 0);

  // a new bread: sparks from its tile, its emoji floating up, then the card for what it earned
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.locator('.rc').getByRole('button', { name: 'Bake this' }).click();
  await field(page, 'Date').fill('2026-11-20');                  // not a day the calendar has an achievement for
  await save(page);
  await formGone(page);
  await page.locator('.spark').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('.floaty').innerText(), '\u{1F968}', 'a pretzel for the pretzels');
  await card.waitFor();
  assert.deepEqual(await card.locator('b').allInnerTexts(), ['Gluten tag']);
  assert.equal(await card.locator('i').innerText(), 'BAKE A BREAD FROM GERMANY');
  assert.equal(await card.locator('.uemoji').innerText(), '\u{1F1E9}\u{1F1EA}');
  await card.waitFor({ state: 'detached', timeout: 6000 });      // one card leaves by itself
});

test('a new recipe is greeted where it lands; photos get the little loaf at each stage; stars throw sparks', async (t) => {
  const page = await open(t, { fx: true });
  // a recipe typed in: its row on the To try list is marked and throws sparks
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await page.getByRole('button', { name: 'Type it in' }).click();
  await field(page, 'Name').fill('Focaccia');
  await save(page);
  await formGone(page);
  await page.locator('.rc.fresh[data-fresh="recipe"]').waitFor();
  await page.locator('.spark').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('.floaty').innerText(), '\u{1F4D6}');
  await page.locator('.spark').first().waitFor({ state: 'detached' });

  // photos, one at a time and then two together: kneading, proofing, shaped, baked
  await addBread(page);
  await field(page, 'Name').fill('Stages');
  const stage = (n) => page.locator('.stagefx.s' + n);
  await field(page, 'Photo').setInputFiles(await picture(page, '#d9c7a0'));
  await stage(1).waitFor({ state: 'attached' });
  await field(page, 'Photo').setInputFiles(await picture(page, '#e3d3ae'));
  await stage(2).waitFor({ state: 'attached' });
  await field(page, 'Photo').setInputFiles([await picture(page, '#e8dcc0'), await picture(page, '#c98a3f')]);
  await stage(3).waitFor({ state: 'attached' });
  await stage(4).waitFor({ state: 'attached' });
  await count(page.locator('.photos .photo.has'), 4);
  await stage(4).waitFor({ state: 'detached', timeout: 4000 });
  await count(page.locator('.stagefx'), 0, 'they leave by themselves');

  // a star picked pops and throws sparks; taking the rating back does not
  await page.locator('.spark').first().waitFor({ state: 'detached' }).catch(() => {});
  await page.getByRole('group', { name: 'Taste' }).getByRole('button', { name: '5 of 5' }).click();
  await page.locator('.spark').first().waitFor({ state: 'attached' });
  assert.ok(await page.locator('.spark').count() >= 16, 'five stars throw the most');
  await page.locator('.spark').first().waitFor({ state: 'detached' });
  await page.getByRole('group', { name: 'Taste' }).getByRole('button', { name: '5 of 5' }).click();
  await page.waitForTimeout(150);
  await count(page.locator('.spark'), 0);

  // five stars for all three: the whole card throws stars
  for (const g of ['Crust', 'Crumb']) {
    await page.getByRole('group', { name: g }).getByRole('button', { name: '5 of 5' }).click();
    await page.locator('.spark').first().waitFor({ state: 'detached' });
  }
  await page.getByRole('group', { name: 'Taste' }).getByRole('button', { name: '5 of 5' }).click();
  await page.locator('.spark.em').first().waitFor({ state: 'attached' });
  assert.ok(await page.locator('.spark').count() >= 30);
  await page.locator('.spark').first().waitFor({ state: 'detached' });

  // changing a photo's stage shows the loaf at that stage; marking a gift throws sparks
  await page.locator('.photos').scrollIntoViewIfNeeded();
  await page.locator('.photos .pstage select').first().selectOption('proofed');
  await stage(3).waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Gifted', exact: true }).click();
  await page.locator('.spark.em').first().waitFor({ state: 'attached' });
  await page.locator('.spark').first().waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Gifted', exact: true }).click();
  await page.waitForTimeout(150);
  await count(page.locator('.spark'), 0, 'taking it back is quiet');
});

test('numbers on Stats run up to their value', async (t) => {
  const page = await open(t, { db: Object.assign({ 'meta/achievements': { seen: Object.fromEntries(['loaves-1', 'rolls', 'rated-4', 'crust-5', 'crumb-5', 'taste-5', 'rated-5', 'first-5', 'country-CN', 'country-FR', 'country-US'].map((id) => [id, '2026-11-28'])) } }, FEATS), fx: true });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const loaves = page.locator('.stat', { has: page.locator('.label', { hasText: /Loaves$/i }) }).locator('b');
  const seen = new Set();
  for (let i = 0; i < 12; i++) { seen.add(await loaves.innerText()); await page.waitForTimeout(60); }
  await page.waitForTimeout(500);
  assert.equal(await loaves.innerText(), '3');
  assert.equal(await page.locator('.stat', { has: page.locator('.label', { hasText: /Flour used$/i }) }).locator('b').first().innerText(), '3.3 lb');
  assert.equal(await page.locator('.stat b.avg').innerText(), '4.2');
  assert.ok(seen.size > 1, 'it passed through other numbers on the way: ' + Array.from(seen).join(', '));
  await count(page.locator('.unlock'), 0, 'nothing new to celebrate');
});

test('with less motion asked for, nothing flies but the card still shows', async (t) => {
  const page = await open(t, { db: FEATS, fx: true, reducedMotion: true });
  const card = page.locator('.unlock');
  await card.waitFor();
  assert.equal((await card.locator('b').allInnerTexts()).length, EARNED.length);
  await count(page.locator('.spark'), 0);
  assert.equal(await card.evaluate((el) => getComputedStyle(el).opacity), '1');
  await card.click();
  await card.waitFor({ state: 'detached' });
  await addBread(page);
  await field(page, 'Photo').setInputFiles(await picture(page, '#d9c7a0'));
  await page.locator('.photos .photo.has').waitFor();
  await page.getByRole('group', { name: 'Taste' }).getByRole('button', { name: '5 of 5' }).click();
  await page.waitForTimeout(400);
  await count(page.locator('.spark, .stagefx, .floaty, .rainy'), 0);
  // nothing pops out of a choice, no ring, and the page opens and closes at once
  await program(page, 9, 'Jam').click();
  await page.waitForTimeout(200);
  await count(page.locator('.puff, .ringfx, .peek'), 0);
  assert.equal(await page.locator('.screen').getAttribute('style'), null, 'it does not open out of the tap');
  // and numbers are simply there
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await count(page.locator('.screen'), 0);
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await page.locator('.stat', { has: page.locator('.label', { hasText: /Loaves$/i }) }).locator('b').innerText(), '3');
  const globe = page.locator('.stat', { has: page.locator('.label', { hasText: /Countries$/i }) }).first().locator('.em');
  const face = await globe.innerText();
  await page.waitForTimeout(1700);
  assert.equal(await globe.innerText(), face, 'the globe keeps still');
});

// ---------- a third round of motion ----------
// Every achievement already celebrated, so no card comes up unless a flow is about one.
require('../../data/machine.js');
require('../../js/util.js');
require('../../js/achievements.js');
const EVERY_ID = globalThis.LGT.achievements.evaluate({ loaves: [], flour: [], time: [], recipes: [] }).map((a) => a.id);
const celebrated = (but = []) => ({ 'meta/achievements': { seen: Object.fromEntries(EVERY_ID.filter((id) => but.indexOf(id) < 0).map((id) => [id, '2026-11-28'])) } });
const CALM = Object.assign({}, FEATS, celebrated());

test('the title arrives a word at a time; the tab bar\'s pill follows the tab; pages open out of the tap and take a moment to leave', async (t) => {
  const page = await open(t, { db: CALM, fx: true });
  const title = page.locator('.top h1');
  await title.waitFor();
  assert.equal(await title.innerText(), "Let's Get This");
  assert.match(await title.getAttribute('class'), /hello/);
  await count(title.locator('span'), 3);
  await page.locator('.puff').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.puff').innerText(), '\u{1F35E}', 'what the name is after pops out of the end of it');

  // the pill is under the tab chosen, and the tab's page comes in from its side
  const pill = page.locator('.tabind'), at = () => pill.evaluate((el) => el.style.getPropertyValue('--at').trim());
  assert.equal(await at(), '0');
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await at(), '2');
  assert.match(await page.locator('.main').getAttribute('class'), /from-right/);
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  assert.equal(await at(), '1');
  assert.match(await page.locator('.main').getAttribute('class'), /from-left/);
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  assert.doesNotMatch(await title.getAttribute('class'), /hello/, 'the title is only greeted once');

  // a page opens out of the tile that was tapped
  const tile = page.locator('.gal .tile', { hasText: 'Baguette' });
  const box = await tile.boundingBox();
  await tile.click();
  const screen = page.locator('.screen');
  await screen.waitFor();
  const from = await screen.evaluate((el) => [parseFloat(el.style.getPropertyValue('--ox')), parseFloat(el.style.getPropertyValue('--oy'))]);
  assert.ok(from[0] >= box.x && from[0] <= box.x + box.width && from[1] >= box.y && from[1] <= box.y + box.height, 'from inside the tile: ' + from);
  // closing it: it is still there for a moment, on its way out, and no longer in the way
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('.screen.leaving').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.screen.leaving').evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
  await screen.waitFor({ state: 'detached' });

  // a photo opened whole grows from where it was tapped; the + button throws a ring
  await tile.click();
  await page.locator('.hero').click();
  assert.match(await page.locator('.viewer').getAttribute('style'), /--ox:/);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await screen.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('.ringfx').waitFor({ state: 'attached' });
  await page.locator('.ringfx').waitFor({ state: 'detached' });
  await page.getByRole('menuitem', { name: 'Recipe' }).waitFor();
});

test('a new loaf is baked on its tile before the sparks; a dough only rises; a plan is not baked', async (t) => {
  const page = await open(t, { db: CALM, fx: true });
  await page.locator('.gal .tile').first().waitFor();
  const lapse = (n) => page.locator('.stagefx.lapse.s' + n);
  async function add(name, more) {
    await addBread(page);
    await field(page, 'Name').fill(name);
    await field(page, 'Date').fill('2026-11-20');
    await more();
    await save(page);
  }
  // baked in the machine: kneaded, risen, scored, golden, and only then the sparks and its emoji
  await add('Sandwich loaf', () => program(page, 1, 'White').click());
  for (const n of [1, 2, 3, 4]) await lapse(n).waitFor({ state: 'attached' });
  await count(page.locator('.floaty'), 0);
  await page.locator('.floaty').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.floaty').innerText(), '\u{1F35E}');
  await page.locator('.stagefx').waitFor({ state: 'detached' });
  await page.locator('.spark').first().waitFor({ state: 'detached' });

  // a dough: kneaded and risen, no further
  await add('Pizza dough', () => program(page, 8, 'Dough').click());
  await lapse(2).waitFor({ state: 'attached' });
  await page.locator('.floaty').waitFor({ state: 'attached' });
  await count(page.locator('.stagefx.lapse.s3, .stagefx.lapse.s4'), 0);
  await page.locator('.stagefx').waitFor({ state: 'detached' });
  await page.locator('.spark').first().waitFor({ state: 'detached' });

  // not baked yet: greeted, but nothing is baked on it
  await add('Someday loaf', () => page.getByRole('button', { name: 'No date' }).click());
  await page.locator('.floaty').waitFor({ state: 'attached' });
  await count(page.locator('.stagefx'), 0);
});

test('one achievement\'s card has rays, and leaves into the Stats tab; over an open page it fades', async (t) => {
  const page = await open(t, { db: Object.assign({}, FEATS, celebrated(['rolls'])), fx: true });
  const card = page.locator('.unlock');
  await card.waitFor();
  assert.deepEqual(await card.locator('b').allInnerTexts(), ['Roll with it']);
  assert.notEqual(await card.locator('.uemoji').evaluate((el) => getComputedStyle(el, '::before').content), 'none', 'rays behind its emoji');
  await card.click();
  assert.match(await card.getAttribute('class'), /fly/);
  await card.waitFor({ state: 'detached' });
  await page.locator('.tabbar .tab[data-tab="stats"] .icon.hop').waitFor();
  await page.locator('.spark').first().waitFor({ state: 'attached' });

  // with a page open, the tab cannot be seen: the card just fades
  await page.evaluate(() => { const db = JSON.parse(localStorage.getItem('lgt-dev-db')); delete db['meta/achievements'].seen.rolls; localStorage.setItem('lgt-dev-db', JSON.stringify(db)); });
  await page.reload();
  await page.locator('.gal .tile').first().click();
  await card.waitFor();
  await card.click();
  assert.match(await card.getAttribute('class'), /out/);
  await card.waitFor({ state: 'detached' });
});

test('the form answers: a choice throws its emoji, a time that fills itself in flashes, flour where something is removed', async (t) => {
  const page = await open(t, { db: CALM, fx: true });
  await addBread(page);
  const puff = page.locator('.puff'), gone = () => count(puff, 0);
  const puffed = async (emoji) => {
    await puff.last().waitFor({ state: 'attached' });
    assert.equal(await puff.last().innerText(), emoji);
  };
  await gone();                                                               // the title's own bread has left
  // the name's emoji follows what is typed
  const mark = page.locator('.lmark');
  await count(mark, 0);
  await field(page, 'Name').fill('Baguette');
  assert.equal(await mark.innerText(), '\u{1F956}');
  await field(page, 'Name').fill('Soft pretzels');
  assert.equal(await mark.innerText(), '\u{1F968}');
  await field(page, 'Name').fill('');
  await count(mark, 0);
  await field(page, 'Name').fill('Jam loaf');

  // a program: its emoji, and the time it brings flashes; a time typed in does not
  await program(page, 9, 'Jam').click();
  await puffed('\u{1F353}');
  await page.locator('#f-hours.filled').waitFor();
  await page.locator('#f-minutes.filled').waitFor();
  assert.equal(await field(page, 'Hours').inputValue(), '1');
  await count(page.locator('.filled'), 0);                                     // the flash passes
  await gone();
  await field(page, 'Hours').fill('2');
  await page.waitForTimeout(150);
  await count(page.locator('.filled'), 0);
  await program(page, 9, 'Jam').click();                                       // taken back: nothing pops
  await page.waitForTimeout(150);
  await gone();
  // Dough brings its 25 minutes and the proof in the machine: both flash
  await program(page, 8, 'Dough').click();
  await puffed('\u{1F963}');
  await page.locator('.prow .drum.filled').waitFor();
  assert.equal(await proofTime(page, 'Bread machine').inputValue(), '65');
  await gone();
  // proofing in the fridge: a snowflake
  await page.getByRole('button', { name: 'Fridge', exact: true }).click();
  await puffed('❄️');
  await gone();

  // an ingredient chip throws what it adds; a row removed leaves a puff of flour
  await chip(page, 'Dairy').click();
  await puffed('\u{1F95B}');
  await gone();
  await line(page, 'Dairy').getByRole('button', { name: 'Remove' }).click();
  await page.locator('.spark.dot').first().waitFor({ state: 'attached' });
  await count(line(page, 'Dairy'), 0);
  await page.locator('.spark.dot').first().waitFor({ state: 'detached' });
  // a photo removed, the same
  await field(page, 'Photo').setInputFiles(await picture(page, '#c98a3f'));
  await page.locator('.photos .photo.has').waitFor();
  await page.locator('.stagefx').waitFor({ state: 'detached' });
  await page.locator('.spark').first().waitFor({ state: 'detached' }).catch(() => {});
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await page.locator('.spark.dot').first().waitFor({ state: 'attached' });
  await count(page.locator('.photos .photo.has'), 0);
});

test('Stats is alive: the globe turns, a locked achievement shakes its head, one nearly earned catches the light', async (t) => {
  const more = Object.assign({}, CALM, { 'breads/4': Object.assign({}, FEATS['breads/1'], { date: '2026-11-16', createdAt: 4, updatedAt: 4 }) });
  const page = await open(t, { db: more, fx: true });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  for (const how of ['sway', 'bob', 'flip', 'beat', 'twinkle', 'tick', 'tilt']) await page.locator('.stat .label .em.' + how).first().waitFor();
  const globe = page.locator('.stat', { has: page.locator('.label', { hasText: /Countries$/i }) }).first().locator('.em');
  const faces = new Set();
  for (let i = 0; i < 8; i++) { faces.add(await globe.innerText()); await page.waitForTimeout(450); }
  assert.ok(faces.size >= 2, 'the globe shows more than one face: ' + Array.from(faces).join(' '));

  const box = page.locator('.awards');
  await box.getByRole('button', { name: 'Show all' }).click();
  const row = (name) => box.locator('.ach', { has: page.locator('b', { hasText: new RegExp('^' + name + '$') }) });
  // four loaves of 500 g: 4.4 lb of the 5 for Flour child
  assert.match(await row('Flour child').innerText(), /4\.4 \/ 5/);
  await row('Flour child').locator('.bar.near').waitFor();
  await count(row('Doughmesticated').locator('.bar.near'), 0);
  await row('Doughmesticated').click();
  await row('Doughmesticated').locator('.aemoji.nope').waitFor();
});

test('recipes arrive in turn; a sheet slides away; a label\'s recipes come in from the side of the arrow', async (t) => {
  const r = (name, n, parent) => Object.assign({}, FEATS['recipes/r1'], { name, parent, line: 'r' + n, createdAt: n, updatedAt: n });
  const db = Object.assign({}, celebrated(), { 'recipes/r1': r('Mantou', 1, 'Mantou'), 'recipes/r2': r('Milk Mantou', 2, 'Mantou'), 'recipes/r3': r('Brioche', 3, ''),
    'breads/1': FEATS['breads/1'] });
  const page = await open(t, { db, fx: true });
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.locator('.list.arriving .rc').first().waitFor();
  await count(page.locator('.list.arriving'), 0);                             // ...and then they have arrived
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.locator('.list.arriving .rc').first().waitFor();
  await count(page.locator('.list.arriving'), 0);

  // the Add recipe sheet, tapped away: it slides down before it goes
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await page.locator('.sheet').waitFor();
  await page.mouse.click(195, 60);
  await page.locator('.dim.closing').waitFor({ state: 'attached' });
  await page.locator('.dim').waitFor({ state: 'detached' });

  // a label with two recipes (it opens on the one baked, the older of the two): each comes in
  // from the side of the arrow pressed
  await page.getByRole('tab', { name: /Baked/ }).click();
  await page.locator('.rc .open').click();
  await page.getByRole('button', { name: 'Previous recipe' }).click();
  await page.locator('.page.dir-prev .linepane').waitFor();
  assert.match(await page.locator('.linepane').innerText(), /Milk Mantou$/);
  await page.getByRole('button', { name: 'Next recipe' }).click();
  await page.locator('.page.dir-next .linepane').waitFor();
  assert.doesNotMatch(await page.locator('.linepane').innerText(), /Milk/);
});

test('a pastry looks over the tab bar once the app has been open a while; it can be caught', async (t) => {
  const page = await open(t, { db: CALM, fx: true });
  await page.locator('.gal .tile').first().waitFor();
  // not while a page is open on top
  await addBread(page);
  assert.equal(await page.evaluate(() => window.LGT.fx.peek('\u{1F950}')), false);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator('.screen').waitFor({ state: 'detached' });
  // by itself, some seconds after opening: it sits just behind the tab bar
  const pastry = page.locator('.peek');
  await pastry.waitFor({ timeout: 20000 });
  await page.waitForTimeout(900);                                             // up, and looking about
  const bar = await page.locator('.tabbar').boundingBox(), box = await pastry.boundingBox();
  assert.ok(box.y < bar.y && box.y + box.height > bar.y - 44, 'looking over the bar: ' + JSON.stringify(box));
  assert.equal(await pastry.evaluate((el) => Number(getComputedStyle(el).zIndex) < Number(getComputedStyle(document.querySelector('.tabbar')).zIndex)), true);
  await pastry.waitFor({ state: 'detached', timeout: 6000 });
  // caught: it bursts, and a few more fall
  assert.equal(await page.evaluate(() => window.LGT.fx.peek('\u{1F950}')), true);
  await page.waitForTimeout(900);
  const at = await pastry.boundingBox();                                      // it never holds still, so tap where it is
  await page.mouse.click(at.x + at.width / 2, at.y + 14);
  await count(pastry, 0);
  await page.locator('.spark.em').first().waitFor({ state: 'attached' });
  await page.locator('.rainy').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('.rainy').first().innerText(), '\u{1F950}');
  await count(page.locator('.screen'), 0, 'the tap went to the pastry, not to what is under it');
});

test('a day worth marking: its emoji fall once when the app is opened that day', async (t) => {
  const page = await open(t, { db: CALM, fx: true, now: '2026-12-25T10:00:00' });
  await page.locator('.rainy').first().waitFor({ state: 'attached' });
  const fell = new Set(await page.locator('.rainy').allInnerTexts());
  assert.ok(fell.has('❄️') || fell.has('\u{1F384}'), 'snow or a tree: ' + Array.from(fell).join(' '));
  await count(page.locator('.unlock'), 0);
  await page.locator('.rainy').first().waitFor({ state: 'detached', timeout: 6000 });
  // opened again the same day: not again
  await page.reload();
  await page.locator('.gal .tile').first().waitFor();
  await page.waitForTimeout(1800);
  await count(page.locator('.rainy'), 0);
});

test('the day of the first loaf is marked a year on; an ordinary day is not', async (t) => {
  const page = await open(t, { db: CALM, fx: true, now: '2027-11-10T09:00:00' });
  await page.locator('.rainy').first().waitFor({ state: 'attached' });
  assert.ok((await page.locator('.rainy').allInnerTexts()).some((e) => e === '\u{1F382}'), 'a cake among them');
  const other = await open(t, { db: CALM, fx: true, now: '2027-11-11T09:00:00' });
  await other.locator('.gal .tile').first().waitFor();
  await other.waitForTimeout(1800);
  await count(other.locator('.rainy'), 0);
});

// ---------- the + button, Tangzhong, eggs, a parent's defaults ----------
/** The + button, then Recipe: the new recipe form. */
async function addRecipe(page) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Recipe' }).click();
  await page.getByRole('heading', { name: 'New recipe' }).waitFor();
}

// A 1×1 JPEG, standing in for a photo in the Drive folder.
const TINY_JPEG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const INBOX_HEAD = ['added', 'type', 'name', 'recipe', 'images', 'source', 'link', 'notes', 'imported'];
const INBOX_RECIPE = JSON.stringify({ ingredients: [
  { group: 'flour', type: 'Bread', amount: '300', unit: 'g', note: '' },
  { group: 'water', type: 'Warm', amount: '180', unit: 'g', note: '' },
  { group: 'yeast', type: 'Instant', amount: '4', unit: 'g', note: '' },
  { group: 'salt', type: '', amount: '6', unit: 'g', note: '' }
], ovenTemp: 425, ovenMinutes: 30, crust: '', method: 'Mix.\nBake.' });

test('the Inbox: rows from the sheet open in Check recipe with their photos, and are marked once saved or skipped', async (t) => {
  const page = await open(t, {
    db: { 'meta/inbox': { sheet: 'sheet-1', tab: 'Inbox', images: 'folder-1' } },
    inbox: {
      values: [
        INBOX_HEAD,
        ['2026-01-01', 'recipe', 'Example loaf', INBOX_RECIPE, '', '', '', '', 'example'],
        ['2026-01-02', 'recipe', 'Test boule', INBOX_RECIPE, 'boule_1.jpg', 'Reddit', 'https://example.com/boule', '', ''],
        ['2026-01-03', 'recipe', 'Skip me', INBOX_RECIPE, '', '', '', '', '']
      ],
      images: { 'boule_1.jpg': TINY_JPEG }
    }
  });
  const add = page.getByRole('button', { name: 'Add', exact: true }), menu = page.getByRole('menu');
  await add.click();
  const item = menu.getByRole('menuitem', { name: /^Inbox/ });
  await item.waitFor();
  assert.equal((await item.innerText()).replace(/\s+/g, ' ').trim(), 'Inbox 2');
  await item.click();
  const sheet = page.locator('.sheet');
  await sheet.getByRole('heading', { name: 'Inbox' }).waitFor();
  await count(sheet.locator('.inboxrow'), 2);

  // skipping one marks it in the sheet
  await sheet.locator('.inboxrow', { hasText: 'Skip me' }).getByRole('button', { name: 'Skip', exact: true }).click();
  await count(sheet.locator('.inboxrow'), 1);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('lgt-dev-inbox')).values[3][8] === 'skipped');

  // opening one fills Check recipe, photo included
  await sheet.locator('.inboxrow', { hasText: 'Test boule' }).locator('.opt').click();
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor();
  assert.equal(await field(page, 'Name').inputValue(), 'Test boule');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '300');
  await save(page);
  await formGone(page);
  await page.waitForFunction(() => /^\d{4}-\d{2}-\d{2}$/.test(JSON.parse(localStorage.getItem('lgt-dev-inbox')).values[2][8]));
  const saved = await page.evaluate(() => Object.keys(window.__lgtDev.data).filter((k) => k.startsWith('recipes/')).map((k) => window.__lgtDev.data[k]));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, 'Test boule');
  assert.equal(saved[0].link, 'https://example.com/boule');
  assert.equal(saved[0].source, 'Reddit');
  assert.equal(saved[0].originals.length, 1);

  // nothing left waiting: the + button is back to its two choices
  await add.click();
  await menu.waitFor();
  await page.waitForTimeout(200);
  assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Recipe', 'Bake']);
});

test('an Inbox row named like a saved recipe asks first; Overwrite fills that recipe and its breads stay on it', async (t) => {
  const page = await open(t, {
    db: {
      'meta/inbox': { sheet: 'sheet-1', tab: 'Inbox', images: 'folder-1' },
      'recipes/s1': { name: 'Test Boule', ingredients: [{ group: 'flour', type: 'AP', amount: '100', unit: 'g' }],
        bake: { programs: [8], proof: ['fridge'], proofOvernight: true }, method: '', source: '', link: '', parent: 'Boules', flag: 'FR',
        line: 's1', tweak: 1, originals: [], basedOn: null, createdAt: 1, updatedAt: 1 },
      'breads/b1': { name: 'Test Boule', date: '2026-01-05', recipeId: 's1', photos: [], photo: null, comments: '',
        notes: { crust: '', crumb: '', taste: '' }, ratings: { crust: 4, crumb: 4, taste: 4 }, createdAt: 2, updatedAt: 2 }
    },
    inbox: { values: [INBOX_HEAD, ['2026-01-06', 'recipe', 'test boule', INBOX_RECIPE, '', 'ChatGPT', '', '', '']], images: {} }
  });
  const add = page.getByRole('button', { name: 'Add', exact: true }), menu = page.getByRole('menu');
  await add.click();
  await menu.getByRole('menuitem', { name: /^Inbox/ }).click();
  await page.locator('.sheet .inboxrow .opt').click();
  const ask = page.getByRole('alertdialog');
  await ask.getByRole('heading', { name: 'Overwrite Test Boule?' }).waitFor();
  assert.deepEqual(await ask.getByRole('button').allInnerTexts(), ['New recipe', 'Overwrite']);
  await ask.getByRole('button', { name: 'Overwrite' }).click();
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor();
  assert.equal(await field(page, 'Name').inputValue(), 'Test Boule');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '300');
  await save(page);
  await formGone(page);
  await page.waitForFunction(() => /^\d{4}-/.test(JSON.parse(localStorage.getItem('lgt-dev-inbox')).values[1][8]));
  const data = await page.evaluate(() => window.__lgtDev.data);
  const recipes = Object.keys(data).filter((k) => k.startsWith('recipes/'));
  assert.deepEqual(recipes, ['recipes/s1'], 'no new recipe');
  const r = data['recipes/s1'];
  assert.equal(r.ingredients.find((i) => i.group === 'flour').amount, '300');
  assert.equal(r.method, 'Mix.\nBake.');
  assert.equal(r.bake.ovenTemp, 425);
  assert.deepEqual(r.bake.proof, ['fridge'], 'its proofs stay');
  assert.equal(r.parent, 'Boules');
  assert.equal(r.flag, 'FR');
  assert.equal(data['breads/b1'].recipeId, 's1');
});

test('the + button offers Recipe or Bake; a new recipe can add its bake', async (t) => {
  const page = await open(t);
  const add = page.getByRole('button', { name: 'Add', exact: true }), menu = page.getByRole('menu');
  await add.click();
  assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Recipe', 'Bake']);
  assert.equal(await add.getAttribute('aria-expanded'), 'true');
  await page.mouse.click(120, 300);                                           // tapped away
  await count(menu, 0);
  await add.click();
  await menu.waitFor();
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await count(menu, 0);
  // with nothing saved yet, Bake is a blank bread
  await add.click();
  await menu.getByRole('menuitem', { name: 'Bake' }).click();
  await page.getByRole('heading', { name: 'New bread' }).waitFor();
  await count(page.locator('.sheet'), 0);
  await page.getByRole('button', { name: 'Cancel' }).click();

  // Recipe, saved as it is: a recipe to try and no bread
  await addRecipe(page);
  await field(page, 'Name').fill('Brioche');
  await line(page, 'Flour').getByLabel('Amount').fill('400');
  const also = page.getByRole('checkbox', { name: 'Add bake' });
  assert.equal(await also.isChecked(), false);
  await save(page);
  await formGone(page);
  await count(page.locator('.gal .tile'), 0);

  // Recipe with Add bake ticked: it is saved, and the bread form opens on it
  await addRecipe(page);
  await field(page, 'Name').fill('Challah');
  await line(page, 'Flour').getByLabel('Amount').fill('500');
  await page.locator('.check').click();
  assert.equal(await also.isChecked(), true);
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor();
  await count(page.getByRole('heading', { name: 'New recipe' }), 0);
  assert.equal(await field(page, 'Name').inputValue(), 'Challah');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '500');
  await snap(page);
  await save(page);
  await formGone(page);
  await count(page.locator('.gal .tile'), 1);
  assert.match(await page.locator('.gal .tile').innerText(), /Challah/);

  // Bake: the saved recipes first; choosing one fills the bread form from it
  await add.click();
  await menu.getByRole('menuitem', { name: 'Bake' }).click();
  const sheet = page.locator('.sheet');
  assert.equal(await sheet.locator('h2').innerText(), 'Recipes');
  assert.deepEqual((await sheet.locator('.opt').allInnerTexts()).map((x) => x.split('\n')[0]), ['Challah', 'Brioche']);
  await sheet.locator('.opt', { hasText: 'Brioche' }).click();
  await count(sheet, 0);
  assert.equal(await field(page, 'Name').inputValue(), 'Brioche');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '400');
  await save(page);
  await formGone(page);
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  assert.match(await page.getByRole('tab', { name: /Baked/ }).innerText(), /2/);
  await count(page.getByRole('tab', { name: /To try/ }).locator('small'), 0);
});

test('a new recipe can be read from a photo, and baked in the same go', async (t) => {
  const page = await open(t);
  await addRecipe(page);
  await field(page, 'From photo').setInputFiles(await picture(page, '#eee', 900, 1200));
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor();
  const checking = page.locator('.screen').last();
  assert.equal(await checking.getByLabel('Name', { exact: true }).inputValue(), 'Everyday white loaf');
  await count(checking.locator('.quick'), 0, 'the form being checked has no From photo of its own');
  await checking.locator('.check').click();
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor();
  await count(page.getByRole('heading', { name: /recipe$/ }), 0, 'both recipe forms have closed');
  assert.equal(await field(page, 'Name').inputValue(), 'Everyday white loaf');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '2 7/8');
  await save(page);
  await formGone(page);
  await count(page.locator('.gal .tile'), 1);
});

test('Tangzhong adds its two rows in gray; a second dairy row is butter', async (t) => {
  const page = await open(t);
  await addRecipe(page);
  await field(page, 'Name').fill('Milk bread');
  const box = page.locator('.partbox'), amounts = box.getByLabel('Amount');
  await count(box, 0);
  await chip(page, 'Tangzhong').click();
  assert.equal(await box.locator('.phead b').innerText(), 'Tangzhong');
  assert.deepEqual(await box.locator('.grow > b').allInnerTexts(), ['Flour', 'Dairy']);
  assert.deepEqual(await box.getByLabel('Type').evaluateAll((l) => l.map((x) => x.value)), ['Bread', 'Milk']);
  assert.deepEqual(await amounts.evaluateAll((l) => l.map((x) => x.value)), ['20', '100']);
  assert.deepEqual(await box.getByLabel('Unit').evaluateAll((l) => l.map((x) => x.value)), ['g', 'g']);
  assert.deepEqual(await amounts.evaluateAll((l) => l.map((x) => x.classList.contains('hint'))), [true, true], 'gray until changed');
  await count(chip(page, 'Tangzhong'), 0, 'one tangzhong to a recipe');
  await amounts.first().fill('25');
  assert.deepEqual(await amounts.evaluateAll((l) => l.map((x) => x.classList.contains('hint'))), [false, true]);

  // the main dough: flour, then dairy twice (milk, then butter; the tangzhong's milk does not count)
  const main = page.locator('.group > .grow');
  await main.filter({ has: page.locator('> b', { hasText: /^Flour$/ }) }).getByLabel('Amount').fill('300');
  await chip(page, 'Dairy').click();
  await chip(page, 'Dairy').click();
  const dairy = main.filter({ has: page.locator('> b', { hasText: /^Dairy$/ }) });
  assert.deepEqual(await dairy.getByLabel('Type').evaluateAll((l) => l.map((x) => x.value)), ['Milk', 'Butter']);
  await dairy.getByLabel('Amount').first().fill('110');
  await dairy.getByLabel('Amount').nth(1).fill('30');
  await page.locator('.check').click();
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor();
  assert.deepEqual(await page.locator('.partbox').getByLabel('Amount').evaluateAll((l) => l.map((x) => [x.value, x.classList.contains('hint')])),
    [['25', false], ['100', false]], 'saved as they stood');
  await field(page, 'Date').fill('2026-11-20');
  await save(page);
  await formGone(page);

  // on the card the tangzhong comes first, under its name; in a summary it is one word
  await page.locator('.gal .tile').click();
  assert.match(await page.locator('.ings').innerText(), /^TANGZHONG\s+Bread flour\s+25 g\s+Milk\s+100 g\s+AP flour\s+300 g\s+Milk\s+110 g\s+Butter\s+30 g/i);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  assert.match(await page.locator('.rc .body').innerText(), /^Tangzhong · AP flour 300 g · Milk 110 g · Butter 30 g/);
  // its flour is flour used: 325 g
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await page.locator('.stat', { has: page.locator('.label', { hasText: /Flour used$/i }) }).locator('b').first().innerText(), '0.7 lb');

  // taken away whole from its heading
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Tangzhong' }).click();
  await count(page.locator('.partbox'), 0);
  await count(chip(page, 'Tangzhong'), 1);
});

test('names saved before are read her way: Egg, Milk powder, Cinnamon, hot water as Water', async (t) => {
  const ing = (group, type, amount, unit) => ({ group, type, amount, unit, note: '' });
  const page = await open(t, { db: {
    'recipes/r1': { name: 'Raisin bread', ingredients: [ing('flour', 'Bread', '300', 'g'), ing('dairy', 'Powdered skim milk', '15', 'g'), ing('other', 'Egg', '1', ''),
      ing('other', 'Egg wash', '1', ''), ing('other', 'Ground cinnamon', '10', 'g'), ing('other', 'Hot water', '120', 'g'), ing('other', 'Gluten', '1', 'tsp'),
      ing('other', 'Tangzhong', '120', 'g'), ing('other', 'Raisins', '80', 'g')],
      bake: { programs: [5], size: '1.5', minutes: 200 }, method: '', source: '', link: '', parent: '', flag: '', originals: [], basedOn: null, line: 'r1', tweak: 1, createdAt: 1, updatedAt: 1 }
  } });
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.locator('.rc .open').click();
  const card = await page.locator('.ings').innerText();
  for (const want of ['Milk powder', 'Egg\n', 'Egg wash', 'Cinnamon', 'Hot water', 'Gluten', 'Tangzhong', 'Raisins']) assert.ok(card.includes(want), want + '\n' + card);
  assert.doesNotMatch(card, /Powdered skim|Ground cinnamon/);

  // in the form: eggs under Egg, the hot water under Water, milk powder a kind of dairy
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.deepEqual(await line(page, 'Egg').getByLabel('Type').evaluateAll((l) => l.map((x) => x.value)), ['Egg', 'Egg wash']);
  assert.equal(await line(page, 'Water').getByLabel('Type').inputValue(), 'Hot');
  assert.equal(await line(page, 'Water').getByLabel('Amount').inputValue(), '120');
  assert.equal(await line(page, 'Dairy').getByLabel('Type').inputValue(), 'Milk powder');
  assert.deepEqual(await line(page, 'Dairy').getByLabel('Type').locator('option').allInnerTexts(), ['Type', 'Milk', 'Butter', 'Milk powder', 'Other…']);
  assert.deepEqual(await line(page, 'Other').getByLabel('Ingredient').evaluateAll((l) => l.map((x) => x.value)), ['Cinnamon', 'Gluten', 'Tangzhong', 'Raisins']);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Back' }).click();

  // what is offered for a new recipe: no gluten, no hot water, and Tangzhong once (its own two rows)
  await addRecipe(page);
  assert.deepEqual(await page.locator('.addrow button').allInnerTexts(), ['Flour', 'Dairy', 'Sugar', 'Egg', 'Tangzhong', 'Cinnamon', 'Raisins', 'Other']);
});

test('a parent keeps default ingredients, which fill a new recipe filed under it', async (t) => {
  const r = (name, n) => Object.assign({}, FEATS['recipes/r1'], { name, parent: 'Mantou', line: 'r' + n, createdAt: n, updatedAt: n });
  const page = await open(t, { db: { 'recipes/r1': r('Mantou', 1), 'recipes/r2': r('Milk Mantou', 2), 'breads/1': FEATS['breads/1'] } });
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.locator('.rc .open').click();
  await page.getByRole('button', { name: 'Edit parent' }).click();
  const sheet = page.locator('.sheet'), rows = sheet.locator('.line');
  assert.equal(await sheet.locator('.sheetlabel').innerText(), 'SET DEFAULT INGREDIENTS');
  await count(rows, 0);
  const plus = (n) => sheet.locator('.addrow').getByRole('button', { name: n, exact: true });
  await plus('Flour').click();
  await rows.last().getByLabel('Amount').fill('300');
  await plus('Dairy').click();
  await rows.last().getByLabel('Amount').fill('160');
  await plus('Yeast').click();                                                // a kind with no amount is a default too
  await plus('Egg').click();
  await count(rows, 4);
  // each row is taken away with a − at its left, and says what it is
  assert.deepEqual(await rows.locator('.glabel').allInnerTexts(), ['Flour', 'Dairy', 'Yeast', 'Egg']);
  const first = await rows.first().evaluate((el) => Array.from(el.children).map((c) => c.getAttribute('aria-label') || c.className));
  assert.deepEqual(first.slice(0, 2), ['Remove', 'glabel'], 'the − comes first');
  await rows.last().getByRole('button', { name: 'Remove' }).click();
  await count(rows, 3);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await count(sheet, 0);
  // they are kept
  await page.getByRole('button', { name: 'Edit parent' }).click();
  assert.deepEqual(await rows.evaluateAll((l) => l.map((x) => x.querySelector('.glabel').textContent + ' ' + x.querySelector('.amount').value)), ['Flour 300', 'Dairy 160', 'Yeast ']);
  await page.mouse.click(195, 30);
  await count(sheet, 0);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();

  // a new recipe: choosing that parent fills the rows, gray until changed
  await addRecipe(page);
  await field(page, 'Name').fill('Scallion mantou');
  await field(page, 'Parent').selectOption('Mantou');
  assert.deepEqual(await page.locator('.group > .grow > b').allInnerTexts(), ['Flour', 'Dairy', 'Yeast']);
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '300');
  assert.equal(await line(page, 'Dairy').getByLabel('Amount').inputValue(), '160');
  assert.equal(await line(page, 'Yeast').getByLabel('Type').inputValue(), 'Instant');
  assert.match(await line(page, 'Flour').getByLabel('Amount').getAttribute('class'), /hint/);
  await line(page, 'Flour').getByLabel('Amount').fill('320');
  assert.doesNotMatch(await line(page, 'Flour').getByLabel('Amount').getAttribute('class'), /hint/);
  await save(page);
  await formGone(page);
  const saved = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('lgt-dev-db'))).filter((d) => d.name === 'Scallion mantou')[0]);
  assert.equal(saved.parent, 'Mantou');
  assert.deepEqual(saved.ingredients.map((i) => [i.group, i.type, i.amount, i.unit]), [['flour', 'AP', '320', 'g'], ['dairy', 'Milk', '160', 'g']],
    'the yeast row, left without an amount, is not saved');

  // amounts already entered are never replaced
  await addRecipe(page);
  await line(page, 'Flour').getByLabel('Amount').fill('555');
  await field(page, 'Parent').selectOption('Mantou');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '555');
  assert.deepEqual(await page.locator('.group > .grow > b').allInnerTexts(), ['Flour', 'Water', 'Yeast', 'Salt']);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard' }).click();

  // renamed, a parent keeps its defaults
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /Baked/ }).click();
  await page.locator('.rc .open').click();
  await page.getByRole('button', { name: 'Edit parent' }).click();
  await field(page, 'Parent name').fill('Steamed buns');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('.screen h2', { hasText: 'Steamed buns' }).waitFor();
  await page.getByRole('button', { name: 'Edit parent' }).click();
  await count(rows, 3);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('lgt-dev-db'))['meta/labels']);
  assert.deepEqual(Object.keys(stored.defaults), ['steamed buns']);
  assert.deepEqual(stored.defaults['steamed buns'][0], { group: 'flour', type: 'AP', amount: '300', unit: 'g', note: '' });
});

test('Your progress: graphs over time that can be touched, each point opening its bake or recipe', async (t) => {
  const page = await open(t, { db: FEATS });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const card = page.locator('.prog'), read = card.locator('.pread'), tabs = card.getByRole('tab');
  assert.equal(await card.locator('.label').innerText(), '\u{1F4C8}YOUR PROGRESS');
  assert.deepEqual(await tabs.evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), ['Loaves', 'Rating', 'Flour', 'Recipes', 'Countries']);
  assert.equal(await tabs.first().getAttribute('aria-selected'), 'true');
  // it sits after the four number tiles, the full width, as tall as two of them
  const boxes = await page.locator('.stats > .stat').evaluateAll((l) => l.slice(0, 5).map((x) => { const b = x.getBoundingClientRect(); return [b.width, b.height, x.classList.contains('prog')]; }));
  assert.equal(boxes[4][2], true);
  assert.ok(boxes[4][0] > boxes[0][0] * 2, 'full width');
  assert.ok(Math.abs(boxes[4][1] - (boxes[0][1] * 2 + 12)) <= 6, 'two tiles tall: ' + boxes[4][1] + ' against ' + boxes[0][1]);

  // each graph starts on the latest point: what it is, its value, its day
  const says = async () => (await read.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(await says(), /Cinnamon Rolls \S+ 3 Nov 15$/);
  await card.getByRole('tab', { name: 'Rating' }).click();
  assert.match(await says(), /Cinnamon Rolls \S+ 5\.0 Nov 15$/);
  await count(card.locator('svg > .pdot'), 3, 'a marker for each rated bake');
  await card.getByRole('tab', { name: 'Flour' }).click();
  assert.match(await says(), /Cinnamon Rolls \S+ 3\.3 lb Nov 15$/, 'the Flour used total');
  await card.getByRole('tab', { name: 'Recipes' }).click();
  assert.match(await says(), /Cinnamon Rolls \S+ 3 Nov 15$/);
  await card.getByRole('tab', { name: 'Countries' }).click();
  assert.match(await says(), /United States \S+ 3 Nov 15$/);
  const texts = (sel) => card.locator(sel).evaluateAll((l) => l.map((x) => x.textContent));
  assert.deepEqual(await texts('.pflag'), ['\u{1F1E8}\u{1F1F3}', '\u{1F1EB}\u{1F1F7}'], 'a flag where each country was first baked');
  // one series each, on one scale that starts at zero, drawn as a line with no legend
  await count(card.locator('.pline'), 1);
  assert.deepEqual(await texts('svg .tick'), ['1', '2', '3', 'Nov 10', 'Nov 15']);
  // the same points as a table, for a screen reader
  assert.equal(await card.locator('table caption').innerText(), 'Countries');
  assert.deepEqual(await card.locator('table tr').evaluateAll((l) => l.map((r) => r.textContent)), ['2026-11-10China1', '2026-11-12France2', '2026-11-15United States3']);

  // touching the plot finds the nearest point; the arrow keys step along
  await card.getByRole('tab', { name: 'Loaves' }).click();
  const plot = card.locator('.pplot svg'), box = await plot.boundingBox();
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  assert.match(await says(), /Mantou \S+ 1 Nov 10$/);
  await page.mouse.move(box.x + box.width * 0.45, box.y + 20);
  assert.match(await says(), /Baguette \S+ 2 Nov 12$/);
  await plot.focus();
  await page.keyboard.press('ArrowRight');
  assert.match(await says(), /Cinnamon Rolls \S+ 3 Nov 15$/);
  await page.keyboard.press('Home');
  assert.match(await says(), /Mantou \S+ 1 Nov 10$/);
  // its name opens the bake
  await read.getByRole('button').click();
  assert.match(await page.locator('.screen h2').first().innerText(), /Mantou/);
  await count(page.locator('.screen .scores'), 1, 'the bread\'s own page');
  await page.getByRole('button', { name: 'Back' }).click();
  // ...and on Recipes or Countries, the recipe of that first bake
  await card.getByRole('tab', { name: 'Countries' }).click();
  await page.mouse.move(box.x + box.width * 0.45, box.y + 30);
  assert.match(await says(), /France \S+ 2 Nov 12$/);
  await read.getByRole('button').click();
  assert.match(await page.locator('.screen h2').first().innerText(), /Baguette/);
  await count(page.locator('.screen .variation'), 1, 'the recipe\'s page');
});

test('Your progress shows only the graphs there is something for', async (t) => {
  // nothing baked yet: no card at all
  const empty = await open(t, { db: { 'recipes/r4': FEATS['recipes/r4'] } });
  await empty.getByRole('button', { name: 'Stats', exact: true }).click();
  await empty.locator('.stats').waitFor();
  await count(empty.locator('.prog'), 0);
  // one bake, with no rating, no flag and no flour: Loaves and Recipes only
  const page = await open(t, { db: {
    'recipes/r1': Object.assign({}, FEATS['recipes/r1'], { flag: '', ingredients: [] }),
    'breads/1': Object.assign({}, FEATS['breads/1'], { ratings: { crust: 0, crumb: 0, taste: 0 } })
  } });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.deepEqual(await page.locator('.prog').getByRole('tab').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), ['Loaves', 'Recipes']);
  assert.match((await page.locator('.pread').innerText()).replace(/\s+/g, ' '), /Mantou \S+ 1 Nov 10/);
  await count(page.locator('.prog svg .tick'), 2, 'one step up, and its day');
});

test('the Baked recipes can be sorted like the Gallery', async (t) => {
  const page = await open(t, { db: RANKED });
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  const names = () => page.locator('.list .rc h3').allInnerTexts();
  assert.equal(await page.locator('.listsort .sortby span').innerText(), 'Most recent');
  assert.deepEqual(await names(), ['french bread', 'Mantou']);
  await field(page, 'Filter by').selectOption('az');
  assert.deepEqual(await names(), ['french bread', 'Mantou']);
  await page.getByRole('tab', { name: /To try/ }).click();
  await count(page.locator('.listsort'), 0, 'To try keeps its own ranking');
  await page.getByRole('tab', { name: /Baked/ }).click();
  assert.equal(await page.locator('.listsort .sortby span').innerText(), 'A to Z');
});

test('the app opens on Recipes, by Rating', async (t) => {
  const page = await open(t, { db: RANKED, fresh: true });
  assert.equal(await page.getByRole('tab', { name: 'Recipes' }).getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.sortby span').innerText(), 'Rating');
  await page.getByRole('tab', { name: 'All' }).click();
  await field(page, 'Filter by').selectOption('az');
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'All' }).getAttribute('aria-selected'), 'true', 'kept while the app is open');
  assert.equal(await page.locator('.sortby span').innerText(), 'A to Z');
});

test('the country list can be sorted like the gallery, and remembers it', async (t) => {
  const r = (name, n, flag) => ({ name, ingredients: [{ group: 'flour', type: 'AP', amount: '500', unit: 'g' }], bake: { programs: [1], size: '1.5', minutes: 205 },
    method: '', source: '', link: '', parent: '', flag, originals: [], basedOn: null, line: 'r' + n, tweak: 1, createdAt: n, updatedAt: n });
  const b = (rid, n, date, stars) => ({ name: 'x', date, recipeId: rid, photos: [], comments: '', notes: { crust: '', crumb: '', taste: '' },
    ratings: { crust: stars, crumb: stars, taste: stars }, createdAt: n, updatedAt: n });
  const page = await open(t, { db: {
    'recipes/1': r('Mantou', 1, 'CN'), 'recipes/2': r('Bao', 2, 'CN'), 'recipes/3': r('Jiaozi', 3, 'CN'),
    'recipes/4': r('Baguette', 4, 'FR'), 'recipes/5': r('Brioche', 5, 'FR'), 'recipes/6': r('Zopf', 6, 'CH'),
    'breads/1': b('1', 1, '2026-11-01', 3), 'breads/2': b('4', 2, '2026-11-02', 5), 'breads/3': b('4', 3, '2026-11-03', 4),
    'breads/4': b('5', 4, '2026-11-04', 4), 'breads/5': b('6', 5, '2026-11-20', 2)
  } });
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  const names = () => page.locator('.countries .cname').allInnerTexts();
  assert.equal(await page.locator('.statsort .sortby span').innerText(), 'Most recipes');
  assert.deepEqual(await names(), ['China', 'France', 'Switzerland'], 'most recipes first');
  const sortBy = (v) => field(page, 'Sort countries').selectOption(v);
  await sortBy('recent');
  assert.deepEqual(await names(), ['Switzerland', 'France', 'China']);
  await sortBy('baked');
  assert.deepEqual(await names(), ['France', 'China', 'Switzerland'], 'loaves baked: 3, 1, 1');
  await sortBy('rating');
  assert.deepEqual(await names(), ['France', 'China', 'Switzerland']);
  await sortBy('az');
  assert.deepEqual(await names(), ['China', 'France', 'Switzerland']);
  await page.reload();
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  assert.equal(await page.locator('.statsort .sortby span').innerText(), 'A to Z', 'remembered');

});

test('typing part of a name offers the saved recipe', async (t) => {
  const page = await open(t);
  await logBread(page);
  await addBread(page);
  await field(page, 'Name').fill('mil');
  await page.locator('.suggest').getByRole('button', { name: 'Milk bread' }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Milk bread');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '400');
  assert.equal(await page.locator('.suggest', { hasText: 'Milk bread' }).count(), 0);
  await snap(page);
  await save(page);
  await formGone(page);
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 1);
  assert.match(await page.locator('.rc').innerText(), /Baked 2×/);
});

test('ingredients added once are offered next time', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'Name').fill('Honey loaf');
  await line(page, 'Flour').getByLabel('Amount').fill('3');
  await line(page, 'Yeast').getByLabel('Amount').fill('1/2');
  await line(page, 'Yeast').getByLabel('Unit').selectOption('tbsp');
  await chip(page, 'Other').click();
  await line(page, 'Other').getByLabel('Ingredient').fill('Eggs');
  assert.equal(await line(page, 'Other').getByLabel('Amount').inputValue(), '1', 'counted, not weighed');
  await chip(page, 'Other').click();
  await line(page, 'Other').getByLabel('Ingredient').nth(1).fill('Canola oil');
  await line(page, 'Other').getByLabel('Amount').nth(1).fill('2');
  await line(page, 'Other').getByLabel('Unit').nth(1).selectOption('tsp');
  await chip(page, 'Other').click();
  await line(page, 'Other').getByLabel('Ingredient').nth(2).fill('Honey');
  await line(page, 'Other').getByLabel('Amount').nth(2).fill('2');
  await save(page);
  await formGone(page);

  // honey went under Sugar, the eggs under Egg, canola oil is just Oil; what was named before is one tap away
  await page.locator('.gal .tile').click();
  assert.match(await page.locator('.ings').innerText(), /Honey\s+2 g[\s\S]*Egg\s+1[\s\S]*Oil\s+2 tsp/);
  await page.getByRole('button', { name: 'Back' }).click();
  await addBread(page);
  assert.deepEqual(await page.locator('.addrow button').allInnerTexts(), ['Flour', 'Dairy', 'Sugar', 'Egg', 'Tangzhong', 'Oil', 'Other']);
  assert.equal(await line(page, 'Yeast').getByLabel('Unit').inputValue(), 'g', 'units always start in grams');
  // Egg is a row of its own, counted, with egg wash as a kind
  await chip(page, 'Egg').click();
  assert.equal(await line(page, 'Egg').getByLabel('Type').inputValue(), 'Egg');
  assert.deepEqual(await line(page, 'Egg').getByLabel('Type').locator('option').allInnerTexts(), ['Type', 'Egg', 'Egg wash', 'Other…']);
  assert.equal(await line(page, 'Egg').getByLabel('Amount').inputValue(), '1');
  assert.equal(await line(page, 'Egg').getByLabel('Unit').inputValue(), '');
  await chip(page, 'Oil').click();
  assert.equal(await line(page, 'Other').getByLabel('Unit').inputValue(), 'g');
});

test('edits made while a photo is still loading are kept', async (t) => {
  const page = await open(t);
  await addBread(page);
  await page.evaluate(() => {                      // a slow phone: the photo takes a while to prepare
    const real = window.LGT.util.resizeImage;
    window.LGT.util.resizeImage = (...a) => new Promise((r) => setTimeout(r, 600)).then(() => real(...a));
  });
  await field(page, 'Photo').setInputFiles(await picture(page, '#c98a3f'));
  await field(page, 'Name').fill('Sunday loaf');
  await field(page, 'Date').fill('2026-11-08');
  await field(page, 'Comments').fill('Typed straight after picking the photo.');
  await page.locator('.photo img').waitFor();
  assert.equal(await field(page, 'Name').inputValue(), 'Sunday loaf');
  assert.equal(await field(page, 'Date').inputValue(), '2026-11-08');
  await save(page);
  await formGone(page);
  const tile = page.locator('.gal .tile');
  await count(tile, 1);
  assert.match(await tile.innerText(), /Sunday loaf\s+Nov 8/);
  await loaded(tile.locator('img'));
});

test('a bread logged with only a name makes no recipe card', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'Name').fill('Mystery loaf');
  await save(page);
  await formGone(page);
  await count(page.locator('.gal .tile'), 1);
  await page.locator('.gal .tile').click();
  await count(page.locator('.rcard'), 0);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 0);
  await page.getByRole('tab', { name: /To try/ }).click();
  await count(page.locator('.rc'), 0);

  // adding details later gives it a card
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await line(page, 'Flour').getByLabel('Amount').fill('3');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await count(page.locator('.rcard'), 1);
});

test('Bake again from a bread keeps it on the same variation', async (t) => {
  const page = await open(t);
  await logBread(page);
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Bake again' }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Milk bread');
  assert.equal(await line(page, 'Water').getByLabel('Amount').inputValue(), '300');
  assert.equal(await field(page, 'Added minutes').inputValue(), '5');
  await snap(page);
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 1);
  assert.match(await page.locator('.rc').innerText(), /Baked 2×/);
  assert.doesNotMatch(await page.locator('.rc').innerText(), /tweaks/);
});

test('a recipe to try moves to Baked once it is baked', async (t) => {
  const page = await open(t);
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await page.getByRole('button', { name: 'Type it in' }).click();
  await field(page, 'Name').fill('Cinnamon raisin');
  await line(page, 'Flour').getByLabel('Amount').fill('420');
  await line(page, 'Flour').getByLabel('Unit').selectOption('g');
  await chip(page, 'Other').click();
  await line(page, 'Other').getByLabel('Ingredient').fill('Raisins');
  await line(page, 'Other').getByLabel('Amount').fill('80');
  await field(page, 'Source').fill('Mom');
  await save(page);
  await formGone(page);

  const card = page.locator('.rc');
  await count(card, 1);
  assert.match(await card.innerText(), /Cinnamon raisin[\s\S]*Mom[\s\S]*AP flour 420 g[\s\S]*Raisins 80 g/);
  assert.doesNotMatch(await card.innerText(), /Salt/, 'the salt row left empty was not saved');

  await card.getByRole('button', { name: 'Bake this' }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Cinnamon raisin');
  await snap(page);
  await save(page);
  await formGone(page);
  await count(page.locator('.rc'), 0);
  await page.getByRole('tab', { name: /Baked/ }).click();
  assert.match(await page.locator('.rc').innerText(), /Cinnamon raisin[\s\S]*Baked 1×/);
});

test('reads a recipe from a photo; both sizes are saved as variations of one recipe', async (t) => {
  const page = await open(t);
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await field(page, 'From photo').setInputFiles(await picture(page, '#eee', 1500, 2000));
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor();

  assert.equal(await field(page, 'Name').inputValue(), 'Everyday white loaf');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '2 7/8');
  assert.match(await line(page, 'Water').getByLabel('Amount').getAttribute('class'), /unsure/);
  assert.equal(await line(page, 'Other').getByLabel('Ingredient').first().inputValue(), 'Olive oil');
  assert.equal(await program(page, 1, 'White').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Medium' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await field(page, 'Hours').inputValue() + ':' + await field(page, 'Minutes').inputValue(), '3:25');
  assert.equal(await field(page, 'Source').inputValue(), 'Sample Cookbook, p. 12');
  await count(page.locator('.orig'), 1);

  assert.equal(await page.getByText('Loaf size').count(), 0, 'one size control while choosing between sizes');
  await page.getByRole('button', { name: '2 lb' }).click();
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '3 3/4');
  assert.equal(await field(page, 'Minutes').inputValue(), '30');
  await page.getByRole('button', { name: 'Save both' }).click();
  await save(page);
  await formGone(page);

  await count(page.locator('.rc'), 1);
  await page.locator('.rc').getByRole('button', { name: 'Bake this' }).click();     // two variations: choose on its page
  await count(page.locator('.variation'), 2);
  const text = await page.locator('.screen').innerText();
  assert.ok(text.includes('Sample Cookbook, p. 12'));
  assert.ok(text.includes('or 2'), 'the yeast alternative is kept');
  assert.ok(text.includes('1½ lb') && text.includes('2 lb'));
  await loaded(page.locator('.screen .orig img').first());

  const sent = await page.evaluate(() => window.__lgtDev.calls[0]);
  assert.ok(sent.images > 1, 'a large image is sent with enlarged parts');
  assert.match(sent.input, /1 White \(also called Basic\)/);
});

test('From photo on New bread saves a recipe to try, not a bread; Use recipe fills a bread', async (t) => {
  const page = await open(t);
  await addBread(page);
  await field(page, 'From photo').setInputFiles(await picture(page, '#eee', 900, 1200));
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor();
  const check = page.locator('.screen').last();
  assert.equal(await check.getByLabel('Name', { exact: true }).inputValue(), 'Everyday white loaf');
  assert.equal(await check.locator('.grow').first().getByLabel('Amount').inputValue(), '2 7/8', 'flour');
  await save(page);
  await page.locator('.screen').first().waitFor({ state: 'detached' });    // both forms close
  await count(page.locator('.screen'), 0);
  await count(page.locator('.gal .tile'), 0, 'no bread entry');
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await count(page.locator('.rc'), 1);
  assert.match(await page.locator('.rc').innerText(), /Everyday white loaf/);

  // cancelling the check goes back to the bread form
  await addBread(page);
  await field(page, 'From photo').setInputFiles(await picture(page, '#eee', 900, 1200));
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor();
  await page.locator('.screen').last().getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('heading', { name: 'Check recipe' }).waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'New bread' }).waitFor();

  // baking it: Use recipe fills the bread form, and the bread is saved
  await page.getByRole('button', { name: 'Use recipe' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Everyday white loaf/ }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Everyday white loaf');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '2 7/8');
  await save(page);
  await formGone(page);
  await count(page.locator('.rc'), 0, 'baked now, so no longer to try');
  await page.getByRole('tab', { name: /Baked/ }).click();
  assert.match(await page.locator('.rc').innerText(), /Baked 1×/);
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await count(page.locator('.gal .tile'), 1);
});

test('edits and deletes a bread; its recipe goes back to To try', async (t) => {
  const page = await open(t);
  await logBread(page);
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.equal(await program(page, 12, 'Bake').getAttribute('aria-pressed'), 'true');
  assert.equal(await field(page, 'Reason').inputValue(), 'crust browning');
  await field(page, 'Name').fill('Milk bread, first try');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  assert.match(await page.locator('.screen h2').first().innerText(), /Milk bread, first try/);
  assert.equal(await page.locator('.rhead h3').innerText(), 'Milk bread', 'the bread has a name of its own');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await page.locator('.screen').waitFor({ state: 'detached' });
  await count(page.locator('.gal .tile'), 0);

  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 0);
  await page.getByRole('tab', { name: /To try/ }).click();
  await count(page.locator('.rc'), 1);
  await page.locator('.rc .open').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await page.locator('.screen').waitFor({ state: 'detached' });
  await count(page.locator('.rc'), 0);
});

test('renaming a recipe renames every tweak and the breads baked from it', async (t) => {
  const page = await open(t);
  await logBread(page);
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Bake again' }).click();
  await line(page, 'Water').getByLabel('Amount').fill('320');
  await save(page);
  await page.getByRole('heading', { name: 'New bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();

  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await page.locator('.rc .open').click();
  await page.getByRole('button', { name: 'Edit II', exact: true }).click();
  await field(page, 'Name').fill('Soft milk loaf');
  await save(page);
  await page.getByRole('heading', { name: 'Edit recipe' }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.screen h2').first().innerText(), 'Soft milk loaf');
  await count(page.locator('.variation'), 2);
  await page.getByRole('button', { name: 'Back' }).click();
  await count(page.locator('.rc'), 1);
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  assert.deepEqual(await page.locator('.gal .tile .meta b').allInnerTexts(), ['Soft milk loaf II', 'Soft milk loaf']);
});

test('Split copies an entry so each half can be baked its own way', async (t) => {
  const page = await open(t);
  // dough made in the machine
  await addBread(page);
  await field(page, 'Name').fill('Country dough');
  await field(page, 'Photo').setInputFiles(await picture(page, '#c98a3f'));
  await field(page, 'Date').fill('2026-11-20');
  await line(page, 'Flour').getByLabel('Amount').fill('3');
  await program(page, 8, 'Dough').click();
  await field(page, 'Comments').fill('Sticky.');
  await save(page);
  await formGone(page);
  await count(page.locator('.gal .tile .flag'), 1);

  // backing out of a split leaves nothing behind
  await page.locator('.gal .tile').click();
  await page.getByRole('button', { name: 'Split' }).click();
  await page.getByRole('heading', { name: 'Split bread' }).waitFor();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('heading', { name: 'Split bread' }).waitFor({ state: 'detached' });

  // the copy opens with everything the entry had
  await page.getByRole('button', { name: 'Split' }).click();
  assert.equal(await field(page, 'Name').inputValue(), 'Country dough');
  assert.equal(await field(page, 'Date').inputValue(), '2026-11-20');
  assert.equal(await line(page, 'Flour').getByLabel('Amount').inputValue(), '3');
  assert.equal(await program(page, 8, 'Dough').getAttribute('aria-pressed'), 'true');
  assert.equal(await field(page, 'Comments').inputValue(), 'Sticky.');
  await loaded(page.locator('.photo img'));
  assert.equal(await page.getByRole('button', { name: 'Use recipe' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Delete' }).count(), 0, 'it is a new entry, not the old one');

  // this half goes on to the Bake program
  await program(page, 12, 'Bake').click();
  await field(page, 'Added minutes').fill('40');
  assert.equal(await field(page, 'Name').inputValue(), 'Country dough II');
  await save(page);
  await page.getByRole('heading', { name: 'Split bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).click();

  const tiles = page.locator('.gal .tile');
  await count(tiles, 2);
  await count(page.locator('.gal .tile .flag'), 1);          // the other half is still dough
  assert.deepEqual(await tiles.locator('.meta').allInnerTexts(), ['Country dough II\nNov 20', 'Country dough\nNov 20']);
  await loaded(tiles.nth(0).locator('img'));
  await loaded(tiles.nth(1).locator('img'));

  // one recipe, two ways of baking it
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 1);
  assert.match(await page.locator('.rc').innerText(), /Country dough[\s\S]*Baked 2×/);
  await page.locator('.rc .open').click();
  assert.deepEqual(await page.locator('.vhead .label').allInnerTexts(), ['I', 'II']);
  await page.getByRole('button', { name: 'Back' }).click();

  // the halves share the photo they started with: deleting one must not take it from the other
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.locator('.gal .tile', { hasNot: page.locator('.flag') }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await page.locator('.screen').waitFor({ state: 'detached' });
  await count(tiles, 1);
  await page.reload();
  await count(tiles, 1);
  await loaded(tiles.locator('img'));
});

// Entries shaped the way the first version saved them: one `program` per bake, time added
// without a Bake program, a reason left behind, and the same recipe saved as separate cards.
const R = (name, flour, water, bake, extra) => Object.assign({
  name, ingredients: [
    { group: 'flour', type: flour[0], amount: flour[1], unit: 'cup', note: '' },
    { group: 'water', type: '', amount: water, unit: 'cup', note: '' },
    { group: 'yeast', type: 'Active dry', amount: '1/2', unit: 'tbsp', note: '' },
    { group: 'other', type: 'Salt', amount: '1/2', unit: 'tbsp', note: '' }],
  bake: Object.assign({ size: '', crust: '', added: null, reason: '', ovenMinutes: null, ovenTemp: null }, bake),
  method: '', source: 'Booklet', link: '', originals: [], basedOn: null
}, extra);
const B = (name, date, recipeId, n, ratings) => ({
  name, date, recipeId, photo: { full: 'seed' + n, thumb: 'seed' + n }, comments: '', notes: { crust: '', crumb: '', taste: '' },
  ratings: ratings || { crust: 0, crumb: 0, taste: 0 }, createdAt: n, updatedAt: n
});
const EARLIER = {
  'recipes/r1': R('country loaf', ['Bread', '3.25'], '1.5', { program: 2, size: '1.5', minutes: 255, added: 10, reason: 'Too pale' }, { createdAt: 1000, updatedAt: 1000 }),
  'recipes/r2': R('country loaf', ['AP', '3'], '1.25', { program: 8, minutes: 90, reason: 'Too pale' }, { basedOn: 'r1', createdAt: 2000, updatedAt: 2000 }),
  'recipes/r3': R('country loaf', ['AP', '3.75'], '1.75', { program: 8, minutes: 90, reason: 'Too pale' }, { basedOn: 'r1', createdAt: 3000, updatedAt: 3000 }),
  'breads/b1': B('country loaf', '2026-11-20', 'r1', 1000, { crust: 4, crumb: 4, taste: 4 }),
  'breads/b2': B('country loaf', '2026-11-21', 'r2', 2000),
  'breads/b3': B('country loaf', '2026-11-22', 'r3', 3000),
  'breads/b4': B('Morning rolls', '2026-11-22', null, 4000)
};

test('entries saved by the first version read correctly', async (t) => {
  const page = await open(t, { db: EARLIER });
  await count(page.locator('.gal .tile'), 4);
  await count(page.locator('.gal .tile .flag'), 3);
  const baked = page.locator('.gal .tile', { hasNot: page.locator('.flag') });
  assert.match(await baked.innerText(), /country loaf\s+Nov 20/, 'only the French bake is not dough');

  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await count(page.locator('.rc'), 1);
  assert.match(await page.locator('.rc').innerText(), /country loaf[\s\S]*Baked 3×/);
  await page.locator('.rc .open').click();
  assert.deepEqual(await page.locator('.vhead .label').allInnerTexts(), ['I', 'II', 'III'], 'one recipe per name, numbered in the order made');
  const first = page.locator('.variation').first();
  const text = await first.innerText();
  for (const want of ['2 · French', '12 · Bake', '4 h 15 min', '+10 min', 'Too pale']) assert.ok(text.includes(want), want + '\n' + text);
  assert.doesNotMatch(await page.locator('.variation').last().innerText(), /Too pale/, 'a reason with no added time is not shown');

  // the earlier bake opens with Bake chosen and its added time in place
  await first.locator('.made .tile').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.equal(await program(page, 2, 'French').getAttribute('aria-pressed'), 'true');
  assert.equal(await program(page, 12, 'Bake').getAttribute('aria-pressed'), 'true');
  assert.equal(await field(page, 'Added minutes').inputValue(), '10');
  assert.equal(await field(page, 'Reason').inputValue(), 'Too pale');
  // saving it unchanged leaves it on the same variation
  await field(page, 'Comments').fill('Looked at again.');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).last().click();
  await count(page.locator('.variation'), 3);

  // one of the dough entries: add the Bake program and it is no longer dough
  await page.locator('.variation').last().locator('.made .tile').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  assert.equal(await field(page, 'Added minutes').count(), 0);
  await program(page, 12, 'Bake').click();
  await field(page, 'Added minutes').fill('40');
  await save(page);
  await page.getByRole('heading', { name: 'Edit bread' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Back' }).last().click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await count(page.locator('.gal .tile .flag'), 2);

  // what was used before is offered in a new bread
  await addBread(page);
  assert.equal(await line(page, 'Yeast').getByLabel('Unit').inputValue(), 'g');
  assert.equal(await line(page, 'Salt').getByLabel('Unit').inputValue(), 'g');
});

test('keeps what was saved after a reload', async (t) => {
  const page = await open(t);
  await logBread(page);
  await page.reload();
  assert.match(await page.locator('.gal .tile').innerText(), /Milk bread/);
});

test('says so when storage is not available', async (t) => {
  const page = await open(t, { flags: { noDb: true } });
  await page.getByText('Unavailable').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Add', exact: true }).count(), 0);
});

test('hides photo features the runtime does not offer', async (t) => {
  const page = await open(t, { flags: { noAssets: true, noSample: true } });
  await addBread(page);
  await field(page, 'Name').waitFor();
  assert.equal(await field(page, 'Photo').count(), 0);
  assert.equal(await field(page, 'From photo').count(), 0);
});

test('interface copy follows the owner\'s rules', async (t) => {
  // Every word on these screens is ours or a name from the seeded data: labels and buttons
  // are 1-3 words, headings under 6, and there is no explanatory text.
  const page = await open(t, { db: EARLIER });
  const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
  async function audit(where) {
    const found = await page.evaluate(() => {
      const out = { headings: [], labels: [], other: [] };
      const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const ours = (el) => !el.closest('.tile, .rc .open, .rc .body, .opt, .suggest, .ings, .src, .method, .comments, .notes, .tname, .achs, .drum, .pread, #f-parent, #f-flag, #f-sort');
      document.querySelectorAll('h1,h2,h3').forEach((el) => { if (visible(el)) out.headings.push(el.textContent.trim()); });
      document.querySelectorAll('button, .label, .pill, .flag, option, label').forEach((el) => {
        if ((visible(el) || el.tagName === 'OPTION') && ours(el)) out.labels.push(el.textContent.trim());
      });
      document.querySelectorAll('p, small, .hint, .help, [title]').forEach((el) => {
        if (visible(el) && ours(el) && !el.closest('.bake')) out.other.push(el.textContent.trim() || el.getAttribute('title'));
      });
      document.querySelectorAll('input, textarea').forEach((el) => { if (el.placeholder) out.labels.push(el.placeholder); });
      return out;
    });
    for (const h of found.headings) assert.ok(words(h) < 6, where + ': heading too long: "' + h + '"');
    for (const l of found.labels.filter(Boolean)) assert.ok(words(l) <= 3, where + ': label too long: "' + l + '"');
    assert.deepEqual(found.other.filter((x) => x && !/^\d+×?$/.test(x)), [], where + ': explanatory text on screen');
  }
  await audit('gallery');
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await audit('stats');
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.locator('.gal .tile').first().click();
  await audit('bread page');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Recipes', exact: true }).click();
  await audit('recipes, baked');
  await page.locator('.rc .open').click();
  await audit('recipe page');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('tab', { name: /To try/ }).click();
  await audit('recipes, to try');
  await page.getByRole('button', { name: 'Add recipe' }).click();
  await audit('add recipe sheet');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await audit('new recipe');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await addBread(page);
  await program(page, 8, 'Dough').click();
  await program(page, 12, 'Bake').click();
  await field(page, 'Added minutes').fill('5');
  await audit('new bread');
});

test('the Menu feed: each baked recipe is added to the Menu tab once, and its link opens the recipe', async (t) => {
  const bread = (id, recipeId, date) => ({ name: 'x', date, recipeId, photos: [], photo: null, comments: '',
    notes: { crust: '', crumb: '', taste: '' }, ratings: { crust: 0, crumb: 0, taste: 0 }, createdAt: 2, updatedAt: 2 });
  const recipe = (name, line) => ({ name, ingredients: [], bake: { programs: [1] }, method: '', source: '', link: '',
    parent: '', flag: line === 's1' ? 'FR' : '', line, tweak: 1, originals: [], basedOn: null, createdAt: 1, updatedAt: 1 });
  const page = await open(t, {
    db: {
      'meta/inbox': { sheet: 'sheet-1', tab: 'Inbox', menu: 'Menu', app: 'https://claude.ai/artifact/test' },
      'recipes/s1': recipe('Baguette', 's1'), 'breads/b1': bread('b1', 's1', '2026-01-05'),
      'recipes/s2': recipe('Someday loaf', 's2'), 'breads/b2': bread('b2', 's2', '')
    },
    inbox: { values: [INBOX_HEAD], tabs: { Menu: [['added', 'id', 'name', 'label', 'flag', 'link', 'imported']] } }
  });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('lgt-dev-inbox')).tabs.Menu.length === 2, null, { timeout: 10000 });
  const tab = await page.evaluate(() => JSON.parse(localStorage.getItem('lgt-dev-inbox')).tabs.Menu);
  assert.deepEqual(tab[1].slice(1), ['s1', 'Baguette', '', '🇫🇷', 'https://claude.ai/artifact/test#recipe-s1', '']);

  await page.evaluate(() => { location.hash = 'recipe-s1'; });
  await page.locator('h2.serif', { hasText: 'Baguette' }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#recipes');
});
