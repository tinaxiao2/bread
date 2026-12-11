/* The Inbox: rows another assistant (ChatGPT) adds to the owner's Google Sheet, read through
   her Google Sheets and Google Drive connectors (the artifact's `mcp` capability).

   Where they are is kept in the database, not in this public repository:
   `meta/inbox` = { sheet: spreadsheet id, tab: 'Inbox', images: Drive folder id }.

   The sheet's first row names the columns: added, type, name, recipe, images, source, link,
   notes, imported. `recipe` is one JSON object: { ingredients[], ovenTemp, ovenMinutes, crust,
   method }. A row is waiting while `imported` is empty; the app writes the day it came in,
   or "skipped". A row marked "example" is never offered. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  var P = LGT.platform;
  var SHEETS = 'Google Sheets', DRIVE = 'Google Drive';

  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }

  function config() {
    return P.use('db').then(function (db) {
      if (!db) return null;
      return db.doc('meta/inbox').get().then(function (snap) {
        var c = snap && snap.exists ? snap.data() : null;
        return c && c.sheet ? { sheet: c.sheet, tab: c.tab || 'Inbox', images: c.images || '' } : null;
      }, function () { return null; });
    });
  }

  /** The JSON answer of a connector call, whichever way the connector wraps it. */
  function payloadOf(result) {
    var p = result && result.payload;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { /* left as text */ } }
    return p && typeof p === 'object' && p.content && !Array.isArray(p.content) ? p.content : p;
  }

  /** A sheet's rows as objects keyed by the header row, each with its row number. Pure. */
  function rowsOf(values) {
    values = Array.isArray(values) ? values : [];
    var head = (values[0] || []).map(function (h) { return str(h).toLowerCase(); });
    return values.slice(1).map(function (cells, i) {
      var o = { row: i + 2 };
      head.forEach(function (h, c) { if (h) o[h] = str(cells[c]); });
      return o;
    }).filter(function (o) { return o.name || o.recipe; });
  }
  function waiting(row) { return !row.imported; }
  function column(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  /** A row as a reading, the shape the photo reader produces. Pure. Throws { code: 'empty' }. */
  function readingOf(row, machine) {
    var r = {};
    try { r = JSON.parse(row.recipe || '{}') || {}; } catch (e) { r = {}; }
    var reading;
    try {
      reading = LGT.importer.normalize({
        name: row.name || r.name,
        variants: [{ label: '', size: r.size || '', ingredients: r.ingredients || [] }],
        programs: r.programs || [], crust: r.crust, ovenTemp: r.ovenTemp, ovenMinutes: r.ovenMinutes,
        method: r.method, source: row.source || r.source
      }, machine);
    } catch (e) {
      if (!row.name) throw e;
      // a name with nothing readable still comes in, to be filled in by hand
      reading = { name: row.name, variants: [{ label: '', size: '', ingredients: [] }], programs: [], crust: '',
        ovenTemp: null, ovenMinutes: null, method: str(r.method), source: LGT.util.cleanSource(row.source) };
    }
    var link = str(row.link || r.link);
    reading.link = /^https:\/\//i.test(link) ? link : '';
    return reading;
  }
  function imageNames(row) {
    return str(row.images).split(/[,\n]/).map(str).filter(Boolean);
  }

  var state = { cfg: null, head: [] };

  /** Resolves the rows waiting, or null when the Inbox cannot be reached here. */
  function load() {
    return Promise.all([config(), P.use('mcp')]).then(function (r) {
      var cfg = r[0], mcp = r[1];
      if (!cfg || !mcp) return null;
      state.cfg = cfg;
      return mcp.callTool(SHEETS, 'get_values', { spreadsheetId: cfg.sheet, range: cfg.tab + '!A1:Z500' }, { cache: false })
        .then(function (res) {
          var p = payloadOf(res) || {}, values = p.values || [];
          state.head = (values[0] || []).map(function (h) { return str(h).toLowerCase(); });
          return rowsOf(values).filter(waiting);
        }, function () { return null; });
    });
  }

  function b64ToBlob(data, type) {
    var bin = atob(data), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: type || 'image/jpeg' });
  }
  /** The file's bytes from a download answer, whichever block carries them. */
  function blobOf(res) {
    var blocks = (res && res.content) || [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i] || {};
      if (b.type === 'image' && b.data) return b64ToBlob(b.data, b.mimeType);
      if (b.type === 'resource' && b.resource && b.resource.blob) return b64ToBlob(b.resource.blob, b.resource.mimeType);
    }
    var p = payloadOf(res);
    var data = p && (p.content || p.data || p.base64 || p.blob);
    if (typeof p === 'string' && /^[A-Za-z0-9+/=\s]+$/.test(p)) data = p;
    return typeof data === 'string' ? b64ToBlob(data.replace(/\s+/g, ''), p && p.mimeType) : null;
  }

  /** The row's photos from the Drive folder, as Blobs; ones that cannot be had are left out. */
  function photos(row) {
    var names = imageNames(row), cfg = state.cfg;
    if (!names.length || !cfg || !cfg.images) return Promise.resolve([]);
    return P.use('mcp').then(function (mcp) {
      if (!mcp) return [];
      return mcp.callTool(DRIVE, 'search_files', {
        query: "parentId = '" + cfg.images.replace(/'/g, '') + "'", excludeContentSnippets: true, pageSize: 200
      }, { cache: false }).then(function (res) {
        var files = ((payloadOf(res) || {}).files) || [], byName = {};
        files.forEach(function (f) { if (f && f.title) byName[f.title.toLowerCase()] = f.id; });
        return Promise.all(names.map(function (n) {
          var id = byName[n.toLowerCase()];
          if (!id) return null;
          return mcp.callTool(DRIVE, 'download_file_content', { fileId: id }, { cache: false })
            .then(blobOf, function () { return null; });
        }));
      }, function () { return []; });
    }).then(function (list) { return (list || []).filter(Boolean); });
  }

  /** Writes the day it came in (or "skipped") into the row's `imported` cell. */
  function mark(row, value) {
    var cfg = state.cfg, c = state.head.indexOf('imported');
    if (!cfg || c < 0) return Promise.resolve(false);
    return P.use('mcp').then(function (mcp) {
      if (!mcp) return false;
      return mcp.callTool(SHEETS, 'update_values', {
        spreadsheetId: cfg.sheet, range: cfg.tab + '!' + column(c) + row.row, values: [[value]]
      }).then(function () { return true; }, function () { return false; });
    });
  }

  LGT.inbox = {
    load: load, photos: photos, mark: mark,
    readingOf: readingOf, rowsOf: rowsOf, waiting: waiting, imageNames: imageNames, column: column, blobOf: blobOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
