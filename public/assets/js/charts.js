/* Zentri mockups · small SVG charts (line + horizontal bar) with hover tooltip and table view.
   Palette: validated categorical slots 1–3 (see .viz in zentri.css). Text uses text tokens only. */
(function () {
  const ZC = (window.ZC = {});
  const ns = (w, h) => `<svg viewBox="0 0 ${w} ${h}" height="${h}" role="img">`;

  function shell(el, o, draw, table) {
    el.classList.add('viz');
    el.innerHTML = `<div class="viz-head">${o.title ? `<h4>${o.title}</h4>` : '<span></span>'}
      <button class="btn sm ghost" data-tbl>${U.icon('list', 'sm')} Table</button></div>
      ${o.legend ? `<div class="legend">${o.legend}</div>` : ''}<div data-plot></div><div data-table class="hidden"></div>`;
    const plot = U.$('[data-plot]', el), tbl = U.$('[data-table]', el);
    tbl.innerHTML = table;
    U.$('[data-tbl]', el).onclick = (e) => {
      const showing = tbl.classList.toggle('hidden');
      plot.classList.toggle('hidden', !showing);
      e.currentTarget.innerHTML = showing ? `${U.icon('list', 'sm')} Table` : `${U.icon('chart-column', 'sm')} Chart`;
    };
    const render = () => { const w = plot.clientWidth || el.clientWidth || 480; plot.innerHTML = draw(w); bindTip(plot, o, w); };
    render();
    if (window.ResizeObserver) { let last = 0; new ResizeObserver(() => { if (Math.abs(plot.clientWidth - last) > 4) { last = plot.clientWidth; render(); } }).observe(plot); }
  }

  function bindTip(plot, o, w) {
    const svg = U.$('svg', plot);
    if (!svg || !o._tip) return;
    let tip = U.$('.tip', plot);
    if (!tip) { tip = U.el('<div class="tip glass hidden"></div>'); plot.style.position = 'relative'; plot.appendChild(tip); }
    const cross = svg.querySelector('[data-cross]');
    svg.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * w, y = e.clientY - r.top;
      const res = o._tip(x, y);
      if (!res) { tip.classList.add('hidden'); if (cross) cross.setAttribute('opacity', 0); return; }
      tip.innerHTML = res.html;
      tip.classList.remove('hidden');
      const tx = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, (res.x / w) * r.width + 12));
      tip.style.left = tx + 'px';
      tip.style.top = Math.max(0, (res.y != null ? res.y : y) - 10) + 'px';
      if (cross && res.cx != null) { cross.setAttribute('x1', res.cx); cross.setAttribute('x2', res.cx); cross.setAttribute('opacity', 1); }
    });
    svg.addEventListener('pointerleave', () => { tip.classList.add('hidden'); if (cross) cross.setAttribute('opacity', 0); });
  }

  /* Line chart. o.series: [{name, data:[[x,y]], color, dash}] */
  ZC.line = (el, o) => {
    const H = o.height || 190, P = { l: 34, r: 74, t: 10, b: 24 };
    const xs = o.series.flatMap((s) => s.data.map((d) => d[0]));
    const xmin = o.xMin != null ? o.xMin : Math.min(...xs), xmax = o.xMax != null ? o.xMax : Math.max(...xs);
    const ymin = o.yMin || 0, ymax = o.yMax || 100;
    const yt = o.yTicks || [0, 25, 50, 75, 100];
    const fx = o.xFmt || ((v) => v), fy = o.yFmt || ((v) => v);
    o.legend = o.series.length > 1 ? o.series.map((s) => `<span><i class="${s.dash ? 'dash' : ''}" style="--c:${s.color}"></i>${U.esc(s.name)}</span>`).join('') : '';
    const table = `<table class="t"><tr><th>${o.xName || 'x'}</th>${o.series.map((s) => `<th class="r">${U.esc(s.name)}</th>`).join('')}</tr>` +
      [...new Set(xs)].sort((a, b) => a - b).map((x) => `<tr><td>${fx(x)}</td>${o.series.map((s) => { const d = s.data.find((q) => q[0] === x); return `<td class="r num">${d ? fy(d[1]) : '—'}</td>`; }).join('')}</tr>`).join('') + '</table>';
    let sx, sy;
    o._tip = (x) => {
      const v = xmin + ((x - P.l) / (sx(xmax) - P.l)) * (xmax - xmin);
      if (v < xmin - 0.5 || v > xmax + 0.5) return null;
      const rows = o.series.map((s) => {
        let best = null;
        s.data.forEach((d) => { if (!best || Math.abs(d[0] - v) < Math.abs(best[0] - v)) best = d; });
        return best && Math.abs(best[0] - v) <= (o.snap || 2) ? { s, d: best } : null;
      }).filter(Boolean);
      if (!rows.length) return null;
      const cx = sx(rows[0].d[0]);
      return { x: cx, cx, y: 0, html: `<div class="faint tiny">${fx(rows[0].d[0])}</div>` + rows.map((r) => `<div class="row between" style="gap:12px"><span class="row" style="gap:6px"><i style="width:10px;height:2px;background:${r.s.color};display:inline-block"></i>${U.esc(r.s.name)}</span><b class="num">${fy(r.d[1])}</b></div>`).join('') };
    };
    shell(el, o, (W) => {
      sx = (v) => P.l + ((v - xmin) / (xmax - xmin)) * (W - P.l - P.r);
      sy = (v) => P.t + (1 - (v - ymin) / (ymax - ymin)) * (H - P.t - P.b);
      let g = ns(W, H);
      yt.forEach((t) => { g += `<line x1="${P.l}" x2="${W - P.r}" y1="${sy(t)}" y2="${sy(t)}" stroke="var(--grid)"/><text x="${P.l - 6}" y="${sy(t)}" text-anchor="end" dominant-baseline="central" font-size="10" fill="var(--text-3)">${fy(t)}</text>`; });
      (o.xTicks || []).forEach((t) => { g += `<text x="${sx(t)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--text-3)">${fx(t)}</text>`; });
      g += `<line x1="${P.l}" x2="${W - P.r}" y1="${sy(ymin)}" y2="${sy(ymin)}" stroke="var(--axis)"/>`;
      if (o.marker) g += `<line x1="${sx(o.marker.x)}" x2="${sx(o.marker.x)}" y1="${P.t}" y2="${H - P.b}" stroke="var(--text-2)" stroke-dasharray="2 3"/><text x="${sx(o.marker.x) + 4}" y="${P.t + 8}" font-size="10" fill="var(--text-2)">${o.marker.label}</text>`;
      if (o.ref) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${sy(o.ref.y)}" y2="${sy(o.ref.y)}" stroke="var(--text-3)" stroke-dasharray="4 4"/><text x="${W - P.r + 6}" y="${sy(o.ref.y)}" dominant-baseline="central" font-size="10" fill="var(--text-3)">${o.ref.label}</text>`;
      o.series.forEach((s) => {
        const d = s.data.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join(' ');
        if (s.area) g += `<path d="${d} L${sx(s.data[s.data.length - 1][0])} ${sy(ymin)} L${sx(s.data[0][0])} ${sy(ymin)} Z" fill="${s.color}" opacity="0.1"/>`;
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`;
        const last = s.data[s.data.length - 1];
        g += `<circle cx="${sx(last[0])}" cy="${sy(last[1])}" r="4" fill="${s.color}" stroke="rgb(var(--glass-tint))" stroke-width="2"/>`;
        if (s.endLabel !== false) g += `<text x="${sx(last[0]) + 8}" y="${sy(last[1]) + (s.labelDy || 0)}" dominant-baseline="central" font-size="11" fill="var(--text-1)" font-weight="600">${fy(last[1])}<tspan fill="var(--text-2)" font-weight="400"> ${U.esc(s.short || s.name)}</tspan></text>`;
      });
      g += `<line data-cross x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="var(--text-2)" opacity="0"/>`;
      return g + `<rect x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent"/></svg>`;
    }, table);
  };

  /* Horizontal bars. o.data: [{label, value, note}] */
  ZC.bars = (el, o) => {
    const rowH = o.rowH || 28, bar = Math.min(16, rowH - 10), H = o.data.length * rowH + 6;
    const max = o.max || Math.max(...o.data.map((d) => d.value)) || 1;
    const fv = o.fmt || ((v) => v);
    const L = o.labelW || 90;
    const table = `<table class="t"><tr><th>${o.labelName || ''}</th><th class="r">${o.valueName || 'Value'}</th></tr>${o.data.map((d) => `<tr><td>${U.esc(d.label)}</td><td class="r num">${fv(d.value)}</td></tr>`).join('')}</table>`;
    let geo = [];
    o._tip = (x, y) => {
      const i = Math.floor((y - 3) / rowH);
      const d = o.data[i];
      if (!d) return null;
      return { x: geo[i] || x, y: i * rowH, html: `<div class="faint tiny">${U.esc(d.label)}</div><b class="num">${fv(d.value)}</b>${d.note ? `<div class="muted tiny">${U.esc(d.note)}</div>` : ''}` };
    };
    shell(el, o, (W) => {
      const sw = W - L - 56;
      let g = ns(W, H);
      geo = [];
      g += `<line x1="${L}" x2="${L}" y1="0" y2="${H}" stroke="var(--axis)"/>`;
      o.data.forEach((d, i) => {
        const y = i * rowH + (rowH - bar) / 2 + 3, w = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * sw), r = Math.min(4, w);
        geo.push(L + w);
        g += `<text x="${L - 8}" y="${y + bar / 2}" text-anchor="end" dominant-baseline="central" font-size="11" fill="var(--text-2)">${U.esc(d.label)}</text>`;
        if (w > 0) g += `<path d="M${L} ${y} H${L + w - r} Q${L + w} ${y} ${L + w} ${y + r} V${y + bar - r} Q${L + w} ${y + bar} ${L + w - r} ${y + bar} H${L} Z" fill="${d.color || o.color || 'var(--series-1)'}"/>`;
        g += `<text x="${L + w + 6}" y="${y + bar / 2}" dominant-baseline="central" font-size="11" fill="var(--text-1)" class="num">${fv(d.value)}</text>`;
      });
      return g + `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
    }, table);
  };
})();
