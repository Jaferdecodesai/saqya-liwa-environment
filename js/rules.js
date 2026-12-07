/* Saqya rules engine. Pure functions, no DOM, no network. UMD so it runs in the browser and in `node --test`.
 *
 * Every number below is taken from a cited public source (see SOURCES). Nothing here is an invented agronomic threshold.
 * The only non-published rule is the "3 consecutive rises" trend flag, which uses no magnitude threshold and is labelled as such.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SaqyaRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Source registry. ids are referenced by findings and rendered in the app's Sources view. */
  const SOURCES = {
    fao29_t1: {
      id: 'fao29_t1',
      title: 'FAO Irrigation and Drainage Paper 29 Rev. 1, Water quality for agriculture (Ayers & Westcot, 1985), Table 1',
      publisher: 'FAO',
      url: 'https://www.fao.org/4/T0234e/T0234E01.htm',
      used: 'Irrigation water salinity bands: ECw < 0.7 dS/m none, 0.7-3.0 slight to moderate, > 3.0 severe restriction on use.'
    },
    fao29_t4: {
      id: 'fao29_t4',
      title: 'FAO Irrigation and Drainage Paper 29 Rev. 1, Table 4: crop tolerance and yield potential vs ECw / ECe',
      publisher: 'FAO',
      url: 'https://www.fao.org/4/T0234e/T0234E03.htm',
      used: 'Crop-specific ECw and ECe values for 100 / 90 / 75 / 50 / 0 % yield potential; footnote 2: ECe = 1.5 x ECw at a 15-20 % leaching fraction.'
    },
    fao29_lr: {
      id: 'fao29_lr',
      title: 'FAO Irrigation and Drainage Paper 29 Rev. 1, section 2.4.2: salinity control by leaching, leaching requirement, equations (7) and (9)',
      publisher: 'FAO',
      url: 'https://www.fao.org/4/T0234e/T0234E03.htm',
      used: 'LR = ECw / (5 x ECe - ECw), using the ECe for 90 % yield potential; applied water AW = ET / (1 - LR).'
    },
    ead_ssmp: {
      id: 'ead_ssmp',
      title: 'Soil Salinity Management Plan, Liwa North and Liwa South pages (tables 15 and 16)',
      publisher: 'Environment Agency - Abu Dhabi (EAD), with ADAFSA and partners, 2019',
      url: 'https://www.ead.gov.ae/-/media/Project/EAD/EAD/Documents/Resources/Soil-Salinity-Management-Plan.pdf',
      used: 'Liwa recommendations: all-year crops with drip irrigation no more than 32,000 m3/ha; switch from flood to sprinkler or drip; current average use 52,000 m3/ha (Liwa North) and 57,000 m3/ha (Liwa South); leaching in winter months where applicable; local factor 3.54 to convert EC (1:1 soil:water) to ECe.'
    },
    almuaini_2019: {
      id: 'almuaini_2019',
      title: 'Al-Muaini et al. (2019), Irrigation management with saline groundwater of a date palm cultivar in the hyper-arid United Arab Emirates, Agricultural Water Management',
      publisher: 'Elsevier (peer reviewed)',
      url: 'https://www.sciencedirect.com/science/article/abs/pii/S0378377418307017',
      used: 'Typical current practice about 275 L per palm per day; research-based seasonal irrigation of about 210 L per palm per day (annual average, 5 dS/m water) with a 25 % safety factor and a 25 % leaching fraction.'
    }
  };

  /** FAO 29 Table 4 values (dS/m). Order: yield potential 100, 90, 75, 50, 0 percent. */
  const CROPS = {
    date_palm:  { latin: 'Phoenix dactylifera',        ece: [4.0, 6.8, 11, 18, 32],  ecw: [2.7, 4.5, 7.3, 12, 21] },
    alfalfa:    { latin: 'Medicago sativa',            ece: [2.0, 3.4, 5.4, 8.8, 16], ecw: [1.3, 2.2, 3.6, 5.9, 10] },
    bermuda:    { latin: 'Cynodon dactylon',           ece: [6.9, 8.5, 11, 15, 23],  ecw: [4.6, 5.6, 7.2, 9.8, 15] },
    sudan:      { latin: 'Sorghum sudanense',          ece: [2.8, 5.1, 8.6, 14, 26], ecw: [1.9, 3.4, 5.7, 9.6, 17] },
    barley_f:   { latin: 'Hordeum vulgare (forage)',   ece: [6.0, 7.4, 9.5, 13, 20], ecw: [4.0, 4.9, 6.4, 8.7, 13] },
    tomato:     { latin: 'Lycopersicon esculentum',    ece: [2.5, 3.5, 5.0, 7.6, 13], ecw: [1.7, 2.3, 3.4, 5.0, 8.4] }
  };
  const YIELD_LEVELS = [100, 90, 75, 50, 0];

  /** EAD Soil Salinity Management Plan, Liwa pages. */
  const ZONES = {
    liwa_north: { capDripM3Ha: 32000, currentAvgM3Ha: 52000, leachingNote: 'not_needed' },
    liwa_south: { capDripM3Ha: 32000, currentAvgM3Ha: 57000, leachingNote: 'winter' }
  };

  const PALM_TYPICAL_L_DAY = 275;   // Al-Muaini et al. 2019
  const PALM_RESEARCH_L_DAY = 210;  // Al-Muaini et al. 2019 (5 dS/m, 25 % safety + 25 % leaching)
  const ECE_FROM_EC_1TO1 = 3.54;    // EAD Soil Salinity Management Plan, "local factor: 3.54" (EC 1:1 soil:water to ECe)
  const FAO_ECE_ECW_FACTOR = 1.5;   // FAO 29 Table 4 footnote 2

  const RANK = { ok: 0, info: 0, watch: 1, act: 2 };

  /** FAO Table 1 irrigation-water band for ECw (dS/m). */
  function faoWaterBand(ecw) {
    if (ecw < 0.7) return 'none';
    if (ecw <= 3.0) return 'slight_moderate';
    return 'severe';
  }

  /** Where a value sits in a crop's 5-point tolerance list. Returns { index, label, status }.
   *  index 0 = at or below the 100 % threshold, 1 = 100-90 %, 2 = 90-75 %, 3 = 75-50 %, 4 = 50-0 %, 5 = beyond the zero-yield value. */
  function yieldBand(value, thresholds) {
    let index = thresholds.findIndex(t => value <= t);
    if (index === -1) index = thresholds.length;
    const labels = ['100', '90-100', '75-90', '50-75', '0-50', '0'];
    const status = index === 0 ? 'ok' : index === 1 ? 'watch' : 'act';
    return { index, label: labels[index], status };
  }

  /** Leaching requirement, FAO 29 equation (9): LR = ECw / (5 ECe - ECw). Returns null when not achievable. */
  function leachingRequirement(ecw, eceTolerated) {
    const denom = 5 * eceTolerated - ecw;
    if (denom <= 0) return null;
    return ecw / denom;
  }

  function paceM3HaYear(reading, farm) {
    if (reading.water_m3 == null || !(reading.period_days > 0) || !(farm.area_ha > 0)) return null;
    return reading.water_m3 / reading.period_days * 365 / farm.area_ha;
  }

  function litresPerPalmDay(reading, farm) {
    if (reading.water_m3 == null || !(reading.period_days > 0) || !(farm.palms > 0)) return null;
    return reading.water_m3 * 1000 / reading.period_days / farm.palms;
  }

  function sortReadings(readings) {
    return readings.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }

  function lastWith(readings, key) {
    for (let i = readings.length - 1; i >= 0; i--) if (readings[i][key] != null) return readings[i];
    return null;
  }

  function daysBetween(a, b) {
    return (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000;
  }

  /** Least-squares slope (units per day) over the last n points that have `key`. */
  function slopePerDay(readings, key, n) {
    const pts = readings.filter(r => r[key] != null).slice(-n);
    if (pts.length < 3) return null;
    const t0 = pts[0].date;
    const xs = pts.map(p => daysBetween(t0, p.date));
    const ys = pts.map(p => p[key]);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, den = 0;
    for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
    return den === 0 ? null : num / den;
  }

  function risingThree(values) {
    if (values.length < 3) return false;
    const [a, b, c] = values.slice(-3);
    return a < b && b < c;
  }

  /**
   * Evaluate a farm and its readings. Returns { overall, findings[] }.
   * Finding: { id, status: ok|info|watch|act, sources: [ids], data: {...} } - the UI turns `id` + `data` into translated text.
   */
  function evaluate(farm, readingsIn) {
    const readings = sortReadings(readingsIn);
    const crop = CROPS[farm.crop];
    const zone = ZONES[farm.zone];
    const findings = [];
    if (!crop || !zone || readings.length === 0) return { overall: 'ok', findings, empty: true };

    // 1. Irrigation water salinity (ECw)
    const rW = lastWith(readings, 'ecw');
    let ecwLast = null;
    if (rW) {
      ecwLast = rW.ecw;
      const fao = faoWaterBand(rW.ecw);
      const yb = yieldBand(rW.ecw, crop.ecw);
      findings.push({
        id: 'ecw', status: yb.status, sources: ['fao29_t1', 'fao29_t4'],
        data: { value: rW.ecw, date: rW.date, faoBand: fao, yieldLabel: yb.label, yieldIndex: yb.index,
          next100: crop.ecw[0], next90: crop.ecw[1], zeroAt: crop.ecw[4] }
      });
    }

    // 2. Soil salinity (ECe)
    const rE = lastWith(readings, 'ece');
    if (rE) {
      const yb = yieldBand(rE.ece, crop.ece);
      findings.push({
        id: 'ece', status: yb.status, sources: ['fao29_t4'],
        data: { value: rE.ece, date: rE.date, yieldLabel: yb.label, yieldIndex: yb.index, thr100: crop.ece[0], thr90: crop.ece[1] }
      });
      // 3. ECe vs 1.5 x ECw (accumulation beyond the FAO leaching-fraction assumption)
      if (rW && rW.date && daysBetween(rW.date, rE.date) < 60 && daysBetween(rE.date, rW.date) < 60) {
        const expected = FAO_ECE_ECW_FACTOR * rW.ecw;
        if (rE.ece > expected) {
          findings.push({
            id: 'accumulating', status: 'watch', sources: ['fao29_t4'],
            data: { ece: rE.ece, ecw: rW.ecw, expected: round(expected, 1), ratio: round(rE.ece / rW.ecw, 2) }
          });
        }
      }
    }

    // 4. Leaching requirement (informational unless unachievable)
    if (ecwLast != null) {
      const lr = leachingRequirement(ecwLast, crop.ece[1]);
      if (lr == null) {
        findings.push({ id: 'leaching_impossible', status: 'act', sources: ['fao29_lr'], data: { ecw: ecwLast, ece90: crop.ece[1] } });
      } else {
        findings.push({
          id: 'leaching', status: 'info', sources: ['fao29_lr', 'ead_ssmp'],
          data: { lr: lr, lrPct: Math.round(lr * 100), multiplier: round(1 / (1 - lr), 2), ece90: crop.ece[1], zoneNote: zone.leachingNote }
        });
      }
    }

    // 5. Water pace per hectare vs EAD cap
    const rP = lastWith(readings, 'water_m3');
    if (rP && farm.area_ha > 0) {
      const pace = paceM3HaYear(rP, farm);
      const drip = farm.irrigation === 'drip' || farm.irrigation === 'sprinkler';
      const over = pace > zone.capDripM3Ha;
      findings.push({
        id: drip ? 'pace_drip' : 'pace_flood',
        status: drip ? (over ? 'act' : 'ok') : 'watch',
        sources: ['ead_ssmp'],
        data: { pace: Math.round(pace), cap: zone.capDripM3Ha, avg: zone.currentAvgM3Ha, over, date: rP.date,
          overBy: Math.max(0, Math.round(pace - zone.capDripM3Ha)),
          pctOfCap: Math.round(pace / zone.capDripM3Ha * 100) }
      });
      // 6. Litres per palm per day
      if (farm.crop === 'date_palm' && farm.palms > 0) {
        const lpd = litresPerPalmDay(rP, farm);
        findings.push({
          id: 'per_palm', status: lpd > PALM_TYPICAL_L_DAY ? 'watch' : 'ok', sources: ['almuaini_2019'],
          data: { lpd: Math.round(lpd), typical: PALM_TYPICAL_L_DAY, research: PALM_RESEARCH_L_DAY, date: rP.date }
        });
      }
      // 7. Rising water use (3 consecutive rises, no magnitude threshold)
      const paces = readings.filter(r => r.water_m3 != null).map(r => paceM3HaYear(r, farm)).filter(v => v != null);
      if (risingThree(paces)) {
        findings.push({ id: 'water_rising', status: 'watch', sources: [], data: { from: Math.round(paces[paces.length - 3]), to: Math.round(paces[paces.length - 1]) } });
      }
    }

    // 8. Rising salinity (3 consecutive rises) with projection to the next FAO crop threshold
    const eceSeries = readings.filter(r => r.ece != null);
    if (risingThree(eceSeries.map(r => r.ece))) {
      const cur = eceSeries[eceSeries.length - 1];
      const yb = yieldBand(cur.ece, crop.ece);
      const nextThr = crop.ece[Math.min(yb.index, crop.ece.length - 1)];
      const slope = slopePerDay(readings, 'ece', 5);
      let days = null;
      if (slope != null && slope > 0 && yb.index < crop.ece.length && cur.ece < nextThr) {
        days = Math.round((nextThr - cur.ece) / slope);
        if (days > 365) days = null;
      }
      findings.push({
        id: 'ece_rising', status: yb.status === 'ok' ? 'watch' : yb.status,
        sources: ['fao29_t4'],
        data: { from: eceSeries[eceSeries.length - 3].ece, to: cur.ece, nextThreshold: nextThr, daysToThreshold: days,
          nextYield: YIELD_LEVELS[Math.min(yb.index, YIELD_LEVELS.length - 1)] }
      });
    }
    const wSeries = readings.filter(r => r.ecw != null);
    if (risingThree(wSeries.map(r => r.ecw))) {
      findings.push({ id: 'ecw_rising', status: 'watch', sources: ['fao29_t4'],
        data: { from: wSeries[wSeries.length - 3].ecw, to: wSeries[wSeries.length - 1].ecw } });
    }

    findings.sort((a, b) => RANK[b.status] - RANK[a.status]);
    const overall = findings.reduce((m, f) => RANK[f.status] > RANK[m] ? f.status : m, 'ok');
    return { overall, findings };
  }

  function round(v, d) { const k = 10 ** d; return Math.round(v * k) / k; }

  /** Bounds checks for entered values. Returns array of error keys. */
  function validateReading(r) {
    const errors = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '') || Number.isNaN(Date.parse(r.date))) errors.push('date');
    if (r.water_m3 != null && !(r.water_m3 >= 0 && r.water_m3 <= 1e6)) errors.push('water');
    if (r.water_m3 != null && !(r.period_days >= 1 && r.period_days <= 366)) errors.push('period');
    if (r.ecw != null && !(r.ecw >= 0.05 && r.ecw <= 60)) errors.push('ecw');
    if (r.ece != null && !(r.ece >= 0.05 && r.ece <= 80)) errors.push('ece');
    if (r.water_m3 == null && r.ecw == null && r.ece == null) errors.push('empty');
    return errors;
  }

  /** Parse CSV text: header date,water_m3,period_days,ecw_dSm,ece_dSm. Returns { rows, errors:[{line,keys}] }. */
  function parseCsv(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
    const rows = [], errors = [];
    if (lines.length === 0) return { rows, errors: [{ line: 0, keys: ['empty'] }] };
    const head = lines[0].toLowerCase().split(',').map(s => s.trim());
    const idx = k => head.indexOf(k);
    const need = ['date'];
    if (need.some(k => idx(k) === -1)) return { rows, errors: [{ line: 1, keys: ['header'] }] };
    const num = v => (v === undefined || v === '' ? null : Number(v));
    for (let i = 1; i < lines.length; i++) {
      const c = lines[i].split(',').map(s => s.trim());
      const r = {
        date: c[idx('date')],
        water_m3: idx('water_m3') >= 0 ? num(c[idx('water_m3')]) : null,
        period_days: idx('period_days') >= 0 && c[idx('period_days')] ? Number(c[idx('period_days')]) : 7,
        ecw: idx('ecw_dsm') >= 0 ? num(c[idx('ecw_dsm')]) : null,
        ece: idx('ece_dsm') >= 0 ? num(c[idx('ece_dsm')]) : null
      };
      if ([r.water_m3, r.ecw, r.ece].some(v => v !== null && Number.isNaN(v))) { errors.push({ line: i + 1, keys: ['number'] }); continue; }
      const keys = validateReading(r);
      if (keys.length) errors.push({ line: i + 1, keys }); else rows.push(r);
    }
    return { rows, errors };
  }

  return { SOURCES, CROPS, ZONES, YIELD_LEVELS, PALM_TYPICAL_L_DAY, PALM_RESEARCH_L_DAY, FAO_ECE_ECW_FACTOR, ECE_FROM_EC_1TO1,
    faoWaterBand, yieldBand, leachingRequirement, paceM3HaYear, litresPerPalmDay, evaluate, validateReading, parseCsv, sortReadings, slopePerDay };
});
