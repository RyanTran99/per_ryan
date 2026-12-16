/* Helpers, calcs and drawings for the finance dashboard */
window.FR = (function () {
  const nf = new Intl.NumberFormat('vi-VN');
  const nd = (x, d) => (+x).toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  function vnd(x) {
    x = +x; const a = Math.abs(x), s = x < 0 ? '−' : '';
    if (a >= 1e9) return s + nd(a / 1e9, 2) + ' tỷ';
    if (a >= 1e6) return s + nd(a / 1e6, 1) + ' tr';
    if (a >= 1e3) return s + nf.format(Math.round(a / 1e3)) + 'k';
    return s + nf.format(a);
  }
  const fmt = {
    vnd,
    svnd: (x) => (+x >= 0 ? '+' : '') + vnd(x),
    full: (x) => (x < 0 ? '−' : '') + nf.format(Math.abs(Math.round(+x))) + ' đ',
    pct: (x) => (x < 0 ? '−' : '') + nd(Math.abs(x * 100), 0) + '%',
    pct1: (x) => nd(x * 100, 1) + '%',
    spct: (x) => (+x >= 0 ? '+' : '−') + nd(Math.abs(x * 100), 0) + '%',
    pp: (x) => (+x >= 0 ? '+' : '−') + nd(Math.abs(x * 100), 1) + ' điểm %',
    x: (x) => nd(x, 1) + '×',
    months: (x) => nd(x, 1) + ' tháng',
    date: (s) => { const p = String(s).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(s); },
    num: (x) => nf.format(+x),
    text: (x) => String(x)
  };
  function where(w) {
    return (w || '').split('&').filter(Boolean).map((p) => p.split('=').map(decodeURIComponent));
  }
  function pick(rows, w) { const c = where(w); return (rows || []).find((r) => c.every(([k, v]) => String(r[k]) === v)); }
  function wait(el, st) {
    if (st === 'loading') return;
    el.classList.remove('dash-skeleton');
    const p = document.createElement('p'); p.className = 'fr-empty';
    p.textContent = st === 'error' ? 'Không tải được dữ liệu cho phần này.' : '—';
    el.replaceChildren(p);
  }
  function ok(el, ...ids) {
    for (const id of ids) {
      const d = dash.data(id);
      if (d.status !== 'ok') { if (d.status !== 'loading') wait(el, d.status); return false; }
    }
    el.classList.remove('dash-skeleton');
    return true;
  }
  function tip(el) {
    const t = document.createElement('div'); t.className = 'fr-tip'; t.hidden = true; el.appendChild(t);
    return {
      show(x, y, title, lines) {
        const h = document.createElement('div'); h.className = 'fr-tip-h'; h.textContent = title;
        const items = lines.map(([c, k, v]) => {
          const row = document.createElement('div'); row.className = 'fr-tip-r';
          if (c) { const s = document.createElement('i'); s.style.background = c; row.appendChild(s); }
          const a = document.createElement('span'); a.textContent = k;
          const b = document.createElement('b'); b.textContent = v;
          row.append(a, b); return row;
        });
        t.replaceChildren(h, ...items); t.hidden = false;
        const W = el.clientWidth, tw = t.offsetWidth, th = t.offsetHeight;
        let left = x + 14; if (left + tw > W) left = Math.max(0, x - tw - 14);
        t.style.left = left + 'px'; t.style.top = Math.max(0, y - th / 2) + 'px';
      },
      hide() { t.hidden = true; }
    };
  }
  function legend(el, items) {
    const l = document.createElement('div'); l.className = 'fr-legend';
    for (const [c, name, kind] of items) {
      const s = document.createElement('span');
      const i = document.createElement('i'); i.className = kind === 'line' ? 'fr-sw-line' : kind === 'tick' ? 'fr-sw-tick' : 'fr-sw';
      i.style.background = c; s.append(i, document.createTextNode(name)); l.appendChild(s);
    }
    el.appendChild(l);
  }
  function measure(svg, texts) {
    const t = svg.append('text').attr('class', 'fr-axis-t');
    let m = 0; for (const s of texts) { t.text(s); m = Math.max(m, t.node().getComputedTextLength()); }
    t.remove(); return m;
  }
  function styleAxis(g) {
    g.selectAll('.domain').remove();
    g.selectAll('line').attr('stroke', 'var(--cds-chart-grid)');
    g.selectAll('text').attr('class', 'fr-axis-t');
  }

  /* Line chart with a point x scale and crosshair tooltip */
  function lineChart(el, rows, o) {
    el.replaceChildren();
    const W = Math.max(280, el.clientWidth), H = o.height || 260;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H)
      .attr('role', 'img').attr('aria-label', o.aria);
    const vals = rows.flatMap((r) => o.series.map((s) => r[s.key]));
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), d3.max(vals) || 1]).nice(5);
    const ticks = y.ticks(5);
    const ml = measure(svg, ticks.map(vnd)) + 10, mr = 12, mt = 10, mb = 26;
    y.range([H - mb, mt]);
    const x = d3.scalePoint().domain(rows.map((r) => r[o.x])).range([ml + 4, W - mr - 4]);
    const ga = svg.append('g').attr('transform', `translate(${ml - 6},0)`)
      .call(d3.axisLeft(y).tickValues(ticks).tickFormat(vnd).tickSize(-(W - ml - mr + 6)));
    styleAxis(ga); ga.selectAll('text').attr('x', -4);
    if (o.band) {
      const inb = rows.filter((r) => o.band(r));
      if (inb.length) {
        const bx0 = x(inb[0][o.x]), bx1 = x(inb[inb.length - 1][o.x]);
        svg.append('rect').attr('x', bx0 - 4).attr('y', mt).attr('width', Math.max(8, bx1 - bx0 + 8)).attr('height', H - mb - mt)
          .style('fill', 'var(--color-fg)').attr('opacity', 0.05).attr('rx', 4);
      }
    }
    const step = Math.ceil(rows.length / Math.max(2, Math.floor((W - ml) / 56)));
    const gx = svg.append('g').attr('transform', `translate(0,${H - mb + 6})`)
      .call(d3.axisBottom(x).tickSize(0).tickFormat((v, i) => (i % step === 0 || i === rows.length - 1) ? o.xfmt(v) : ''));
    styleAxis(gx);
    if (y.domain()[0] < 0) svg.append('line').attr('x1', ml).attr('x2', W - mr).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-reference)');
    for (const s of o.series) {
      svg.append('path').datum(rows).attr('fill', 'none').style('stroke', s.color).attr('stroke-width', 2)
        .attr('stroke-linejoin', 'round').attr('d', d3.line().x((r) => x(r[o.x])).y((r) => y(r[s.key])));
    }
    const cross = svg.append('line').attr('y1', mt).attr('y2', H - mb).attr('stroke', 'var(--cds-chart-reference)').style('display', 'none');
    const dots = o.series.map((s) => svg.append('circle').attr('r', 4).style('fill', s.color).attr('stroke', 'var(--color-bg)').attr('stroke-width', 2).style('display', 'none'));
    const tt = tip(el);
    const xs = rows.map((r) => x(r[o.x]));
    svg.append('rect').attr('x', ml).attr('y', 0).attr('width', W - ml).attr('height', H).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px] = d3.pointer(ev); const i = d3.leastIndex(xs, (v) => Math.abs(v - px)); const r = rows[i];
        cross.attr('x1', xs[i]).attr('x2', xs[i]).style('display', null);
        o.series.forEach((s, k) => dots[k].attr('cx', xs[i]).attr('cy', y(r[s.key])).style('display', null));
        tt.show(xs[i], d3.mean(o.series, (s) => y(r[s.key])), o.tipTitle(r), o.tipLines(r));
      })
      .on('pointerleave', () => { cross.style('display', 'none'); dots.forEach((d) => d.style('display', 'none')); tt.hide(); });
    legend(el, o.series.map((s) => [s.color, s.name, 'line']));
  }

  /* Grouped vertical bars */
  function groupBars(el, rows, o) {
    el.replaceChildren();
    const W = Math.max(280, el.clientWidth), H = o.height || 240;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
    const vals = rows.flatMap((r) => o.series.map((s) => r[s.key]));
    const y = d3.scaleLinear().domain([0, d3.max(vals) || 1]).nice(5); const ticks = y.ticks(5);
    const ml = measure(svg, ticks.map(vnd)) + 10, mr = 8, mt = 18, mb = 26;
    y.range([H - mb, mt]);
    const x0 = d3.scaleBand().domain(rows.map((r) => r[o.x])).range([ml, W - mr]).paddingInner(0.3).paddingOuter(0.1);
    const x1 = d3.scaleBand().domain(o.series.map((s) => s.key)).range([0, x0.bandwidth()]).paddingInner(0.08);
    const ga = svg.append('g').attr('transform', `translate(${ml - 6},0)`).call(d3.axisLeft(y).tickValues(ticks).tickFormat(vnd).tickSize(-(W - ml - mr + 6)));
    styleAxis(ga); ga.selectAll('text').attr('x', -4);
    const gx = svg.append('g').attr('transform', `translate(0,${H - mb + 6})`).call(d3.axisBottom(x0).tickSize(0).tickFormat(o.xfmt || ((v) => v)));
    styleAxis(gx);
    const tt = tip(el);
    const bw = Math.min(x1.bandwidth(), 56);
    for (const r of rows) {
      const g = svg.append('g').attr('transform', `translate(${x0(r[o.x])},0)`);
      o.series.forEach((s) => {
        const v = r[s.key], h = Math.max(0, y(0) - y(v)), bx = x1(s.key) + (x1.bandwidth() - bw) / 2;
        g.append('path').style('fill', s.color)
          .attr('d', `M${bx},${y(0)}V${y(0) - h + Math.min(4, h)}q0,-${Math.min(4, h)} ${Math.min(4, bw / 2)},-${Math.min(4, h)}H${bx + bw - Math.min(4, bw / 2)}q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, h)}V${y(0)}Z`);
      });
      g.append('rect').attr('x', 0).attr('y', mt).attr('width', x0.bandwidth()).attr('height', H - mb - mt).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tt.show(px, py, o.tipTitle(r), o.tipLines(r)); })
        .on('pointerleave', () => tt.hide());
    }
    legend(el, o.series.map((s) => [s.color, s.name, 'bar']));
  }

  /* Horizontal bars, optional previous-period tick, negative values allowed */
  function hBars(el, rows, o) {
    el.replaceChildren();
    const W = Math.max(280, el.clientWidth), rh = 28, mt = 6, mb = 24;
    const H = mt + mb + rows.length * rh;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
    const lw = Math.min(W * 0.42, measure(svg, rows.map((r) => r.label)) + 10);
    const vw = measure(svg, rows.map((r) => vnd(r.value))) + 8;
    const all = rows.flatMap((r) => [r.value, r.prev ?? 0]);
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(all)), d3.max(all) || 1]).nice(4).range([lw, W - vw - 4]);
    const ticks = x.ticks(Math.max(2, Math.floor((W - lw) / 90)));
    const gx = svg.append('g').attr('transform', `translate(0,${H - mb + 4})`).call(d3.axisBottom(x).tickValues(ticks).tickFormat(vnd).tickSize(-(H - mb - mt + 4)));
    styleAxis(gx); gx.selectAll('text').attr('y', 6);
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', mt).attr('y2', H - mb).attr('stroke', 'var(--cds-chart-axis)');
    const tt = tip(el);
    rows.forEach((r, i) => {
      const cy = mt + i * rh, bh = 14, by = cy + (rh - bh) / 2;
      const g = svg.append('g').attr('class', 'fr-hrow' + (o.selected && o.selected === r.key ? ' is-sel' : '') + (o.onClick ? ' is-click' : ''));
      const lt = g.append('text').attr('class', 'fr-lab').attr('x', lw - 8).attr('y', cy + rh / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(r.label);
      let lbl = r.label; while (lbl.length > 4 && lt.node().getComputedTextLength() > lw - 10) { lbl = lbl.slice(0, -1); lt.text(lbl.trimEnd() + '…'); }
      const x0 = x(Math.min(0, r.value)), w = Math.abs(x(r.value) - x(0)), rr = Math.min(4, w / 2);
      const pos = r.value >= 0;
      g.append('path').style('fill', r.color || dash.colors[0]).attr('opacity', o.selected && o.selected !== r.key ? 0.45 : 1)
        .attr('d', pos
          ? `M${x0},${by}H${x0 + w - rr}q${rr},0 ${rr},${rr}V${by + bh - rr}q0,${rr} -${rr},${rr}H${x0}Z`
          : `M${x0 + w},${by}H${x0 + rr}q-${rr},0 -${rr},${rr}V${by + bh - rr}q0,${rr} ${rr},${rr}H${x0 + w}Z`);
      if (r.prev != null && r.prev !== 0) {
        g.append('line').attr('x1', x(r.prev)).attr('x2', x(r.prev)).attr('y1', by - 4).attr('y2', by + bh + 4)
          .attr('stroke', 'var(--color-fg)').attr('stroke-width', 2).attr('stroke-linecap', 'round');
      }
      g.append('text').attr('class', 'fr-val').attr('x', pos ? Math.max(x(r.value), x(r.prev ?? 0)) + 6 : x(0) + 6).attr('y', cy + rh / 2).attr('dy', '0.35em').text(vnd(r.value));
      g.append('rect').attr('x', 0).attr('y', cy).attr('width', W).attr('height', rh).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tt.show(px, py, r.label, o.tipLines(r)); })
        .on('pointerleave', () => tt.hide())
        .on('click', () => { if (o.onClick) o.onClick(r); });
    });
    if (o.legend) legend(el, o.legend);
  }
  return { fmt, vnd, pick, ok, wait, lineChart, groupBars, hBars, scope: 'all', cat: null };
})();

