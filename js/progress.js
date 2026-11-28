/* "Your progress" on Stats: a few small graphs of the log over time, one at a time. Each is a
   single series, so it needs no legend: its tab names it. Touching the plot finds the nearest
   bake (the crosshair looks for the date, not the line); the row under the plot names it, says
   its value and opens it. The same points are a plain table for a screen reader. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  var H = root.htmPreact, html = H.html, useState = H.useState, useRef = H.useRef;
  var U = LGT.util, ui = LGT.ui, store = LGT.store, Icon = ui.Icon;

  /**
   * The graphs, in tab order (their points come from `store.progress`). `stairs`: a count that
   * steps up at each bake, with a wash under it; `top` and `ticks`: a fixed scale instead of one
   * fitted to the values; `unit`: what one step of the axis is, in the value's own unit;
   * `text`: the value as it is read out.
   */
  var GRAPHS = [
    { id: 'loaves', label: 'Loaves', emoji: '🍞', stairs: true, whole: true, text: String },
    { id: 'rating', label: 'Rating', emoji: '⭐', top: 5, ticks: [0, 1, 3, 5], dots: true, text: U.fmtRating },
    { id: 'flour', label: 'Flour', emoji: '🌾', stairs: true, unit: 453.592, text: U.fmtWeight },
    { id: 'recipes', label: 'Recipes', emoji: '📖', stairs: true, whole: true, text: String },
    { id: 'countries', label: 'Countries', emoji: '🌍', stairs: true, whole: true, flags: true, text: String }
  ];
  /** The plot's height and the room around it for the scale (left), the end marker (right), the emoji riding the line (top) and the dates (bottom). */
  var HEIGHT = 100, LEFT = 28, RIGHT = 14, TOP = 22, BOTTOM = 16;
  /** Past this many points a graph draws its line only: a marker on every one would be a smear. */
  var MARKERS = 40, FLAGS = 16;

  function f(n) { return Math.round(n * 10) / 10; }
  function tickText(v) { return String(+v.toFixed(1)); }

  function Progress(props) {
    var data = store.progress();
    var graphs = GRAPHS.filter(function (g) { return (data[g.id] || []).length > 0; });
    var ts = useState(null), tab = ts[0], setTab = ts[1];
    var ss = useState(null), sel = ss[0], setSel = ss[1];            // the point touched; null is the latest
    var ws = useState(0), width = ws[0], setWidth = ws[1];
    var box = useRef(null);
    H.useLayoutEffect(function () {
      function measure() { if (box.current) setWidth(box.current.clientWidth); }
      measure();
      root.addEventListener('resize', measure);
      return function () { root.removeEventListener('resize', measure); };
    }, [graphs.length > 0]);
    if (!graphs.length) return null;

    var g = graphs.filter(function (x) { return x.id === tab; })[0] || graphs[0];
    var points = data[g.id], last = points.length - 1, at = sel === null || sel > last ? last : sel, p = points[at];
    var unit = g.unit || 1, pw = Math.max(1, width - LEFT - RIGHT), ph = HEIGHT - TOP - BOTTOM;
    var axis = g.top ? { top: g.top, ticks: g.ticks } : U.axisTicks(Math.max.apply(null, points.map(function (q) { return q.value / unit; })), g.whole);
    var d0 = U.dayNumber(points[0].date), span = U.dayNumber(points[last].date) - d0;
    function px(q) { return LEFT + (span ? (U.dayNumber(q.date) - d0) / span : 0.5) * pw; }
    function py(v) { return TOP + ph - (v / unit) / axis.top * ph; }

    // the line: stairs climb at each point from where the last one left it; a rating joins the dots
    var line = '';
    if (g.stairs) {
      line = 'M' + f(px(points[0])) + ' ' + f(py(0));
      points.forEach(function (q, i) { line += (i ? 'H' + f(px(q)) : '') + 'V' + f(py(q.value)); });
    } else points.forEach(function (q, i) { line += (i ? 'L' : 'M') + f(px(q)) + ' ' + f(py(q.value)); });
    var area = g.stairs && span ? line + 'V' + f(py(0)) + 'H' + f(px(points[0])) + 'Z' : '';

    /** The point nearest a touch: by its day first, then (among several on one day) by its height. */
    function pick(e) {
      var r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = at, far = Infinity;
      points.forEach(function (q, i) {
        var d = Math.abs(px(q) - x) * 4 + Math.abs(py(q.value) - y);
        if (d < far) { far = d; best = i; }
      });
      if (best !== at) { setSel(best); LGT.fx.buzz(3); }
    }
    function onKey(e) {
      var to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
      if (e.key === 'Enter') { props.nav.push(p.open); return; }
      if (to === null) return;
      e.preventDefault();
      setSel(Math.max(0, Math.min(last, to)));
    }
    var mark = g.flags ? U.flagEmoji(p.flag) : LGT.fx.breadEmoji(p.name);
    return html`<div class="stat wide prog">
      <div class="lrow">
        <span class="label"><span class="em bob" aria-hidden="true">📈</span>Your progress</span>
        <div class="ptabs" role="tablist">
          ${graphs.map(function (x) {
            return html`<button type="button" role="tab" key=${x.id} aria-selected=${x === g} aria-label=${x.label} class=${x === g ? 'on' : ''}
              onClick=${function () { setTab(x.id); setSel(null); }}><span aria-hidden="true">${x.emoji}</span></button>`;
          })}
        </div>
      </div>
      <div class="pplot" ref=${box}>
        ${width ? html`<svg key=${g.id} width=${width} height=${HEIGHT} viewBox=${'0 0 ' + width + ' ' + HEIGHT} role="img" aria-label=${g.label} tabindex="0"
            onPointerDown=${pick} onPointerMove=${pick} onKeyDown=${onKey}>
          ${axis.ticks.map(function (v) {
            return html`<g key=${v}>
              <line class="grid" x1=${LEFT} x2=${width - RIGHT} y1=${f(py(v * unit))} y2=${f(py(v * unit))}/>
              ${v ? html`<text class="tick" x=${LEFT - 7} y=${f(py(v * unit)) + 3.5} text-anchor="end">${tickText(v)}</text>` : null}
            </g>`;
          })}
          <text class="tick" x=${LEFT} y=${HEIGHT - 2}>${U.fmtDate(points[0].date)}</text>
          ${span ? html`<text class="tick" x=${width - RIGHT} y=${HEIGHT - 2} text-anchor="end">${U.fmtDate(points[last].date)}</text>` : null}
          ${area ? html`<path class="parea" d=${area}/>` : null}
          <path class="pline" d=${line} pathLength="1"/>
          ${g.dots && points.length <= MARKERS ? points.map(function (q, i) {
            return html`<circle class="pdot" key=${i} cx=${f(px(q))} cy=${f(py(q.value))} r="3.5" style=${'--i:' + Math.min(i, 30)}/>`;
          }) : null}
          ${g.flags && points.length <= FLAGS ? points.map(function (q, i) {
            return i === at ? null : html`<text class="pflag" key=${i} x=${f(px(q))} y=${f(py(q.value)) - 7} text-anchor="middle" style=${'--i:' + i}>${U.flagEmoji(q.flag)}</text>`;
          }) : null}
          ${at === last ? null : html`<circle class="pdot end" cx=${f(px(points[last]))} cy=${f(py(points[last].value))} r="4"/>`}
          <g class="psel" style=${'transform:translate(' + f(px(p)) + 'px,0)'}>
            <line class="pcross" x1="0" x2="0" y1=${TOP - 6} y2=${f(py(0))}/>
            <g class="pat" style=${'transform:translate(0,' + f(py(p.value)) + 'px)'}>
              <circle class="halo" r="10"/>
              <circle class="pdot" r="5"/>
              <text class="pmark" y="-10" text-anchor="middle" aria-hidden="true">${mark}</text>
            </g>
          </g>
        </svg>` : html`<div style=${'height:' + HEIGHT + 'px'}></div>`}
      </div>
      <div class="pread">
        <button type="button" class="pgo" onClick=${function () { props.nav.push(p.open); }}>
          <span class="pwho"><${ui.Named} flag=${p.flag} name=${p.name}/></span><${Icon} name="next"/>
        </button>
        <span class="pval"><span aria-hidden="true">${g.emoji}</span><b>${g.text(p.value)}</b><small>${U.fmtDate(p.date)}</small></span>
      </div>
      <table class="sr">
        <caption>${g.label}</caption>
        <tbody>${points.map(function (q, i) { return html`<tr key=${i}><td>${q.date}</td><td>${q.name}</td><td>${g.text(q.value)}</td></tr>`; })}</tbody>
      </table>
    </div>`;
  }

  LGT.progress = { Progress: Progress, GRAPHS: GRAPHS };
})(typeof window !== 'undefined' ? window : globalThis);
