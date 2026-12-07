/* Saqya app. Vanilla JS, no build step, no network calls, no keys. State lives in localStorage on this device only. */
(function () {
  'use strict';
  const R = window.SaqyaRules, I = window.SaqyaI18n, C = window.SaqyaCharts, esc = C.esc;
  const KEY = 'saqya.v1';
  const REPO = 'https://github.com/Jaferdecodesai/saqya-liwa-environment';
  const $ = (s, el) => (el || document).querySelector(s);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const nf = new Intl.NumberFormat('en-US');

  /* ---------- state ---------- */
  function fresh() {
    const s = window.SAQYA_SAMPLE;
    return {
      lang: (navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en',
      farm: Object.assign({}, s.farm),
      readings: s.readings.map(r => Object.assign({ id: uid() }, r)),
      unitW: 'dsm', unitE: 'dsm', modeE: 'ece'
    };
  }
  function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.farm && Array.isArray(v.readings) ? v : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: keep in memory */ } }
  let state = load() || fresh();
  let pendingCsv = null;

  const t = (k, p) => I.t(state.lang, k, p);
  const hasSample = () => state.farm.sample || state.readings.some(r => r.sample);

  /* ---------- formatting ---------- */
  function fmtDate(d) {
    try { return new Date(d + 'T00:00:00Z').toLocaleDateString(state.lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
    catch (e) { return d; }
  }
  const n1 = v => (Math.round(v * 10) / 10).toString();
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const cropName = k => t('crop.' + k);

  /* ---------- finding -> text ---------- */
  function present(f) {
    const farm = state.farm, crop = cropName(farm.crop), d = f.data;
    const P = (o) => Object.assign({ crop }, o);
    const out = { id: f.id, status: f.status, sources: f.sources, title: '', body: '', todo: [] };
    const doN = (id, n) => { for (let i = 1; i <= n; i++) out.todo.push(t('f.' + id + '.do' + i)); };
    switch (f.id) {
      case 'ecw':
        out.title = t('f.ecw.title', { value: n1(d.value) });
        out.body = t('f.ecw.' + f.status, P({ yl: d.yieldLabel })) + (f.status === 'act' ? '' : ' ' + t('fao.' + d.faoBand));
        if (f.status === 'watch') doN('ecw', 2); if (f.status === 'act') doN('ecw', 3); break;
      case 'ece':
        out.title = t('f.ece.title', { value: n1(d.value) });
        out.body = t('f.ece.' + f.status, P({ yl: d.yieldLabel, thr100: d.thr100, thr90: d.thr90 }));
        if (f.status !== 'ok') doN('ece', 3); break;
      case 'accumulating':
        out.title = t('f.accumulating.title'); out.body = t('f.accumulating.body', { ece: n1(d.ece), ecw: n1(d.ecw), ratio: d.ratio, expected: n1(d.expected) }); doN('accumulating', 2); break;
      case 'leaching':
        out.title = t('f.leaching.title', { pct: d.lrPct });
        out.body = t('f.leaching.body', P({ pct: d.lrPct, ece90: d.ece90, mult: d.multiplier })) + ' ' + t('f.leaching.' + d.zoneNote); doN('leaching', 1); break;
      case 'leaching_impossible':
        out.title = t('f.leaching_impossible.title'); out.body = t('f.leaching_impossible.body', { ecw: n1(d.ecw), ece90: d.ece90 }); doN('leaching_impossible', 2); break;
      case 'pace_drip':
        out.title = t('f.pace_drip.title', { pace: nf.format(d.pace), pct: d.pctOfCap });
        out.body = t('f.pace_drip.' + (d.over ? 'act' : 'ok'), { cap: nf.format(d.cap), avg: nf.format(d.avg), over: nf.format(d.overBy) });
        if (d.over) doN('pace_drip', 2); break;
      case 'pace_flood':
        out.title = t('f.pace_flood.title', { pace: nf.format(d.pace) }); out.body = t('f.pace_flood.body', { cap: nf.format(d.cap) }); doN('pace_flood', 1); break;
      case 'per_palm':
        out.title = t('f.per_palm.title', { lpd: d.lpd });
        out.body = t('f.per_palm.' + (f.status === 'ok' ? 'ok' : 'watch'), { typical: d.typical, research: d.research });
        if (f.status !== 'ok') doN('per_palm', 2); break;
      case 'water_rising':
        out.title = t('f.water_rising.title'); out.body = t('f.water_rising.body', { from: nf.format(d.from), to: nf.format(d.to) }); doN('water_rising', 1); break;
      case 'ece_rising':
        out.title = t('f.ece_rising.title');
        out.body = t('f.ece_rising.body', { from: n1(d.from), to: n1(d.to) }) + ' ' +
          (d.daysToThreshold != null ? t('f.ece_rising.days', { thr: d.nextThreshold, y: d.nextYield, days: d.daysToThreshold }) : t('f.ece_rising.nodays', { thr: d.nextThreshold }));
        doN('ece_rising', 1); break;
      case 'ecw_rising':
        out.title = t('f.ecw_rising.title'); out.body = t('f.ecw_rising.body', { from: n1(d.from), to: n1(d.to) }); doN('ecw_rising', 1); break;
    }
    return out;
  }

  /* ---------- views ---------- */
  const ICON = {
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    watch: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5.5l3.5 2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    act: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l10 18H2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v5M12 18v.1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };
  const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6c9 12 16 20 16 30a16 16 0 0 1-32 0c0-10 7-18 16-30z" fill="var(--c-accent)"/><path d="M25 38l7-9.5 7 9.5-7 9.5z" fill="var(--c-base)"/></svg>';

  function header() {
    const tab = currentTab();
    const nav = [['overview', 'nav.overview'], ['log', 'nav.log'], ['farm', 'nav.farm'], ['sources', 'nav.sources']]
      .map(([id, k]) => `<a href="#/${id}" ${tab === id ? 'aria-current="page"' : ''}>${esc(t(k))}</a>`).join('');
    return `<div class="top__in">
      <a class="brand" href="#/overview" aria-label="Saqya">${MARK}<span class="brand__name">${esc(t('app.name'))}</span><span class="brand__tag">${esc(t('app.tag'))}</span></a>
      <nav class="nav" aria-label="Main">${nav}</nav>
      <div class="top__end">${hasSample() ? `<span class="pill pill--sample">${esc(t('sample.pill'))}</span>` : ''}
      <button class="btn btn--ghost" id="langBtn" aria-label="${esc(t('a11y.lang'))}" lang="${state.lang === 'ar' ? 'en' : 'ar'}">${esc(t('lang.switch'))}</button></div></div>`;
  }

  function banner() {
    if (!hasSample()) return '';
    return `<div class="banner" role="note"><div class="wrap banner__in"><strong>${esc(t('sample.pill'))}</strong><span>${esc(t('sample.banner').replace(/^[^.]*\.\s*/, ''))}</span><button class="btn btn--sm" id="clearSample">${esc(t('sample.clear'))}</button></div></div>`;
  }

  function statusLabel(s) { return t('status.' + s); }
  function badge(s) { return `<span class="badge badge--${s}">${ICON[s] || ''}<span>${esc(statusLabel(s))}</span></span>`; }

  function metricTiles(res) {
    const farm = state.farm, crop = R.CROPS[farm.crop], F = id => res.findings.find(f => f.id === id);
    const unitDs = esc(t('unit.dsm'));
    const tile = (cls, label, valueHtml, sub, gaugeHtml, status) => `<article class="tile tile--${status || 'na'} ${cls}"><header><h3>${esc(label)}</h3>${status ? badge(status) : ''}</header><div class="tile__v">${valueHtml}</div><p class="tile__sub">${sub}</p>${gaugeHtml || ''}</article>`;
    const na = (label, cls) => tile(cls, label, `<span class="na">${esc(t('tile.na'))}</span>`, '', '', null);

    // ECw
    const fw = F('ecw'); let tw;
    if (fw) {
      const d = fw.data, th = crop.ecw;
      const g = C.gauge({ value: d.value, edges: [th[0], th[1], th[3]], statuses: ['ok', 'watch', 'act', 'act'], max: Math.round(th[3] * 1.15),
        ticks: [{ v: th[0] }, { v: th[1] }, { v: th[2] }, { v: th[3] }] });
      tw = tile('', t('tile.ecw'), `<b class="num">${n1(d.value)}</b><small>${unitDs}</small>`,
        esc(d.yieldIndex > 4 ? t('tile.yield.0', { crop: cropName(farm.crop) }) : t('tile.yield', { crop: cropName(farm.crop), label: d.yieldLabel })) + `<br><span class="muted">${esc(t('fao.' + d.faoBand))} · ${esc(t('tile.asof', { date: fmtDate(d.date) }))}</span>`, g, fw.status);
    } else tw = na(t('tile.ecw'));
    // ECe
    const fe = F('ece'); let te;
    if (fe) {
      const d = fe.data, th = crop.ece;
      const g = C.gauge({ value: d.value, edges: [th[0], th[1], th[3]], statuses: ['ok', 'watch', 'act', 'act'], max: Math.round(th[3] * 1.1),
        ticks: [{ v: th[0] }, { v: th[1] }, { v: th[2] }, { v: th[3] }] });
      te = tile('', t('tile.ece'), `<b class="num">${n1(d.value)}</b><small>${unitDs}</small>`,
        esc(d.yieldIndex > 4 ? t('tile.yield.0', { crop: cropName(farm.crop) }) : t('tile.yield', { crop: cropName(farm.crop), label: d.yieldLabel })) + `<br><span class="muted">${esc(t('tile.asof', { date: fmtDate(d.date) }))}</span>`, g, fe.status);
    } else te = na(t('tile.ece'));
    // Pace
    const fp = F('pace_drip') || F('pace_flood'); let tp;
    if (fp) {
      const d = fp.data;
      const g = C.gauge({ value: d.pace, edges: [d.cap], statuses: ['ok', 'act'], max: 60000, ticks: [{ v: d.cap, label: nf.format(d.cap) }, { v: d.avg, label: nf.format(d.avg) }] });
      const pp = F('per_palm');
      tp = tile('', t('tile.pace'), `<b class="num">${nf.format(d.pace)}</b><small>${esc(t('unit.m3ha'))}</small>`,
        esc(t('tile.pctcap', { pct: d.pctOfCap })) + (pp ? `<br><span class="muted">${esc(t('tile.perpalm', { lpd: pp.data.lpd }))}</span>` : '') + `<br><span class="muted">${esc(t('tile.limit'))} ${nf.format(d.cap)} · ${esc(t('tile.avg'))} ${nf.format(d.avg)}</span>`, g, fp.status === 'ok' && pp && pp.status === 'watch' ? 'watch' : fp.status);
    } else tp = na(t('tile.pace'));
    // Leaching
    const fl = F('leaching'), fi = F('leaching_impossible'); let tl;
    if (fl) tl = tile('tile--leach', t('tile.leach'), `<b class="num">${esc(t('leach.value', { pct: fl.data.lrPct }))}</b>`, esc(t('leach.sub')) + `<br><span class="muted">× ${fl.data.multiplier}</span>`, '', 'info');
    else if (fi) tl = tile('tile--leach', t('tile.leach'), `<b class="num">—</b>`, esc(t('leach.impossible')), '', 'act');
    else tl = tile('tile--leach', t('tile.leach'), `<span class="na">${esc(t('tile.na'))}</span>`, esc(t('leach.none')), '', null);
    return `<section class="tiles" aria-label="${esc(t('nav.overview'))}">${tw}${te}${tp}${tl}</section>`;
  }

  function alertsView(items) {
    if (!items.length) return `<p class="muted">${esc(t('alerts.none'))}</p>`;
    return `<ol class="alerts">${items.map((a, i) => `<li><details class="alert alert--${a.status}" ${a.status === 'act' ? 'open' : ''}>
      <summary class="alert__h">${badge(a.status)}<h3>${esc(a.title)}</h3><span class="chev" aria-hidden="true"></span></summary>
      <div class="alert__b"><p>${esc(a.body)}</p>
      ${a.todo.length ? `<div class="alert__todo"><h4>${esc(t('alerts.todo'))}</h4><ul>${a.todo.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${a.sources.length ? `<div class="chips"><span class="muted">${esc(t('alerts.src'))}</span>${a.sources.map(s => `<a class="chip" href="#src-${s}">${esc(srcShort(s))}</a>`).join('')}</div>` : `<div class="chips"><span class="muted">${esc(t('src.r.trend'))}</span></div>`}</div>
    </details></li>`).join('')}</ol>`;
  }
  function srcShort(id) { return { fao29_t1: 'FAO 29 · Table 1', fao29_t4: 'FAO 29 · Table 4', fao29_lr: 'FAO 29 · Leaching', ead_ssmp: 'EAD · Soil Salinity Plan', almuaini_2019: 'Al-Muaini et al. 2019' }[id] || id; }

  function chartsView() {
    const farm = state.farm, crop = R.CROPS[farm.crop], rs = R.sortReadings(state.readings);
    const pts = k => rs.filter(r => r[k] != null).map(r => ({ date: r.date, v: r[k] }));
    const salt = C.chart({
      zero: false, lang: state.lang, unit: t('unit.dsm'), ariaLabel: t('chart.aria.salt', { crop: cropName(farm.crop) }),
      lines: [{ key: 'ece', label: t('charts.line.ece'), points: pts('ece'), cls: 'l1' }, { key: 'ecw', label: t('charts.line.ecw'), points: pts('ecw'), cls: 'l2' }],
      refs: [{ v: crop.ece[0], label: t('charts.ref.100', { v: crop.ece[0] }), cls: 'r1' }, { v: crop.ece[1], label: t('charts.ref.90', { v: crop.ece[1] }), cls: 'r2' }]
    });
    let water;
    if (farm.crop === 'date_palm' && farm.palms > 0) {
      const bars = rs.filter(r => r.water_m3 != null).map(r => ({ date: r.date, v: R.litresPerPalmDay(r, farm) }));
      water = C.chart({ lang: state.lang, unit: t('unit.lpd'), bars, ariaLabel: t('chart.aria.lpd'),
        refs: [{ v: R.PALM_TYPICAL_L_DAY, label: t('charts.ref.typical'), cls: 'r2' }, { v: R.PALM_RESEARCH_L_DAY, label: t('charts.ref.research'), cls: 'r1' }] });
    } else {
      const bars = rs.filter(r => r.water_m3 != null).map(r => ({ date: r.date, v: R.paceM3HaYear(r, farm) }));
      water = C.chart({ lang: state.lang, unit: t('unit.m3ha'), bars, ariaLabel: t('chart.aria.ha'), refs: [{ v: R.ZONES[farm.zone].capDripM3Ha, label: t('charts.ref.cap'), cls: 'r2' }] });
    }
    const wTitle = farm.crop === 'date_palm' && farm.palms > 0 ? t('charts.water') : t('charts.waterha');
    const tbl = rows => `<details class="numbers"><summary>${esc(t('charts.table'))}</summary><div class="tablewrap"><table>${rows}</table></div></details>`;
    const saltRows = `<thead><tr><th>${esc(t('log.col.date'))}</th><th>ECw</th><th>ECe</th></tr></thead><tbody>${rs.filter(r => r.ecw != null || r.ece != null).map(r => `<tr><td>${esc(fmtDate(r.date))}</td><td>${r.ecw ?? '–'}</td><td>${r.ece ?? '–'}</td></tr>`).join('')}</tbody>`;
    const waterRows = `<thead><tr><th>${esc(t('log.col.date'))}</th><th>${esc(t('log.col.water'))}</th></tr></thead><tbody>${rs.filter(r => r.water_m3 != null).map(r => `<tr><td>${esc(fmtDate(r.date))}</td><td>${r.water_m3}</td></tr>`).join('')}</tbody>`;
    return `<section class="charts" aria-labelledby="chTitle"><h2 id="chTitle">${esc(t('charts.title'))}</h2><div class="charts__grid">
      <figure class="card"><figcaption>${esc(t('charts.salt'))}</figcaption>${salt || `<p class="muted">${esc(t('charts.empty'))}</p>`}
        <div class="legend"><span><i class="sw l1"></i>${esc(t('charts.line.ece'))}</span><span><i class="sw l2"></i>${esc(t('charts.line.ecw'))}</span></div>${tbl(saltRows)}</figure>
      <figure class="card"><figcaption>${esc(wTitle)}</figcaption>${water || `<p class="muted">${esc(t('charts.empty'))}</p>`}${tbl(waterRows)}</figure></div></section>`;
  }

  function overview() {
    const farm = state.farm;
    if (!state.readings.length) {
      return `<section class="wrap hero hero--empty"><h1>${esc(t('status.none'))}</h1><p>${esc(t('hero.empty'))}</p><a class="btn btn--primary" href="#/log">${esc(t('empty.cta'))}</a></section>`;
    }
    const res = R.evaluate(farm, state.readings);
    const items = res.findings.map(present);
    const nAct = items.filter(i => i.status === 'act').length, nWatch = items.filter(i => i.status === 'watch').length;
    const overall = res.overall;
    const sum = overall === 'act' ? t('hero.sum.act', { n: nAct, w: nWatch }) : overall === 'watch' ? t('hero.sum.watch', { n: nWatch }) : t('hero.sum.ok');
    const top = items.find(i => i.status === 'act' && i.todo.length) || items.find(i => i.status === 'watch' && i.todo.length);
    const last = R.sortReadings(state.readings).slice(-1)[0];
    return `<section class="wrap hero hero--${overall}" aria-labelledby="h1">
      <p class="eyebrow">${esc(t('hero.eyebrow', { farm: farm.name, zone: t('zone.' + farm.zone), crop: cropName(farm.crop), area: farm.area_ha }))}</p>
      <div class="hero__grid"><div>
        <h1 id="h1"><span class="hero__ico hero__ico--${overall}">${ICON[overall]}</span>${esc(statusLabel(overall))}</h1>
        <p class="hero__sum">${esc(sum)}</p>
        <p class="muted">${esc(t('hero.last', { date: fmtDate(last.date) }))}</p></div>
        ${top ? `<aside class="hero__do"><span class="eyebrow">${esc(t('hero.top'))}</span><p>${esc(top.todo[0])}</p><small>${esc(top.title)}</small></aside>` : ''}
      </div></section>
      <div class="wrap">${metricTiles(res)}
      <section class="alertsec" aria-labelledby="alT"><h2 id="alT">${esc(t('alerts.title'))}</h2>${alertsView(items)}</section>
      ${chartsView()}</div>`;
  }

  /* ---- log view ---- */
  function field(id, label, input, help, err) {
    return `<div class="field ${err ? 'field--err' : ''}"><label for="${id}">${esc(label)}</label>${input}${help ? `<small id="${id}-h">${esc(help)}</small>` : ''}${err ? `<small class="err" id="${id}-e" role="alert">${esc(err)}</small>` : ''}</div>`;
  }
  function logView(errs, vals) {
    errs = errs || {}; vals = vals || {};
    const unitSel = (id, cur) => `<select id="${id}" aria-label="${esc(t('log.unit'))}"><option value="dsm" ${cur === 'dsm' ? 'selected' : ''}>${esc(t('unit.dsm'))}</option><option value="us" ${cur === 'us' ? 'selected' : ''}>${esc(t('unit.us'))}</option></select>`;
    const rs = R.sortReadings(state.readings).slice().reverse();
    const rows = rs.map(r => `<tr><td>${esc(fmtDate(r.date))}</td><td class="num">${r.water_m3 ?? '–'}</td><td class="num">${r.water_m3 != null ? r.period_days : '–'}</td><td class="num">${r.ecw ?? '–'}</td><td class="num">${r.ece ?? '–'}</td><td>${r.sample ? `<span class="pill pill--sample">${esc(t('log.src.sample'))}</span>` : esc(t('log.src.you'))}</td><td><button class="link" data-del="${r.id}">${esc(t('log.delete'))}</button></td></tr>`).join('');
    return `<div class="wrap two">
      <section class="card" aria-labelledby="lt"><h1 id="lt" class="h1s">${esc(t('log.title'))}</h1><p class="muted">${esc(t('log.sub'))}</p>
        <form id="readingForm" novalidate>
          ${errs.__ ? `<p class="err" role="alert">${esc(t('err.fix'))}</p>` : ''}
          <div class="grid2">
          ${field('f_date', t('log.date'), `<input id="f_date" type="date" required value="${esc(vals.date || today())}">`, '', errs.date && t('err.date'))}
          <div></div>
          ${field('f_water', t('log.water'), `<input id="f_water" type="number" inputmode="decimal" min="0" step="any" value="${esc(vals.water ?? '')}" aria-describedby="f_water-h">`, t('log.water.help'), errs.water && t('err.water'))}
          ${field('f_period', t('log.period'), `<input id="f_period" type="number" inputmode="numeric" min="1" max="366" step="1" value="${esc(vals.period ?? 7)}">`, t('log.period.help'), errs.period && t('err.period'))}
          ${field('f_ecw', t('log.ecw'), `<div class="inl"><input id="f_ecw" type="number" inputmode="decimal" min="0" step="any" value="${esc(vals.ecw ?? '')}">${unitSel('u_ecw', state.unitW)}</div>`, t('log.ecw.help'), errs.ecw && t('err.ecw'))}
          ${field('f_ece', t('log.ece'), `<div class="inl"><input id="f_ece" type="number" inputmode="decimal" min="0" step="any" value="${esc(vals.ece ?? '')}">${unitSel('u_ece', state.unitE)}</div>
            <div class="seg2" role="radiogroup" aria-label="${esc(t('log.ece'))}"><label><input type="radio" name="modeE" value="ece" ${state.modeE === 'ece' ? 'checked' : ''}><span>${esc(t('log.ece.mode.ece'))}</span></label><label><input type="radio" name="modeE" value="11" ${state.modeE === '11' ? 'checked' : ''}><span>${esc(t('log.ece.mode.11'))}</span></label></div>`, t('log.ece.help'), errs.ece && t('err.ece'))}
          </div>
          ${errs.empty ? `<p class="err" role="alert">${esc(t('err.empty'))}</p>` : ''}
          <button class="btn btn--primary" type="submit">${esc(t('log.save'))}</button>
        </form></section>
      <section class="card" aria-labelledby="ct"><h2 id="ct" class="h2s">${esc(t('log.csv.title'))}</h2><p class="muted">${esc(t('log.csv.help'))}</p>
        <div class="row"><button class="btn" id="tplBtn" type="button">${esc(t('log.csv.template'))}</button>
        <label class="btn btn--ghost filebtn"><input type="file" id="csvFile" accept=".csv,text/csv"><span>${esc(t('log.csv.choose'))}</span></label></div>
        <div id="csvOut" aria-live="polite"></div></section></div>
      <div class="wrap"><section class="card" aria-labelledby="ht"><h2 id="ht" class="h2s">${esc(t('log.history'))}</h2>
        ${rs.length ? `<div class="tablewrap"><table class="hist"><thead><tr><th>${esc(t('log.col.date'))}</th><th>${esc(t('log.col.water'))}</th><th>${esc(t('log.col.days'))}</th><th>ECw</th><th>ECe</th><th>${esc(t('log.col.src'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">${esc(t('log.history.empty'))}</p>`}</section></div>`;
  }

  /* ---- farm view ---- */
  function farmView() {
    const f = state.farm;
    const opt = (list, cur, prefix) => list.map(k => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(t(prefix + k))}</option>`).join('');
    return `<div class="wrap narrow"><section class="card" aria-labelledby="ft"><h1 id="ft" class="h1s">${esc(t('farm.title'))}</h1><p class="muted">${esc(t('farm.sub'))}</p>
      <form id="farmForm" novalidate><div class="grid2">
      ${field('p_name', t('farm.name'), `<input id="p_name" maxlength="60" value="${esc(f.name)}">`)}
      ${field('p_zone', t('farm.zone'), `<select id="p_zone">${opt(Object.keys(R.ZONES), f.zone, 'zone.')}</select>`)}
      ${field('p_crop', t('farm.crop'), `<select id="p_crop">${opt(Object.keys(R.CROPS), f.crop, 'crop.')}</select>`, t('farm.crop.note'))}
      ${field('p_irr', t('farm.irr'), `<select id="p_irr">${opt(['drip', 'sprinkler', 'flood'], f.irrigation, 'irr.')}</select>`)}
      ${field('p_area', t('farm.area'), `<input id="p_area" type="number" min="0.1" max="10000" step="any" value="${esc(f.area_ha)}">`)}
      ${field('p_palms', t('farm.palms'), `<input id="p_palms" type="number" min="0" max="1000000" step="1" value="${esc(f.palms || 0)}">`)}
      </div><button class="btn btn--primary" type="submit">${esc(t('farm.save'))}</button></form></section></div>`;
  }

  /* ---- sources view ---- */
  function sourcesView() {
    const rule = (a, b, src) => `<tr><th scope="row">${esc(t(a))}</th><td>${esc(t(b))}</td><td>${src.map(s => `<a class="chip" href="#src-${s}">${esc(srcShort(s))}</a>`).join(' ') || `<span class="muted">${esc(t('src.r.trend'))}</span>`}</td></tr>`;
    const list = Object.values(R.SOURCES).map(s => `<li id="src-${s.id}"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a><div class="muted">${esc(s.publisher)} · ${esc(t('src.opened'))}</div><p>${esc(s.used)}</p></li>`).join('');
    return `<div class="wrap narrow"><section class="card"><h1 class="h1s">${esc(t('src.title'))}</h1><p class="lead">${esc(t('src.lead'))}</p>
      <h2 class="h2s">${esc(t('src.rules'))}</h2><div class="tablewrap"><table class="rules"><thead><tr><th>${esc(t('src.th.rule'))}</th><th>${esc(t('src.th.value'))}</th><th>${esc(t('src.th.src'))}</th></tr></thead><tbody>
      ${rule('src.r.ecw1', 'src.r.ecw1.v', ['fao29_t1'])}${rule('src.r.crop', 'src.r.crop.v', ['fao29_t4'])}${rule('src.r.ratio', 'src.r.ratio.v', ['fao29_t4'])}${rule('src.r.lr', 'src.r.lr.v', ['fao29_lr'])}${rule('src.r.cap', 'src.r.cap.v', ['ead_ssmp'])}${rule('src.r.palm', 'src.r.palm.v', ['almuaini_2019'])}${rule('src.r.conv', 'src.r.conv.v', ['ead_ssmp'])}${rule('src.r.trend', 'src.r.trend.v', [])}
      </tbody></table></div>
      <h2 class="h2s">${esc(t('src.list'))}</h2><ul class="srclist">${list}</ul>
      <h2 class="h2s">${esc(t('src.limits.title'))}</h2><ul><li>${esc(t('src.limits.1'))}</li><li>${esc(t('src.limits.2'))}</li><li>${esc(t('src.limits.3'))}</li></ul>
      <p><a class="sweep" href="${REPO}" target="_blank" rel="noopener noreferrer">${esc(t('src.repo'))}</a></p></section></div>`;
  }

  /* ---------- router + render ---------- */
  function currentTab() { const h = (location.hash || '').replace(/^#\/?/, ''); return ['overview', 'log', 'farm', 'sources'].includes(h) ? h : (h.startsWith('src-') ? 'sources' : 'overview'); }
  function render(extra) {
    document.documentElement.lang = state.lang; document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = state.lang === 'ar' ? 'سقيا · إنذار مبكر لهدر المياه وارتفاع الملوحة في مزارع ليوا' : 'Saqya · Early warning for water waste and rising salt on Liwa farms';
    $('#skip').textContent = t('a11y.skip');
    $('#top').innerHTML = header(); $('#banner').innerHTML = banner();
    const tab = currentTab(); const main = $('#main');
    main.innerHTML = tab === 'log' ? logView(extra && extra.errs, extra && extra.vals) : tab === 'farm' ? farmView() : tab === 'sources' ? sourcesView() : overview();
    $('#foot').innerHTML = `<div class="wrap foot__in"><p>${esc(t('footer.line'))}</p><p class="muted">${esc(t('footer.privacy'))}</p></div>`;
    wire(tab);
  }

  function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 4200); }

  function wire(tab) {
    $('#langBtn').onclick = () => { state.lang = state.lang === 'ar' ? 'en' : 'ar'; save(); render(); };
    const cs = $('#clearSample'); if (cs) cs.onclick = () => {
      state.readings = state.readings.filter(r => !r.sample);
      state.farm = Object.assign({}, state.farm, { sample: false, name: /sample/i.test(state.farm.name) ? 'My farm' : state.farm.name });
      save(); location.hash = '#/log'; render();
    };
    if (tab === 'log') wireLog(); if (tab === 'farm') wireFarm();
  }

  function numOrNull(v) { v = String(v).trim(); return v === '' ? null : Number(v); }

  function wireLog() {
    const form = $('#readingForm');
    form.onsubmit = e => {
      e.preventDefault();
      state.unitW = $('#u_ecw').value; state.unitE = $('#u_ece').value; state.modeE = (form.querySelector('input[name=modeE]:checked') || {}).value || 'ece';
      let ecw = numOrNull($('#f_ecw').value), ece = numOrNull($('#f_ece').value);
      if (ecw != null && state.unitW === 'us') ecw = ecw / 1000;
      if (ece != null && state.unitE === 'us') ece = ece / 1000;
      if (ece != null && state.modeE === '11') ece = ece * R.ECE_FROM_EC_1TO1;
      const water = numOrNull($('#f_water').value);
      const r = { id: uid(), date: $('#f_date').value, water_m3: water, period_days: numOrNull($('#f_period').value) || 7,
        ecw: ecw == null ? null : Math.round(ecw * 100) / 100, ece: ece == null ? null : Math.round(ece * 100) / 100, sample: false };
      const keys = R.validateReading(r);
      if (keys.length) { const errs = { __: true }; keys.forEach(k => errs[k] = true); render({ errs, vals: { date: r.date, water: $('#f_water').value, period: $('#f_period').value, ecw: $('#f_ecw').value, ece: $('#f_ece').value } }); const first = $('.field--err input, .err'); if (first) first.focus && first.focus(); return; }
      const before = R.evaluate(state.farm, state.readings).findings.filter(f => f.status === 'act' || f.status === 'watch').length;
      state.readings.push(r); save();
      const after = R.evaluate(state.farm, state.readings).findings.filter(f => f.status === 'act' || f.status === 'watch').length;
      location.hash = '#/overview'; render();
      toast(after > 0 ? t('log.saved.n', { n: after }) : t('log.saved.0'));
      $('#main').focus();
    };
    $('#tplBtn').onclick = () => {
      const csv = 'date,water_m3,period_days,ecw_dSm,ece_dSm\n2026-12-01,900,7,6.5,6.0\n';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'saqya-readings-template.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    $('#csvFile').onchange = ev => {
      const file = ev.target.files[0]; if (!file) return;
      if (file.size > 1024 * 1024) { $('#csvOut').innerHTML = `<p class="err">File too large (max 1 MB).</p>`; return; }
      const rd = new FileReader();
      rd.onload = () => {
        const out = R.parseCsv(String(rd.result)); pendingCsv = out.rows;
        const why = k => k.map(x => t('err.' + x) || x).join(' ');
        $('#csvOut').innerHTML = `<p class="${out.rows.length ? '' : 'err'}">${esc(t('log.csv.ok', { n: out.rows.length }))}</p>` +
          (out.errors.length ? `<ul class="err">${out.errors.slice(0, 8).map(e => `<li>${esc(t('log.csv.err', { line: e.line, why: why(e.keys) }))}</li>`).join('')}</ul>` : '') +
          (out.rows.length ? `<button class="btn btn--primary" id="csvGo" type="button">${esc(t('log.csv.import', { n: out.rows.length }))}</button>` : '');
        const go = $('#csvGo'); if (go) go.onclick = () => {
          pendingCsv.forEach(r => state.readings.push(Object.assign({ id: uid(), sample: false }, r))); const n = pendingCsv.length; pendingCsv = null; save();
          location.hash = '#/overview'; render(); toast(t('log.csv.done', { n }));
        };
      };
      rd.readAsText(file);
    };
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { state.readings = state.readings.filter(r => r.id !== b.dataset.del); save(); render(); toast(t('log.deleted')); });
  }

  function wireFarm() {
    $('#farmForm').onsubmit = e => {
      e.preventDefault();
      const area = Number($('#p_area').value), palms = Number($('#p_palms').value) || 0;
      state.farm = Object.assign({}, state.farm, {
        name: ($('#p_name').value || 'My farm').slice(0, 60), zone: $('#p_zone').value, crop: $('#p_crop').value, irrigation: $('#p_irr').value,
        area_ha: area > 0 ? area : state.farm.area_ha, palms: palms > 0 ? Math.floor(palms) : 0
      });
      save(); toast(t('farm.saved')); location.hash = '#/overview'; render();
    };
  }

  window.addEventListener('hashchange', () => { if (!(location.hash || '').startsWith('#src-')) { render(); window.scrollTo(0, 0); } else { const el = document.getElementById(location.hash.slice(1)); if (currentTab() !== 'sources') { location.hash = '#/sources'; } else if (el) el.scrollIntoView(); } });
  render();
})();