/* ---------- Filters ---------- */
const SCOPE_NAME = { all: 'Tất cả ví', 'Gia đình': 'Ví gia đình', 'Cá nhân': 'Ví cá nhân' };
const YEARS = ['2023', '2024', '2025', '2026'];
function P() {
  const p = dash.params() || {};
  const year = YEARS.includes(String(p.year)) ? String(p.year) : '2026';
  const scope = SCOPE_NAME[p.scope] ? p.scope : 'all';
  return { year, prev: String(+year - 1), scope, ytdScope: scope === 'all' ? 'Tổng' : scope };
}
const inScope = (r, scope) => scope === 'all' || r.scope === scope;

/* ---------- Calcs ---------- */
dash.calc('kpi', {
  title: 'Chỉ số chính theo năm và phạm vi đã chọn',
  description: 'Thu, chi, tích lũy ròng và tỷ lệ tiết kiệm từ 1/1 đến 16/12 của năm chọn, so với cùng kỳ năm trước.',
  inputs: ['ytd'],
  fn: (ytd) => {
    const p = P();
    const row = (y) => ytd.find((r) => r.period === y && r.scope === p.ytdScope);
    const c = row(p.year), b = row(p.prev);
    return ['income', 'expense', 'net', 'rate'].map((m) => {
      const cur = c ? +c[m] : null, prev = b ? +b[m] : null;
      let chg = null;
      if (cur != null && prev != null) chg = m === 'rate' ? cur - prev : (prev > 0 ? cur / prev - 1 : null);
      return { metric: m, cur, prev, chg };
    });
  }
});

