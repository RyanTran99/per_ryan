// Builds a standalone preview of the dashboard with a small mock of the `dash` API.
// Usage: node tools/build_preview.js <csv_dir> [out=preview.html]
const fs = require('fs'), path = require('path');
const [csvDir, outFile = 'preview.html'] = process.argv.slice(2);
if (!csvDir) { console.error('usage: node tools/build_preview.js <csv_dir> [out]'); process.exit(1); }
const root = path.join(__dirname, '..');
const d3 = fs.readFileSync(path.join(root, 'node_modules/d3/dist/d3.min.js'), 'utf8');
const { csvParse } = require('d3-dsv');
const data = {};
for (const f of fs.readdirSync(csvDir).filter((f) => f.endsWith('.csv'))) data[f.slice(0, -4)] = csvParse(fs.readFileSync(path.join(csvDir, f), 'utf8'));
const html = fs.readFileSync(path.join(root, 'dashboard/index.html'), 'utf8').replace('<script src="fr.js"></script>', '');
const js = fs.readFileSync(path.join(root, 'dashboard/fr.js'), 'utf8');
const shim = `
window.__errors = []; window.addEventListener('error', (e) => __errors.push(String(e.message)));
const RAW = ${JSON.stringify(data)}; const calcs = {}, draws = {}; let params = {}, onData = [];
const redraw = () => { onData.forEach((f) => f()); Object.keys(draws).forEach((n) => dash.draw(n)); };
window.dash = {
  colors: ['#2a78d6', '#e07b39', '#3a9b6b', '#c9485b', '#7a5bc8'],
  calc(id, o) { calcs[id] = o; }, loader() {}, onData(f) { onData.push(f); f(); },
  data(id) {
    if (RAW[id]) return { status: 'ok', data: RAW[id] };
    const c = calcs[id]; if (c) return { status: 'ok', data: c.fn(...c.inputs.map((i) => dash.data(i).data)) };
    return { status: 'missing', data: [] };
  },
  draw(n, fn) {
    if (fn) { draws[n] = fn; return; }
    document.querySelectorAll('[data-draw="' + n + '"]').forEach((el) => { try { draws[n](el); } catch (e) { __errors.push(n + ': ' + e.message); } });
  },
  params() { return Object.assign({ year: '2026', scope: 'all' }, params); },
  setParams(o) { Object.assign(params, o); redraw(); }, resetParams() { params = {}; redraw(); }, setLink() {}
};`;
const css = `:root{--color-fg:#1a1a1a;--color-fg-muted:#666;--color-bg:#fff;--color-panel:#fafafa;--color-border-line:#e3e3e3;--color-ok:#2e7d32;--color-warn:#e0a100;--color-bad:#c62828;--cds-text-secondary:#666;--cds-chart-grid:#eee;--cds-chart-axis:#bbb;--cds-chart-reference:#999;--cds-chart-muted:#bbb;--cds-font-size-caption:12px;--cds-font-size-body:14px;--cds-font-size-heading:18px;--cds-font-size-title:28px;--cds-font-weight-medium:500;--cds-gap-xs:4px;--cds-gap-sm:8px;--cds-gap-md:12px;--cds-gap-lg:16px;--cds-gap-xl:28px;--cds-pad-sm:8px;--cds-pad-md:12px;--cds-pad-lg:16px;--cds-radius:8px;--cds-surface-popover:#fff;--cds-border:#ddd;--cds-shadow-popover:0 2px 8px rgba(0,0,0,.15)}body{margin:24px;font-family:sans-serif}`;
fs.writeFileSync(outFile, `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${css}</style><script>${d3}</script><script>${shim}</script></head>
<body><div id="dash-root">${html}</div><script>${js}</script><script>Object.keys(draws).forEach((n) => dash.draw(n));</script></body></html>`);
console.log('wrote', outFile);
