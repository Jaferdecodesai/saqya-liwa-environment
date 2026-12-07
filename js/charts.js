/* Tiny dependency-free SVG charts for Saqya. Returns SVG strings. */
(function (root) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const W = 640, H = 300, M = { l: 52, r: 16, t: 16, b: 40 };

  function scale(d0, d1, r0, r1) { return v => r0 + (v - d0) / (d1 - d0 || 1) * (r1 - r0); }
  function niceMax(v) { const p = 10 ** Math.floor(Math.log10(v || 1)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  const fmtDate = (d, lang) => new Date(d + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'en-GB' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  /** lines: [{key,label,points:[{date,v}],cls}] refs: [{v,label,cls}] bars: optional [{date,v}] */
  function chart({ lines = [], bars = null, refs = [], lang = 'en', unit = '', ariaLabel = '', zero = true }) {
    const all = [].concat(...lines.map(l => l.points), bars || []);
    if (all.length < 2 && !(bars && bars.length)) return '';
    const dates = [...new Set(all.map(p => p.date))].sort();
    const t0 = Date.parse(dates[0] + 'T00:00:00Z'), t1 = Date.parse(dates[dates.length - 1] + 'T00:00:00Z');
    const pad = bars ? 3.5 * 86400000 : 0;
    const x = scale(t0 - pad, t1 + pad || t0 + 86400000, M.l, W - M.r);
    const xd = d => x(Date.parse(d + 'T00:00:00Z'));
    const vmax = Math.max(...all.map(p => p.v), ...refs.map(r => r.v));
    const vmin = Math.min(...all.map(p => p.v), ...refs.map(r => r.v));
    let ymin = 0, ymax = niceMax(vmax * 1.08), ticksN = 4;
    if (!zero) { const span = (vmax - vmin) || 1; const step = [0.5, 1, 2, 5, 10, 20, 50].find(st => st >= (span * 1.5) / 4) || 100; ymin = Math.max(0, Math.floor((vmin - span * 0.2) / step) * step); ymax = Math.ceil((vmax + span * 0.2) / step) * step; if (ymax <= ymin) ymax = ymin + step; ticksN = Math.round((ymax - ymin) / step); }
    const y = scale(ymin, ymax, H - M.b, M.t);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(ariaLabel)}" preserveAspectRatio="xMidYMid meet">`;
    const ticks = ticksN;
    for (let i = 0; i <= ticks; i++) {
      const v = ymin + (ymax - ymin) / ticks * i, yy = y(v);
      s += `<line x1="${M.l}" x2="${W - M.r}" y1="${yy}" y2="${yy}" class="grid"/><text x="${M.l - 8}" y="${yy + 4}" class="tick" text-anchor="end">${Math.round(v * 10) / 10}</text>`;
    }
    const step = Math.max(1, Math.ceil(dates.length / 6));
    dates.forEach((d, i) => { if (i % step === 0 || i === dates.length - 1) { const xx = xd(d); const anc = xx > W - 46 ? 'end' : xx < M.l + 20 ? 'start' : 'middle'; s += `<text x="${xx}" y="${H - 12}" class="tick" text-anchor="${anc}">${fmtDate(d, lang)}</text>`; } });
    if (bars) {
      const bw = Math.max(8, Math.min(36, (W - M.l - M.r) / (bars.length * 1.8)));
      bars.forEach(b => { const xx = xd(b.date) - bw / 2, yy = y(b.v); s += `<rect x="${xx}" y="${yy}" width="${bw}" height="${H - M.b - yy}" rx="3" class="bar"><title>${esc(fmtDate(b.date, lang))}: ${Math.round(b.v)} ${esc(unit)}</title></rect>`; });
    }
    refs.forEach((r, i) => {
      const yy = y(r.v);
      s += `<line x1="${M.l}" x2="${W - M.r}" y1="${yy}" y2="${yy}" class="ref ${r.cls || ''}"/>`;
      s += `<text x="${W - M.r - 4}" y="${yy - 5}" class="reflabel ${r.cls || ''}" text-anchor="end">${esc(r.label)}</text>`;
    });
    lines.forEach(l => {
      if (!l.points.length) return;
      const pts = l.points.map(p => `${xd(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
      s += `<polyline points="${pts}" class="line ${l.cls}" fill="none"/>`;
      l.points.forEach(p => { s += `<circle cx="${xd(p.date).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4" class="dot ${l.cls}"><title>${esc(l.label)} ${esc(fmtDate(p.date, lang))}: ${p.v} ${esc(unit)}</title></circle>`; });
    });
    return s + '</svg>';
  }

  /** Horizontal band gauge. edges: ascending upper bounds, statuses per segment, max: scale end, marker value. */
  function gauge({ value, edges, statuses, max, ticks = [], fmt = v => v }) {
    const pct = v => Math.min(100, Math.max(0, v / max * 100));
    let segs = '', prev = 0;
    edges.forEach((e, i) => {
      const end = Math.min(e, max);
      if (end > prev) segs += `<i class="seg ${statuses[i]}" style="left:${pct(prev)}%;width:${pct(end) - pct(prev)}%"></i>`;
      prev = end;
    });
    if (prev < max) segs += `<i class="seg ${statuses[Math.min(edges.length, statuses.length - 1)]}" style="left:${pct(prev)}%;width:${100 - pct(prev)}%"></i>`;
    const tk = ticks.map(t => `<span class="tk" style="left:${pct(t.v)}%"><b></b><em>${t.label !== undefined ? t.label : fmt(t.v)}</em></span>`).join('');
    const mk = value == null ? '' : `<span class="marker" style="left:${pct(value)}%"><i></i></span>`;
    return `<div class="gauge" aria-hidden="true"><div class="gtrack">${segs}${mk}</div><div class="gticks">${tk}</div></div>`;
  }

  const api = { chart, gauge, esc };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SaqyaCharts = api;
})(typeof self !== 'undefined' ? self : this);
