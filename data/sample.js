/* SAMPLE DATA. Synthetic readings for a made-up farm, written for this prototype. These are NOT real measurements and do not describe any real farm.
 * Values are in the same range as published Liwa North figures (EAD: well water ECw about 7 dS/m) so the rules have something realistic to react to. */
window.SAQYA_SAMPLE = {
  farm: { name: 'Sample Farm (SAMPLE DATA)', zone: 'liwa_north', crop: 'date_palm', area_ha: 4, palms: 400, irrigation: 'drip', sample: true },
  readings: [
    { date: '2026-10-12', water_m3: 900,  period_days: 7, ecw: 6.4, ece: 5.3, sample: true },
    { date: '2026-10-19', water_m3: 910,  period_days: 7, ecw: null, ece: null, sample: true },
    { date: '2026-10-26', water_m3: 880,  period_days: 7, ecw: 6.5, ece: 5.7, sample: true },
    { date: '2026-11-02', water_m3: 960,  period_days: 7, ecw: null, ece: null, sample: true },
    { date: '2026-11-09', water_m3: 1020, period_days: 7, ecw: 6.6, ece: 6.2, sample: true },
    { date: '2026-11-16', water_m3: 1100, period_days: 7, ecw: null, ece: null, sample: true },
    { date: '2026-11-23', water_m3: 1180, period_days: 7, ecw: 6.8, ece: 6.6, sample: true },
    { date: '2026-11-30', water_m3: 1260, period_days: 7, ecw: null, ece: null, sample: true }
  ]
};