dash.calc('nw', {
  title: 'Tổng số dư cuối kỳ',
  description: 'Tổng số dư các ví thuộc phạm vi chọn tại cuối năm chọn (16/12 với 2026) và cuối năm trước.',
  inputs: ['networth'],
  fn: (networth) => {
    const p = P();
    const at = (d) => d3.sum(networth.filter((r) => r.date === d && inScope(r, p.scope)), (r) => +r.balance);
    const end = p.year === '2026' ? '2026-12-16' : p.year + '-12-31', start = p.prev + '-12-31';
    return [{ key: 'end', value: at(end) }, { key: 'start', value: at(start) }, { key: 'chg', value: at(end) - at(start) }];
  }
});

dash.calc('alloc', {
  title: 'Cơ cấu tài sản hiện tại',
  description: 'Số dư ngày 16/12/2026 cộng theo loại ví, trong phạm vi chọn, và tỷ trọng trên tổng.',
  inputs: ['balances'],
  fn: (balances) => {
    const p = P(); const rs = balances.filter((r) => inScope(r, p.scope));
    const total = d3.sum(rs, (r) => +r.balance);
    return ['Sổ tiết kiệm', 'Vàng', 'Quỹ tiết kiệm', 'Đầu tư', 'Tiền chi tiêu', 'Thẻ tín dụng'].map((t) => {
      const v = d3.sum(rs.filter((r) => r.type === t), (r) => +r.balance);
      return { type: t, balance: v, share: total ? v / total : 0 };
    });
  }
});

