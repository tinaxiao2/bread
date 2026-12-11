/* The screens: Gallery, a bread's page, Recipes, a recipe's page, and the two forms. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  var H = root.htmPreact, html = H.html, useState = H.useState, useEffect = H.useEffect, useRef = H.useRef;
  var U = LGT.util, ui = LGT.ui, F = LGT.fields, store = LGT.store, importer = LGT.importer;
  var Icon = ui.Icon, Field = F.Field;

  // ---------- recipe drafts ----------
  // A draft holds what is shared (name, method, source) and one or more variants
  // (ingredients + baking details). Only an imported recipe has more than one variant.
  function draftFromRecipe(r) {
    return {
      name: r.name || '', method: r.method || '', source: U.cleanSource(r.source), link: r.link || '', parent: r.parent || '', flag: U.cleanFlag(r.flag),
      parentFlag: r.parent ? store.labelFlag(r.parent) : '',
      originals: (r.originals || []).slice(), basedOn: r.basedOn || null, index: 0,
      variants: [{ label: '', ingredients: F.keyed((r.ingredients || []).map(U.upgradeIngredient)), bake: U.cleanBake(r.bake) }]
    };
  }
  function blankDraft() {
    return draftFromRecipe(U.emptyRecipe());
  }
  function draftFromReading(reading) {
    return {
      name: reading.name, method: reading.method, source: reading.source, link: reading.link || '', parent: '', flag: '', parentFlag: '',
      originals: [], basedOn: null, index: 0,
      variants: reading.variants.map(function (v, i) {
        var d = importer.toDraft(reading, i);
        return { label: importer.variantLabel(v), ingredients: F.keyed(d.ingredients.map(U.upgradeIngredient)), bake: d.bake };
      })
    };
  }
  /**
   * A saved recipe with a reading laid over it (the Inbox's Overwrite): the reading's ingredients,
   * method, source, link, oven and crust replace the recipe's wherever the reading has them; its
   * name, label, flag, programs and proofs stay, so the breads on it stay with it.
   */
  function overwrite(saved, read) {
    var rv = read.variants[0], sv = saved.variants[0], bake = Object.assign({}, sv.bake);
    ['ovenTemp', 'ovenMinutes', 'crust'].forEach(function (k) {
      if (rv.bake[k] !== null && rv.bake[k] !== undefined && rv.bake[k] !== '') bake[k] = rv.bake[k];
    });
    var out = Object.assign({}, saved, { variants: [Object.assign({}, sv, {
      ingredients: rv.ingredients.length ? rv.ingredients : sv.ingredients, bake: bake })] });
    ['method', 'source', 'link'].forEach(function (k) { if (read[k]) out[k] = read[k]; });
    return out;
  }
  function recipeOf(d, index) {
    var v = d.variants[index === undefined ? d.index : index];
    return {
      name: d.name, ingredients: v.ingredients, bake: v.bake, method: d.method,
      source: d.source, link: d.link, parent: d.parent, flag: d.flag, parentFlag: d.parentFlag, originals: d.originals, basedOn: d.basedOn
    };
  }
  /** True while the form offers the recipe's own sizes, which stand in for the loaf-size field. */
  function sizedVariants(d) {
    return d.variants.length > 1 && d.variants.every(function (v) { return v.bake.size; });
  }
  function withRecipe(d, r) {
    var variants = d.variants.slice();
    variants[d.index] = Object.assign({}, variants[d.index], { ingredients: r.ingredients, bake: r.bake });
    return Object.assign({}, d, { method: r.method, source: r.source, link: r.link, parent: r.parent, parentFlag: r.parentFlag, originals: r.originals, variants: variants });
  }

  // ---------- shared pieces ----------
  function bestRating(breads) {
    var best = null;
    breads.forEach(function (b) { var x = U.rating(b); if (x !== null && (best === null || x > best)) best = x; });
    return best;
  }

  /** A tile's place in the grid, for arriving in turn (the first ten; the rest come with the tenth). */
  function place(i) { return i === undefined ? null : '--i:' + Math.min(i, 9); }
  function Tile(props) {
    var b = props.bread, cover = U.photosOf(b)[0], has = !!cover;
    var r = b.recipeId ? store.recipe(b.recipeId) : null;
    var fresh = store.justAdded('bread', b.id);                          // just saved: it settles in and is greeted
    return html`<button type="button" class=${'tile' + (has ? ' has' : '') + (fresh ? ' fresh' : '')} data-fresh=${fresh ? 'bread' : null}
        style=${place(props.i)} onClick=${props.onOpen}>
      ${has ? html`<${ui.Photo} id=${cover.thumb || cover.full}/>` : html`<span class="blank"><${Icon} name="loaf"/></span>`}
      ${U.photosOf(b).length > 1 ? html`<span class="many" aria-hidden="true"><${Icon} name="image"/></span>` : null}
      <span class="tl">${U.isBaked(r ? r.bake : null) ? null : html`<span class="flag">Dough</span>`}<${ui.Score} value=${U.rating(b)}/>${
        b.gifted ? html`<span class="gift" role="img" aria-label="Gifted"><${Icon} name="gift"/></span>` : null}</span>
      <span class="meta"><b><${ui.Named} flag=${store.breadFlag(b)} name=${b.name}/></b><small>${U.fmtDate(b.date) || '–'}</small></span>
    </button>`;
  }

  function bakeLine(bake) {
    var b = U.cleanBake(bake), labels = U.programLabels(b.programs), parts = [];
    if (labels.length) parts.push(labels.join(' + '));
    if (b.minutes !== null) parts.push(U.fmtMinutes(b.minutes) + (b.added ? ' + ' + U.fmtMinutes(b.added) : ''));
    else if (b.added) parts.push('+' + U.fmtMinutes(b.added));
    if (b.ovenTemp !== null) parts.push(b.ovenTemp + '°F');
    return parts.join(' · ');
  }

  /**
   * The recipe as a card: ingredients, baking details, method, source, original images.
   * props: recipe, title, tag, action, onAction, onOpen, onView, against (a recipe whose
   * ingredient lines this one is compared with, so the lines that differ stand out)
   */
  function RecipeCard(props) {
    var r = props.recipe, source = U.cleanSource(r.source), b = U.cleanBake(r.bake), labels = U.programLabels(b.programs), cells = [];
    if (labels.length) cells.push(['Setting', labels]);
    if (b.size) cells.push(['Loaf size', [U.sizeLabel(b.size)]]);
    if (b.crust) cells.push(['Crust color', [U.crustLabel(b.crust)]]);
    if (b.minutes !== null) cells.push(['Time', [U.fmtMinutes(b.minutes)]]);
    if (b.added) cells.push(['Added', ['+' + U.fmtMinutes(b.added)], b.reason]);
    // a proof per place, in the order they happened: where, and for how long
    U.proofSteps(b).forEach(function (x, i) {
      var place = U.proofLabels([x.place])[0] || '', t = U.fmtProof(x);
      if (place || t) cells.push([i ? U.ordinal(i + 1) + ' proof' : 'Proofing', [place || t], place ? t : '']);
    });
    if (b.ovenTemp !== null) cells.push(['Oven', [b.ovenTemp + '°F'], b.ovenMinutes !== null ? U.fmtMinutes(b.ovenMinutes) : '']);
    else if (b.ovenMinutes !== null) cells.push(['Oven', [U.fmtMinutes(b.ovenMinutes)]]);
    var link = U.safeLink(r.link), host = '';
    try { host = link ? new URL(link).hostname.replace(/^www\./, '') : ''; } catch (e) { host = ''; }
    var ings = (r.ingredients || []).map(U.upgradeIngredient).filter(function (i) { return U.ingredientName(i); });
    var marks = props.against ? U.changedLines(props.against, { ingredients: ings }) : [];
    return html`<div class="rcard">
      ${props.title ? html`<div class="rhead">
        <button type="button" class="open" onClick=${props.onOpen}>
          <span class="rl"><span class="label">Recipe</span>${props.tag ? html`<span class="pill sage">${props.tag}</span>` : null}</span>
          <h3 class="serif"><${ui.Named} flag=${store.recipeFlag(r)} name=${props.name || r.name}/></h3>
        </button>
        ${props.action ? html`<button type="button" class="btn primary sm" onClick=${props.onAction}>${props.action}</button>` : null}
      </div>` : null}
      ${ings.length ? html`<ul class="ings">
        ${ings.map(function (i, n) {
          var detail = U.ingredientDetail(i), part = U.cleanPart(i.part), before = n ? U.cleanPart(ings[n - 1].part) : '';
          // a part made ahead (the tangzhong) is listed first, under its own name
          return [
            part && part !== before ? html`<li key=${'p' + n} class="parthead" style=${'--k:' + Math.min(n, 14)}>${U.partLabel(part)}</li>` : null,
            html`<li key=${n} class=${(marks[n] ? 'diff' : '') + (part ? ' inpart' : before ? ' afterpart' : '')} style=${'--k:' + Math.min(n, 14)}><span>${U.ingredientName(i)}${
              detail ? html`<em>${detail}</em>` : null}</span><b>${U.amountLabel(i)}</b></li>`
          ];
        })}
      </ul>` : null}
      ${cells.length ? html`<div class="bake">
        ${cells.map(function (c) {
          return html`<div key=${c[0]}><span class="label">${c[0]}</span>
            ${c[1].map(function (line, n) { return html`<b key=${n}>${line}</b>`; })}
            ${c[2] ? html`<small>${c[2]}</small>` : null}</div>`;
        })}
      </div>` : null}
      ${r.method ? html`<div class="method"><span class="label">Method</span><p>${r.method}</p></div>` : null}
      ${source || link ? html`<div class="src"><${Icon} name="link"/>
        <span>${link ? html`<a href=${link} target="_blank" rel="noopener noreferrer">${source || host}</a>` : source}</span>
      </div>` : null}
      ${r.originals && r.originals.length ? html`<div class="origs">
        ${r.originals.map(function (id) {
          return html`<button type="button" class="orig" key=${id} aria-label="View original"
            onClick=${function () { props.onView({ id: id }); }}><${ui.Photo} id=${id}/></button>`;
        })}
      </div>` : null}
    </div>`;
  }

  function VariantChips(props) {
    var d = props.draft;
    if (d.variants.length < 2) return null;
    var options = d.variants.map(function (v, i) { return { id: i, label: v.label || String(i + 1) }; });
    return html`<${Field} label="Size">
      <div class="chips c3">
        ${options.map(function (o) {
          var on = o.id === d.index;
          return html`<button type="button" key=${o.id} class=${on ? 'on' : ''} aria-pressed=${on}
            onClick=${function () { props.onPick(o.id); }}>${o.label}</button>`;
        })}
        ${props.onBoth ? html`<button type="button" class=${props.both ? 'on' : ''} aria-pressed=${!!props.both}
          onClick=${function () { props.onBoth(!props.both); }}>Save both</button>` : null}
      </div>
    <//>`;
  }

  /** Runs a reading of the chosen images, showing progress, and reports the result. */
  function Reader(props) {
    var s = useState('reading'), phase = s[0], setPhase = s[1];
    var ctl = useRef(null), attempt = useState(0), latest = useRef(props);
    latest.current = props;
    useEffect(function () {
      var live = true;
      ctl.current = new AbortController();
      setPhase('reading');
      importer.read(props.files, ctl.current.signal).then(function (result) {
        if (live) latest.current.onDone(result);
      }, function (e) {
        if (!live) return;
        if (e && (e.code === 'cancelled' || e.code === 'not_granted')) latest.current.onCancel(); else setPhase('failed');
      });
      return function () { live = false; if (ctl.current) ctl.current.abort(); };
    }, [attempt[0]]);
    if (phase === 'failed') {
      return html`<${ui.Confirm} title="Couldn't read it" action="Retry"
        onCancel=${props.onCancel} onConfirm=${function () { attempt[1](attempt[0] + 1); }}/>`;
    }
    return html`<div class="busy" role="status" aria-label="Reading">
      <${ui.Dough} stage=${1}/>
      <button type="button" class="btn ghost sm" onClick=${function () { if (ctl.current) ctl.current.abort(); }}>Stop</button>
    </div>`;
  }

  /** The Save button at the end of a form: a little dough is kneaded in it while it saves. */
  function SaveButton(props) {
    return html`<button type="button" class=${'btn primary wide' + (props.saving ? ' saving' : '')} disabled=${props.disabled || props.saving}
      onClick=${props.onClick}>${props.saving ? html`<${ui.Dough} stage=${1}/>` : null}Save</button>`;
  }

  function filesOf(e) {
    var list = Array.prototype.slice.call(e.target.files || []);
    e.target.value = '';
    return list;
  }

  // ---------- Gallery ----------
  /** One tile per parent recipe: its latest bread's photo, its best rating. */
  function RecipeTile(props) {
    var g = props.group, last = g.breads[0], cover = store.groupPhotos(g)[0];
    var layers = Math.min(Math.max(g.bakedCount - 1, 0), 3);              // +1, +2, +3 or more
    var fresh = g.breads.some(function (b) { return store.justAdded('bread', b.id); });
    return html`<div class=${'stack s' + layers + (fresh ? ' fresh' : '')} data-fresh=${fresh ? 'bread' : null} style=${place(props.i)}>
      ${[3, 2, 1].filter(function (n) { return n <= layers; }).map(function (n) { return html`<span class=${'layer l' + n} key=${n} aria-hidden="true"></span>`; })}
      ${g.bakedCount > 1 ? html`<span class="badge" key=${'n' + g.bakedCount} aria-label=${g.bakedCount + ' entries'}>${g.bakedCount}</span>` : null}
      <button type="button" class=${'tile' + (cover ? ' has' : '')} onClick=${props.onOpen}>
      ${cover ? html`<${ui.Photo} id=${cover.thumb || cover.full}/>` : html`<span class="blank"><${Icon} name="loaf"/></span>`}
      <span class="tl"><${ui.Score} value=${bestRating(g.breads)}/></span>
      <span class="meta"><b><${ui.Named} flag=${g.flag} name=${g.name}/></b><small>${U.fmtDate(last.date) || '–'}</small></span>
      </button>
    </div>`;
  }

  var VIEW_KEY = 'lgt-gallery-view', SORT_KEY = 'lgt-gallery-sort', RECIPES_SORT_KEY = 'lgt-recipes-sort';
  /** Icon and brown text naming the order, over the phone's own list of choices. */
  function SortBy(props) {
    var label = props.options.filter(function (o) { return o[0] === props.value; })[0][1];
    return html`<div class="sortby">
      <${Icon} name="sort"/><span>${label}</span>
      <select id=${props.id} aria-label=${props.label || 'Filter by'} value=${props.value} onChange=${function (e) { props.onChange(e.target.value); }}>
        ${props.options.map(function (o) { return html`<option key=${o[0]} value=${o[0]}>${o[1]}</option>`; })}
      </select>
    </div>`;
  }
  /** A choice kept on the device. `session` keeps it only until the app is opened again. */
  function remembered(key, allowed, fallback, session) {
    try { var v = (session ? sessionStorage : localStorage).getItem(key); return allowed.indexOf(v) >= 0 ? v : fallback; } catch (e) { return fallback; }
  }
  function remember(key, v, session) { try { (session ? sessionStorage : localStorage).setItem(key, v); } catch (e) { /* a convenience only */ } }

  var SORTS = [['recent', 'Most recent'], ['baked', 'Most baked'], ['rating', 'Rating'], ['az', 'A to Z'], ['country', 'Country']];
  /** By country name, then by name; no flag last. */
  function byCountry(fa, na, fb, nb) {
    if (!fa !== !fb) return fa ? -1 : 1;
    return (fa ? byName(U.flagName(fa), U.flagName(fb)) : 0) || byName(na, nb);
  }
  function byName(a, b) { return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true }); }
  /** Higher first, with nothing (null) last. */
  function desc(x, y) { return (y === null ? -Infinity : y) - (x === null ? -Infinity : x); }

  /**
   * The Gallery's entries or recipe tiles, in the chosen order.
   *   Most baked: then the best rated, then the most recent with a photo, then those without one.
   *   Rating: the rated first, best first; ties and the unrated then go by most baked, and then
   *   the most recent with a photo, then those without one.
   * Each item is read as { baked, rating, photo, date, created, name, flag }.
   */
  function recentWithPhoto(a, b) {
    if (a.photo !== b.photo) return a.photo ? -1 : 1;
    return b.date.localeCompare(a.date) || (b.created - a.created);
  }
  var ORDER = {
    baked: function (a, b) { return (b.baked - a.baked) || desc(a.rating, b.rating) || recentWithPhoto(a, b); },
    rating: function (a, b) { return desc(a.rating, b.rating) || (b.baked - a.baked) || recentWithPhoto(a, b); },
    az: function (a, b) { return byName(a.name, b.name); },
    country: function (a, b) { return byCountry(a.flag, a.name, b.flag, b.name); }
  };
  function inOrder(list, sort, facts) {
    if (!ORDER[sort]) return list;
    return list.map(function (x, i) { return { x: x, f: facts(x), i: i }; })
      .sort(function (a, b) { return ORDER[sort](a.f, b.f) || (a.i - b.i); })
      .map(function (y) { return y.x; });
  }
  function sorted(view, sort, breads) {
    if (view === 'recipes') {
      return inOrder(store.groups().filter(function (g) { return g.baked; }), sort, function (g) {
        var last = g.breads[0];
        return { baked: g.bakedCount, rating: bestRating(g.breads), photo: g.breads.some(function (b) { return U.photosOf(b).length; }),
          date: String((last && last.date) || ''), created: (last && last.createdAt) || 0, name: g.name, flag: g.flag };
      });
    }
    var count = {};
    store.groups().forEach(function (g) { g.breads.forEach(function (b) { count[b.id] = g.bakedCount; }); });
    return inOrder(breads, sort, function (b) {
      return { baked: count[b.id] || 0, rating: U.rating(b), photo: U.photosOf(b).length > 0,
        date: String(b.date || ''), created: b.createdAt || 0, name: b.name, flag: store.breadFlag(b) };
    });
  }

  var TITLE = ['Let\'s', 'Get', 'This'], opened = false;
  function Gallery(props) {
    // The first time it is shown after the app opens, the title arrives a word at a time.
    var hello = useRef(!opened), title = useRef(null);
    opened = true;
    useEffect(function () { if (hello.current) LGT.fx.hello(title.current); }, []);
    // The app opens on whatever view and order were last chosen (Recipes, by Rating, the first time).
    var vs = useState(remembered(VIEW_KEY, ['recipes', 'all'], 'recipes')), view = vs[0], setView = vs[1];
    var ss = useState(remembered(SORT_KEY, SORTS.map(function (o) { return o[0]; }), 'rating')), sort = ss[0], setSort = ss[1];
    var nav = props.nav;
    var label = SORTS.filter(function (o) { return o[0] === sort; })[0][1];
    return html`<div class="wrap">
      <div class="top">
        <h1 class=${'serif' + (hello.current ? ' hello' : '')} ref=${title} onClick=${function (e) { LGT.fx.mark(e.currentTarget); }}>${
          TITLE.map(function (w, i) { return html`${i ? ' ' : ''}<span key=${w} style=${'--i:' + i}>${w}</span>`; })
        }</h1><img class="mark" src="icons/icon.svg" alt=""/>
        <div class="controls">
          <div class="toggle" role="tablist">
            ${[['recipes', 'Recipes'], ['all', 'All']].map(function (o) {
              return html`<button type="button" role="tab" key=${o[0]} aria-selected=${view === o[0]} class=${view === o[0] ? 'on' : ''}
                onClick=${function () { setView(o[0]); remember(VIEW_KEY, o[0]); }}>${o[1]}</button>`;
            })}
          </div>
          <div class="sortby">
            <${Icon} name="sort"/><span>${label}</span>
            <select id="f-sort" aria-label="Filter by" value=${sort} onChange=${function (e) { setSort(e.target.value); remember(SORT_KEY, e.target.value); }}>
              ${SORTS.map(function (o) { return html`<option key=${o[0]} value=${o[0]}>${o[1]}</option>`; })}
            </select>
          </div>
        </div>
      </div>
      <div class=${'gal' + (view === 'recipes' ? ' stacks' : '')} key=${view + ':' + sort}>
        ${view === 'recipes'
          ? sorted('recipes', sort).map(function (g, i) {
            return html`<${RecipeTile} key=${g.key} i=${i} group=${g} onOpen=${function () { nav.push({ kind: 'recipe', id: g.latest.id }); }}/>`;
          })
          : sorted('all', sort, props.state.breads).map(function (b, i) {
            return html`<${Tile} key=${b.id} i=${i} bread=${b} onOpen=${function () { nav.push({ kind: 'bread', id: b.id }); }}/>`;
          })}
      </div>
    </div>`;
  }

  // ---------- a bread's page ----------
  /** The bread's photos, side by side: swipe between them, tap one to see it whole. */
  function Hero(props) {
    var photos = props.photos, s = useState(0), at = s[0], setAt = s[1], ref = useRef(null);
    function onScroll(e) {
      var el = e.currentTarget, i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
      if (i !== at) setAt(i);
    }
    function go(i) { var el = ref.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); }
    return html`<div class="heroes">
      <div class="hero-row" ref=${ref} onScroll=${onScroll}>
        ${photos.map(function (p, i) {
          return html`<button type="button" class="hero" key=${p.full} aria-label=${'Photo ' + (i + 1)} onClick=${function () { props.onView({ id: p.full }); }}>
            <${ui.Photo} id=${p.full}/>${U.stageLabel(p.stage) ? html`<span class="stagechip">${U.stageLabel(p.stage)}</span>` : null}</button>`;
        })}
      </div>
      ${photos.length > 10 ? html`<span class="herocount">${at + 1} / ${photos.length}</span>` : null}
      ${photos.length > 1 && photos.length <= 10 ? html`<div class="dots">
        ${photos.map(function (p, i) {
          return html`<button type="button" key=${p.full} class=${i === at ? 'on' : ''} aria-label=${'Show photo ' + (i + 1)} onClick=${function () { go(i); }}></button>`;
        })}
      </div>` : null}
    </div>`;
  }

  function BreadPage(props) {
    var nav = props.nav, b = store.bread(props.id);
    var v = useState(null), view = v[0], setView = v[1];
    var scores = useRef(null);
    useEffect(function () { if (!b) nav.close(props.k); }, [!b]);
    // a perfect loaf catches the light when its page is opened
    useEffect(function () {
      if (!b || U.rating(b) < 5) return undefined;
      var t = setTimeout(function () { LGT.fx.sparkleAt(scores.current, 12, { spread: 64 }); }, 420);
      return function () { clearTimeout(t); };
    }, []);
    if (!b) return null;
    var r = store.recipe(b.recipeId);
    var which = r ? store.tweakOf(r) : null;
    var rated = U.RATINGS.some(function (k) { return (b.ratings || {})[k[0]] > 0; });
    var notes = U.RATINGS.filter(function (k) { return (b.notes || {})[k[0]]; });
    var photos = U.photosOf(b), photo = photos.length > 0;
    return html`<div ...${ui.layer(props)}>
      <div class=${'floatbar' + (photo ? '' : ' solid')}><div class="wrap">
        <button type="button" class="round" aria-label="Back" onClick=${function () { nav.close(props.k); }}><${Icon} name="back"/></button>
        <span class="acts">
          <button type="button" class="pillbtn" onClick=${function (e) {
            LGT.fx.puff(e.currentTarget, '✂️');
            nav.push({ kind: 'breadForm', splitFromId: b.id });
          }}>Split</button>
          <button type="button" class="round" aria-label="Edit" onClick=${function () { nav.push({ kind: 'breadForm', breadId: b.id }); }}><${Icon} name="edit"/></button>
        </span>
      </div></div>
      <div class="scroll">
        ${photo ? html`<${Hero} photos=${photos} onView=${setView}/>` : null}
        <div class=${'wrap page' + (photo ? '' : ' nohero')}>
          <h2 class="serif"><${ui.Named} flag=${store.breadFlag(b)} name=${b.name}/></h2>
          <div class="date">${U.fmtDate(b.date, true) || '–'}${
            b.gifted ? html`<span class="gift" role="img" aria-label="Gifted"><${Icon} name="gift"/></span>` : null}</div>
          ${rated || notes.length || b.comments ? html`<div class="how">
            ${rated ? html`<div class="scores" ref=${scores} onClick=${function (e) { LGT.fx.twinkle(e.currentTarget); }}>
              ${U.RATINGS.map(function (k) {
                return html`<div key=${k[0]}><span class="label">${k[1]}</span><${ui.Stars} value=${b.ratings[k[0]]}/></div>`;
              })}
            </div>` : null}
            ${notes.length ? html`<div class="notes">
              ${notes.map(function (k) { return html`<p key=${k[0]}><span class="label">${k[1]}</span>${b.notes[k[0]]}</p>`; })}
            </div>` : null}
            ${b.comments ? html`<div class="comments">${b.comments}</div>` : null}
          </div>` : null}
          ${r ? html`<${RecipeCard} recipe=${r} title=${true} action="Bake again" name=${which.line ? which.line.name : r.name}
            tag=${which.of > 1 ? U.roman(which.n) : ''}
            onOpen=${function () { nav.push({ kind: 'recipe', id: r.id }); }}
            onAction=${function () { nav.push({ kind: 'breadForm', fromRecipeId: r.id }); }}
            onView=${setView}/>` : null}
        </div>
      </div>
      ${view ? html`<${ui.Viewer} id=${view.id} blob=${view.blob} onClose=${function () { setView(null); }}/>` : null}
    </div>`;
  }

  // ---------- Recipes ----------
  // One card per group: a label and the recipes filed under it, or a recipe with no label.
  function Summary(props) {
    var items = U.ingredientSummary(props.recipe), line = bakeLine(props.recipe.bake);
    if (!items.length && !line) return null;
    return html`<button type="button" class="body" onClick=${props.onOpen}>
      ${items.map(function (x, n) {
        return html`<span key=${n}>${n ? ' · ' : ''}<b>${x.name}</b>${x.amount ? ' ' + x.amount : ''}</span>`;
      })}
      ${line ? html`<span class="when"><${Icon} name="clock"/>${line}</span>` : null}
    </button>`;
  }
  /** How many recipes a label holds, shown like the rating: no background. */
  function RecipeCount(props) {
    return props.n > 1 ? html`<span class="count"><${Icon} name="recipes"/>${props.n} recipes</span>` : null;
  }

  function Recipes(props) {
    var nav = props.nav, all = store.groups();
    var baked = all.filter(function (g) { return g.baked; }), toTry = store.toTry();
    var showBaked = props.seg === 'baked';
    var byKey = {};
    toTry.forEach(function (g) { byKey[g.key] = g; });
    var d = ui.useDragOrder(toTry.map(function (g) { return g.key; }), store.setToTryOrder);
    var rs = useState(remembered(RECIPES_SORT_KEY, SORTS.map(function (o) { return o[0]; }), 'recent', true)), rsort = rs[0], setRsort = rs[1];
    var shown = showBaked ? sorted('recipes', rsort) : d.order.map(function (k) { return byKey[k]; }).filter(Boolean);
    var which = props.seg + ':' + (showBaked ? rsort : ''), arriving = ui.useArriving(which);
    return html`<div class="wrap">
      <div class="top"><h1 class="serif">Recipes</h1></div>
      <div class="seg" role="tablist">
        <button type="button" role="tab" aria-selected=${showBaked} class=${showBaked ? 'on' : ''} onClick=${function () { props.onSeg('baked'); }}>Baked${baked.length ? html` <small key=${baked.length}>${baked.length}</small>` : null}</button>
        <button type="button" role="tab" aria-selected=${!showBaked} class=${showBaked ? '' : 'on'} onClick=${function () { props.onSeg('try'); }}>To try${toTry.length ? html` <small key=${toTry.length}>${toTry.length}</small>` : null}</button>
      </div>
      ${showBaked ? html`<div class="listsort"><${SortBy} id="f-recipes-sort" options=${SORTS} value=${rsort}
        onChange=${function (v) { setRsort(v); remember(RECIPES_SORT_KEY, v, true); }}/></div>` : null}
      <div class="list">
        ${showBaked ? null : html`<button type="button" class="add" onClick=${props.onAdd}><${Icon} name="plus"/>Add recipe</button>`}
      </div>
      <div class=${'list' + (showBaked ? '' : ' ranked') + (d.dragging ? ' dragging' : '') + (arriving ? ' arriving' : '')} key=${which}
          ref=${showBaked ? null : d.box}>
        ${shown.map(function (g, i) {
          function open() { nav.push({ kind: 'recipe', id: g.latest.id }); }
          var last = g.breads[0], cover = store.groupPhotos(g)[0];
          var fresh = g.lines.some(function (l) { return store.justAdded('recipe', l.id); });
          return html`<div class=${'rc' + (d.dragging === g.key ? ' lifted' : '') + (fresh ? ' fresh' : '')} key=${g.key}
              data-fresh=${fresh ? 'recipe' : null} style=${place(i)} ...${showBaked ? {} : d.item(g.key)}>
            <div class="rtop">
              <button type="button" class="open" onClick=${open}>
                ${last ? html`<span class="thumb">${cover ? html`<${ui.Photo} id=${cover.thumb || cover.full}/>` : html`<${Icon} name="loaf"/>`}</span>` : null}
                <span>
                  <h3 class="serif"><${ui.Named} flag=${g.flag} name=${g.name}/></h3>
                  <span class="facts">
                    ${g.baked ? html`<span class="pill">Baked ${g.bakedCount}×</span>` : null}
                    <${RecipeCount} n=${g.lines.length}/>
                    <${ui.Score} value=${bestRating(g.breads)}/>
                    ${!g.baked && g.latest.source ? U.cleanSource(g.latest.source) : null}
                  </span>
                </span>
              </button>
              ${g.baked ? null : html`<button type="button" class="btn primary sm" onClick=${function () {
                if (g.tweaks.length > 1) open(); else nav.push({ kind: 'breadForm', fromRecipeId: g.latest.id });
              }}>Bake this</button>`}
            </div>
            <${Summary} recipe=${g.latest} onOpen=${open}/>
          </div>`;
        })}
      </div>
    </div>`;
  }

  // ---------- a recipe's page: a label's recipes, one at a time, each with its tweaks ----------
  function firstMade(l) { return l.tweaks[0].createdAt || 0; }
  function RecipePage(props) {
    var nav = props.nav;
    var ls = useState(function () { var l = store.lineOf(store.recipe(props.id)); return l ? l.id : null; }), lineId = ls[0], setLineId = ls[1];
    var gkey = useRef('');
    var line = lineId ? store.lineById(lineId) : null;
    var g = line ? store.groups().filter(function (x) { return x.lines.indexOf(line) >= 0; })[0] : store.groupByKey(gkey.current);
    if (g) gkey.current = g.key;
    var v = useState(null), view = v[0], setView = v[1];
    var rn = useState(null), editing = rn[0], setEditing = rn[1];         // { name, cover } while the label is being edited
    var sd = useState(''), side = sd[0], setSide = sd[1];                 // which arrow was pressed: the recipe comes in from that side
    useEffect(function () { if (!g) nav.close(props.k); }, [!g]);
    if (!g) return null;
    function saveLabel() {
      var to = String(editing.name || '').trim(), cover = editing.cover, was = editing;
      setEditing(null);
      if (!to) return;
      Promise.resolve()
        .then(function () { return was.picked ? store.setLabelCover(g.name, cover) : null; })
        .then(function () { return was.defaultsSet ? store.setLabelDefaults(g.name, was.defaults) : null; })
        .then(function () { return store.renameLabel(g.name, to); });
    }
    var list = g.lines.slice().sort(function (a, b) { return firstMade(b) - firstMade(a); });   // newest recipe first
    if (!line || list.indexOf(line) < 0) line = list[0];
    var at = list.indexOf(line), many = line.tweaks.length > 1, first = line.tweaks[0];
    function edit(rv) { nav.push({ kind: 'recipeForm', recipeId: rv.id }); }
    function step(d) { var next = list[at + d]; if (next) { setLineId(next.id); setSide(d > 0 ? ' dir-next' : ' dir-prev'); } }
    // every photo of every bake under it, newest bake first; split copies share theirs
    var photos = store.groupPhotos(g);
    var heading = html`<${ui.Named} flag=${g.label ? g.flag : line.flag} name=${g.label ? g.name : line.name}/>`;
    return html`<div ...${ui.layer(props)}>
      <div class=${'floatbar' + (photos.length ? '' : ' solid')}><div class="wrap">
        <button type="button" class="round" aria-label="Back" onClick=${function () { nav.close(props.k); }}><${Icon} name="back"/></button>
        ${many ? null : html`<button type="button" class="round" aria-label="Edit" onClick=${function () { edit(first); }}><${Icon} name="edit"/></button>`}
      </div></div>
      <div class="scroll">
        ${photos.length ? html`<${Hero} photos=${photos} onView=${setView}/>` : null}
        <div class=${'wrap page' + (photos.length ? '' : ' nohero') + side}>
          <h2 class="serif">${heading}${g.label ? html`<button type="button" class="round sm" aria-label="Edit parent"
            onClick=${function () {
              setEditing({ name: g.name, cover: photos[0] || null, defaults: F.keyed(store.labelDefaults(g.name) || []) });
            }}><${Icon} name="edit"/></button>` : null}</h2>
          <div class="tags">
            ${g.baked ? html`<span class="pill">Baked ${g.bakedCount}×</span>` : html`<span class="pill sage">To try</span>`}
            <${RecipeCount} n=${list.length}/>
            <${ui.Score} value=${bestRating(g.breads)}/>
          </div>
          ${g.label && list.length === 1 && U.nameKey(line.name) !== U.nameKey(g.name)
            ? html`<h3 class="serif tname pname"><${ui.Named} flag=${line.flag} name=${line.name}/></h3>` : null}
          ${g.label && list.length > 1 ? html`<div class="pager">
            <button type="button" class="round" aria-label="Previous recipe" disabled=${at <= 0} onClick=${function () { step(-1); }}><${Icon} name="back"/></button>
            <h3 class="serif linepane" key=${line.id}><${ui.Named} flag=${line.flag} name=${line.name}/></h3>
            <button type="button" class="round" aria-label="Next recipe" disabled=${at >= list.length - 1} onClick=${function () { step(1); }}><${Icon} name="next"/></button>
          </div>` : null}
          ${line.tweaks.map(function (rv) {
            var breads = store.breadsOf(rv.id), baked = store.bakedOf(breads), n = line.numbers[rv.id] || 1;
            return html`<div class="variation" key=${rv.id}>
              ${many ? html`<div class="vhead">
                <span class="label num serif">${U.roman(n)}</span>
                ${baked.length ? html`<span class="pill">Baked ${baked.length}×</span>` : html`<span class="pill sage">To try</span>`}
                <${ui.Score} value=${bestRating(breads)}/>
                <button type="button" class="round" aria-label=${'Edit ' + U.roman(n)} onClick=${function () { edit(rv); }}><${Icon} name="edit"/></button>
              </div>` : null}
              <${RecipeCard} recipe=${rv} against=${many && rv !== first ? first : null} onView=${setView}/>
              <div class="formend">
                <button type="button" class="btn primary wide" onClick=${function () { nav.push({ kind: 'breadForm', fromRecipeId: rv.id }); }}>Bake this</button>
              </div>
              ${breads.length ? html`<div class="made">
                ${many ? null : html`<span class="label">Breads</span>`}
                <div class="row">
                  ${breads.map(function (b) {
                    return html`<${Tile} key=${b.id} bread=${b} onOpen=${function () { nav.push({ kind: 'bread', id: b.id }); }}/>`;
                  })}
                </div>
              </div>` : null}
            </div>`;
          })}
        </div>
      </div>
      ${view ? html`<${ui.Viewer} id=${view.id} blob=${view.blob} onClose=${function () { setView(null); }}/>` : null}
      ${editing ? html`<${ui.Sheet} title="Edit parent" onClose=${function () { setEditing(null); }}>
        <input id="f-parent-name" class="input" value=${editing.name} aria-label="Parent name" autocomplete="off"
          onInput=${function (e) { setEditing(Object.assign({}, editing, { name: e.target.value })); }}
          onKeyDown=${function (e) { if (e.key === 'Enter') saveLabel(); }}/>
        ${photos.length > 1 ? html`<div class="covers" role="radiogroup" aria-label="Cover">
          ${photos.map(function (p, i) {
            var on = editing.cover && editing.cover.full === p.full;
            return html`<button type="button" key=${p.full} role="radio" aria-checked=${!!on} aria-label=${'Cover ' + (i + 1)} class=${on ? 'on' : ''}
              onClick=${function () { setEditing(Object.assign({}, editing, { cover: p, picked: true })); }}><${ui.Photo} id=${p.thumb || p.full}/></button>`;
          })}
        </div>` : null}
        <span class="label sheetlabel">Set default ingredients</span>
        <${F.IngredientsEditor} minus=${true} list=${editing.defaults}
          onChange=${function (list) { setEditing(Object.assign({}, editing, { defaults: list, defaultsSet: true })); }}/>
        <div class="formend">
          <button type="button" class="btn primary wide" disabled=${!String(editing.name).trim()} onClick=${saveLabel}>Save</button>
        </div>
      <//>` : null}
    </div>`;
  }

  // ---------- picking a saved recipe ----------
  function RecipePicker(props) {
    return html`<${ui.Sheet} title="Recipes" onClose=${props.onClose}>
      ${store.lines().map(function (l) {
        var last = l.breads[0];
        return html`<button type="button" class="opt" key=${l.id} onClick=${function () { props.onPick(l.latest); }}>
          <span class="thumb">${last && U.photosOf(last)[0] ? html`<${ui.Photo} id=${U.photosOf(last)[0].thumb}/>` : html`<${Icon} name="loaf"/>`}</span>
          <span><${ui.Named} flag=${l.flag} name=${l.name}/><small>${l.baked ? 'Baked ' + l.bakedCount + '×' : 'To try'}</small></span>
        </button>`;
      })}
    <//>`;
  }

  // ---------- the bread form ----------
  function BreadForm(props) {
    var nav = props.nav;
    var init = useRef(null);
    if (!init.current) {
      // Editing a bread, or splitting one: a split starts as a copy of the entry, saved as a new one.
      var bread = store.bread(props.breadId || props.splitFromId) || null;
      var baseId = bread ? bread.recipeId : (props.fromRecipeId || null);
      var base = baseId ? store.recipe(baseId) : null;
      init.current = {
        name: bread ? bread.name : '',
        // Until she types her own, the name is the recipe's with the number of the tweak it lands in.
        named: !!bread && (!base || U.nameKey(bread.name) !== U.nameKey(store.tweakTitle(base))),
        date: bread ? bread.date : U.today(),
        pics: U.photosOf(bread).map(function (p) { return F.pic({ photo: p, stage: U.cleanStage(p.stage) }); }),
        gifted: !!(bread && props.breadId && bread.gifted),                // a split copy starts ungifted
        ratings: Object.assign({ crust: 0, crumb: 0, taste: 0 }, bread && bread.ratings),
        notes: Object.assign({ crust: '', crumb: '', taste: '' }, bread && bread.notes),
        comments: bread ? bread.comments : '',
        draft: base ? draftFromRecipe(base) : blankDraft(),
        baseRecipeId: base ? base.id : null,
        pending: []
      };
    }
    var fs = useState(init.current), f = fs[0], setF = fs[1];
    var ds = useState(false), dirty = ds[0], setDirty = ds[1];
    var bs = useState(''), busy = bs[0], setBusy = bs[1];           // '', 'saving', 'failed', 'photo'
    // 'recipes' | 'discard' | 'delete' | {files} | {view}. Opened from Bake, it starts on the saved recipes.
    var os = useState(props.pick && store.getState().recipes.length ? 'recipes' : null), overlay = os[0], setOverlay = os[1];
    var editing = !!props.breadId, splitting = !editing && !!props.splitFromId;

    function set(patch) {
      setF(function (cur) { return Object.assign({}, cur, typeof patch === 'function' ? patch(cur) : patch); });
      setDirty(true);
      setBusy(function (b) { return b === 'saving' ? b : ''; });
    }
    /** Photos picked together are added together, in the order they were picked. */
    function pickPhotos(files) {
      Promise.all(files.map(function (file) {
        return U.resizeImage(file, 1600, 0.85).catch(function () { setBusy('photo'); return null; });
      })).then(function (blobs) {
        var picked = blobs.filter(Boolean), now = Date.now();
        // each starts at the stage its place stands for: the 1st kneading … the 4th and after baked
        if (picked.length) set(function (cur) {
          return { pics: cur.pics.concat(picked.map(function (blob, i) {
            return F.pic({ blob: blob, fresh: now, stage: U.stageAt(cur.pics.length + i + 1) });
          })) };
        });
      });
    }
    function useRecipe(r) {
      setOverlay(null);
      set({ draft: draftFromRecipe(r), baseRecipeId: r.id, pending: [], named: false });
    }
    /** A recipe read from a photo is saved as a recipe to try, not as a bread: check it, then both forms close. */
    function useReading(result) {
      setOverlay(null);
      nav.push({ kind: 'recipeForm', reading: result.reading, originals: result.originals, closes: props.k });
      LGT.fx.read();
    }
    var auto = f.named ? '' : store.previewName({ id: props.breadId || null, baseRecipeId: f.baseRecipeId, recipe: recipeOf(f.draft) });
    var name = auto || f.name;
    // The name follows the recipe by itself: it flashes when it does, so the change is seen.
    var nameEl = useRef(null), autoWas = useRef(auto);
    useEffect(function () {
      if (auto && auto !== autoWas.current) LGT.fx.replay(nameEl.current, 'filled');
      autoWas.current = auto;
    }, [auto]);
    function save() {
      if (!name.trim() || busy === 'saving') return;
      setBusy('saving');
      // a recipe baked for the very first time
      var dated = !!U.parseDate(f.date), firstBake = dated && !!baseLine && !baseLine.baked;
      // the loaf is baked on its new tile as far as this entry got: a plan not at all, a dough half way
      var stages = !dated ? 0 : U.isBaked(recipeOf(f.draft).bake) ? 4 : 2;
      store.saveBread({
        id: props.breadId || null,
        bread: { name: name, date: f.date, ratings: f.ratings, notes: f.notes, comments: f.comments, gifted: f.gifted },
        pics: f.pics, splitFrom: splitting ? props.splitFromId : null, recipe: recipeOf(f.draft), baseRecipeId: f.baseRecipeId, originalBlobs: f.pending
      }).then(function () {
        nav.close(props.k);
        if (!editing) {
          LGT.fx.greet('bread', { emoji: LGT.fx.breadEmoji(name), flag: U.flagEmoji(f.draft.flag), more: firstBake ? ['🎉'] : [], stages: stages });
        }
      }, function () { setBusy('failed'); });
    }
    function remove() {
      setOverlay(null);
      setBusy('saving');
      store.deleteBread(props.breadId).then(function () { nav.close(props.k); }, function () { setBusy('failed'); });
    }
    function back() { if (dirty) setOverlay('discard'); else nav.close(props.k); }

    // Recipes whose name holds what she typed: picking one is how a new bread joins a recipe.
    var typed = f.named ? U.nameKey(f.name) : '', baseLine = store.lineOf(store.recipe(f.baseRecipeId));
    var matches = typed && !editing ? store.lines().filter(function (l) {
      return l !== baseLine && U.nameKey(l.name).indexOf(typed) >= 0;
    }).slice(0, 4) : [];

    return html`<${ui.Screen} title=${editing ? 'Edit bread' : splitting ? 'Split bread' : 'New bread'} onBack=${back}
        at=${props.at} leaving=${props.leaving} onGo=${save} goDisabled=${!name.trim() || busy === 'saving'}>
      ${editing || splitting ? null : html`<div class="quick">
        ${store.getState().recipes.length ? html`<button type="button" onClick=${function () { setOverlay('recipes'); }}><${Icon} name="recipes"/>Use recipe</button>` : null}
        ${props.canImport ? html`<label class="filebtn"><${Icon} name="image"/>From photo
          <input id="f-from-photo" type="file" accept="image/*" multiple aria-label="From photo"
            onChange=${function (e) { var files = filesOf(e); if (files.length) setOverlay({ files: files }); }}/>
        </label>` : null}
      </div>`}
      <${Field} label="Name" mark=${name.trim() ? LGT.fx.breadEmoji(name) : ''}>
        <div class="namerow">
        <${F.FlagPicker} value=${f.draft.flag} onChange=${function (v) { set(function (cur) { return { draft: Object.assign({}, cur.draft, { flag: v }) }; }); }}/>
        <input id="f-name" class="input" ref=${nameEl} value=${name} aria-label="Name" autocomplete="off"
          onInput=${function (e) { var v = e.target.value; set({ name: v, named: !!v.trim() }); }}/>
        </div>
        ${matches.length ? html`<div class="suggest">
          ${matches.map(function (l) {
            return html`<button type="button" key=${l.id} onClick=${function () { useRecipe(l.latest); }}>${l.name}</button>`;
          })}
        </div>` : null}
      <//>
      ${store.getState().canUpload || f.pics.length ? html`<${Field} label="Photos">
        <${F.PhotosField} items=${f.pics}
          onAdd=${pickPhotos}
          onChange=${function (pics) { set({ pics: pics }); }}
          onView=${function (x) { setOverlay({ view: x }); }}/>
      <//>` : null}
      <${Field} label="Date">
        <div class="daterow">
          <input id="f-date" class="input date" type="date" value=${f.date} aria-label="Date" onInput=${function (e) { set({ date: e.target.value }); }}/>
          <button type="button" class=${'nodate' + (f.date ? '' : ' on')} aria-label="No date" aria-pressed=${!f.date}
            onClick=${function () { set({ date: f.date ? '' : U.today() }); }}>–</button>
          <button type="button" class=${'giftbtn' + (f.gifted ? ' on' : '')} aria-label="Gifted" aria-pressed=${!!f.gifted}
            onClick=${function (e) { if (!f.gifted) LGT.fx.gift(e.currentTarget); set({ gifted: !f.gifted }); }}><${Icon} name="gift"/></button>
        </div>
      <//>
      <${VariantChips} draft=${f.draft} onPick=${function (i) { set({ draft: Object.assign({}, f.draft, { index: i }) }); }}/>
      <${F.RecipeFields} recipe=${recipeOf(f.draft)} pending=${f.pending} hideSize=${sizedVariants(f.draft)}
        onChange=${function (r) { set({ draft: withRecipe(f.draft, r) }); }}
        onPending=${function (list) { set({ pending: list }); }}
        onView=${function (x) { setOverlay({ view: x }); }}/>
      <${Field} label="Ratings">
        <${F.RatingsEditor} ratings=${f.ratings} notes=${f.notes}
          onChange=${function (ratings, notes) { set({ ratings: ratings, notes: notes }); }}/>
      <//>
      <${Field} label="Comments">
        <${F.Area} label="Comments" value=${f.comments} onChange=${function (v) { set({ comments: v }); }}/>
      <//>
      <div class="formend">
        ${busy === 'failed' ? html`<div class="err" role="alert">Not saved</div>` : null}
        ${busy === 'photo' ? html`<div class="err" role="alert">Photo not added</div>` : null}
        <${SaveButton} saving=${busy === 'saving'} disabled=${!name.trim()} onClick=${save}/>
        ${editing ? html`<button type="button" class="btn danger wide" onClick=${function () { setOverlay('delete'); }}>Delete</button>` : null}
      </div>
      ${overlay === 'recipes' ? html`<${RecipePicker} onClose=${function () { setOverlay(null); }} onPick=${useRecipe}/>` : null}
      ${overlay === 'discard' ? html`<${ui.Confirm} title="Discard changes?" action="Discard"
        onCancel=${function () { setOverlay(null); }} onConfirm=${function () { nav.close(props.k); }}/>` : null}
      ${overlay === 'delete' ? html`<${ui.Confirm} title="Delete bread?" action="Delete"
        onCancel=${function () { setOverlay(null); }} onConfirm=${remove}/>` : null}
      ${overlay && overlay.files ? html`<${Reader} files=${overlay.files} onDone=${useReading}
        onCancel=${function () { setOverlay(null); }}/>` : null}
      ${overlay && overlay.view ? html`<${ui.Viewer} id=${overlay.view.id} blob=${overlay.view.blob}
        onClose=${function () { setOverlay(null); }}/>` : null}
    <//>`;
  }

  // ---------- the recipe form (new, edit, or checking an imported one) ----------
  function RecipeForm(props) {
    var nav = props.nav;
    var init = useRef(null);
    if (!init.current) {
      var existing = props.recipeId ? store.recipe(props.recipeId) : null;
      init.current = {
        draft: props.reading && existing ? overwrite(draftFromRecipe(existing), draftFromReading(props.reading))
          : props.reading ? draftFromReading(props.reading) : existing ? draftFromRecipe(existing) : blankDraft(),
        pending: props.originals || [], both: false, bake: !!props.addBake
      };
    }
    var fs = useState(init.current), f = fs[0], setF = fs[1];
    var ds = useState(!!props.reading), dirty = ds[0], setDirty = ds[1];
    var bs = useState(''), busy = bs[0], setBusy = bs[1];
    var os = useState(null), overlay = os[0], setOverlay = os[1];
    var editing = !!props.recipeId, d = f.draft;
    var inUse = editing && store.breadsOf(props.recipeId).length > 0;

    function set(patch) {
      setF(function (cur) { return Object.assign({}, cur, patch); });
      setDirty(true);
      setBusy(function (b) { return b === 'saving' ? b : ''; });
    }
    function save() {
      if (!d.name.trim() || busy === 'saving') return;
      setBusy('saving');
      // Saving both sizes keeps one name: they are two tweaks of the same recipe.
      var list = f.both
        ? d.variants.map(function (v, i) { return { recipe: recipeOf(d, i) }; })
        : [{ id: props.recipeId || null, recipe: recipeOf(d) }];
      store.saveRecipes(list, f.pending).then(function (ids) {
        if (props.inboxRow) LGT.inbox.mark(props.inboxRow, U.today());
        // also adding a bake: the bread form opens on the recipe just saved (the size chosen, of two)
        var id = f.bake && !editing && ids && ids.length ? ids[Math.min(f.both ? d.index : 0, ids.length - 1)] : null;
        if (!id) {
          nav.close(props.closes || props.k);
          if (!editing) LGT.fx.greet('recipe', { emoji: '📖', flag: U.flagEmoji(d.flag) });
          return null;
        }
        return store.whenRecipe(id).then(function () {
          nav.close(props.closes || props.k);
          nav.push({ kind: 'breadForm', fromRecipeId: id });
        });
      }, function () { setBusy('failed'); });
    }
    /** A recipe read from a photo is checked in a form of its own; saving that one closes this one too. */
    function useReading(result) {
      setOverlay(null);
      nav.push({ kind: 'recipeForm', reading: result.reading, originals: result.originals, closes: props.k });
      LGT.fx.read();
    }
    function remove() {
      setOverlay(null);
      setBusy('saving');
      store.deleteRecipe(props.recipeId).then(function () { nav.close(props.k); }, function () { setBusy('failed'); });
    }
    function back() { if (dirty) setOverlay('discard'); else nav.close(props.k); }

    return html`<${ui.Screen} title=${props.reading ? 'Check recipe' : editing ? 'Edit recipe' : 'New recipe'} onBack=${back}
        at=${props.at} leaving=${props.leaving} onGo=${save} goDisabled=${!d.name.trim() || busy === 'saving'}>
      ${!editing && !props.reading && props.canImport ? html`<div class="quick">
        <label class="filebtn"><${Icon} name="image"/>From photo
          <input id="f-recipe-from-photo" type="file" accept="image/*" multiple aria-label="From photo"
            onChange=${function (e) { var files = filesOf(e); if (files.length) setOverlay({ files: files }); }}/>
        </label>
      </div>` : null}
      <${Field} label="Name" mark=${d.name.trim() ? LGT.fx.breadEmoji(d.name) : ''}>
        <div class="namerow">
          <${F.FlagPicker} value=${d.flag} onChange=${function (v) { set({ draft: Object.assign({}, d, { flag: v }) }); }}/>
          <input id="f-name" class="input" value=${d.name} aria-label="Name" autocomplete="off"
            onInput=${function (e) { set({ draft: Object.assign({}, d, { name: e.target.value }) }); }}/>
        </div>
      <//>
      <${VariantChips} draft=${d} both=${f.both}
        onPick=${function (i) { set({ draft: Object.assign({}, d, { index: i }) }); }}
        onBoth=${function (on) { set({ both: on }); }}/>
      <${F.RecipeFields} recipe=${recipeOf(d)} pending=${f.pending} hideSize=${sizedVariants(d)}
        onChange=${function (r) { set({ draft: withRecipe(d, r) }); }}
        onPending=${function (list) { set({ pending: list }); }}
        onView=${function (x) { setOverlay({ view: x }); }}/>
      <div class="formend">
        ${busy === 'failed' ? html`<div class="err" role="alert">Not saved</div>` : null}
        ${editing ? null : html`<label class=${'check' + (f.bake ? ' on' : '')}>
          <input id="f-add-bake" type="checkbox" checked=${f.bake} onChange=${function (e) { set({ bake: e.target.checked }); }}/>
          <span class="box" aria-hidden="true"><${Icon} name="check"/></span>Add bake
        </label>`}
        <${SaveButton} saving=${busy === 'saving'} disabled=${!d.name.trim()} onClick=${save}/>
        ${editing && !inUse ? html`<button type="button" class="btn danger wide" onClick=${function () { setOverlay('delete'); }}>Delete</button>` : null}
      </div>
      ${overlay === 'discard' ? html`<${ui.Confirm} title="Discard changes?" action="Discard"
        onCancel=${function () { setOverlay(null); }} onConfirm=${function () { nav.close(props.k); }}/>` : null}
      ${overlay === 'delete' ? html`<${ui.Confirm} title="Delete recipe?" action="Delete"
        onCancel=${function () { setOverlay(null); }} onConfirm=${remove}/>` : null}
      ${overlay && overlay.files ? html`<${Reader} files=${overlay.files} onDone=${useReading}
        onCancel=${function () { setOverlay(null); }}/>` : null}
      ${overlay && overlay.view ? html`<${ui.Viewer} id=${overlay.view.id} blob=${overlay.view.blob}
        onClose=${function () { setOverlay(null); }}/>` : null}
    <//>`;
  }

  /** The "Add recipe" choice: read one from a photo, or start blank. */
  function AddRecipeSheet(props) {
    return html`<${ui.Sheet} title="Add recipe" onClose=${props.onClose}>
      ${props.canImport ? html`<label class="opt file">
        <span class="oi"><${Icon} name="image"/></span><span>From photo</span>
        <input id="f-recipe-photo" type="file" accept="image/*" multiple aria-label="From photo"
          onChange=${function (e) { var files = filesOf(e); if (files.length) props.onFiles(files); }}/>
      </label>` : null}
      <button type="button" class="opt" onClick=${props.onBlank}>
        <span class="oi"><${Icon} name="edit"/></span><span>Type it in</span>
      </button>
    <//>`;
  }

  /** Rows waiting in the Inbox sheet: tap one to check it as a recipe, or skip it. */
  function InboxSheet(props) {
    var s = useState(null), busy = s[0], setBusy = s[1];
    var gone = useState({}), skipped = gone[0], setSkipped = gone[1];
    var rows = props.rows.filter(function (r) { return !skipped[r.row]; });
    var as = useState(null), ask = as[0], setAsk = as[1];          // a row whose name is a saved recipe's
    function open(row) {
      if (busy) return;
      var reading;
      try { reading = LGT.inbox.readingOf(row, LGT.machine); } catch (e) { return; }
      var key = U.nameKey(reading.name), line = store.lines().filter(function (l) { return U.nameKey(l.name) === key; })[0];
      if (line) setAsk({ row: row, reading: reading, line: line });
      else go(row, reading, null);
    }
    function go(row, reading, line) {
      setAsk(null);
      setBusy(row.row);
      LGT.inbox.photos(row).then(function (blobs) {
        props.onOpen({ reading: reading, originals: blobs, inboxRow: row, addBake: !line && row.type === 'bake',
          recipeId: line ? line.latest.id : null });
      });
    }
    function skip(row) {
      var next = Object.assign({}, skipped); next[row.row] = true; setSkipped(next);
      LGT.inbox.mark(row, 'skipped').then(props.onChange);
    }
    return html`<${ui.Sheet} title="Inbox" onClose=${props.onClose}>
      ${rows.map(function (row) {
        return html`<div class="inboxrow" key=${row.row}>
          <button type="button" class="opt" disabled=${!!busy} onClick=${function () { open(row); }}>
            <span class="oi">${busy === row.row ? html`<${ui.Dough} stage=${1}/>` : html`<${Icon} name=${row.type === 'bake' ? 'loaf' : 'recipes'}/>`}</span>
            <span>${row.name || '–'}${row.added ? html`<small>${U.fmtDate(row.added)}</small>` : null}</span>
          </button>
          <button type="button" class="skip" aria-label="Skip" disabled=${!!busy} onClick=${function () { skip(row); }}>
            <${Icon} name="close"/></button>
        </div>`;
      })}
      ${ask ? html`<${ui.Confirm} title=${'Overwrite ' + ask.line.name + '?'} action="Overwrite" cancel="New recipe"
        onConfirm=${function () { go(ask.row, ask.reading, ask.line); }}
        onCancel=${function () { go(ask.row, ask.reading, null); }}/>` : null}
    <//>`;
  }

  // ---------- Stats ----------
  /** A named stat: tap the name to open its recipe (or the bread, when it has no recipe). */
  function Pick(props) {
    var x = props.item;
    if (!x) return html`<b>–</b>`;
    return html`<button type="button" class="pick" onClick=${function () { props.nav.push(x.open); }}>
      <b class="serif"><${ui.Named} flag=${x.flag} name=${x.name}/></b>${props.children}
    </button>`;
  }
  /**
   * The favorite and highest rated names stay on one line, at one size: when either is too
   * long, both are set smaller until both fit.
   */
  function fitNames(box) {
    if (!box) return;
    var els = Array.prototype.slice.call(box.querySelectorAll('.pick b.serif'));
    if (!els.length) return;
    els.forEach(function (el) { el.style.fontSize = ''; });
    var size = parseFloat(getComputedStyle(els[0]).fontSize);
    function over() { return els.some(function (el) { return el.scrollWidth > el.clientWidth + 1; }); }
    while (over() && size > 15) {
      size -= 1;
      els.forEach(function (el) { el.style.fontSize = size + 'px'; });
    }
  }
  /**
   * The emoji in front of a Stats heading. Each has a small life of its own (`alive`: how it
   * moves, in the stylesheet): the heart beats, the clock ticks, the wheat sways. The globe turns:
   * its three faces follow one another.
   */
  var ALIVE = { '🌾': 'sway', '🍞': 'bob', '📖': 'flip', '❤️': 'beat', '⭐': 'twinkle', '🌟': 'twinkle late', '⏱️': 'tick', '🏆': 'tilt', '🗺️': 'sway late' };
  var GLOBE = ['🌍', '🌎', '🌏'];
  function Em(props) {
    var turning = props.e === GLOBE[0], s = useState(0), face = s[0], setFace = s[1];
    useEffect(function () {
      if (!turning || LGT.fx.still()) return undefined;
      var t = setInterval(function () { setFace(function (n) { return (n + 1) % GLOBE.length; }); }, 1500);
      return function () { clearInterval(t); };
    }, [turning]);
    return html`<span class=${'em ' + (ALIVE[props.e] || '')} aria-hidden="true">${turning ? GLOBE[face] : props.e}</span>`;
  }
  /** A number tile. Tapping its heading opens it full width with the list behind the number. */
  function NumberTile(props) {
    var tappable = !!props.onToggle;
    var head = html`<span class="label"><${Em} e=${props.emoji}/>${props.label}</span>
      <b><${ui.CountUp} value=${props.value} format=${props.format}/></b>`;
    return html`<div class=${'stat' + (props.wide ? ' wide' : '')}>
      ${tappable ? html`<button type="button" class="tilehead" aria-expanded=${!!props.open} onClick=${function (e) {
        LGT.fx.replay(e.currentTarget.querySelector('.em'), 'hop');
        props.onToggle();
      }}>${head}</button>` : head}
      ${props.open ? props.children : null}
    </div>`;
  }
  /** Recipes in a tile's list: each opens its recipe page. */
  function RecipeLinks(props) {
    return html`<div class="tlist">
      ${props.items.map(function (r) {
        return html`<button type="button" key=${r.id} class=${props.gray && !r.baked ? 'untried' : ''}
          onClick=${function () { props.nav.push({ kind: 'recipe', id: r.id }); }}>
          <span><${ui.Named} flag=${r.flag} name=${r.name}/></span>${props.counts ? html`<b>${r.count}×</b>` : null}
        </button>`;
      })}
    </div>`;
  }
  // How the country list can be ordered. Most recipes is how it starts.
  var COUNTRY_KEY = 'lgt-country-sort';
  var COUNTRY_SORTS = [['recipes', 'Most recipes'], ['recent', 'Most recent'], ['baked', 'Most baked'], ['rating', 'Rating'], ['az', 'A to Z']];
  function sortCountries(list, sort) {
    var name = function (c) { return U.flagName(c.flag); };
    var tie = function (a, b) { return (b.count - a.count) || byName(name(a), name(b)); };
    var by = {
      recent: function (a, b) { return (!a.last !== !b.last ? (a.last ? -1 : 1) : b.last.localeCompare(a.last)) || tie(a, b); },
      baked: function (a, b) { return (b.loaves - a.loaves) || tie(a, b); },
      rating: function (a, b) { return desc(a.rating, b.rating) || tie(a, b); },
      az: function (a, b) { return byName(name(a), name(b)); }
    }[sort] || tie;
    return list.slice().sort(by);
  }
  /** How many countries, and how many achievements, a list shows until it is opened. */
  var COUNTRY_ROWS = 5, ACHIEVEMENT_ROWS = 5;
  /** How far along an achievement is before its bar catches the light. */
  var NEARLY = 0.8;
  /** The button under a shortened list: how many more there are, and a chevron that turns over. */
  function More(props) {
    return props.total > props.rows ? html`<button type="button" class=${'cmore' + (props.open ? ' open' : '')}
      aria-expanded=${!!props.open} aria-label=${props.open ? 'Show fewer' : 'Show all'} onClick=${props.onToggle}>
      ${props.open ? null : html`<span>+${props.total - props.rows}</span>`}<${Icon} name="next"/>
    </button>` : null;
  }
  /**
   * Achievements: the earned ones first (latest on top), then the nearest. An earned one shows
   * the day it was earned; one still ahead shows how far along she is.
   */
  function Achievements(props) {
    var list = LGT.achievements.inOrder(store.achievements());
    var s = useState(false), all = s[0], setAll = s[1];
    var earned = list.filter(function (a) { return a.earned; }).length;
    return html`<div class="stat wide awards"><div class="lrow"><span class="label"><${Em} e="🏆"/>Achievements</span>
        <span class="n flush">${earned} / ${list.length}</span></div>
      <ul class="achs">
        ${list.slice(0, all ? list.length : ACHIEVEMENT_ROWS).map(function (a) {
          var counted = !a.earned && a.need > 1, far = Math.min(a.have / a.need, 1);
          var body = html`<span class="aemoji" aria-hidden="true">${a.emoji}</span>
            <span class="atext"><b>${a.name}</b><span class="agoal">${a.goal}</span>
              ${counted ? html`<span class=${'bar' + (far >= NEARLY ? ' near' : '')}><i style=${'width:' + Math.round(far * 100) + '%'}></i></span>` : null}</span>
            <span class="aside">${a.earned ? U.fmtDate(a.date) : counted ? Math.min(a.have, a.need) + ' / ' + a.need : ''}</span>`;
          return html`<li key=${a.id}>${a.earned
            ? html`<button type="button" class="ach" onClick=${function (e) {
              var badge = e.currentTarget.querySelector('.aemoji');
              LGT.fx.replay(badge, 'hop');
              LGT.fx.sparkleAt(badge, 8, { spread: 38 });
            }}>${body}</button>`
            : html`<div class="ach locked" onClick=${function (e) { LGT.fx.replay(e.currentTarget.querySelector('.aemoji'), 'nope'); }}>${body}</div>`}</li>`;
        })}
      </ul>
      <${More} total=${list.length} rows=${ACHIEVEMENT_ROWS} open=${all} onToggle=${function () { setAll(!all); }}/>
    </div>`;
  }
  /**
   * The month as a calendar: each day with a bake shows its photo (or its bread's emoji), and a
   * day with several is a small stack with the count in a bubble. One opens its bread; several
   * open a sheet of them. The arrows go back as far as the first bake and up to this month.
   */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function BakeCalendar(props) {
    var nav = props.nav, today = U.today(), now = U.parseDate(today) || new Date();
    var ms = useState(function () { return new Date(now.getFullYear(), now.getMonth(), 1); }), month = ms[0], setMonth = ms[1];
    var ds = useState(null), day = ds[0], setDay = ds[1];
    var y = month.getFullYear(), m = month.getMonth(), prefix = y + '-' + pad2(m + 1);
    var dated = (props.breads || []).filter(function (b) { return b.date; }), byDay = {}, earliest = '';
    dated.forEach(function (b) {
      var k = String(b.date);
      if (!earliest || k < earliest) earliest = k;
      if (k.slice(0, 7) === prefix) (byDay[k] = byDay[k] || []).push(b);
    });
    Object.keys(byDay).forEach(function (k) { byDay[k].sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); }); });
    var canBack = !!earliest && earliest.slice(0, 7) < prefix;
    var canNext = new Date(y, m + 1, 1) <= now;
    var lead = new Date(y, m, 1).getDay(), count = new Date(y, m + 1, 0).getDate(), cells = [];
    for (var i = 0; i < lead; i++) cells.push(null);
    for (var d = 1; d <= count; d++) cells.push(d);
    function go(step) { setMonth(new Date(y, m + step, 1)); }
    var title = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    var open = day ? byDay[day] || [] : [];
    return html`<div class="stat wide cal">
      <div class="lrow"><span class="label"><${Em} e="🗓️"/>Calendar</span>
        <div class="cmonth">
          <button type="button" aria-label="Previous month" disabled=${!canBack} onClick=${function () { go(-1); }}><${Icon} name="back"/></button>
          <span>${title}</span>
          <button type="button" aria-label="Next month" disabled=${!canNext} onClick=${function () { go(1); }}><${Icon} name="next"/></button>
        </div>
      </div>
      <div class="cgrid" key=${prefix}>
        ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (w, n) { return html`<span class="wd" key=${'w' + n} aria-hidden="true">${w}</span>`; })}
        ${cells.map(function (d, n) {
          if (d === null) return html`<span key=${'e' + n}></span>`;
          var key = prefix + '-' + pad2(d), list = byDay[key] || [], isToday = key === today;
          if (!list.length) return html`<div class=${'cday' + (isToday ? ' today' : '')} key=${key}><span class="cnum">${d}</span></div>`;
          var withPhoto = list.filter(function (b) { return U.photosOf(b).length; }), shown = withPhoto[withPhoto.length - 1] || list[list.length - 1];
          var cover = U.photosOf(shown)[0], layers = Math.min(list.length - 1, 2);
          return html`<div class=${'cday baked' + (isToday ? ' today' : '')} key=${key}>
            ${[2, 1].filter(function (k) { return k <= layers; }).map(function (k) { return html`<span class=${'clayer l' + k} key=${k} aria-hidden="true"></span>`; })}
            <button type="button" class=${'cpic' + (cover ? ' has' : '')}
              aria-label=${U.fmtDate(key) + ': ' + list.map(function (b) { return b.name; }).join(', ')}
              onClick=${function () { if (list.length === 1) nav.push({ kind: 'bread', id: list[0].id }); else setDay(key); }}>
              ${cover ? html`<${ui.Photo} id=${cover.thumb || cover.full}/>` : html`<span class="cem" aria-hidden="true">${LGT.fx.breadEmoji(shown.name)}</span>`}
              <span class="cnum" aria-hidden="true">${d}</span>
            </button>
            ${list.length > 1 ? html`<span class="cbadge" aria-hidden="true">${list.length}</span>` : null}
          </div>`;
        })}
      </div>
      ${day && open.length ? html`<${ui.Sheet} title=${U.fmtDate(day)} onClose=${function () { setDay(null); }}>
        <div class="gal calsheet">
          ${open.map(function (b) {
            return html`<${Tile} key=${b.id} bread=${b} onOpen=${function () { setDay(null); nav.push({ kind: 'bread', id: b.id }); }}/>`;
          })}
        </div>
      <//>` : null}
    </div>`;
  }
  function Stats(props) {
    var st = store.stats(), nav = props.nav, box = useRef(null);
    var os = useState({}), open = os[0], setOpen = os[1];
    var as = useState(false), allCountries = as[0], setAllCountries = as[1];
    var ts = useState(null), tile = ts[0], setTile = ts[1];     // the number tile that is open, if any
    var cs = useState(remembered(COUNTRY_KEY, COUNTRY_SORTS.map(function (o) { return o[0]; }), 'recipes')), csort = cs[0], setCsort = cs[1];
    function toggle(name) { return function () { setTile(tile === name ? null : name); }; }
    var firstRow = tile === 'flour' || tile === 'loaves', secondRow = tile === 'recipes';
    var countries = sortCountries(st.countries, csort);
    var mostBaked = st.recipeList.filter(function (r) { return r.count > 0; }).sort(function (a, b) {
      return (b.count - a.count) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    H.useLayoutEffect(function () { fitNames(box.current); });
    useEffect(function () {
      // measure again once the serif font has loaded, and when the screen changes size
      function refit() { fitNames(box.current); }
      if (root.document.fonts && root.document.fonts.ready) root.document.fonts.ready.then(refit);
      root.addEventListener('resize', refit);
      return function () { root.removeEventListener('resize', refit); };
    }, []);
    return html`<div class="wrap">
      <div class="top"><h1 class="serif">Stats</h1></div>
      <div class="stats" ref=${box}>
        <${NumberTile} emoji="🌾" label="Flour used" value=${st.flourGrams} format=${U.fmtWeight} wide=${firstRow} open=${tile === 'flour'} onToggle=${toggle('flour')}>
          ${st.flours.length ? html`<ul class="flours">
            ${st.flours.map(function (f) { return html`<li key=${f.name}><span>${f.name}</span><b>${U.fmtWeight(f.grams)}</b></li>`; })}
          </ul>` : null}
        <//>
        <${NumberTile} emoji="🍞" label="Loaves" value=${st.loaves} wide=${firstRow} open=${tile === 'loaves'} onToggle=${toggle('loaves')}>
          <${RecipeLinks} items=${mostBaked} counts=${true} nav=${nav}/>
        <//>
        <${NumberTile} emoji="📖" label="Recipes" value=${st.recipes} wide=${secondRow} open=${tile === 'recipes'} onToggle=${toggle('recipes')}>
          <${RecipeLinks} items=${st.recipeList} gray=${true} nav=${nav}/>
        <//>
        <${NumberTile} emoji="🌍" label="Countries" value=${st.countries.length} wide=${secondRow}/>
        <${LGT.progress.Progress} nav=${nav}/>
        <${BakeCalendar} breads=${props.state.breads} nav=${nav}/>
        <div class="stat wide"><span class="label"><${Em} e="❤️"/>Most baked</span>
          <${Pick} item=${st.favorite} nav=${nav}>${st.favorite ? html`<small>${st.favorite.count}×</small>` : null}<//>
        </div>
        <div class="stat wide"><span class="label"><${Em} e="⭐"/>Highest rated</span>
          <${Pick} item=${st.highestRated} nav=${nav}>${st.highestRated ? html`<${ui.Score} value=${st.highestRated.rating}/>` : null}<//>
        </div>
        <div class="stat wide"><span class="label"><${Em} e="🌟"/>Average rating</span>
          <b class="avg">${st.average === null ? '–' : html`<${ui.CountUp} value=${st.average} format=${U.fmtRating}/><svg viewBox="0 0 24 24" aria-hidden="true"><path d=${ui.STAR}/></svg>`}</b>
        </div>
        <div class="stat wide"><span class="label"><${Em} e="⏱️"/>Time spent</span><b><${ui.CountUp} value=${st.minutes} format=${U.fmtSpan}/></b></div>
        <${Achievements}/>
        ${st.countries.length ? html`<div class="statsort">
          <div class="sortby">
            <${Icon} name="sort"/><span>${COUNTRY_SORTS.filter(function (o) { return o[0] === csort; })[0][1]}</span>
            <select id="f-country-sort" aria-label="Sort countries" value=${csort} onChange=${function (e) { setCsort(e.target.value); remember(COUNTRY_KEY, e.target.value); }}>
              ${COUNTRY_SORTS.map(function (o) { return html`<option key=${o[0]} value=${o[0]}>${o[1]}</option>`; })}
            </select>
          </div>
        </div>` : null}
        ${st.countries.length ? html`<div class="stat wide places"><div class="lrow"><span class="label"><${Em} e="🗺️"/>Countries</span>
          <span class="n">${st.countries.reduce(function (n, c) { return n + c.tried; }, 0)} / ${st.countries.reduce(function (n, c) { return n + c.count; }, 0)}</span></div>
          <ul class="countries">
            ${countries.slice(0, allCountries ? countries.length : COUNTRY_ROWS).map(function (c) {
              var on = !!open[c.flag];
              return html`<li key=${c.flag} class=${on ? 'open' : ''}>
                <button type="button" class="crow" aria-expanded=${on} onClick=${function () {
                  var next = Object.assign({}, open); next[c.flag] = !on; setOpen(next);
                }}>
                  <span class="fl" aria-hidden="true">${U.flagEmoji(c.flag)}</span><span class="cname">${U.flagName(c.flag)}</span>
                  <b>${c.tried} / ${c.count}</b><${Icon} name="next"/>
                </button>
                ${on ? html`<div class="crecipes">
                  ${c.recipes.map(function (r) {
                    return html`<button type="button" key=${r.id} class=${r.baked ? '' : 'untried'}
                      onClick=${function () { nav.push({ kind: 'recipe', id: r.id }); }}>${r.name}</button>`;
                  })}
                </div>` : null}
              </li>`;
            })}
          </ul>
          <${More} total=${countries.length} rows=${COUNTRY_ROWS} open=${allCountries} onToggle=${function () { setAllCountries(!allCountries); }}/>
        </div>` : null}
      </div>
    </div>`;
  }

  LGT.screens = {
    Gallery: Gallery, BreadPage: BreadPage, Recipes: Recipes, RecipePage: RecipePage,
    Stats: Stats, BreadForm: BreadForm, RecipeForm: RecipeForm, AddRecipeSheet: AddRecipeSheet, InboxSheet: InboxSheet, Reader: Reader
  };
})(typeof window !== 'undefined' ? window : globalThis);
