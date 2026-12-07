const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/rules.js');

const farm = { zone: 'liwa_north', crop: 'date_palm', area_ha: 4, palms: 400, irrigation: 'drip' };
const rd = (date, extra) => Object.assign({ date, water_m3: null, period_days: 7, ecw: null, ece: null }, extra);

test('FAO Table 1 water bands', () => {
  assert.equal(R.faoWaterBand(0.69), 'none');
  assert.equal(R.faoWaterBand(0.7), 'slight_moderate');
  assert.equal(R.faoWaterBand(3.0), 'slight_moderate');
  assert.equal(R.faoWaterBand(3.01), 'severe');
});

test('FAO Table 4 date palm yield bands (ECw)', () => {
  const t = R.CROPS.date_palm.ecw;
  assert.equal(R.yieldBand(2.7, t).label, '100');
  assert.equal(R.yieldBand(2.71, t).label, '90-100');
  assert.equal(R.yieldBand(4.5, t).label, '90-100');
  assert.equal(R.yieldBand(4.51, t).label, '75-90');
  assert.equal(R.yieldBand(7.0, t).status, 'act');
  assert.equal(R.yieldBand(21.1, t).label, '0');
});

test('FAO leaching requirement equation (9)', () => {
  // ECw 7, date palm ECe(90%) 6.8 -> 7 / (34 - 7) = 0.259
  assert.ok(Math.abs(R.leachingRequirement(7, 6.8) - 0.2593) < 0.001);
  // water so salty that leaching cannot hold the tolerated ECe
  assert.equal(R.leachingRequirement(34, 6.8), null);
});

test('water pace and litres per palm', () => {
  const r = rd('2026-12-01', { water_m3: 700, period_days: 7 }); // 100 m3/day
  assert.equal(Math.round(R.paceM3HaYear(r, farm)), 9125);       // 100*365/4
  assert.equal(Math.round(R.litresPerPalmDay(r, farm)), 250);    // 100000/400
});

test('pace above the EAD drip cap raises an act finding', () => {
  const r = rd('2026-12-01', { water_m3: 3000, period_days: 7 }); // ~39,107 m3/ha/yr
  const out = R.evaluate(farm, [r]);
  const f = out.findings.find(x => x.id === 'pace_drip');
  assert.equal(f.status, 'act');
  assert.equal(out.overall, 'act');
  assert.deepEqual(f.sources, ['ead_ssmp']);
});

test('pace under the cap is ok; flood irrigation is a watch, never ok', () => {
  const r = rd('2026-12-01', { water_m3: 700, period_days: 7 });
  assert.equal(R.evaluate(farm, [r]).findings.find(x => x.id === 'pace_drip').status, 'ok');
  const flood = R.evaluate(Object.assign({}, farm, { irrigation: 'flood' }), [r]).findings.find(x => x.id === 'pace_flood');
  assert.equal(flood.status, 'watch');
});

test('rising soil salinity needs 3 consecutive rises and projects to the next FAO threshold', () => {
  const two = [rd('2026-10-01', { ece: 3.0 }), rd('2026-10-15', { ece: 3.4 })];
  assert.equal(R.evaluate(farm, two).findings.some(f => f.id === 'ece_rising'), false);
  const three = two.concat([rd('2026-10-29', { ece: 3.8 })]);
  const f = R.evaluate(farm, three).findings.find(x => x.id === 'ece_rising');
  assert.ok(f, 'ece_rising present');
  assert.equal(f.data.nextThreshold, 4.0);          // date palm 100 % ECe
  assert.ok(f.data.daysToThreshold > 0 && f.data.daysToThreshold < 30);
  const flat = three.slice(0, 2).concat([rd('2026-10-29', { ece: 3.4 })]);
  assert.equal(R.evaluate(farm, flat).findings.some(f => f.id === 'ece_rising'), false);
});

test('ECe far above 1.5 x ECw flags accumulation', () => {
  const r = rd('2026-12-01', { ecw: 4.0, ece: 8.0 });
  assert.ok(R.evaluate(farm, [r]).findings.some(f => f.id === 'accumulating'));
  const ok = rd('2026-12-01', { ecw: 4.0, ece: 5.5 });
  assert.ok(!R.evaluate(farm, [ok]).findings.some(f => f.id === 'accumulating'));
});

test('crop changes thresholds: tomato at ECw 3 is worse than date palm at ECw 3', () => {
  const r = rd('2026-12-01', { ecw: 3.0 });
  const dp = R.evaluate(farm, [r]).findings.find(f => f.id === 'ecw');
  const tm = R.evaluate(Object.assign({}, farm, { crop: 'tomato' }), [r]).findings.find(f => f.id === 'ecw');
  assert.equal(dp.status, 'watch');   // date palm: 2.7 < 3.0 <= 4.5
  assert.equal(tm.status, 'act');     // tomato: 2.3 < 3.0 and 3.0 <= 3.4 -> 75-90 band
});

test('validation and CSV parsing', () => {
  assert.deepEqual(R.validateReading(rd('2026-12-01', { ecw: 120 })), ['ecw']);
  assert.ok(R.validateReading(rd('nope', { ecw: 3 })).includes('date'));
  assert.ok(R.validateReading(rd('2026-12-01')).includes('empty'));
  const csv = 'date,water_m3,period_days,ecw_dSm,ece_dSm\n2026-11-01,500,7,6.5,7.0\n2026-11-08,abc,7,6.6,\n';
  const out = R.parseCsv(csv);
  assert.equal(out.rows.length, 1);
  assert.equal(out.errors.length, 1);
  assert.equal(out.errors[0].line, 3);
  assert.deepEqual(R.parseCsv('foo,bar\n1,2').errors[0].keys, ['header']);
});

test('empty input is safe', () => {
  assert.equal(R.evaluate(farm, []).empty, true);
});
