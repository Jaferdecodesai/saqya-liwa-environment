const test = require('node:test');
const assert = require('node:assert/strict');
const { dict, t } = require('../js/i18n.js');
const R = require('../js/rules.js');

test('English and Arabic define exactly the same keys', () => {
  assert.deepEqual(Object.keys(dict.ar).sort(), Object.keys(dict.en).sort());
});

test('every placeholder used in English is also present in Arabic', () => {
  const ph = s => (s.match(/\{(\w+)\}/g) || []).sort().join(',');
  for (const k of Object.keys(dict.en)) assert.equal(ph(dict.ar[k]), ph(dict.en[k]), 'placeholder mismatch in ' + k);
});

test('t() falls back to English, then to the key, and fills placeholders', () => {
  assert.equal(t('en', 'f.ecw.title', { value: '6.8' }), 'Irrigation water salinity is 6.8 dS/m');
  assert.equal(t('xx', 'status.act'), 'Act now');
  assert.equal(t('en', 'no.such.key'), 'no.such.key');
});

test('every finding id the rules engine can emit has a translated title', () => {
  const ids = ['ecw', 'ece', 'accumulating', 'leaching', 'leaching_impossible', 'pace_drip', 'pace_flood', 'per_palm', 'water_rising', 'ece_rising', 'ecw_rising'];
  for (const id of ids) for (const lang of ['en', 'ar']) assert.ok(dict[lang]['f.' + id + '.title'], lang + ' missing f.' + id + '.title');
});

test('every cited source has a title, URL and the figure used', () => {
  for (const s of Object.values(R.SOURCES)) { assert.match(s.url, /^https:\/\//); assert.ok(s.title && s.used && s.publisher); }
});
