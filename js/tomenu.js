/* The Menu feed: each recipe that has been baked gets a row in the Menu tab of the Inbox
   spreadsheet, for the owner's Menu app to take into its Dishes. Rows are only ever added,
   once per recipe (keyed by the recipe's `line` id); Menu writes `imported` (the day, or
   "skipped") when she takes one in or passes it over.

   Where it goes is kept in the database, not in this public repository:
   `meta/inbox` = { sheet, menu: the tab's name, app: this app's own link }. Without `menu`
   nothing is written. The tab's first row names the columns: added, id, name, label, flag,
   link, imported. `link` is the app's link with `#recipe-<id>`, which opens that recipe. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  var P = LGT.platform;
  var SHEETS = 'Google Sheets';

  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }

  /** The hash that opens a recipe, and the recipe a hash names ('' when it names none). Pure. */
  function hashFor(id) { return 'recipe-' + id; }
  function idFromHash(h) { var m = /^#?recipe-([A-Za-z0-9]+)$/.exec(str(h)); return m ? m[1] : ''; }

  /** The rows to add: one per baked recipe not in the tab yet, oldest first bake first. Pure.
      `values` is the tab as read (header first); `lines` are store.lines(). */
  function rowsToAdd(values, lines, app, day, U) {
    values = Array.isArray(values) ? values : [];
    var head = (values[0] || []).map(function (h) { return str(h).toLowerCase(); });
    var idCol = head.indexOf('id');
    if (idCol < 0) return [];
    var have = {};
    values.slice(1).forEach(function (r) { var id = str((r || [])[idCol]); if (id) have[id] = true; });
    function firstBake(l) {
      return l.breads.map(function (b) { return str(b.date); }).filter(Boolean).sort()[0] || '';
    }
    return lines
      .filter(function (l) { return l.baked && l.name && !have[l.id]; })
      .sort(function (a, b) { return firstBake(a).localeCompare(firstBake(b)); })
      .map(function (l) {
        var cell = {
          added: day, id: l.id, name: l.name, label: l.parent || '', flag: U.flagEmoji(l.flag),
          link: /^https:\/\//i.test(app) ? app.replace(/#.*$/, '') + '#' + hashFor(l.id) : '', imported: ''
        };
        return head.map(function (h) { return h in cell ? cell[h] : ''; });
      });
  }

  function column(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  function payloadOf(result) {
    var p = result && result.payload;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { /* left as text */ } }
    return p && typeof p === 'object' && p.content && !Array.isArray(p.content) ? p.content : p;
  }

  var busy = false, again = false;

  /** Adds the rows that are missing. Resolves how many were added (0 when it cannot reach the tab). */
  function sync() {
    if (busy) { again = true; return Promise.resolve(0); }
    busy = true;
    return Promise.all([P.use('db'), P.use('mcp')]).then(function (r) {
      var db = r[0], mcp = r[1];
      if (!db || !mcp) return 0;
      return db.doc('meta/inbox').get().then(function (snap) {
        var c = snap && snap.exists ? snap.data() : null;
        if (!c || !c.sheet || !c.menu) return 0;
        return mcp.callTool(SHEETS, 'get_values', { spreadsheetId: c.sheet, range: c.menu + '!A1:Z1000' }, { cache: false })
          .then(function (res) {
            var values = (payloadOf(res) || {}).values || [];
            var add = rowsToAdd(values, LGT.store.lines(), str(c.app), LGT.util.today(), LGT.util);
            if (!add.length) return 0;
            var first = values.length + 1;
            var range = c.menu + '!A' + first + ':' + column(add[0].length - 1) + (first + add.length - 1);
            return mcp.callTool(SHEETS, 'update_values', { spreadsheetId: c.sheet, range: range, values: add })
              .then(function () { return add.length; });
          });
      });
    }).catch(function () { return 0; }).then(function (n) {
      busy = false;
      if (again) { again = false; return sync(); }
      return n;
    });
  }

  LGT.toMenu = { sync: sync, rowsToAdd: rowsToAdd, hashFor: hashFor, idFromHash: idFromHash };
})(typeof window !== 'undefined' ? window : globalThis);
