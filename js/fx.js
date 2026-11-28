/* Small celebrations, in the manner of the owner's Throughline: a burst of gold sparks where
   something good just happened, a card that springs up for an achievement, and a little loaf
   that grows as a bake's photos come in. All of it is decoration: nothing here blocks a tap,
   and it stands down when the phone asks for less motion. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  var doc = root.document;

  // honey, toffee, butter, crust: the app's own golds and browns
  var GOLD = ['#E8A532', '#C27C3A', '#F8E9C4', '#E8A532', '#A35F1F'];
  // flour: what is left in the air when something is taken away
  var FLOUR = ['#E3D6C2', '#D8CAB4', '#F4EBDB', '#C9B79C'];
  var SPARK = '<svg viewBox="0 0 12 12"><path d="M6 0l1.4 4.6L12 6l-4.6 1.4L6 12l-1.4-4.6L0 6l4.6-1.4z" fill="currentColor"/></svg>';

  /** No celebrations at all. The flows under test set this, so nothing moves under them. */
  function quiet() { return !!root.__lgtQuiet; }
  /** The phone asked for less motion: cards still show, nothing flies. */
  function calm() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function still() { return quiet() || calm() || !doc || !doc.body; }
  /** A tap in the hand, where the phone can give one (an iPhone cannot). */
  function buzz(pattern) { try { if (!quiet() && root.navigator && root.navigator.vibrate) root.navigator.vibrate(pattern); } catch (e) { /* no matter */ } }

  if (doc && quiet()) doc.documentElement.classList.add('quiet');

  // Where the last tap landed: a page opens out of it, and a photo grows from it.
  var tap = null;
  if (doc && doc.addEventListener) {
    doc.addEventListener('pointerdown', function (e) { tap = { x: e.clientX, y: e.clientY, at: Date.now() }; }, true);
    doc.addEventListener('touchstart', function () {}, { passive: true });      // so an iPhone shows a press (:active)
  }
  /** Where the tap that just opened something landed, or null (nothing was tapped, or nothing should move). */
  function origin() {
    return tap && !still() && Date.now() - tap.at < 1000 ? { x: Math.round(tap.x), y: Math.round(tap.y) } : null;
  }

  function later(fn, ms) { return root.setTimeout(fn, ms); }
  /** The middle of an element, if any of it is on screen. */
  function center(el) {
    if (!el || !el.getBoundingClientRect) return null;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > root.innerHeight) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r };
  }
  /** Add a piece of decoration at a point (y left out: its own style says how high), for `life` ms. */
  function put(el, x, y, life) {
    el.style.left = x + 'px';
    if (y !== null) el.style.top = y + 'px';
    el.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(el);
    later(function () { el.remove(); }, life);
    return el;
  }

  /**
   * A burst of four-point sparks from a point, flung outwards and fading.
   * opts: colors, spread (how far, px), emojis (a few of the sparks are these instead),
   *       dots (round specks instead of sparks)
   */
  function sparkle(x, y, n, opts) {
    if (still()) return;
    opts = opts || {};
    var colors = opts.colors || GOLD, spread = opts.spread || 50, emojis = opts.emojis || [];
    for (var i = 0; i < n; i++) {
      var s = doc.createElement('span'), a = Math.random() * Math.PI * 2, r = spread * (0.6 + Math.random() * 0.8);
      var emoji = emojis.length && i % 4 === 3 ? emojis[Math.floor(i / 4) % emojis.length] : '';
      s.className = 'spark' + (emoji ? ' em' : opts.dots ? ' dot' : '');
      s.style.setProperty('--dx', Math.cos(a) * r + 'px');
      s.style.setProperty('--dy', Math.sin(a) * r + 'px');
      s.style.setProperty('--rot', (Math.random() * 180 - 90) + 'deg');
      if (emoji) s.textContent = emoji;
      else {
        var size = 7 + Math.random() * 9;
        s.style.width = s.style.height = size + 'px';
        s.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px';
        s.style.color = colors[i % colors.length];
        if (!opts.dots) s.innerHTML = SPARK;
      }
      put(s, x, y, 900);
    }
  }
  /** Sparks from the middle of an element (or a point inside it: at = [fraction across, fraction down]). */
  function sparkleAt(el, n, opts, at) {
    var c = center(el);
    if (!c) return false;
    if (at) sparkle(c.r.left + c.r.width * at[0], c.r.top + c.r.height * at[1], n, opts);
    else sparkle(c.x, c.y, n, opts);
    return true;
  }
  /** One emoji that rises from a point and fades. */
  function float(x, y, emoji) {
    if (still() || !emoji) return;
    var e = doc.createElement('span');
    e.className = 'floaty';
    e.textContent = emoji;
    put(e, x, y, 1300);
  }
  /**
   * A small emoji that pops out of what was tapped and drifts up.
   * at: where in the element it starts, as [fraction across, fraction down] (the top middle unless given)
   * o: up (how far it rises, px), dx (how far it drifts sideways, px)
   */
  function puff(el, emoji, at, o) {
    if (still() || !emoji) return;
    var c = center(el);
    if (!c) return;
    var e = doc.createElement('span');
    e.className = 'puff';
    e.textContent = emoji;
    o = o || {};
    e.style.setProperty('--dx', (o.dx === undefined ? Math.random() * 24 - 12 : o.dx) + 'px');
    e.style.setProperty('--rot', (Math.random() * 30 - 15) + 'deg');
    if (o.up) e.style.setProperty('--up', o.up + 'px');
    at = at || [0.5, 0.1];
    put(e, c.r.left + c.r.width * at[0], c.r.top + c.r.height * at[1], 1000);
  }
  /** Something taken away: a puff of flour where it was. */
  function poof(el) {
    sparkleAt(el, 9, { colors: FLOUR, spread: 30, dots: true });
    buzz(5);
  }
  /** A ring that widens from a button as it is pressed. */
  function ring(el) {
    if (still()) return;
    var c = center(el);
    if (!c) return;
    var r = doc.createElement('span');
    r.className = 'ringfx';
    r.style.width = c.r.width + 'px';
    r.style.height = c.r.height + 'px';
    r.style.margin = (-c.r.height / 2) + 'px 0 0 ' + (-c.r.width / 2) + 'px';
    put(r, c.x, c.y, 650);
  }
  /** Emoji falling the height of the screen, behind whatever is being celebrated. */
  function rain(emojis, n) {
    if (still() || !emojis || !emojis.length) return;
    for (var i = 0; i < n; i++) (function (i) {
      later(function () {
        var e = doc.createElement('span');
        e.className = 'rainy';
        e.textContent = emojis[i % emojis.length];
        e.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
        e.style.setProperty('--rot', (Math.random() * 240 - 120) + 'deg');
        e.style.setProperty('--t', (1.5 + Math.random() * 0.9) + 's');
        e.style.fontSize = (20 + Math.random() * 14) + 'px';
        put(e, Math.random() * root.innerWidth, -40, 2600);
      }, i * 70 + Math.random() * 120);
    })(i);
  }
  /** Play a one-shot animation class on an element again. */
  function replay(el, cls) {
    if (!el || still()) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    later(function () { el.classList.remove(cls); }, 900);
  }

  // ---------- what a bread looks like ----------
  var KINDS = [
    [/baguette|ficelle|[ée]pi\b/i, '🥖'], [/croissant/i, '🥐'], [/pretzel|brezel/i, '🥨'], [/bagel/i, '🥯'],
    [/pancake|cr[eê]pe/i, '🥞'], [/waffle/i, '🧇'], [/pizza/i, '🍕'], [/do(ugh)?nut/i, '🍩'],
    [/noodle|ramen/i, '🍜'], [/pasta|spaghetti|lasagn/i, '🍝'], [/naan|pita|flatbread|tortilla|focaccia|roti/i, '🫓'],
    [/cake|muffin|banana bread/i, '🧁'], [/cookie|biscuit/i, '🍪'], [/\bpie\b/i, '🥧'], [/queijo|cheese/i, '🧀']
  ];
  /** The emoji closest to what was baked, going by its name. */
  function breadEmoji(name) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0].test(String(name || ''))) return KINDS[i][1];
    return '🍞';
  }

  // ---------- greeting what was just added ----------
  var STEP = 270, FIRST_LOOK = 240, busyUntil = 0;
  /** How much longer (ms) a greeting will be playing: what follows it waits its turn. */
  function settling() { return Math.max(0, busyUntil - Date.now()); }
  /** The page in front, not counting one on its way out; null when it is one of the tabs. */
  function front() {
    var screens = doc.querySelectorAll('.screen:not(.leaving)');
    return screens[screens.length - 1] || null;
  }
  /**
   * Find what was just added on screen (the piece marked data-fresh), bring it into view and
   * throw sparks from it. If it is not on this screen, the sparks come from its tab instead.
   * kind: 'bread' | 'recipe'
   * opts: emoji (floats up from it), flag and more (join the sparks), stages (the loaf is baked
   *       on it first, in that many beats: 2 for a dough, 4 for a baked loaf)
   */
  function greet(kind, opts) {
    if (still()) return;
    opts = opts || {};
    var tries = 0, extras = [opts.emoji, opts.flag].concat(opts.more || []).filter(Boolean), stages = opts.stages || 0;
    busyUntil = Date.now() + FIRST_LOOK + (stages ? stages * STEP + 160 : 0) + 650;
    function celebrate(x, y, n, spread) {
      sparkle(x, y, n, { spread: spread, emojis: extras });
      if (opts.emoji) float(x, y - 6, opts.emoji);
      buzz(12);
    }
    function look() {
      // only what is on the page in front counts: a tile under an open page cannot be seen
      var top = front();
      var list = Array.prototype.filter.call(doc.querySelectorAll('[data-fresh="' + kind + '"]'), function (el) {
        var on = el.closest('.screen');
        return on ? on === top : !top;
      });
      var el = list[list.length - 1];
      if (el) {
        var r = el.getBoundingClientRect(), seen = r.top >= 60 && r.bottom <= root.innerHeight - 90;
        var go = function () {
          var c = center(el);
          if (!c) return;
          if (stages) lapse(c.x, c.y, stages, function () { celebrate(c.x, c.y, 14, 70); });
          else celebrate(c.x, c.y, 14, 70);
        };
        if (seen || !el.scrollIntoView) go();
        else {
          try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
          busyUntil += 420;
          later(go, 420);
        }
        return;
      }
      if (++tries < 4) { later(look, 100); return; }
      // not on this page: its tab catches it, or failing that the middle of the screen
      var tab = top ? null : doc.querySelector('.tabbar .tab[data-tab="' + (kind === 'recipe' ? 'recipes' : 'gallery') + '"] .icon');
      var c = center(tab);
      busyUntil = Date.now() + 650;
      if (c) { celebrate(c.x, c.y, 10, 44); replay(tab, 'hop'); }
      else celebrate(root.innerWidth / 2, root.innerHeight * 0.42, 14, 80);
    }
    later(look, FIRST_LOOK);
  }

  // ---------- a bake's photos: the loaf grows with each one ----------
  // The owner takes them at kneading, proofing, shaped before the bake, and baked.
  var DOUGH = 'fill="#F6E8CB" stroke="#D9BF8F" stroke-width="2"';
  var STAGES = [
    // kneading: a ball of dough on a floured board
    '<ellipse cx="32" cy="51" rx="23" ry="3.5" fill="#EADCC1"/>' +
    '<g class="part"><path d="M13 43c0-11 8-19 19-19s19 8 19 19c0 5-8 8-19 8s-19-3-19-8z" ' + DOUGH + '/>' +
    '<path d="M24 33c3-3 7-4 11-3" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".9"/></g>' +
    '<circle cx="9" cy="47" r="1.6" fill="#D9BF8F"/><circle cx="56" cy="49" r="1.4" fill="#D9BF8F"/><circle cx="50" cy="55" r="1.2" fill="#D9BF8F"/>',
    // proofing: risen over the rim of a bowl
    '<g class="part"><path d="M12 36c0-12 8-21 20-21s20 9 20 21z" ' + DOUGH + '/>' +
    '<path d="M23 26c3-4 7-5 11-4" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".9"/></g>' +
    '<path d="M9 35h46c0 12-9 20-23 20S9 47 9 35z" fill="#B9C39C" stroke="#8C9A6C" stroke-width="2" stroke-linejoin="round"/>' +
    '<path class="up" d="M32 11V4M28.5 7.5L32 4l3.5 3.5" fill="none" stroke="#C27C3A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    // shaped and scored, on its tray, before the bake
    '<rect x="7" y="47" width="50" height="5" rx="2.5" fill="#B5A898"/>' +
    '<path d="M10 44c0-12 8-20 22-20s22 8 22 20c0 2-2 3-4 3H14c-2 0-4-1-4-3z" ' + DOUGH + '/>' +
    '<path class="score" d="M21 31l5 8M30 29l5 8M39 31l5 8" fill="none" stroke="#C9AD7C" stroke-width="2.6" stroke-linecap="round"/>',
    // baked: golden, with steam
    '<rect x="7" y="47" width="50" height="5" rx="2.5" fill="#B5A898"/>' +
    '<path d="M10 44c0-12 8-20 22-20s22 8 22 20c0 2-2 3-4 3H14c-2 0-4-1-4-3z" fill="#D18B3D" stroke="#A35F1F" stroke-width="2"/>' +
    '<path d="M21 31l5 8M30 29l5 8M39 31l5 8" fill="none" stroke="#F6DDAE" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path class="steam" d="M24 19c-2-3 2-5 0-8M32 17c-2-3 2-5 0-8M40 19c-2-3 2-5 0-8" fill="none" stroke="#B9AB98" stroke-width="2" stroke-linecap="round"/>'
  ];
  /** The drawing for a stage (1 to 4), as SVG: the loaders use the same loaf. */
  function art(n) {
    return '<svg viewBox="0 0 64 64">' + STAGES[Math.max(1, Math.min(STAGES.length, n)) - 1] + '</svg>';
  }
  /** The little loaf at its nth stage (1 to 4, the last for any after), over an element. */
  function stage(el, n) {
    if (still()) return;
    var c = center(el);
    if (!c) return;
    var i = Math.max(1, Math.min(STAGES.length, n)), s = doc.createElement('span');
    s.className = 'stagefx s' + i;
    s.innerHTML = art(i);
    put(s, c.x, c.y, 1500);
    if (i === STAGES.length) later(function () { sparkle(c.x, c.y, 12, { spread: 58 }); }, 260);
    else sparkle(c.x, c.y, 5, { spread: 44 });
    buzz(8);
  }

  /**
   * The loaf going from dough to as far as it got (stage `upTo`) in a few quick beats, where a new
   * entry has just landed; `done` is called as the last one settles.
   */
  function lapse(x, y, upTo, done) {
    var s = doc.createElement('span'), i = 0;
    function next() {
      i++;
      s.className = 'stagefx lapse s' + i;
      s.innerHTML = art(i);
      buzz(4);
      if (i < upTo) later(next, STEP);
      else later(function () { s.classList.add('off'); done(); }, STEP + 160);
    }
    put(s, x, y, upTo * STEP + 700);
    next();
  }

  /** A bread's stars, tapped on its page: the filled ones blink in turn and a few sparks fly. */
  function twinkle(box) {
    if (still() || !box) return;
    var n = 0;
    Array.prototype.forEach.call(box.querySelectorAll('.star'), function (star) {
      var fill = star.querySelector('.fill');
      if (!fill || !parseFloat(fill.style.width)) return;
      later(function () { replay(star, 'twinkle'); }, n++ * 45);
    });
    if (n) sparkleAt(box, Math.min(14, 4 + n), { spread: 70 });
    buzz(6);
  }
  /** A recipe has been read from a picture: sparks at the top of the page it opens in. */
  function read() {
    later(function () { sparkle(root.innerWidth / 2, 132, 16, { spread: 96, emojis: ['📖', '✨'] }); buzz(10); }, 300);
  }

  /** Five stars for crust, crumb and taste alike: the whole rating throws stars. */
  function perfect(el) {
    sparkleAt(el, 30, { spread: 120, emojis: ['⭐', '🌟'] });
    buzz([10, 40, 10, 40, 18]);
  }
  /** A bread marked as given away: the box throws sparks and a present or two. */
  function gift(el) {
    sparkleAt(el, 12, { spread: 52, emojis: ['🎁', '💝'] });
    buzz(10);
  }

  /** Sparks from a star as it is picked: more of them for five. */
  function star(el, value) {
    if (!value) return;
    sparkleAt(el, value >= 5 ? 16 : value >= 4 ? 9 : 6, { spread: value >= 5 ? 62 : 34 });
    buzz(value >= 5 ? [8, 30, 12] : 6);
  }

  // ---------- achievements ----------
  var showing = null;
  /** Where achievements are kept: the Stats tab's icon, while the tabs can be seen. */
  function home() {
    if (still() || doc.querySelector('.screen:not(.leaving), .dim, .busy, .viewer')) return null;
    return doc.querySelector('.tabbar .tab[data-tab="stats"] .icon');
  }
  /** The card leaves: into the Stats tab when that is in sight (it hops as it catches it), else it fades. */
  function dismiss(card) {
    if (!card || card.gone) return;
    card.gone = true;
    var tab = home(), from = center(card), to = center(tab);
    function gone() { card.remove(); if (showing === card) showing = null; }
    if (from && to) {
      card.style.setProperty('--tx', (to.x - from.x) + 'px');
      card.style.setProperty('--ty', (to.y - from.y) + 'px');
      card.classList.add('fly');
      later(function () { gone(); replay(tab, 'hop'); sparkle(to.x, to.y, 8, { spread: 34 }); buzz(8); }, 430);
    } else {
      card.classList.add('out');
      later(gone, 340);
    }
  }
  function line(a) {
    var row = doc.createElement('div'), e = doc.createElement('span'), t = doc.createElement('span'), b = doc.createElement('b'), g = doc.createElement('i');
    row.className = 'urow';
    e.className = 'uemoji';
    e.textContent = a.emoji;
    b.textContent = a.name;
    g.textContent = a.goal;
    t.appendChild(b);
    t.appendChild(g);
    row.appendChild(e);
    row.appendChild(t);
    return row;
  }
  /**
   * The card that springs up when achievements are earned: one, or several at once. It leaves
   * by itself (sooner for one), or at a tap. Shown even when little should move; never when quiet.
   */
  function unlock(list) {
    if (quiet() || !doc || !doc.body || !list || !list.length) return;
    if (showing) dismiss(showing);
    var card = doc.createElement('div');
    card.className = 'unlock' + (list.length > 1 ? ' many' : '');
    card.setAttribute('role', 'status');
    list.forEach(function (a) { card.appendChild(line(a)); });
    doc.body.appendChild(card);
    showing = card;
    var c = center(card);
    if (c) sparkle(c.x, c.y, 26, { spread: 130 });
    rain(list.map(function (a) { return a.emoji; }), Math.min(20, 8 + list.length * 2));
    buzz([10, 40, 18]);
    card.addEventListener('click', function () { dismiss(card); });
    // one leaves soon; several stay long enough to be read (a tap sends any of them off)
    later(function () { dismiss(card); }, list.length > 1 ? Math.min(20000, 4000 + list.length * 900) : 3000);
  }

  /** The loaf in the corner of the Gallery likes being tapped; now and then it throws bread. */
  var taps = 0;
  function mark(el) {
    replay(el, 'hop');
    taps++;
    if (taps % 5 === 0) {
      sparkleAt(el, 20, { spread: 120 });
      rain(['🍞', '🥖', '🥐', '🥨', '🥯'], 18);
    } else sparkleAt(el, 6, { spread: 36 });
    buzz(6);
  }

  /** The app has just opened: what its name is after pops out of the end of it. */
  function hello(el) {
    later(function () { puff(el, '🍞', [1.05, 0.62], { up: 20, dx: 10 }); }, 700);
  }
  /**
   * A pastry looks over the tab bar for a moment, then ducks back down. Only while the tabs are
   * all there is to see; returns whether it showed. It is the one piece of decoration that takes
   * a tap, because a tap on it is meant for it: caught, it bursts and a few more fall.
   */
  function peek(emoji) {
    if (still() || !emoji || !doc.querySelector('.tabbar')) return false;
    if (doc.querySelector('.screen, .dim, .busy, .viewer, .unlock')) return false;
    var e = doc.createElement('span');
    e.className = 'peek';
    e.textContent = emoji;
    e.addEventListener('click', function () {
      var c = center(e);
      e.remove();
      if (c) sparkle(c.x, c.y - 10, 16, { spread: 64, emojis: [emoji] });
      rain([emoji], 9);
      buzz([8, 30, 8]);
    });
    put(e, Math.round(root.innerWidth * (0.12 + Math.random() * 0.5)), null, 3600);
    return true;
  }

  LGT.fx = {
    quiet: quiet, calm: calm, still: still, origin: origin, sparkle: sparkle, sparkleAt: sparkleAt, float: float, puff: puff, poof: poof,
    ring: ring, rain: rain, replay: replay, buzz: buzz, art: art, breadEmoji: breadEmoji, greet: greet, settling: settling, stage: stage,
    twinkle: twinkle, read: read, star: star, perfect: perfect, gift: gift, unlock: unlock, mark: mark, hello: hello, peek: peek
  };
})(typeof window !== 'undefined' ? window : globalThis);
