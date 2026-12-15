const test = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../src/i18n.js');
const { Engine, initial, migrate } = require('../src/engine.cjs');
const license = require('../src/license.cjs');
const { createUpdater } = require('../src/updater.cjs');

test('i18n vi and en dictionaries have identical key sets', () => {
  const viKeys = Object.keys(i18n.DICT.vi).sort();
  const enKeys = Object.keys(i18n.DICT.en).sort();
  assert.deepEqual(enKeys, viKeys);
  assert.ok(viKeys.length > 100);
});

test('i18n helpers normalize, detect locale, format numbers, and interpolate variables', () => {
  assert.equal(i18n.normalizeLang('vi-VN'), 'vi');
  assert.equal(i18n.normalizeLang('EN_us'), 'en');
  assert.equal(i18n.normalizeLang('fr-FR'), null);
  assert.equal(i18n.detectLocale('vi-VN'), 'vi');
  assert.equal(i18n.detectLocale('en-GB'), 'en');
  assert.equal(i18n.detectLocale('ja-JP'), 'en');
  assert.equal(i18n.fmtNum('vi', 2.5), '2,5');
  assert.equal(i18n.fmtNum('en', 2.5), '2.5');
  assert.equal(i18n.t('en', 'overlay.balance', { n: '5.5' }), 'Balance: 5.5 credits');
  assert.equal(i18n.t('vi', 'overlay.balance', { n: '5,5' }), 'Số dư 5,5 credit');
});

test('Engine supports language setting, migration, English errors, and rules() wire sync', () => {
  const s0 = initial(1000);
  assert.equal(s0.language, 'vi');
  assert.equal(migrate({ version: 8, language: 'en-US' }, 1000).language, 'en');
  assert.equal(migrate({ version: 8 }, 1000).language, 'vi');

  let now = 1000;
  const e = new Engine(s0, () => {}, () => {}, () => now);
  e.action('settings', { language: 'en' });
  assert.equal(e.snapshot().language, 'en');
  assert.equal(e.rules().language, 'en');

  assert.throws(() => e.action('settings', { language: 'fr' }), /Invalid language/);
  assert.throws(() => e.action('start', { minutes: 999 }), /Duration must be between 1 and 180 minutes/);
  assert.throws(() => e.action('redeem', { id: 'youtube.com', minutes: 5 }), /Not enough credits/);
});

test('license.cjs localizes validation messages and plans table for English', async () => {
  const bad = await license.verify('not-a-key', 1000, 'en');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /Invalid license key format/);

  const plansEn = license.plansFor('en');
  assert.equal(plansEn.differences[0].label, 'Blocked items limit');
  assert.equal(plansEn.differences[1].label, 'Block Windows apps & games');
  assert.ok(plansEn.alwaysFree.some(s => /5 min/i.test(s)));
});

test('Updater localizes messages when getLang returns en', () => {
  const u = createUpdater({ app: { isPackaged: false }, autoUpdater: null, onChange: () => {}, canInstall: () => ({ ok: true }), windowsStore: false, getLang: () => 'en' });
  const r = u.install();
  assert.equal(r.ok, false);
  assert.match(r.error, /installed builds/i);
});