dash.calc('cat_cmp', {
  title: 'Chi tiêu theo hạng mục, năm chọn so với năm trước',
  description: 'Tổng chi mỗi hạng mục trong năm chọn và năm trước đó, theo phạm vi ví chọn.',
  inputs: ['categories'],
  fn: (categories) => {
    const p = P(); const rs = categories.filter((r) => inScope(r, p.scope));
    const cats = [...new Set(rs.map((r) => r.category))];
    const v = (c, y) => d3.sum(rs.filter((r) => r.category === c && r.year === y), (r) => +r.expense);
    return cats.map((c) => ({ category: c, cur: v(c, p.year), prev: v(c, p.prev) })).filter((r) => r.cur || r.prev);
  }
});

dash.calc('inc_cmp', {
  title: 'Nguồn thu nhập, năm chọn so với năm trước',
  description: 'Thu nhập theo nguồn trong năm chọn và năm trước đó, theo phạm vi ví chọn.',
  inputs: ['income'],
  fn: (income) => {
    const p = P(); const rs = income.filter((r) => inScope(r, p.scope));
    const srcs = [...new Set(rs.map((r) => r.source))];
    const v = (s, y) => d3.sum(rs.filter((r) => r.source === s && r.year === y), (r) => +r.income);
    return srcs.map((s) => ({ source: s, cur: v(s, p.year), prev: v(s, p.prev) })).filter((r) => r.cur || r.prev);
  }
});

