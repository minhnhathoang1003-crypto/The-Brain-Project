const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { _electron: electron } = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-i18n-e2e-'));
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, BRAIN_TEST_DIR: dir, BRAIN_LANG: 'en', BRAIN_PACKAGED: '0' },
  });
  const errors = [];
  const win = await app.firstWindow();
  win.on('pageerror', e => errors.push(e.message));
  win.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // 1. Gate view in English
  await win.waitForSelector('.gate h1', { timeout: 10000 });
  const gateTitleEn = await win.textContent('.gate h1');
  assert.equal(gateTitleEn.trim(), 'One last step: enable the blocker');
  assert.equal(await win.getAttribute('html', 'lang'), 'en');

  // 2. Toggle to Vietnamese from gate pill
  await win.click('.gate-lang button[data-lang="vi"]');
  await win.waitForFunction(() => document.querySelector('.gate h1')?.textContent.includes('Còn một bước nữa'));
  assert.equal(await win.getAttribute('html', 'lang'), 'vi');

  // 3. Toggle back to English
  await win.click('.gate-lang button[data-lang="en"]');
  await win.waitForFunction(() => document.querySelector('.gate h1')?.textContent.includes('One last step'));

  // 4. Open Settings -> Appearance and verify English labels + language selector
  await win.click('#open-setup');
  await win.waitForSelector('#setup[open]');
  assert.equal((await win.textContent('#setup h2')).trim(), 'Settings');
  await win.click('button[data-setup-tab="look"]');
  const lookText = await win.textContent('.setup-panel');
  assert.ok(lookText.includes('Language'), 'Expected Language section in Appearance tab');
  assert.ok(lookText.includes('Appearance'), 'Expected Appearance section');
  assert.ok(lookText.includes('System') && lookText.includes('Light') && lookText.includes('Dark'));
  await win.click('#setup-done');

  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(errors.length, 0, 'Console/page errors: ' + errors.join('; '));
  console.log('PASS: English gate, live VI/EN toggle, Settings Appearance tab, zero console errors.');
})().catch(err => { console.error(err); process.exit(1); });
