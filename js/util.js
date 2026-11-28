/* Pure helpers: dates, times, amounts, ratings, machine lookups and recipe comparison.
   No DOM access except the image helpers at the bottom, so most of this runs in Node for tests. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};

  // ---------- dates ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  /** The local day ("YYYY-MM-DD") a timestamp falls on, or '' for none. */
  function isoDay(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function fmtDate(iso, long) {
    var d = parseDate(iso);
    if (!d) return '';
    var opts = long
      ? { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }
      : { month: 'short', day: 'numeric' };
    if (!long && d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString(undefined, opts);
  }

  // ---------- numbers and times ----------
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function fmtMinutes(min) {
    min = num(min);
    if (min === null) return '';
    min = Math.round(min);
    var h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + ' min';
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function splitMinutes(min) {
    min = num(min);
    if (min === null) return { h: '', m: '' };
    return { h: String(Math.floor(min / 60)), m: String(Math.round(min % 60)) };
  }
  function joinMinutes(h, m) {
    var hh = num(h), mm = num(m);
    if (hh === null && mm === null) return null;
    return Math.max(0, Math.round((hh || 0) * 60 + (mm || 0)));
  }

  // ---------- amounts ----------
  var GLYPH = {
    '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾',
    '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞'
  };
  var FRACTION = {};
  Object.keys(GLYPH).forEach(function (k) { FRACTION[GLYPH[k]] = k; });

  /** "2 7/8" -> "2⅞", "1/2" -> "½". Anything it does not recognise is left alone. */
  function prettyAmount(s) {
    return String(s == null ? '' : s).trim().replace(/(?:(\d+)\s+)?\b(\d)\/(\d)\b/g, function (m, whole, a, b) {
      var g = GLYPH[a + '/' + b];
      return g ? (whole || '') + g : m;
    });
  }
  /** A single quantity as a number ("2 7/8", "2⅞", "1.5"), or null for anything else. */
  function parseAmount(s) {
    s = String(s == null ? '' : s).replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/g, function (g) { return ' ' + FRACTION[g]; }).trim();
    var m = /^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?$/.exec(s);
    if (!m || (!m[1] && !m[2])) return null;
    var v = (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? m[2] / m[3] : 0);
    return isFinite(v) ? v : null;
  }

  var UNITS = ['g', 'cup', 'tbsp', 'tsp', 'ml', 'oz', 'lb', ''];
  function unitLabel(unit, amount) {
    if (unit === 'cup') { var v = parseAmount(amount); return v !== null && v > 1 ? 'cups' : 'cup'; }
    return unit || '';
  }
  function amountLabel(ing) {
    var a = prettyAmount(ing.amount), u = unitLabel(ing.unit, ing.amount);
    return a && u ? a + ' ' + u : a || '';
  }

  // ---------- ingredients ----------
  var GROUPS = ['flour', 'water', 'dairy', 'yeast', 'salt', 'sugar', 'egg', 'other'];
  var GROUP_LABEL = { flour: 'Flour', water: 'Water', dairy: 'Dairy', yeast: 'Yeast', salt: 'Salt', sugar: 'Sugar', egg: 'Egg', other: 'Other' };
  /** The kinds offered for each group. */
  var DEFAULT_TYPES = {
    flour: ['AP', 'Bread'],
    water: ['Room temp', 'Lukewarm', 'Warm', 'Hot'],
    dairy: ['Milk', 'Butter'],
    yeast: ['Instant', 'Active dry'],
    sugar: ['Sugar', 'Brown sugar', 'Honey', 'Molasses'],
    egg: ['Egg', 'Egg wash']
  };
  /** The kind a new row starts with. */
  var DEFAULT_TYPE = { flour: 'AP', water: 'Room temp', dairy: 'Milk', yeast: 'Instant', salt: '', sugar: 'Sugar', egg: 'Egg', other: '' };
  /**
   * A part of the dough made ahead, with ingredient rows of its own (kept on each row as `part`).
   * `rows` are what choosing it adds: the amounts are a starting point, shown in gray until changed.
   */
  var PARTS = [
    { id: 'tangzhong', label: 'Tangzhong', emoji: '🥣',
      rows: [{ group: 'flour', type: 'Bread', amount: '20', unit: 'g' }, { group: 'dairy', type: 'Milk', amount: '100', unit: 'g' }] }
  ];
  function partOf(id) { return PARTS.filter(function (p) { return p.id === id; })[0] || null; }
  function cleanPart(id) { return partOf(id) ? id : ''; }
  function partLabel(id) { var p = partOf(id); return p ? p.label : ''; }
  /** The rows a part starts with. `_hint` marks an amount nobody has changed yet; neither mark is saved. */
  function partRows(id) {
    var p = partOf(id);
    return p ? p.rows.map(function (r) { return Object.assign({ note: '' }, r, { part: id, _auto: true, _hint: true }); }) : [];
  }
  /** Every measurement starts in grams. */
  var DEFAULT_UNIT = 'g';
  /** Named ingredients that are always one tap away. */
  var STAPLES = [];
  /** The rows a blank recipe starts with. */
  var STARTING = ['flour', 'water', 'yeast', 'salt'];
  /** Counted, not weighed: a new row of one of these starts at 1, with no unit. */
  var COUNTED = /^eggs?$/i;
  /** What pops out of a chip when a row is added: by group, and for a named ingredient by its name. */
  var GROUP_EMOJI = { flour: '🌾', water: '💧', dairy: '🥛', yeast: '🫧', salt: '🧂', sugar: '🍬', egg: '🥚' };
  var NAMED_EMOJI = [
    [/butter/i, '🧈'], [/egg/i, '🥚'], [/olive/i, '🫒'], [/\boil\b/i, '🫗'], [/honey|molasses|syrup/i, '🍯'], [/milk|cream|yog/i, '🥛'],
    [/chees|parmesan|cheddar|queijo/i, '🧀'], [/garlic/i, '🧄'], [/onion|scallion|chive|leek/i, '🧅'], [/potato/i, '🥔'], [/banana/i, '🍌'],
    [/lemon|citrus/i, '🍋'], [/orange/i, '🍊'], [/chocolate|cocoa/i, '🍫'], [/raisin|grape|currant/i, '🍇'], [/apple/i, '🍎'],
    [/pumpkin|squash/i, '🎃'], [/carrot/i, '🥕'], [/coconut/i, '🥥'], [/corn/i, '🌽'], [/rice/i, '🍚'], [/tomato/i, '🍅'],
    [/berr/i, '🫐'], [/nut|pecan|almond/i, '🥜'], [/seed|sesame|flax|poppy/i, '🌱'], [/rosemary|herb|basil|thyme|oregano|dill/i, '🌿'],
    [/pepper|chil/i, '🌶️'], [/vinegar|wine|beer/i, '🍶'], [/sugar/i, '🍬'], [/salt/i, '🧂'], [/flour|wheat|oat|bran|rye/i, '🌾']
  ];
  /**
   * The emoji for a new ingredient row: its group's, or for a named ingredient the one its name
   * calls for (a spoon when none does; nothing for a row with no name yet).
   */
  function ingredientEmoji(group, name) {
    if (group !== 'other') return GROUP_EMOJI[group] || '';
    var n = String(name || '').trim();
    if (!n) return '';
    for (var i = 0; i < NAMED_EMOJI.length; i++) if (NAMED_EMOJI[i][0].test(n)) return NAMED_EMOJI[i][1];
    return '🥄';
  }

  /** Named ingredients as the owner calls them. */
  var RENAMES = [
    [/^canola( oil)?$/i, 'Oil'],
    [/^ground cinnamon$/i, 'Cinnamon']
  ];
  /** Dry milk, whatever a recipe calls it, is milk powder: a kind of dairy. */
  var MILK_POWDER = /^((powdered|dry|dried|instant)[ -]?(skim(med)?|non[ -]?fat|whole)?[ -]?milk( powder)?|(skim(med)?|non[ -]?fat|whole)[ -](dry|dried|powdered)[ -]milk|(skim(med)?|non[ -]?fat|whole)[ -]milk powder|milk powder)$/i;
  /** Named ingredients that are never offered as a chip, though a recipe may still list them (the owner's choice). */
  var UNOFFERED = ['Gluten'];
  /** Water named as an ingredient ("Hot water") is the Water row, of that kind. */
  var WATER_NAMED = /^(hot|boiling|warm|lukewarm|tepid|cold|room[ -]?temp(?:erature)?)?\s*water$/i;
  var WATER_KIND = { hot: 'Hot', boiling: 'Hot', warm: 'Warm', lukewarm: 'Lukewarm', tepid: 'Lukewarm', cold: 'Cold' };
  /** A kind of a group, spelled the way the group offers it ("egg wash" -> "Egg wash"). */
  function knownType(group, type) {
    return (DEFAULT_TYPES[group] || []).filter(function (t) { return t.toLowerCase() === type.toLowerCase(); })[0] || type;
  }
  /**
   * A row as it is read today. The first version kept salt as a named "other" ingredient;
   * sweeteners and eggs were named ingredients before they had rows of their own. Some names
   * are read as the owner calls them: bread machine yeast is instant yeast, canola oil is just
   * oil, hot water is the Water row, powdered skim milk is milk powder.
   */
  function regroup(i) {
    var group = GROUPS.indexOf(i.group) >= 0 ? i.group : 'other';
    var type = String(i.type || '').trim();
    if (group === 'other' && /^salt$/i.test(type)) return { group: 'salt', type: '' };
    if (group === 'other' && /^(.*\bsugar|honey|molasses)$/i.test(type)) group = 'sugar';
    if (group === 'sugar') type = knownType('sugar', type);
    if (group === 'yeast' && /^bread[ -]?machine( yeast)?$/i.test(type)) type = 'Instant';
    if (group === 'other' && /^eggs?$/i.test(type)) { group = 'egg'; type = 'Egg'; }
    if (group === 'other' && /^egg[ -]?wash$/i.test(type)) { group = 'egg'; type = 'Egg wash'; }
    if (group === 'egg') type = /^eggs?$/i.test(type) ? 'Egg' : knownType('egg', type);
    if ((group === 'other' || group === 'dairy') && MILK_POWDER.test(type)) { group = 'dairy'; type = 'Milk powder'; }
    if (group === 'other') {
      var w = WATER_NAMED.exec(type);
      if (w) return { group: 'water', type: w[1] ? (WATER_KIND[w[1].toLowerCase()] || 'Room temp') : '' };
      for (var n = 0; n < RENAMES.length; n++) if (RENAMES[n][0].test(type)) { type = RENAMES[n][1]; break; }
    }
    return { group: group, type: group === 'salt' ? '' : type };
  }
  /** The same row, brought up to date, keeping anything else the form keeps on it. */
  function upgradeIngredient(i) { return Object.assign({}, i, regroup(i)); }

  function ingredientName(ing) {
    var t = (ing.type || '').trim();
    if (ing.group === 'flour') return t ? (/flour/i.test(t) ? t : t + ' flour') : 'Flour';
    // room temperature is how water usually is, so it is just "Water"
    if (ing.group === 'water') return t && !/^room temp/i.test(t) ? (/water/i.test(t) ? t : t + ' water') : 'Water';
    if (ing.group === 'dairy') return t || 'Dairy';
    if (ing.group === 'sugar') return t || 'Sugar';
    if (ing.group === 'egg') return t || 'Egg';
    if (ing.group === 'yeast') return 'Yeast';
    if (ing.group === 'salt') return 'Salt';
    return t;
  }
  /** The small print beside an ingredient: the yeast kind and any note. */
  function ingredientDetail(ing) {
    var parts = [];
    if (ing.group === 'yeast' && ing.type) parts.push(ing.type);
    if (ing.note) parts.push(ing.note);
    return parts.join(', ');
  }
  /**
   * The ingredients kept as a label's defaults: every row that names something (a row may have
   * no amount: the ingredient and its kind are a default too), in the usual order.
   */
  function cleanDefaults(list) {
    return sortIngredients((list || []).map(cleanIngredient).filter(function (i) { return i.group !== 'other' || i.type; }));
  }
  /** Defaults as rows for a form: offered, and gray until changed. */
  function defaultRows(list) {
    return cleanDefaults(list).map(function (i) { return Object.assign({}, i, { _auto: true, _hint: true }); });
  }
  /** True while nothing in a list was entered by hand: every row is blank, or still as it was offered. */
  function untouched(list) {
    return (list || []).every(function (i) { return !!i._hint || isBlankIngredient(i); });
  }
  /** A new row. `_auto` marks one that was offered rather than typed: left without an amount, it is not saved. */
  function newIngredient(group, type) {
    if (type === undefined || type === null) type = DEFAULT_TYPE[group] || '';
    if (group === 'egg' || COUNTED.test(type)) return { group: group, type: type, amount: '1', unit: '', note: '', _auto: true };
    return { group: group, type: type, amount: '', unit: DEFAULT_UNIT, note: '', _auto: true };
  }
  /**
   * The kind a new row of a group starts with, given the rows already there. A second dairy row
   * after milk is butter. Rows of a part (the tangzhong's milk) do not count.
   */
  function nextType(list, group) {
    if (group === 'dairy') {
      var have = (list || []).filter(function (i) { return i.group === 'dairy' && !i.part; }).map(function (i) { return String(i.type || '').toLowerCase(); });
      if (have.indexOf('milk') >= 0 && have.indexOf('butter') < 0) return 'Butter';
    }
    return DEFAULT_TYPE[group] || '';
  }
  /** Naming a row something counted (an egg) gives it a count of 1 and no unit, if nothing was entered yet. */
  function countedRow(ing) {
    return COUNTED.test(String(ing.type || '').trim()) && !String(ing.amount || '').trim() && ing.unit === DEFAULT_UNIT
      ? Object.assign({}, ing, { amount: '1', unit: '' }) : ing;
  }
  function cleanIngredient(i) {
    var g = regroup(i), part = cleanPart(i.part);
    var out = {
      group: g.group,
      type: g.type,
      amount: String(i.amount || '').trim(),
      unit: UNITS.indexOf(i.unit) >= 0 ? i.unit : '',
      note: String(i.note || '').trim()
    };
    if (part) out.part = part;                              // only rows of a part carry one
    return out;
  }
  function isBlankIngredient(i) {
    var c = cleanIngredient(i);
    return !c.amount && !c.note && (!!i._auto || !(c.group === 'other' && c.type));
  }
  /** A part's rows first (it is made first), then the groups in their fixed order. */
  function sortIngredients(list) {
    return list.map(function (i, n) { return [i, n]; }).sort(function (a, b) {
      return ((a[0].part ? 0 : 1) - (b[0].part ? 0 : 1)) || (GROUPS.indexOf(a[0].group) - GROUPS.indexOf(b[0].group)) || (a[1] - b[1]);
    }).map(function (x) { return x[0]; });
  }
  function lineKey(i) {
    return [i.part || '', i.group, String(i.type || '').toLowerCase(), i.amount, i.unit].join('|');
  }
  /** Which of `other`'s ingredient lines are not in `base` exactly, as a list of true/false. */
  function changedLines(base, other) {
    var seen = {};
    ((base && base.ingredients) || []).forEach(function (i) { seen[lineKey(cleanIngredient(i))] = true; });
    return ((other && other.ingredients) || []).map(function (i) { return !seen[lineKey(cleanIngredient(i))]; });
  }

  // ---------- recipes ----------
  function emptyRecipe() {
    return {
      name: '',
      ingredients: STARTING.map(function (g) { return newIngredient(g); }),
      bake: cleanBake({}),
      method: '', source: '', link: '', parent: '', flag: '', originals: [], basedOn: null
    };
  }
  /** The programs a bake used, in the order chosen. Older entries kept a single `program`. */
  function programsOf(b) {
    var list = Array.isArray(b.programs) ? b.programs
      : (b.program === null || b.program === undefined || b.program === '' ? [] : [b.program]);
    var out = [];
    list.forEach(function (n) { n = num(n); if (n !== null && program(n) && out.indexOf(n) < 0) out.push(n); });
    return out;
  }
  /**
   * Where dough can be proofed. A bake can use several, one after another: each is a proof of
   * its own, with its own time. `minutes` or `overnight` is what a proof there starts at; the
   * machine's comes from the machine (`proofMinutes`).
   */
  var PROOF_PLACES = [
    { id: 'machine', label: 'Bread machine', emoji: '🤖' },
    { id: 'airfryer', label: 'Air fryer', emoji: '♨️', minutes: 60 },
    { id: 'fridge', label: 'Fridge', emoji: '❄️', overnight: true }
  ];
  /** What a proof left overnight counts as, in minutes, where time is added up. */
  var OVERNIGHT_MINUTES = 8 * 60;
  var DEFAULT_PROOF = ['machine'];
  /** The proofing places, in a fixed order. Entries saved before proofing was logged were proofed in the machine. */
  function proofOf(b) {
    if (!Array.isArray(b.proof)) return DEFAULT_PROOF.slice();
    return PROOF_PLACES.map(function (p) { return p.id; }).filter(function (id) { return b.proof.indexOf(id) >= 0; });
  }
  function proofPlaces(list) {
    return PROOF_PLACES.map(function (p) { return p.id; }).filter(function (id) { return (list || []).indexOf(id) >= 0; });
  }
  /** How long a proof in the machine usually takes. */
  function machineProofMinutes() { return (LGT.machine && LGT.machine.proofMinutes) || null; }
  function proofLabels(ids) {
    return PROOF_PLACES.filter(function (p) { return ids.indexOf(p.id) >= 0; }).map(function (p) { return p.label; });
  }
  /**
   * A bake's proofs in order, one per place: [{ place, minutes, overnight }]. This is how the
   * form and the card show them. Stored, the first is `proof` (its place), `proofMinutes` and
   * `proofOvernight`; each one after it is an entry of `extraProofs` ({ proof: [place],
   * minutes, overnight }). Entries saved when one proof could list several places are read as
   * a proof per place, the first keeping the time. A time with no place is kept as it is.
   */
  function proofSteps(b) {
    b = b || {};
    var out = [];
    function add(places, minutes, overnight) {
      if (overnight) minutes = null;
      if (!places.length) { if (minutes !== null || overnight) out.push({ place: '', minutes: minutes, overnight: overnight }); return; }
      places.forEach(function (p, n) { out.push({ place: p, minutes: n ? null : minutes, overnight: n ? false : overnight }); });
    }
    add(proofOf(b), num(b.proofMinutes), !!b.proofOvernight);
    (Array.isArray(b.extraProofs) ? b.extraProofs : []).forEach(function (x) {
      x = x || {};
      add(proofPlaces(x.proof), num(x.minutes), !!x.overnight);
    });
    return out;
  }
  /** The stored fields for a list of proofs. */
  function proofFields(steps) {
    var first = steps[0] || null;
    return {
      proof: first && first.place ? [first.place] : [],
      proofMinutes: first && !first.overnight ? num(first.minutes) : null,
      proofOvernight: !!(first && first.overnight),
      extraProofs: steps.slice(1).map(function (s) {
        return Object.assign({ proof: s.place ? [s.place] : [], minutes: s.overnight ? null : num(s.minutes) }, s.overnight ? { overnight: true } : {});
      })
    };
  }
  /** What a proof in a place starts at: { minutes, overnight }. */
  function proofDefault(place) {
    var p = PROOF_PLACES.filter(function (x) { return x.id === place; })[0] || {};
    if (p.overnight) return { minutes: null, overnight: true };
    return { minutes: p.minutes != null ? p.minutes : (place === 'machine' ? machineProofMinutes() : null), overnight: false };
  }
  /** Tap a place: a proof there is added after the others, at its usual time; tapped again, it is taken away. */
  function toggleProof(steps, place) {
    if (steps.some(function (s) { return s.place === place; })) return steps.filter(function (s) { return s.place !== place; });
    var d = proofDefault(place);
    return steps.concat([{ place: place, minutes: d.minutes, overnight: d.overnight }]);
  }
  /** How long a proof was, in words: "1 h 5 min", "Overnight", or '' when it was not recorded. */
  function fmtProof(step) { return step && step.overnight ? 'Overnight' : fmtMinutes(step ? step.minutes : null); }
  /**
   * The times a proof can be set to, as the scroll offers them: none, every 5 minutes to 3 hours,
   * then wider steps to 12 hours, then Overnight. A time saved off those steps is offered too.
   * Each is { value, label }; `value` is the minutes as text, '' for none, or 'overnight'.
   */
  function proofTimes(step) {
    var list = [], m;
    for (m = 5; m <= 180; m += 5) list.push(m);
    for (m = 195; m <= 360; m += 15) list.push(m);
    for (m = 420; m <= 720; m += 60) list.push(m);
    var own = step && !step.overnight ? num(step.minutes) : null;
    if (own !== null && own > 0 && list.indexOf(own) < 0) { list.push(own); list.sort(function (a, b) { return a - b; }); }
    return [{ value: '', label: '–' }].concat(list.map(function (x) { return { value: String(x), label: fmtMinutes(x) }; }))
      .concat([{ value: 'overnight', label: 'Overnight' }]);
  }
  /** The value of `proofTimes` a proof is at, and a proof set to one. */
  function proofTimeValue(step) { return step.overnight ? 'overnight' : step.minutes === null || step.minutes === undefined ? '' : String(step.minutes); }
  function withProofTime(step, value) {
    return Object.assign({}, step, value === 'overnight' ? { minutes: null, overnight: true } : { minutes: num(value), overnight: false });
  }
  function cleanBake(b) {
    b = b || {};
    var programs = programsOf(b), added = num(b.added), manual = manualProgram();
    // Time added by hand is the manual program's time, so having one means the other was used.
    if (added !== null && manual && programs.indexOf(manual.n) < 0) programs.push(manual.n);
    var extra = !manual || hasManual(programs), pf = proofFields(proofSteps(b));
    return {
      programs: programs, size: b.size || '', crust: b.crust || '', minutes: num(b.minutes),
      added: extra ? added : null, reason: extra ? String(b.reason || '').trim() : '',
      proof: pf.proof, proofMinutes: pf.proofMinutes, proofOvernight: pf.proofOvernight, extraProofs: pf.extraProofs,
      ovenTemp: num(b.ovenTemp), ovenMinutes: num(b.ovenMinutes)
    };
  }
  /** The shape a recipe is stored in: trimmed, blank rows dropped, groups in a fixed order. */
  function cleanRecipe(r) {
    return {
      name: String(r.name || '').trim(),
      ingredients: sortIngredients((r.ingredients || []).filter(function (i) { return !isBlankIngredient(i); }).map(cleanIngredient)),
      bake: cleanBake(r.bake),
      method: String(r.method || '').trim(),
      source: cleanSource(r.source),
      link: safeLink(r.link),
      parent: String(r.parent || '').trim(),
      flag: cleanFlag(r.flag),
      originals: (r.originals || []).slice(),
      basedOn: r.basedOn || null
    };
  }
  /** Where a recipe is from. Anything from Reddit is saved as just "Reddit": the link carries the rest. */
  function cleanSource(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return /reddit|(^|[\s,(])\/?r\/\w|(^|[\s,(])\/?u\/\w/i.test(s) ? 'Reddit' : s;
  }
  /** True when nothing about a recipe was entered, so there is no card to make. */
  function isEmptyRecipe(r) {
    var c = cleanRecipe(r), b = c.bake;
    return !c.ingredients.length && !c.method && !c.source && !c.link && !c.parent && !c.flag && !c.originals.length &&
      !b.programs.length && !b.size && !b.crust && b.minutes === null && b.added === null && !b.reason &&
      b.ovenTemp === null && b.ovenMinutes === null && b.proofMinutes === null && !b.proofOvernight && !b.extraProofs.length;
  }
  /** What makes two bakes the same variation: the ingredients and the baking details. */
  function recipeKey(r) {
    var c = cleanRecipe(r), bake = Object.assign({}, c.bake);
    delete bake.reason;
    return JSON.stringify([c.ingredients, bake]);
  }
  function sameDetails(a, b) {
    var x = cleanRecipe(a), y = cleanRecipe(b);
    return x.method === y.method && x.source === y.source && x.link === y.link && x.bake.reason === y.bake.reason &&
      nameKey(x.parent) === nameKey(y.parent) && x.flag === y.flag &&
      JSON.stringify(x.originals) === JSON.stringify(y.originals);
  }
  /** Two names are the same recipe when they match apart from capitals and spacing. */
  function nameKey(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  /** 1 -> "I", 4 -> "IV". */
  function roman(n) {
    n = Math.max(1, Math.floor(n || 1));
    var out = '', table = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    table.forEach(function (t) { while (n >= t[0]) { out += t[1]; n -= t[0]; } });
    return out;
  }
  /** What a bread of a tweak is called: the recipe's name, then the tweak's numeral from II on. */
  function tweakName(name, n) { return n > 1 ? String(name || '').trim() + ' ' + roman(n) : String(name || '').trim(); }

  /**
   * Decide where a bread's recipe goes when the bread is saved. A recipe is a line of tweaks;
   * the bread joins the line it was started from (Bake again, Bake this, Use recipe) or starts one.
   *   draft    the recipe as entered
   *   line     the tweaks of the recipe the bread belongs to, or [] for a new recipe
   *   current  the tweak this bread is on now (when editing), or null
   *   base     the tweak the form was filled from, or null
   *   others   how many OTHER breads are on `current`
   * -> { action: 'none' | 'keep' | 'update' | 'create', id?, basedOn? }
   */
  function planRecipeSave(o) {
    var line = o.line || [];
    var start = o.base || o.current || null;
    if (isEmptyRecipe(o.draft)) return start ? { action: 'keep', id: start.id } : { action: 'none' };
    var key = recipeKey(o.draft);
    var match = line.filter(function (r) { return recipeKey(r) === key; })[0];
    if (match) {
      // Only a form that was filled from this tweak may change its method or source.
      var edited = start && start.id === match.id && !sameDetails(match, o.draft);
      return { action: edited ? 'update' : 'keep', id: match.id };
    }
    var inLine = function (r) { return r && line.some(function (t) { return t.id === r.id; }); };
    if (o.current && !o.others && inLine(o.current)) return { action: 'update', id: o.current.id };
    return { action: 'create', basedOn: start ? start.id : null };
  }
  /** A recipe's ingredients in a line: name and amount each. A part is one entry, by its name. */
  function ingredientSummary(recipe) {
    var parts = {}, out = [];
    (recipe.ingredients || []).map(upgradeIngredient).forEach(function (i) {
      var part = cleanPart(i.part);
      if (part) { if (!parts[part]) { parts[part] = true; out.unshift({ name: partLabel(part), amount: '' }); } return; }
      out.push({ name: ingredientName(i), amount: amountLabel(i) });
    });
    return out.filter(function (x) { return x.name; });
  }

  // ---------- flags ----------
  /** Countries a recipe can be marked with, by ISO code. Shown as their flag emoji. */
  var FLAGS = ('AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG ' +
    'CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FO FR GA GB GD GE GH GI GL GM GN GQ ' +
    'GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS ' +
    'LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK ' +
    'PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR ' +
    'TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW').split(' ');
  /** Not a country: for breads made everywhere (white bread, say). Drawn as a loaf. */
  var GLOBAL = 'GLOBAL';
  function cleanFlag(code) {
    code = String(code || '').trim().toUpperCase();
    return code === GLOBAL || FLAGS.indexOf(code) >= 0 ? code : '';
  }
  /** The flag emoji for a country code: two regional-indicator letters. */
  function flagEmoji(code) {
    code = cleanFlag(code);
    if (code === GLOBAL) return '\u{1F35E}';
    return code ? String.fromCodePoint(0x1F1E6 + code.charCodeAt(0) - 65, 0x1F1E6 + code.charCodeAt(1) - 65) : '';
  }
  var regionNames = null;
  function flagName(code) {
    if (code === GLOBAL) return 'Global';
    try { regionNames = regionNames || new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(code); } catch (e) { return code; }
  }

  // ---------- photos ----------
  /**
   * The moments the owner photographs a bake at, in order. A photo keeps its stage as a label;
   * the third is "after the proof, before the bake".
   */
  var STAGES = [
    { id: 'knead', label: 'Kneading' },
    { id: 'proof', label: 'Proofing' },
    { id: 'proofed', label: 'Proofed' },
    { id: 'bake', label: 'Baked' }
  ];
  /** A stage's place, 1 to 4, or 0 for none. */
  function stageNumber(id) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return i + 1;
    return 0;
  }
  function cleanStage(id) { return stageNumber(id) ? id : ''; }
  function stageLabel(id) { var n = stageNumber(id); return n ? STAGES[n - 1].label : ''; }
  /** The stage a photo starts with, going by its place among the bread's photos: the 1st is kneading, any after the 4th baked. */
  function stageAt(place) { return STAGES[Math.max(1, Math.min(STAGES.length, place)) - 1].id; }
  /** A bread's photos, cover first. The first versions kept a single `photo`. */
  function photosOf(b) {
    if (!b) return [];
    if (Array.isArray(b.photos)) return b.photos.filter(function (p) { return p && p.full; });
    return b.photo && b.photo.full ? [b.photo] : [];
  }

  // ---------- stats ----------
  /** Grams per unit for flour. Cups and spoons are by volume, so they are converted at about 120 g a cup. */
  var FLOUR_GRAMS = { g: 1, oz: 28.35, lb: 453.6, cup: 120, tbsp: 7.5, tsp: 2.5, ml: 0.51 };
  /** One flour row in grams, or null when its amount or unit cannot be weighed. */
  function flourGrams(ing) {
    if (!ing || ing.group !== 'flour') return null;
    var v = parseAmount(ing.amount), k = FLOUR_GRAMS[ing.unit];
    return v === null || !k ? null : v * k;
  }
  /**
   * Minutes one entry took: the machine programs, the time added on Bake, proofing and the oven.
   * A split copy shares the dough with the entry it came from, so only its own baking counts.
   */
  function minutesSpent(bake, splitCopy) {
    var b = cleanBake(bake), sum = 0;
    if (!splitCopy) {
      sum += b.minutes || 0;
      proofSteps(b).forEach(function (s) { sum += s.overnight ? OVERNIGHT_MINUTES : (s.minutes || 0); });
    }
    return sum + (b.added || 0) + (b.ovenMinutes || 0);
  }
  /** Grams as pounds, the way the owner reads weight: "1.9 lb", "3 lb", "126 lb". */
  function fmtWeight(g) {
    var lb = (g || 0) / 453.592;
    return (lb >= 100 ? Math.round(lb) : Math.round(lb * 10) / 10) + ' lb';
  }
  /** "45 min", "3 h 25 min", "2 d 4 h". */
  function fmtSpan(min) {
    min = Math.round(min || 0);
    if (min < 24 * 60) return fmtMinutes(min) || '0 min';
    var d = Math.floor(min / 1440), h = Math.round((min % 1440) / 60);
    if (h === 24) { d++; h = 0; }
    return d + ' d' + (h ? ' ' + h + ' h' : '');
  }

  // ---------- charts ----------
  /**
   * Round steps for an axis that starts at zero and reaches at least `max`: { step, top, ticks },
   * with no more than four steps above zero. `whole` keeps the steps to whole numbers (loaves).
   */
  function axisTicks(max, whole) {
    max = Math.max(num(max) || 0, 0);
    if (!max) return { step: 1, top: 1, ticks: [0, 1] };
    // the smallest of 1, 2, 5 (times a power of ten) that reaches the top in four steps or fewer
    var pow = Math.pow(10, Math.floor(Math.log10(max)) - 1), step = pow;
    if (whole && pow < 1) pow = 1;
    [1, 2, 5, 10, 20, 50, 100].some(function (m) { step = m * pow; return max / step <= 4 + 1e-9; });
    var n = Math.ceil(max / step - 1e-9), ticks = [];
    for (var i = 0; i <= n; i++) ticks.push(+(i * step).toFixed(6));
    return { step: step, top: +(n * step).toFixed(6), ticks: ticks };
  }
  /** A day ("YYYY-MM-DD") as a number that grows by one a day, for placing it along an axis. */
  function dayNumber(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }

  // ---------- ratings ----------
  var RATINGS = [['crust', 'Crust'], ['crumb', 'Crumb'], ['taste', 'Taste']];
  function rating(bread) {
    var r = (bread && bread.ratings) || {};
    var v = RATINGS.map(function (k) { return num(r[k[0]]) || 0; }).filter(function (x) { return x > 0; });
    if (!v.length) return null;
    return v.reduce(function (a, b) { return a + b; }, 0) / v.length;
  }
  function fmtRating(x) { return x === null || x === undefined ? '' : x.toFixed(1); }

  // ---------- machine ----------
  function machinePrograms() { return (LGT.machine && LGT.machine.programs) || []; }
  function program(n) {
    var list = machinePrograms();
    for (var i = 0; i < list.length; i++) if (list[i].n === num(n)) return list[i];
    return null;
  }
  function programList(programs) { return (programs || []).map(program).filter(Boolean); }
  /** The program whose time is set by hand each time it is used, if the machine has one. */
  function manualProgram() { return machinePrograms().filter(function (p) { return p.manual; })[0] || null; }
  /** Loaf sizes on offer: every size until a program is chosen, then the ones every sized program has. */
  function sizesFor(programs) {
    var all = (LGT.machine && LGT.machine.sizes) || [], list = programList(programs);
    if (!list.length) return all.slice();
    var sized = list.filter(function (p) { return p.minutes; });
    if (!sized.length) return [];
    return all.filter(function (s) { return sized.every(function (p) { return p.minutes[s.id] != null; }); });
  }
  function hasCrust(programs) {
    var list = programList(programs);
    return !list.length || list.some(function (p) { return p.crust; });
  }
  function hasDough(programs) { return programList(programs).some(function (p) { return p.dough; }); }
  function hasManual(programs) { return programList(programs).some(function (p) { return p.manual; }); }
  /** A program's time. A dough program's rise is recorded as proofing, so its time is its kneading. */
  function programMinutes(n, size) {
    var p = program(n);
    if (!p) return null;
    if (p.minutes) return p.minutes[size] != null ? p.minutes[size] : null;
    if (p.kneading != null) return p.kneading;
    return p.total != null ? p.total : null;
  }
  /** The machine's own time for the chosen programs. A manual program adds nothing: its time is typed in. */
  function totalMinutes(programs, size) {
    var timed = programList(programs).filter(function (p) { return !p.manual; }), sum = 0;
    if (!timed.length) return null;
    for (var i = 0; i < timed.length; i++) {
      var m = programMinutes(timed[i].n, size);
      if (m === null) return null;
      sum += m;
    }
    return sum;
  }
  function programLabels(programs) {
    return programList(programs).map(function (p) { return p.n + ' · ' + p.name; });
  }
  function toggleProgram(programs, n) {
    return programs.indexOf(n) >= 0 ? programs.filter(function (x) { return x !== n; }) : programs.concat([n]);
  }
  /** True when the details record an actual bake. Dough programs alone, or nothing at all, are not one. */
  function isBaked(bake) {
    var b = cleanBake(bake);
    return programList(b.programs).some(function (p) { return !p.dough; }) || b.ovenTemp !== null || b.ovenMinutes !== null;
  }
  function sizeLabel(id) {
    var s = ((LGT.machine && LGT.machine.sizes) || []).filter(function (x) { return x.id === id; })[0];
    return s ? s.label : (id ? id + ' lb' : '');
  }
  function crustLabel(id) {
    var c = ((LGT.machine && LGT.machine.crusts) || []).filter(function (x) { return x.id === id; })[0];
    return c ? c.label : '';
  }
  /** 2 -> "2nd", 3 -> "3rd", 11 -> "11th". */
  function ordinal(n) {
    var t = n % 100, u = n % 10;
    return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th');
  }
  /**
   * Apply a change to the baking details, keeping size, crust, time and added time consistent
   * with the programs. `steps` in the patch is the list of proofs (see `proofSteps`).
   */
  function withBake(bake, patch) {
    var prev = cleanBake(bake);
    var next = Object.assign({}, prev, patch);
    next.programs = programsOf(next);
    var steps = Array.isArray(patch.steps) ? patch.steps : proofSteps(next);
    delete next.steps;
    var wasAuto = prev.minutes === null || prev.minutes === totalMinutes(prev.programs, prev.size);
    if ('programs' in patch || 'size' in patch) {
      var sizes = sizesFor(next.programs);
      if (!sizes.some(function (s) { return s.id === next.size; })) next.size = sizes.length === 1 ? sizes[0].id : '';
      if (!hasCrust(next.programs)) next.crust = '';
      if (manualProgram() && !hasManual(next.programs)) { next.added = null; next.reason = ''; }
    }
    if (('programs' in patch || 'size' in patch) && wasAuto && !('minutes' in patch)) {
      next.minutes = totalMinutes(next.programs, next.size);
    }
    // A proof in the machine with no time yet starts at the machine's usual one when a dough
    // program is chosen: the program's rise is that proof. (Tapping the machine as a place
    // starts it there too: see toggleProof.)
    var usual = machineProofMinutes();
    if (usual !== null && hasDough(next.programs) && !hasDough(prev.programs)) {
      steps = steps.map(function (s) {
        return s.place === 'machine' && s.minutes === null && !s.overnight ? Object.assign({}, s, { minutes: usual }) : s;
      });
    }
    return Object.assign(next, proofFields(steps));
  }

  // ---------- links ----------
  function safeLink(s) {
    s = String(s || '').trim();
    if (!s || /\s/.test(s)) return '';
    if (/^https:\/\//i.test(s)) return s;
    if (/^http:\/\//i.test(s)) return 'https://' + s.slice(7);
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(s)) return 'https://' + s;
    return '';
  }

  // ---------- images (browser only) ----------
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { resolve({ img: img, release: function () { URL.revokeObjectURL(url); } }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }
  /** Draw a region of an image (the whole image by default) no larger than `max` on its long side. */
  function drawToBlob(img, max, quality, region) {
    var r = region || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    var scale = Math.min(1, max / Math.max(r.w, r.h));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(r.w * scale));
    canvas.height = Math.max(1, Math.round(r.h * scale));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, canvas.width, canvas.height);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('image')); }, 'image/jpeg', quality || 0.85);
    });
  }
  function resizeImage(file, max, quality) {
    return loadImage(file).then(function (h) {
      return drawToBlob(h.img, max, quality).then(function (b) { h.release(); return b; }, function (e) { h.release(); throw e; });
    });
  }

  LGT.util = {
    today: today, isoDay: isoDay, parseDate: parseDate, fmtDate: fmtDate,
    num: num, fmtMinutes: fmtMinutes, splitMinutes: splitMinutes, joinMinutes: joinMinutes,
    prettyAmount: prettyAmount, parseAmount: parseAmount, amountLabel: amountLabel, unitLabel: unitLabel,
    UNITS: UNITS, GROUPS: GROUPS, GROUP_LABEL: GROUP_LABEL, DEFAULT_TYPES: DEFAULT_TYPES, DEFAULT_UNIT: DEFAULT_UNIT,
    DEFAULT_TYPE: DEFAULT_TYPE, PROOF_PLACES: PROOF_PLACES, OVERNIGHT_MINUTES: OVERNIGHT_MINUTES, proofLabels: proofLabels, proofSteps: proofSteps,
    toggleProof: toggleProof, proofDefault: proofDefault, fmtProof: fmtProof, proofTimes: proofTimes, proofTimeValue: proofTimeValue, withProofTime: withProofTime,
    ordinal: ordinal, countedRow: countedRow, STAPLES: STAPLES, STARTING: STARTING, upgradeIngredient: upgradeIngredient,
    PARTS: PARTS, cleanPart: cleanPart, partLabel: partLabel, partRows: partRows, nextType: nextType, UNOFFERED: UNOFFERED,
    cleanDefaults: cleanDefaults, defaultRows: defaultRows, untouched: untouched,
    ingredientName: ingredientName, ingredientDetail: ingredientDetail, ingredientEmoji: ingredientEmoji, newIngredient: newIngredient,
    cleanIngredient: cleanIngredient, isBlankIngredient: isBlankIngredient, changedLines: changedLines,
    emptyRecipe: emptyRecipe, isEmptyRecipe: isEmptyRecipe, cleanRecipe: cleanRecipe, cleanBake: cleanBake,
    recipeKey: recipeKey, nameKey: nameKey, planRecipeSave: planRecipeSave, roman: roman, tweakName: tweakName, ingredientSummary: ingredientSummary,
    FLAGS: FLAGS, GLOBAL: GLOBAL, cleanFlag: cleanFlag, flagEmoji: flagEmoji, flagName: flagName, cleanSource: cleanSource, photosOf: photosOf,
    STAGES: STAGES, stageNumber: stageNumber, cleanStage: cleanStage, stageLabel: stageLabel, stageAt: stageAt, flourGrams: flourGrams, minutesSpent: minutesSpent, fmtWeight: fmtWeight, fmtSpan: fmtSpan,
    RATINGS: RATINGS, rating: rating, fmtRating: fmtRating, axisTicks: axisTicks, dayNumber: dayNumber,
    program: program, manualProgram: manualProgram, sizesFor: sizesFor, hasCrust: hasCrust, hasDough: hasDough,
    hasManual: hasManual, programMinutes: programMinutes, totalMinutes: totalMinutes, programLabels: programLabels,
    toggleProgram: toggleProgram, isBaked: isBaked, sizeLabel: sizeLabel, crustLabel: crustLabel, withBake: withBake,
    safeLink: safeLink, loadImage: loadImage, drawToBlob: drawToBlob, resizeImage: resizeImage
  };
})(typeof window !== 'undefined' ? window : globalThis);