dash.calc('facts', {
  title: 'Số liệu cho phần điểm cần chú ý 2026',
  description: 'Các con số năm 2026 của tất cả ví dùng trong thẻ “Điểm cần chú ý”, mỗi dòng một chỉ số.',
  inputs: ['income', 'categories', 'sub', 'loans', 'balances', 'monthly', 'ytd'],
  fn: (income, categories, sub, loans, balances, monthly, ytd) => {
    const inc = (src, y) => d3.sum(income.filter((r) => r.source === src && r.year === y), (r) => +r.income);
    const cat = (c, y) => d3.sum(categories.filter((r) => r.category === c && r.year === y), (r) => +r.expense);
    const subv = (s) => d3.sum(sub.filter((r) => r.year === '2026' && r.subcategory === s), (r) => +r.expense);
    const bal = (types) => d3.sum(balances.filter((r) => types.includes(r.type)), (r) => +r.balance);
    const total = d3.sum(balances, (r) => +r.balance);
    const avgExp = d3.sum(monthly.filter((r) => r.month >= '2026-01' && r.month <= '2026-11'), (r) => +r.expense) / 11;
    const liquid = bal(['Tiền chi tiêu', 'Quỹ tiết kiệm', 'Thẻ tín dụng']);
    const yt = (s, f) => { const r = ytd.find((x) => x.period === '2026' && x.scope === s); return r ? +r[f] : 0; };
    const bml = loans.find((r) => r.counterparty === 'Ba Mẹ Linh');
    const adj = (y) => cat('Chênh lệch chưa ghi (Adjust)', y);
    const v = {
      hen: inc('Lương (HEN)', '2026'),
      thaisan: inc('Trợ cấp thai sản', '2026'),
      car_inst: subv('Trả góp - Oto'),
      kids: cat('Con cái', '2026'),
      car_run: cat('Nuôi xe', '2026'),
      new_costs: subv('Trả góp - Oto') + cat('Con cái', '2026') + cat('Nuôi xe', '2026'),
      food_chg: cat('Ăn uống', '2025') ? cat('Ăn uống', '2026') / cat('Ăn uống', '2025') - 1 : 0,
      adj26: adj('2026'),
      adj_ratio: adj('2025') ? adj('2026') / adj('2025') : 0,
      bml: bml ? +bml.outstanding : 0,
      receivable: d3.sum(loans.filter((r) => +r.outstanding > 0), (r) => +r.outstanding),
      locked_share: total ? bal(['Sổ tiết kiệm', 'Vàng']) / total : 0,
      avg_exp: avgExp,
      liquid,
      runway_liquid: avgExp ? liquid / avgExp : 0,
      personal_net: yt('Cá nhân', 'net'),
      personal_rate: yt('Cá nhân', 'rate'),
      family_rate: yt('Gia đình', 'rate')
    };
    return Object.entries(v).map(([key, value]) => ({ key, value }));
  }
});

