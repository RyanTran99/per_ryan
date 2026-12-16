// Opens the preview in Chromium, clicks every filter combination and reports script errors.
// Usage: node tools/check_preview.js [preview.html]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const file = path.resolve(process.argv[2] || 'preview.html');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + file);
  for (const y of ['2026', '2025', '2024', '2023']) for (const s of ['all', 'Gia đình', 'Cá nhân']) {
    await p.selectOption('select.fr-year', y); await p.click(`button[data-scope="${s}"]`);
    const e = await p.evaluate(() => __errors.splice(0)); if (e.length) errs.push(`${y}/${s}: ${e.join('; ')}`);
  }
  for (const t of ['tab-subs', 'tab-years', 'tab-loans', 'tab-top']) await p.click(`button[data-tab="${t}"]`);
  await p.screenshot({ path: 'preview.png', fullPage: true });
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'OK: no errors; screenshot in preview.png');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
