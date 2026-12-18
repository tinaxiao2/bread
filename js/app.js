/* The app shell: three tabs, the add button with its choices (a recipe, a bake of one already
   saved, and the Inbox when rows are waiting there), and a stack of pages opened on top. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  var H = root.htmPreact, html = H.html, useState = H.useState, useEffect = H.useEffect, useRef = H.useRef;
  var ui = LGT.ui, S = LGT.screens, Icon = ui.Icon;

  var TABS = ['gallery', 'recipes', 'stats'];
  /** How long a page takes to leave (its exit animation), in ms. */
  var LEAVE = 190;

  function hashTab() {
    var h = root.location.hash;
    return h === '#recipes' ? 'recipes' : h === '#stats' ? 'stats' : 'gallery';
  }
  var seq = 0;

  /** True the first time `key` is given this value on this device, which it then keeps. */
  function firstTime(key, value) {
    try {
      if (localStorage.getItem(key) === value) return false;
      localStorage.setItem(key, value);
    } catch (e) { /* no storage: it is simply shown */ }
    return true;
  }
  /** A bread of the kind she bakes, for the pastry that looks in. */
  function pastry() {
    var pool = LGT.store.getState().breads.map(function (b) { return LGT.fx.breadEmoji(b.name); }).concat(['🍞', '🥐']);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function App() {
    var st = ui.useStore();
    var ts = useState(hashTab()), tab = ts[0], setTab = ts[1];
    var ks = useState([]), stack = ks[0], setStack = ks[1];
    var gs = useState('baked'), seg = gs[0], setSeg = gs[1];
    var as = useState(null), adding = as[0], setAdding = as[1];      // null | 'sheet' | { files }
    var cs = useState(false), canImport = cs[0], setCanImport = cs[1];
    var ms = useState(false), menu = ms[0], setMenu = ms[1];        // the + button's two choices are showing
    var ins = useState(null), inbox = ins[0], setInbox = ins[1];     // rows waiting in the Inbox sheet, or null
    var ios = useState(false), inboxOpen = ios[0], setInboxOpen = ios[1];
    function checkInbox() { LGT.inbox.load().then(setInbox, function () { setInbox(null); }); }
    var stackRef = useRef(stack), mainRef = useRef(null);
    stackRef.current = stack;
    function put(list) { stackRef.current = list; setStack(list); }

    // A tab's page comes in from the side its tab is on.
    var was = useRef(tab), side = useRef('');
    if (was.current !== tab) {
      side.current = TABS.indexOf(tab) > TABS.indexOf(was.current) ? ' from-right' : ' from-left';
      was.current = tab;
    }

    useEffect(function () {
      function onHash() { setTab(hashTab()); }
      root.addEventListener('hashchange', onHash);
      LGT.importer.limits().then(function (l) { setCanImport(!!l); });
      return function () { root.removeEventListener('hashchange', onHash); };
    }, []);
    useEffect(function () { if (mainRef.current) mainRef.current.scrollTop = 0; setMenu(false); }, [tab]);
    useEffect(function () { if (st.phase === 'ready') checkInbox(); }, [st.phase]);
    useEffect(function () { if (menu) checkInbox(); }, [menu]);
    // Baked recipes go to the Menu tab, a few seconds after the log settles.
    useEffect(function () {
      if (st.phase !== 'ready') return undefined;
      var t = setTimeout(LGT.toMenu.sync, 3000);
      return function () { clearTimeout(t); };
    }, [st.phase, st.breads, st.recipes]);
    // A link with #recipe-<id> (from Menu) opens that recipe.
    useEffect(function () {
      if (st.phase !== 'ready') return undefined;
      function open() {
        var l = LGT.store.lineById(LGT.toMenu.idFromHash(root.location.hash));
        if (!l) return;
        go('recipes');
        nav.push({ kind: 'recipe', id: l.latest.id });
      }
      open();
      root.addEventListener('hashchange', open);
      return function () { root.removeEventListener('hashchange', open); };
    }, [st.phase]);
    useEffect(function () {
      if (!menu) return undefined;
      function onKey(e) { if (e.key === 'Escape') setMenu(false); }
      root.addEventListener('keydown', onKey);
      return function () { root.removeEventListener('keydown', onKey); };
    }, [menu]);

    // Achievements earned since they were last celebrated: the card springs up once for them.
    // The first time ever, that is everything earned so far. A bread's own greeting goes first.
    var earned = useRef({ list: [], timer: null });
    useEffect(function () {
      var fresh = LGT.store.newAchievements(), e = earned.current;
      if (!fresh.length) return;
      LGT.store.markAchievementsSeen(fresh.map(function (a) { return a.id; }));
      // ones earned a moment apart share a card
      e.list = e.list.concat(fresh);
      clearTimeout(e.timer);
      function show() {
        var wait = LGT.fx.settling();
        if (wait > 0) { e.timer = setTimeout(show, wait + 300); return; }
        var list = e.list;
        e.list = [];
        LGT.fx.unlock(LGT.achievements.inOrder(list));
      }
      e.timer = setTimeout(show, 1300);
    }, [st.phase, st.breads, st.recipes, st.labelFlags, st.labelsLoaded, st.seenAchievements]);

    // Once the log is there: a day worth marking gets its emoji (once that day), and a little
    // later a pastry looks in over the tab bar (once each time the app is opened).
    useEffect(function () {
      if (st.phase !== 'ready' || LGT.fx.still()) return undefined;
      var timers = [], day = LGT.util.today(), tries = 0;
      var o = LGT.achievements.occasion(day, LGT.store.firstBake());
      if (o && firstTime('lgt-occasion', day)) timers.push(setTimeout(function () { LGT.fx.rain(o.emojis, 18); }, 1100));
      (function wait() {
        timers.push(setTimeout(function () {
          if (!LGT.fx.peek(pastry()) && ++tries < 6) wait();
        }, tries ? 7000 : 11000 + Math.random() * 6000));
      })();
      return function () { timers.forEach(clearTimeout); };
    }, [st.phase]);

    function go(t) {
      setTab(t);
      try { if (hashTab() !== t) root.location.hash = t; } catch (e) { /* the hash is a convenience only */ }
    }
    var nav = {
      /** Open a page on top. It opens out of whatever was just tapped. */
      push: function (screen) { put(stackRef.current.concat([Object.assign({ key: ++seq, at: LGT.fx.origin() }, screen)])); },
      /** Close a page and anything opened on top of it. They take a moment to leave, unless nothing should move. */
      close: function (key) {
        var list = stackRef.current;
        for (var i = 0; i < list.length; i++) {
          if (list[i].key !== key) continue;
          if (list[i].leaving) return;
          if (LGT.fx.still()) { put(list.slice(0, i)); return; }
          var going = list.slice(i).map(function (s) { return s.key; });
          put(list.map(function (s, n) { return n >= i ? Object.assign({}, s, { leaving: true }) : s; }));
          setTimeout(function () {
            put(stackRef.current.filter(function (s) { return going.indexOf(s.key) < 0; }));
          }, LEAVE);
          return;
        }
      }
    };

    function page(s) {
      if (s.kind === 'bread') return html`<${S.BreadPage} key=${s.key} k=${s.key} at=${s.at} leaving=${s.leaving} id=${s.id} nav=${nav}/>`;
      if (s.kind === 'recipe') return html`<${S.RecipePage} key=${s.key} k=${s.key} at=${s.at} leaving=${s.leaving} id=${s.id} nav=${nav}/>`;
      if (s.kind === 'breadForm') {
        return html`<${S.BreadForm} key=${s.key} k=${s.key} at=${s.at} leaving=${s.leaving} breadId=${s.breadId} splitFromId=${s.splitFromId}
          fromRecipeId=${s.fromRecipeId} pick=${s.pick} canImport=${canImport} nav=${nav}/>`;
      }
      if (s.kind === 'recipeForm') {
        return html`<${S.RecipeForm} key=${s.key} k=${s.key} at=${s.at} leaving=${s.leaving} recipeId=${s.recipeId} reading=${s.reading}
          originals=${s.originals} closes=${s.closes} inboxRow=${s.inboxRow} addBake=${s.addBake} canImport=${canImport} nav=${nav}/>`;
      }
      return null;
    }

    if (st.phase !== 'ready') {
      return html`<div class="shell"><div class="state" role="status">
        ${st.phase === 'loading' ? html`<${ui.Dough} stage=${2}/>` : null}
        ${st.phase === 'unavailable' ? html`<span>Unavailable</span>` : st.slow ? html`<span>Can't connect</span>` : null}
      </div></div>`;
    }

    function tabButton(id, label) {
      return html`<button type="button" data-tab=${id} class=${'tab' + (tab === id ? ' on' : '')} aria-current=${tab === id ? 'page' : null}
        onClick=${function () { go(id); }}><${Icon} name=${id}/>${label}</button>`;
    }
    return html`<div class="shell">
      <div class=${'main' + side.current} ref=${mainRef}>
        ${tab === 'stats' ? html`<${S.Stats} state=${st} nav=${nav}/>` : tab === 'recipes'
          ? html`<${S.Recipes} state=${st} nav=${nav} seg=${seg} onSeg=${setSeg} onAdd=${function () { setAdding('sheet'); }}/>`
          : html`<${S.Gallery} state=${st} nav=${nav}/>`}
      </div>
      ${menu ? html`<div class="fabscrim" onClick=${function () { setMenu(false); }}></div>` : null}
      <div class=${'fabwrap' + (menu ? ' open' : '')}><div class="wrap">
        ${menu ? html`<div class="fabmenu" role="menu">
          ${inbox && inbox.length ? html`<button type="button" role="menuitem" onClick=${function () { setMenu(false); setInboxOpen(true); }}>
            <${Icon} name="image"/>Inbox<span class="count">${inbox.length}</span></button>` : null}
          <button type="button" role="menuitem" onClick=${function () { setMenu(false); nav.push({ kind: 'recipeForm' }); }}>
            <${Icon} name="recipes"/>Recipe</button>
          <button type="button" role="menuitem" onClick=${function () { setMenu(false); nav.push({ kind: 'breadForm', pick: true }); }}>
            <${Icon} name="loaf"/>Bake</button>
        </div>` : null}
        <button type="button" class="fab" aria-label="Add" aria-haspopup="menu" aria-expanded=${menu} onClick=${function (e) {
          if (!menu) LGT.fx.ring(e.currentTarget);
          setMenu(!menu);
        }}><${Icon} name="plus"/></button>
      </div></div>
      <nav class="tabbar"><div class="wrap">
        <span class="tabind" style=${'--at:' + TABS.indexOf(tab)} aria-hidden="true"></span>
        ${tabButton('gallery', 'Gallery')}${tabButton('recipes', 'Recipes')}${tabButton('stats', 'Stats')}
      </div></nav>
      ${stack.map(page)}
      ${adding === 'sheet' ? html`<${S.AddRecipeSheet} canImport=${canImport}
        onClose=${function () { setAdding(null); }}
        onFiles=${function (files) { setAdding({ files: files }); }}
        onBlank=${function () { setAdding(null); nav.push({ kind: 'recipeForm' }); }}/>` : null}
      ${inboxOpen && inbox ? html`<${S.InboxSheet} rows=${inbox}
        onClose=${function () { setInboxOpen(false); }}
        onChange=${checkInbox}
        onOpen=${function (x) {
          setInboxOpen(false);
          nav.push({ kind: 'recipeForm', reading: x.reading, originals: x.originals, inboxRow: x.inboxRow, addBake: x.addBake, recipeId: x.recipeId });
          LGT.fx.read();
        }}/>` : null}
      ${adding && adding.files ? html`<${S.Reader} files=${adding.files}
        onCancel=${function () { setAdding(null); }}
        onDone=${function (result) {
          setAdding(null);
          nav.push({ kind: 'recipeForm', reading: result.reading, originals: result.originals });
          LGT.fx.read();
        }}/>` : null}
    </div>`;
  }

  H.render(html`<${App}/>`, root.document.getElementById('app'));
  LGT.store.init();
})(typeof window !== 'undefined' ? window : globalThis);