/* ---------- Drawings ---------- */
dash.draw('val', (el) => {
  const d = dash.data(el.dataset.source);
  el.classList.remove('fr-good', 'fr-bad');
  if (d.status !== 'ok') { el.textContent = '—'; if (d.status !== 'loading') el.classList.remove('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const r = FR.pick(d.data, el.dataset.where);
  const raw = r ? r[el.dataset.field] : null;
  if (raw == null || raw === '' || !isFinite(+raw)) { el.textContent = '—'; return; }
  const v = +raw;
  el.textContent = (FR.fmt[el.dataset.fmt] || FR.vnd)(v);
  const good = el.dataset.good;
  if (good) { const ok = good === 'up' ? v >= 0 : v <= 0; el.classList.add(ok ? 'fr-good' : 'fr-bad'); }
});
dash.draw('p-year', (el) => { el.textContent = P().year; });
dash.draw('p-prev', (el) => { el.textContent = P().prev; });
dash.draw('p-scope', (el) => { el.textContent = SCOPE_NAME[P().scope]; });
dash.draw('p-end', (el) => { const y = P().year; el.textContent = y === '2026' ? '16/12/2026' : '31/12/' + y; });
dash.draw('p-partial', (el) => { el.textContent = P().year === '2026' ? ' (đến 16/12)' : ''; });

dash.draw('monthly', (el) => {
  if (!FR.ok(el, 'monthly')) return;
  const p = P(); const all = dash.data('monthly').data;
  const rows = d3.range(1, 13).map((i) => {
    const m = p.year + '-' + String(i).padStart(2, '0');
    const rs = all.filter((r) => r.month === m && inScope(r, p.scope));
    return { m: 'T' + i, key: m, inc: d3.sum(rs, (r) => +r.income), exp: d3.sum(rs, (r) => +r.expense) };
  });
  const S = [{ key: 'inc', name: 'Thu nhập', color: dash.colors[0] }, { key: 'exp', name: 'Chi tiêu', color: dash.colors[3] }];
  FR.groupBars(el, rows, {
    x: 'm', series: S, height: 250,
    aria: 'Biểu đồ cột thu nhập và chi tiêu theo tháng năm ' + p.year + ', ' + SCOPE_NAME[p.scope],
    tipTitle: (r) => 'Tháng ' + r.key.slice(5) + '/' + p.year + (r.key === '2026-12' ? ' (đến 16/12)' : ''),
    tipLines: (r) => [[S[0].color, 'Thu nhập', FR.fmt.full(r.inc)], [S[1].color, 'Chi tiêu', FR.fmt.full(r.exp)], [null, 'Còn lại', FR.fmt.full(r.inc - r.exp)]]
  });
});

dash.draw('networth', (el) => {
  if (!FR.ok(el, 'networth')) return;
  const p = P(); const all = dash.data('networth').data;
  const dates = [...new Set(all.map((r) => r.date))];
  const rows = dates.map((d) => {
    const g = (s) => d3.sum(all.filter((r) => r.date === d && r.scope === s), (r) => +r.balance);
    return { d, fam: g('Gia đình'), per: g('Cá nhân'), tot: g('Gia đình') + g('Cá nhân') };
  });
  const S = p.scope === 'all'
    ? [{ key: 'tot', name: 'Tổng', color: dash.colors[0] }, { key: 'fam', name: 'Ví gia đình', color: dash.colors[1] }, { key: 'per', name: 'Ví cá nhân', color: dash.colors[2] }]
    : p.scope === 'Gia đình' ? [{ key: 'fam', name: 'Ví gia đình', color: dash.colors[1] }] : [{ key: 'per', name: 'Ví cá nhân', color: dash.colors[2] }];
  FR.lineChart(el, rows, {
    x: 'd', series: S, height: 250,
    band: (r) => r.d.slice(0, 4) === p.year,
    aria: 'Biểu đồ đường tổng số dư cuối mỗi tháng từ 12/2022 đến 16/12/2026, ' + SCOPE_NAME[p.scope] + ', vùng tô là năm ' + p.year,
    xfmt: (d) => d.slice(5, 7) + '/' + d.slice(2, 4),
    tipTitle: (r) => (r.d === '2026-12-16' ? '16/12/2026' : 'Cuối tháng ' + r.d.slice(5, 7) + '/' + r.d.slice(0, 4)),
    tipLines: (r) => S.map((s) => [s.color, s.name, FR.fmt.full(r[s.key])])
  });
  if (S.length === 1) el.querySelector('.fr-legend')?.remove();
});

dash.draw('cats', (el) => {
  if (!FR.ok(el, 'cat_cmp')) return;
  const p = P();
  const rows = dash.data('cat_cmp').data.filter((r) => r.cur > 0).sort((a, b) => b.cur - a.cur)
    .map((r) => ({ key: r.category, label: r.category, value: r.cur, prev: r.prev, color: dash.colors[3] }));
  if (!rows.length) { FR.wait(el, 'empty'); return; }
  if (rows.length > 12 && !rows.slice(0, 11).some((r) => r.key === FR.cat)) {
    const rest = rows.splice(11);
    rows.push({ key: null, label: 'Khác (' + rest.length + ' mục)', value: d3.sum(rest, (r) => r.value), prev: d3.sum(rest, (r) => r.prev || 0), color: 'var(--cds-chart-muted)', rest });
  }
  FR.hBars(el, rows, {
    aria: 'Biểu đồ thanh chi tiêu theo hạng mục năm ' + p.year + ', vạch là năm ' + p.prev + ', ' + SCOPE_NAME[p.scope],
    selected: FR.cat,
    onClick: (r) => { if (!r.key) return; FR.cat = FR.cat === r.key ? null : r.key; dash.draw('cats'); dash.draw('subs'); dash.draw('subtitle'); if (FR.cat) FR.openTab('tab-subs'); },
    tipLines: (r) => [[r.color, 'Năm ' + p.year, FR.fmt.full(r.value)], [null, 'Năm ' + p.prev, FR.fmt.full(r.prev || 0)], [null, 'Thay đổi', r.prev ? FR.fmt.spct(r.value / r.prev - 1) : 'mới']].concat(r.rest ? [[null, 'Gồm', r.rest.map((x) => x.label).join(', ')]] : []),
    legend: [[dash.colors[3], 'Năm ' + p.year, 'bar'], ['var(--color-fg)', 'Năm ' + p.prev, 'tick']]
  });
});

dash.draw('incsrc', (el) => {
  if (!FR.ok(el, 'inc_cmp')) return;
  const p = P();
  const rows = dash.data('inc_cmp').data.filter((r) => r.cur > 0).sort((a, b) => b.cur - a.cur)
    .map((r) => ({ key: r.source, label: r.source, value: r.cur, prev: r.prev, color: dash.colors[0] }));
  if (!rows.length) { FR.wait(el, 'empty'); return; }
  FR.hBars(el, rows, {
    aria: 'Biểu đồ thanh thu nhập theo nguồn năm ' + p.year + ', vạch là năm ' + p.prev + ', ' + SCOPE_NAME[p.scope],
    tipLines: (r) => [[dash.colors[0], 'Năm ' + p.year, FR.fmt.full(r.value)], [null, 'Năm ' + p.prev, FR.fmt.full(r.prev || 0)]],
    legend: [[dash.colors[0], 'Năm ' + p.year, 'bar'], ['var(--color-fg)', 'Năm ' + p.prev, 'tick']]
  });
});

dash.draw('wallets', (el) => {
  if (!FR.ok(el, 'balances')) return;
  const p = P(); const col = { 'Gia đình': dash.colors[1], 'Cá nhân': dash.colors[2] };
  const rows = dash.data('balances').data.filter((r) => +r.balance !== 0 && inScope(r, p.scope)).sort((a, b) => +b.balance - +a.balance)
    .map((r) => ({ key: r.wallet, label: r.wallet, value: +r.balance, color: col[r.scope], r }));
  FR.hBars(el, rows, {
    aria: 'Biểu đồ thanh số dư hiện tại từng ví, ' + SCOPE_NAME[p.scope],
    tipLines: (x) => [[x.color, x.r.scope + ' · ' + x.r.type, FR.fmt.full(x.value)], [null, 'Giao dịch gần nhất', FR.fmt.date(x.r.last_activity)]],
    legend: p.scope === 'all' ? [[col['Gia đình'], 'Ví gia đình', 'bar'], [col['Cá nhân'], 'Ví cá nhân', 'bar']] : null
  });
});

function cells(tr, list) {
  for (const [v, cls] of list) { const td = document.createElement('td'); td.textContent = v; if (cls) td.className = cls; tr.appendChild(td); }
}
dash.draw('subtitle', (el) => {
  el.textContent = FR.cat ? 'Hạng mục: ' + FR.cat + ' — bấm lại thanh ở biểu đồ hạng mục để bỏ chọn' : 'Tất cả hạng mục — bấm một thanh ở biểu đồ hạng mục để lọc';
});
dash.draw('subs', (tb) => {
  const d = dash.data('sub'); if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const p = P();
  const rows = d.data.filter((r) => r.year === p.year && inScope(r, p.scope) && (!FR.cat || r.category === FR.cat))
    .sort((a, b) => +b.expense - +a.expense).slice(0, 20);
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = [r.year, r.scope, r.category, r.subcategory].map(encodeURIComponent).join(',');
    cells(tr, [[r.scope], [r.category], [r.subcategory], [FR.fmt.full(r.expense), 'fr-num'], [FR.fmt.num(r.count), 'fr-num']]);
    return tr;
  }));
});
dash.draw('toptbl', (tb) => {
  const d = dash.data('top'); if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const p = P(); const view = p.scope === 'all' ? 'Tất cả' : p.scope;
  const rows = d.data.filter((r) => r.year === p.year && r.view === view);
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = [r.year, r.view, r.rank].map(encodeURIComponent).join(',');
    cells(tr, [[r.rank, 'fr-num'], [FR.fmt.date(r.date)], [r.wallet], [r.category], [r.subcategory || ''], [FR.fmt.full(r.amount), 'fr-num'], [r.note || '']]);
    return tr;
  }));
});
dash.draw('yeartbl', (tb) => {
  const d = dash.data('ytd'); if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const p = P();
  const rows = d.data.filter((r) => r.scope === p.ytdScope);
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = [r.period, r.scope].map(encodeURIComponent).join(',');
    if (r.period === p.year) tr.className = 'fr-total';
    cells(tr, [[r.period], [r.scope], [FR.fmt.full(r.income), 'fr-num'], [FR.fmt.full(r.expense), 'fr-num'], [FR.fmt.full(r.net), 'fr-num'], [FR.fmt.pct(+r.rate), 'fr-num']]);
    return tr;
  }));
});
dash.draw('loantbl', (tb) => {
  const d = dash.data('loans'); if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const rows = d.data.filter((r) => +r.outstanding !== 0).sort((a, b) => +b.outstanding - +a.outstanding);
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    cells(tr, [[r.counterparty], [FR.fmt.full(r.lent), 'fr-num'], [FR.fmt.full(r.repaid), 'fr-num'], [FR.fmt.full(r.outstanding), 'fr-num' + (+r.outstanding > 0 ? ' fr-strong' : '')], [FR.fmt.date(r.last_activity)]]);
    return tr;
  }));
});
dash.draw('loanyear', (tb) => {
  const d = dash.data('loans_year'); if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const p = P();
  tb.replaceChildren(...d.data.filter((r) => inScope(r, p.scope)).map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = [r.year, r.scope].map(encodeURIComponent).join(',');
    cells(tr, [[r.year], [r.scope], [FR.fmt.full(r.lent), 'fr-num'], [FR.fmt.full(r.repaid), 'fr-num']]);
    return tr;
  }));
});

/* ---------- Controls: listen, set classes/values/hidden only ---------- */
function syncControls() {
  const p = P();
  document.querySelectorAll('select.fr-year').forEach((s) => { if (document.activeElement !== s) s.value = p.year; });
  document.querySelectorAll('.fr-seg button[data-scope]').forEach((b) => {
    const on = b.dataset.scope === p.scope; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
dash.onData(syncControls);
document.querySelectorAll('select.fr-year').forEach((s) => s.addEventListener('change', () => {
  FR.cat = null; dash.setParams({ year: s.value }); dash.draw('subtitle');
}));
document.querySelectorAll('.fr-seg button[data-scope]').forEach((b) => b.addEventListener('click', () => {
  FR.cat = null; dash.setParams({ scope: b.dataset.scope }); dash.draw('subtitle');
}));
document.querySelectorAll('button.fr-reset').forEach((b) => b.addEventListener('click', () => {
  FR.cat = null; dash.resetParams(); dash.draw('subtitle');
}));

FR.openTab = function (id) {
  document.querySelectorAll('.fr-tabs [role="tab"]').forEach((t) => {
    const on = t.dataset.tab === id; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('.fr-tabpanel').forEach((pn) => { pn.hidden = pn.id !== id; });
};
document.querySelectorAll('.fr-tabs [role="tab"]').forEach((t) => t.addEventListener('click', () => { FR.openTab(t.dataset.tab); dash.setLink(t.dataset.tab); }));
{ const id = location.hash.slice(1); const el = id && document.getElementById(id); if (el && el.classList.contains('fr-tabpanel')) FR.openTab(id); }
let printState = null;
window.addEventListener('beforeprint', () => {
  if (printState) return;
  printState = [...document.querySelectorAll('.fr-tabpanel')].map((pn) => [pn, pn.hidden]);
  printState.forEach(([pn]) => { pn.hidden = false; });
});
window.addEventListener('afterprint', () => {
  if (!printState) return; printState.forEach(([pn, h]) => { pn.hidden = h; }); printState = null;
});
