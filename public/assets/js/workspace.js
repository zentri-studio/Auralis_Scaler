/* Zentri mockups · Operation workspace controller.
   One controller drives all three concepts (body[data-concept] = a | b | c):
   A Quiet Cockpit · B Time Lens · C Command Space. Panels and drawers live in drawers.js (window.WD).
   Left toolbar = project tools (layers, versions, AI, status, schedule, RFIs | resources, documents, reports | project settings).
   Right toolbar = model tools (views, isolate, section, measure, markup, reset). */
(function () {
  const concept = document.body.dataset.concept || 'a';
  Z.setConcept(concept);
  const { $, $$, esc } = U;
  const I = U.icon;
  const role = Z.role();
  const me = Z.me();
  const W = (window.WS = { concept });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const byId = (id) => Z.byId[id];

  const S = {
    lens: 'progress', baseLens: 'progress', cursorW: Z.TODAY_W, ov: { insights: false, rfis: false, versions: false },
    side: null, bottom: null, layers: false, tags: [], sel: [], ctxLevel: null, clip: null, hidden: new Set(),
    chat: [], dismissed: new Set(), playing: false, card: null,
    paint: true, isolate: null, hiddenIds: new Set(), hiddenTypes: new Set(), secV: null, secBox: null,
    tool: null, meas: null, measures: [], notes: [],
  };
  W.S = S;

  /* ------------------------------------------------------------------ DOM */
  document.body.classList.add('ws', 'concept-' + concept);
  document.body.insertAdjacentHTML('beforeend', `
    <div class="scene"><canvas id="cv"></canvas><div class="overlay" id="ov"><svg id="lead"></svg></div></div>
    <div class="ws-ctx hud" id="ctx"></div>
    <div class="ws-tr glass chip-glass" id="tr"></div>
    <nav class="rail tools-l glass" id="rail" aria-label="Project tools"></nav>
    <nav class="rail tools-r glass" id="toolsR" aria-label="Model tools"></nav>
    <div class="flyout glass strong hidden" id="flyout"></div>
    <div class="toolhint glass chip-glass hidden" id="toolhint"></div>
    <aside class="side glass hidden" id="side"></aside>
    <section class="bottom glass hidden" id="bottom"></section>
    <aside class="layers glass hidden" id="layers"></aside>
    <div class="actionbar glass hidden" id="actionbar"></div>
    ${concept === 'c' ? '<div class="cspace" id="cspace"></div>' : '<div class="ws-bottom" id="wsb"></div>'}
  `);

  /* ---------------------------------------------------------------- Scene */
  const cv = $('#cv');
  const sc = new ZScene(cv, {
    elements: Z.elements, autoOrbit: concept === 'c',
    gridX: Z.GRID_X.map((t, i) => ({ t, v: i * 6 })), gridZ: Z.GRID_Z.map((t, i) => ({ t, v: i * 6 })),
  });
  W.scene = sc;
  const K0 = concept === 'c' ? 1.12 : 1.02;
  sc.fit(null, { instant: true, k: K0 });
  sc.cam.target[1] -= concept === 'b' ? 3.2 : 1.6;

  const CLAY = () => (ZTheme.mode() === 'dark' ? '#4A525E' : '#C9CED5');
  const SEQ = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95'];
  const openRfiEls = new Set(Z.rfis.filter((r) => r.status === 'Open').flatMap((r) => r.els));
  const snagEls = new Set(Z.snags.map((s) => s.el));
  const predicted = new Set(Z.taskById.T16.els);
  const maxCost = Math.max(...Z.elements.map((e) => e.cost));

  const LENSES = [
    { id: 'progress', label: 'Progress', legend: [['completed', 'Completed'], ['in-progress', 'In progress'], ['delayed', 'Delayed'], ['blocked', 'Blocked'], ['qa', 'Awaiting QA'], ['reopened', 'Reopened'], ['not-started', 'Not started']] },
    { id: 'plan', label: 'Plan vs actual', legend: [['completed', 'Done'], ['in-progress', 'Behind plan (dashed)'], ['qa', 'Ahead of plan'], ['not-started', 'Not due yet']] },
    { id: 'delays', label: 'Delays', legend: [['delayed', 'Late'], ['blocked', 'Blocked'], ['delayed', 'Predicted late (dashed)']] },
    { id: 'quality', label: 'Quality', legend: [['completed', 'QA passed'], ['qa', 'QA pending'], ['delayed', 'QA failed'], ['not-started', 'Not inspected']] },
    { id: 'issues', label: 'Issues & RFIs', legend: [['blocked', 'Open RFI'], ['delayed', 'Open snag']] },
    { id: 'cost', label: 'Cost 5D', legend: [] },
    { id: 'drawings', label: 'Drawings', legend: [] },
  ];
  const lensLabel = (id) => (LENSES.find((l) => l.id === id) || { label: id === 'heat' ? 'Crew heat' : id }).label;

  function cutAway(e) {
    if (S.hidden.has(e.level) || (S.clip != null && e.level > S.clip) || S.hiddenIds.has(e.id) || S.hiddenTypes.has(e.type)) return true;
    if (S.isolate && !S.isolate.has(e.id)) return true;
    if (S.secV && (S.secV.axis === 'x' ? e.c[0] : e.c[2]) > S.secV.v + 0.01) return true;
    const b = S.secBox;
    return !!(b && (e.c[0] < b[0] || e.c[0] > b[3] || e.c[1] < b[1] || e.c[1] > b[4] || e.c[2] < b[2] || e.c[2] > b[5]));
  }
  function styleFn(e) {
    if (cutAway(e)) return { hidden: true };
    if (S.ov.versions) {
      if (e.diff === 'added') return { status: 'completed' };
      if (e.diff === 'modified') return { status: 'in-progress' };
      if (e.diff === 'deleted') return { status: 'delayed', dashed: true };
      return { color: CLAY(), alpha: 0.55 };
    }
    if (!S.paint && S.lens === S.baseLens) return { color: CLAY() };
    switch (S.lens) {
      case 'progress':
        if (concept === 'b') { const s = Z.statusAt(e, S.cursorW); return { status: s.status, dashed: !!s.forecast }; }
        return { status: e.status };
      case 'plan': {
        const done = ['completed', 'qa', 'reopened'].includes(e.status);
        if (e.pf <= Z.TODAY_W) return done ? { status: 'completed' } : { status: 'in-progress', dashed: true };
        if (done || e.status !== 'not-started') return { status: 'qa' };
        return { glass: true };
      }
      case 'delays':
        if (e.status === 'delayed' || e.status === 'blocked') return { status: e.status };
        if (predicted.has(e.id)) return { status: 'delayed', dashed: true };
        return { color: CLAY() };
      case 'quality':
        return e.qa === 'passed' ? { status: 'completed' } : e.qa === 'pending' ? { status: 'qa' } : e.qa === 'failed' ? { status: 'delayed' } : { glass: true };
      case 'issues':
        if (openRfiEls.has(e.id)) return { status: 'blocked' };
        if (snagEls.has(e.id)) return { status: 'delayed' };
        return { color: CLAY() };
      case 'cost':
        return { color: SEQ[Math.min(5, Math.floor((e.cost / maxCost) * 6))] };
      case 'drawings':
        return { color: CLAY(), alpha: 0.85 };
      case 'heat': {
        const n = Z.zoneCrew[`L${e.level}-${e.zone}`];
        return n ? { color: SEQ[Math.min(5, 1 + Math.floor(n / 10))] } : { color: CLAY(), alpha: 0.6 };
      }
      default: return { status: e.status };
    }
  }
  sc.style = styleFn;

  /* drawing sheets laid on the ground (Drawings lens) */
  sc.under.push((ctx, s) => {
    if (S.lens !== 'drawings') return;
    const poly = (pts, fill, stroke, lw, dash) => {
      const P = pts.map((p) => s.proj(p));
      if (P.some((p) => !p)) return;
      ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      ctx.setLineDash(dash || []);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    };
    const dark = ZTheme.mode() === 'dark';
    const paper = dark ? 'rgba(220,228,240,0.10)' : 'rgba(255,255,255,0.75)', ink = dark ? 'rgba(220,228,240,0.45)' : 'rgba(40,50,65,0.45)';
    const sheet = (x0, z0, x1, z1, plan) => {
      poly([[x0, 0.03, z0], [x1, 0.03, z0], [x1, 0.03, z1], [x0, 0.03, z1]], paper, ink, 1);
      poly([[x1 - 7, 0.04, z1 - 2.6], [x1 - 0.6, 0.04, z1 - 2.6], [x1 - 0.6, 0.04, z1 - 0.6], [x1 - 7, 0.04, z1 - 0.6]], null, ink, 0.8);
      if (plan) {
        [0, 6, 12, 18, 24].forEach((x) => poly([[x + plan[0], 0.04, plan[1] - 1.5], [x + plan[0], 0.04, plan[1] + 13.5]], null, ink, 0.6, [4, 3]));
        [0, 6, 12].forEach((z) => poly([[plan[0] - 1.5, 0.04, plan[1] + z], [plan[0] + 25.5, 0.04, plan[1] + z]], null, ink, 0.6, [4, 3]));
        [0, 6, 12, 18, 24].forEach((x) => [0, 6, 12].forEach((z) => poly([[plan[0] + x - 0.35, 0.05, plan[1] + z - 0.35], [plan[0] + x + 0.35, 0.05, plan[1] + z - 0.35], [plan[0] + x + 0.35, 0.05, plan[1] + z + 0.35], [plan[0] + x - 0.35, 0.05, plan[1] + z + 0.35]], ink, null)));
      }
    };
    sheet(-4, -4, 28, 18, [0, 0]);
    sheet(32, -2, 62, 16, [34, 0.5]);
  });

  /* section planes and measurements, drawn over the model */
  const BB = sc.bounds(Z.elements);
  const levelTop = (l) => Math.max(...Z.elements.filter((e) => e.level === l).map((e) => e.box[4]));
  sc.over.push((ctx, s) => {
    const A = (a) => `rgba(${s.accent.join(',')},${a})`;
    const poly = (pts, fill, stroke, dash) => {
      const P = pts.map((q) => s.proj(q));
      if (P.some((q) => !q)) return;
      ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath();
      ctx.setLineDash(dash || []);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
    };
    const pad = 1.5, [x0, y0, z0, x1, y1, z1] = BB;
    if (S.clip != null) {
      const y = levelTop(S.clip) + 0.05;
      poly([[x0 - pad, y, z0 - pad], [x1 + pad, y, z0 - pad], [x1 + pad, y, z1 + pad], [x0 - pad, y, z1 + pad]], A(0.07), A(0.75), [6, 4]);
    }
    if (S.secV) {
      const v = S.secV.v;
      if (S.secV.axis === 'x') poly([[v, y0, z0 - pad], [v, y0, z1 + pad], [v, y1 + 1, z1 + pad], [v, y1 + 1, z0 - pad]], A(0.07), A(0.75), [6, 4]);
      else poly([[x0 - pad, y0, v], [x1 + pad, y0, v], [x1 + pad, y1 + 1, v], [x0 - pad, y1 + 1, v]], A(0.07), A(0.75), [6, 4]);
    }
    if (S.secBox) {
      const [a, b, c, d, e, f] = S.secBox;
      [[[a, b, c], [d, b, c], [d, b, f], [a, b, f]], [[a, e, c], [d, e, c], [d, e, f], [a, e, f]], [[a, b, c], [a, e, c], [a, e, f], [a, b, f]], [[d, b, c], [d, e, c], [d, e, f], [d, b, f]]]
        .forEach((q) => poly(q, null, A(0.8), [5, 4]));
    }
    const dot = (q, r) => { ctx.setLineDash([]); ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fillStyle = A(1); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = s.dark ? '#1b1f26' : '#fff'; ctx.stroke(); };
    S.measures.forEach((m) => {
      const a = s.proj(m.a), b = s.proj(m.b);
      if (!a || !b) return;
      ctx.setLineDash([6, 4]); ctx.lineWidth = 1.6; ctx.strokeStyle = A(0.95);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      dot(a, 4); dot(b, 4);
      const dx = m.b[0] - m.a[0], dy = m.b[1] - m.a[1], dz = m.b[2] - m.a[2];
      const t1 = Math.hypot(dx, dy, dz).toFixed(2) + ' m', t2 = `Δx ${Math.abs(dx).toFixed(2)}  Δy ${Math.abs(dy).toFixed(2)}  Δz ${Math.abs(dz).toFixed(2)}`;
      ctx.font = `600 12px ${s.font}`; const w1 = ctx.measureText(t1).width;
      ctx.font = `10px ${s.font}`; const w2 = ctx.measureText(t2).width;
      const w = Math.max(w1, w2) + 18, h = 36, mx = (a[0] + b[0]) / 2 - w / 2, my = (a[1] + b[1]) / 2 - h - 8;
      ctx.setLineDash([]); ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(mx, my, w, h, 8); else ctx.rect(mx, my, w, h);
      ctx.fillStyle = s.dark ? 'rgba(30,34,41,0.94)' : 'rgba(255,255,255,0.94)'; ctx.fill(); ctx.strokeStyle = A(0.6); ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = `rgba(${s.ink.join(',')},1)`; ctx.font = `600 12px ${s.font}`; ctx.fillText(t1, mx + 9, my + 15);
      ctx.fillStyle = `rgba(${s.ink2.join(',')},1)`; ctx.font = `10px ${s.font}`; ctx.fillText(t2, mx + 9, my + 29);
    });
    if (S.meas) { const a = s.proj(S.meas); if (a) dot(a, 5); }
  });

  /* ------------------------------------------------------- Overlays (tags, card) */
  const ov = $('#ov');
  function anchorOf(ids) {
    const els = ids.map(byId).filter(Boolean);
    if (!els.length) return [12, 10, 6];
    const bb = sc.bounds(els);
    return [(bb[0] + bb[3]) / 2, bb[4] + 0.3, (bb[2] + bb[5]) / 2];
  }
  function setTags(list) {
    S.tags.forEach((t) => t.node.remove());
    S.tags = (list || []).map((t) => {
      const node = U.el(`<div class="t3 ${t.cls || ''}"><div class="glass">${t.html}</div></div>`);
      if (t.fn) node.onclick = (ev) => { ev.stopPropagation(); t.fn(); };
      ov.appendChild(node);
      return Object.assign({}, t, { node, anchor: t.anchor || anchorOf(t.ids || []) });
    });
    sc.request();
  }
  W.setTags = setTags;

  function placeOverlays() {
    let svg = '';
    S.tags.forEach((t) => {
      const p = sc.project(t.anchor);
      if (!p || p.x < -40 || p.x > innerWidth + 40 || p.y < 0) { t.node.style.display = 'none'; return; }
      t.node.style.display = '';
      t.node.style.left = p.x + 'px';
      t.node.style.top = p.y + 'px';
      svg += `<circle cx="${p.x}" cy="${p.y}" r="2.5" class="anchor"/><line x1="${p.x}" y1="${p.y}" x2="${p.x}" y2="${p.y - 30}" class="leader"/>`;
    });
    S.notes.forEach((t) => {
      const p = sc.project(t.anchor);
      if (!p || cutAway(byId(t.id))) { t.node.style.display = 'none'; return; }
      t.node.style.display = '';
      t.node.style.left = p.x + 'px';
      t.node.style.top = p.y + 'px';
      svg += `<circle cx="${p.x}" cy="${p.y}" r="3" class="anchor"/><line x1="${p.x}" y1="${p.y}" x2="${p.x}" y2="${p.y - 30}" class="leader"/>`;
    });
    const below = sc.cam.pitch < 0;
    if (sc.o.grid === below) { sc.o.grid = !below; sc.o.shadow = !below; sc.request(); }
    const anchored = S.card || S.ans;
    if (anchored && anchored.node.isConnected) {
      const p = sc.project(anchored.anchor);
      if (p) {
        const n = anchored.node, w = n.offsetWidth, h = n.offsetHeight;
        const leftLimit = 84 + (S.side ? (S.side.def.wide ? Math.min(600, innerWidth * 0.46) : 380) + 16 : S.layers ? 366 : 0);
        const rightLimit = innerWidth - 80;
        let x = p.x + 60, y = p.y - h / 2 - 30;
        if (x + w > rightLimit) x = p.x - 60 - w;
        x = clamp(x, leftLimit, rightLimit - w);
        y = clamp(y, 130, innerHeight - h - (concept === 'c' ? 200 : concept === 'b' ? 330 : 170));
        n.style.left = x + 'px';
        n.style.top = y + 'px';
        const ex = x > p.x ? x : x + w, ey = clamp(p.y, y + 16, y + h - 16);
        svg += `<circle cx="${p.x}" cy="${p.y}" r="3" class="anchor"/><path d="M${p.x} ${p.y} L${ex} ${ey}" class="leader"/>`;
      }
    }
    $('#lead').innerHTML = svg;
  }
  sc.on('render', placeOverlays);

  /* ------------------------------------------------------- Highlight & selection */
  function highlight(ids, o) {
    o = o || {};
    sc.setFocus(ids && ids.length ? ids : null);
    if (o.fly !== false && ids && ids.length) sc.fit(ids, { k: o.k || 1.35, pitch: o.pitch });
    setTags(o.tags || []);
    if (ids && ids.length) setCtxLevel(byId(ids[0]).level, true);
  }
  function clearHighlight() { sc.setFocus(null); setTags([]); }
  W.highlight = highlight;
  W.clearHighlight = clearHighlight;

  function select(ids, o) {
    S.sel = ids.slice();
    sc.setSelection(S.sel);
    hideAns();
    if (S.sel.length === 1) showCard(byId(S.sel[0]));
    else hideCard();
    renderActionBar();
    if (S.sel.length) setCtxLevel(byId(S.sel[0]).level, true, S.sel.length === 1 ? byId(S.sel[0]) : null);
    if (o && o.fly && S.sel.length) sc.fit(S.sel, { k: S.sel.length === 1 ? 5 : 1.4 });
  }
  W.select = select;

  sc.on('click', (el, ev) => {
    if (S.tool === 'measure') { if (el) measureClick(el); return; }
    if (S.tool === 'markup') { if (el) markupClick(el); return; }
    if (!el) { if (S.sel.length || S.card) { select([]); } else if (sc.focus) { clearHighlight(); setCtxLevel(null); } return; }
    if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
      const i = S.sel.indexOf(el.id);
      if (i >= 0) S.sel.splice(i, 1); else S.sel.push(el.id);
      select(S.sel);
    } else select([el.id]);
  });

  /* ------------------------------------------------------------ Spatial card (S06) */
  function checklist(e) {
    if (!e.items) {
      const t = Z.templates[e.type];
      const items = t.items.slice();
      if (e.status === 'reopened') items.push({ name: 'Fire sealant (new item)', w: 10, photo: true, isNew: true });
      const total = items.reduce((a, b) => a + b.w, 0);
      let acc = 0, stop = false;
      e.items = items;
      e.ticks = items.map((it) => { if (!stop && acc + it.w <= (e.pct / 100) * total + 0.01) { acc += it.w; return true; } stop = true; return false; });
    }
    return { items: e.items, ticks: e.ticks };
  }
  W.checklist = checklist;
  function pctOf(e) { const { items, ticks } = checklist(e); const tot = items.reduce((a, b) => a + b.w, 0); return Math.round((items.reduce((a, it, i) => a + (ticks[i] ? it.w : 0), 0) / tot) * 100); }

  function toggleTick(e, i, val) {
    const { items, ticks } = checklist(e);
    ticks[i] = val == null ? !ticks[i] : val;
    const pct = pctOf(e);
    const tmpl = Z.templates[e.type];
    let st = e.status;
    if (pct === 100) st = tmpl.requiresQA ? 'qa' : 'completed';
    else if (pct === 0) st = e.status === 'blocked' ? 'blocked' : 'not-started';
    else if (!['delayed', 'blocked'].includes(e.status)) st = 'in-progress';
    e.status = st;
    e.pct = pct;
    Z.saveChanges([{ ids: [e.id], to: st, pct, src: 'Manual', when: 'just now' }]);
    U.toast(`${esc(e.label)} · ${esc(items[i].name)} ${ticks[i] ? 'ticked' : 'unticked'} · ${pct}%${st === 'qa' ? ' · Awaiting QA sign-off' : ''}`, { icon: ticks[i] ? 'circle-check' : 'rotate-ccw' });
    sc.request();
    if (S.card) showCard(e);
  }
  W.toggleTick = toggleTick;

  function successorText(e) {
    if (e.status === 'blocked') { const r = Z.rfis.find((x) => x.els.includes(e.id) && x.status === 'Open'); return r ? `Blocked by ${r.id} · ${r.court}` : 'Blocked'; }
    const t = Z.taskById[e.task];
    if (!t || !(e.status === 'delayed' || (t.critical && e.status !== 'completed' && Z.taskStatus(t) === 'delayed'))) return '';
    const succ = Z.tasks.find((x) => (x.preds || []).includes(t.id));
    return succ ? `${e.delay || 'Late'} · delays ${succ.name}` : '';
  }

  function showCard(e) {
    hideCard();
    const { items, ticks } = checklist(e);
    const next = items.findIndex((_, i) => !ticks[i]);
    const dep = successorText(e);
    const rfis = S.ov.rfis ? Z.rfis.filter((r) => r.els.includes(e.id)) : [];
    const ins = S.ov.insights ? Z.insights.filter((x) => x.els.includes(e.id)) : [];
    const node = U.el(`<div class="scard glass anim-in" role="dialog" aria-label="${esc(e.label)}">
      <div class="head"><div class="grow"><div class="title">${esc(e.label)}</div><div class="faint tiny">${e.ifc} · ${esc(e.material)} · ${esc(e.zone)}</div></div>
        <button class="icon-btn sm" data-x title="Close">${I('x', 'sm')}</button></div>
      <div class="row between" style="margin-top:8px">
        <div class="col" style="gap:4px">${U.status(e.status)}<span class="faint small">${e.reopened ? 'New checklist item added' : Z.taskById[e.task] ? esc(Z.taskById[e.task].name) : ''}</span></div>
        <div data-ring>${U.checkRing(items, ticks, { size: 58 })}</div>
      </div>
      ${dep ? `<div class="dep">${I('triangle-alert', 'sm')}<span>${esc(dep)}</span></div>` : ''}
      ${next >= 0 ? `<div class="next"><span class="small"><span class="faint">Next:</span> ${esc(items[next].name)}${items[next].qa ? ' <span class="tag">QA</span>' : ''}</span><button class="btn sm primary" data-done>${I('check', 'sm')} Done</button></div>`
        : `<div class="next"><span class="small">${e.status === 'qa' ? 'All items done · waiting for QA sign-off' : 'All checklist items done'}</span></div>`}
      ${rfis.length || ins.length ? `<div class="badges">${rfis.map((r) => `<button class="chip sm" data-rfi="${r.id}">${I('circle-help', 'sm')}${r.id}</button>`).join('')}${ins.map((x) => `<button class="chip sm" data-ins="${x.id}">${I('sparkles', 'sm')}${esc(x.type)}</button>`).join('')}</div>` : ''}
      <div class="foot">
        <button class="btn sm ghost" data-voice>${I('mic', 'sm')} Voice</button>
        <a class="btn sm ghost" href="capture.html?ctx=${e.id}">${I('camera', 'sm')} Photo</a>
        <div class="grow"></div>
        <button class="btn sm ghost" data-more>More ${I('chevron-right', 'sm')}</button>
      </div></div>`);
    ov.appendChild(node);
    S.card = { node, anchor: e.top.slice(), id: e.id };
    $('[data-x]', node).onclick = () => select([]);
    $$('[data-i]', node).forEach((p) => (p.onclick = () => toggleTick(e, +p.dataset.i)));
    const d = $('[data-done]', node);
    if (d) d.onclick = () => toggleTick(e, next, true);
    $('[data-voice]', node).onclick = (ev) => voiceNote(e, ev.currentTarget);
    $('[data-more]', node).onclick = () => openSide('detail', { id: e.id });
    $$('[data-rfi]', node).forEach((b) => (b.onclick = () => openSide('rfis', { id: b.dataset.rfi })));
    $$('[data-ins]', node).forEach((b) => (b.onclick = () => openSide('insights', { id: b.dataset.ins })));
    sc.request();
  }
  function hideCard() { if (S.card) { S.card.node.remove(); S.card = null; sc.request(); } }
  async function voiceNote(e, btn) {
    if (window.ZV) { ZV.toggle({ el: e }); return; }
    btn.innerHTML = `<span class="wave"><i></i><i></i><i></i><i></i><i></i></span> Listening`;
    await U.sleep(1600);
    btn.innerHTML = `${I('mic', 'sm')} Voice`;
    U.toast(`Voice note added to ${esc(e.label)}: “Shuttering checked, waiting for bar benders.”`, { icon: 'audio-lines' });
  }

  /* ------------------------------------------------------- Bulk actions (S07) */
  function renderActionBar() {
    const bar = $('#actionbar');
    if (S.sel.length < 2) { bar.classList.add('hidden'); return; }
    const ids = S.sel.join(',');
    const levels = [...new Set(S.sel.map((id) => Z.LSHORT[byId(id).level]))].join(', ');
    bar.innerHTML = `<span class="chip sm on">${S.sel.length} selected · ${levels}</span>
      <a class="btn sm primary" href="review.html?src=layers&to=completed&ids=${ids}">${I('check', 'sm')} Mark completed</a>
      <button class="btn sm" data-pct>Set %</button>
      <a class="btn sm" href="review.html?src=layers&to=in-progress&pct=50&ids=${ids}">In progress</a>
      <a class="btn sm" href="review.html?src=layers&to=not-started&pct=0&ids=${ids}">Not started</a>
      <button class="btn sm ghost" data-more>${I('ellipsis', 'sm')}</button>
      <button class="icon-btn sm" data-x title="Clear selection">${I('x', 'sm')}</button>`;
    bar.classList.remove('hidden');
    $('[data-x]', bar).onclick = () => select([]);
    $('[data-pct]', bar).onclick = (ev) => U.menu(ev.currentTarget, [25, 50, 75].map((p) => ({ label: p + '%', href: `review.html?src=layers&to=in-progress&pct=${p}&ids=${ids}` })), { up: true, align: 'left' });
    $('[data-more]', bar).onclick = (ev) => U.menu(ev.currentTarget, [
      { icon: 'list-checks', label: 'Apply checklist template', fn: () => U.toast('Template “' + Z.templates[byId(S.sel[0]).type].name + '” applied to ' + S.sel.length + ' elements') },
      { icon: 'calendar-range', label: 'Assign to task', fn: () => openBottom('schedule', { tab: 'gantt' }) },
      { icon: 'map-pin', label: 'Create zone from selection', fn: () => U.toast('Zone “Custom zone 1” created · ' + S.sel.length + ' elements') },
      { icon: 'bookmark', label: 'Save selection as set', fn: () => U.toast('Saved as set “Selection ' + new Date().getHours() + ':' + String(new Date().getMinutes()).padStart(2, '0') + '”') },
    ], { up: true });
  }

  /* -------------------------------------------------------------- Context (HUD) */
  function setCtxLevel(level, keep, el) { S.ctxLevel = level; S.ctxEl = el || null; renderCtx(); }
  /* Status colours: legend groups per "colour by" option. Flagged = blocked + reopened + QA failed. */
  const DONE = ['completed', 'qa', 'reopened'];
  const LEG = {
    progress: [
      ['completed', 'Completed', (e) => e.status === 'completed'],
      ['in-progress', 'In progress', (e) => e.status === 'in-progress' || e.status === 'qa'],
      ['delayed', 'Delayed', (e) => e.status === 'delayed'],
      ['blocked', 'Flagged', (e) => e.status === 'blocked' || e.status === 'reopened' || e.qa === 'failed'],
      ['not-started', 'Not started', (e) => e.status === 'not-started'],
    ],
    plan: [
      ['completed', 'Done', (e) => e.pf <= Z.TODAY_W && DONE.includes(e.status)],
      ['in-progress', 'Behind plan', (e) => e.pf <= Z.TODAY_W && !DONE.includes(e.status)],
      ['qa', 'Ahead of plan', (e) => e.pf > Z.TODAY_W && e.status !== 'not-started'],
      ['not-started', 'Not due yet', (e) => e.pf > Z.TODAY_W && e.status === 'not-started'],
    ],
    delays: [
      ['delayed', 'Late', (e) => e.status === 'delayed'],
      ['blocked', 'Blocked', (e) => e.status === 'blocked'],
      ['delayed', 'Predicted late', (e) => predicted.has(e.id) && !['delayed', 'blocked'].includes(e.status)],
    ],
    quality: [
      ['completed', 'QA passed', (e) => e.qa === 'passed'],
      ['qa', 'QA pending', (e) => e.qa === 'pending'],
      ['delayed', 'QA failed', (e) => e.qa === 'failed'],
      ['not-started', 'Not inspected', (e) => !e.qa],
    ],
  };
  const COLOR_BY = [['progress', 'Status'], ['plan', 'Plan vs actual'], ['delays', 'Delays'], ['quality', 'Quality']];
  const TEMP_NOTE = { cost: 'Cost 5D · darker = higher cost per element', heat: 'Crew density · darker = more people', drawings: 'Drawing sheets laid under the model' };
  function renderCtx() {
    const ctx = $('#ctx');
    const b = ZTheme.brand();
    const home = `<a class="home" href="projects.html" title="All projects">${b.logo ? `<img src="${b.logo}" alt="">` : I('cuboid')}</a>`;
    const lvl = S.ctxLevel;
    const line2 = lvl != null
      ? `<span class="num">${Z.LEVELS[lvl]} · ${Z.levelPct(lvl)}% done</span>${S.ctxEl ? `<span class="faint">· ${esc(S.ctxEl.name)}</span>` : ''}<button class="clr" data-clr title="Back to the whole building">${I('x', 'sm')}</button>`
      : `<span class="status"><i class="dot s-in-progress"></i>At risk · 3 days</span><span class="num">${Z.overallPct()}% done · plan ${Z.plannedPct(Z.TODAY_W)}%</span>`;
    let strip = '';
    if (S.ov.versions) {
      strip = `<span class="cb">${I('git-compare', 'sm')} Comparing v2 ↔ v3</span><span class="vsep"></span>${[['completed', 'Added', Z.diff.added], ['in-progress', 'Modified', Z.diff.modified], ['delayed', 'Deleted', Z.diff.deleted]].map(([st, l, n]) => `<span class="li"><i class="dot ${Z.STATUS_CLASS[st]}"></i>${l} <b class="num">${n}</b></span>`).join('')}<button class="li" data-diffoff>${I('x', 'sm')} Stop comparing</button>`;
    } else if (TEMP_NOTE[S.lens]) {
      strip = `<span class="cb">${esc(lensLabel(S.lens))}</span><span class="vsep"></span><span class="li">${TEMP_NOTE[S.lens]}</span><button class="li" data-back>${I('x', 'sm')} Back to status</button>`;
    } else if (S.paint && LEG[S.lens]) {
      strip = `<button class="cb" data-cb title="Colour the model by">${esc(COLOR_BY.find((c) => c[0] === S.lens)[1])} ${I('chevron-down', 'sm')}</button><span class="vsep"></span>`
        + LEG[S.lens].map((g, i) => `<button class="li" data-li="${i}" title="Isolate"><i class="dot ${Z.STATUS_CLASS[g[0]]}"></i>${g[1]} <b class="num">${Z.elements.filter(g[2]).length}</b></button>`).join('')
        + (S.lens === 'quality' ? `<button class="li" data-qa>${I('shield-check', 'sm')} Inspections & snags</button>` : '');
    }
    ctx.innerHTML = `<div class="l1">${home}<button class="pname" data-pname title="Project and model">${esc(Z.project.name)} · ${esc(Z.project.building)}${I('chevron-down', 'sm')}</button></div>
      <div class="l2">${line2}</div>${strip ? `<div class="legend-strip glass chip-glass">${strip}</div>` : ''}`;
    $('[data-pname]', ctx).onclick = (ev) => U.menu(ev.currentTarget, [
      { header: 'Model file' },
      { icon: 'box', label: 'RR_TowerA_v3.ifc', hint: 'Rev C · active', fn: () => toggleOverlay('versions', true) },
      { icon: 'git-compare', label: 'Model versions', fn: () => toggleOverlay('versions', true) },
      { icon: 'settings', label: 'Project settings', fn: () => openSide('project') },
      'sep',
      { icon: 'building-2', label: 'All projects', href: 'projects.html' },
    ], { align: 'left' });
    const clr = $('[data-clr]', ctx);
    if (clr) clr.onclick = () => { select([]); clearHighlight(); setCtxLevel(null); sc.fit(null, { k: K0 }); };
    const cb = $('[data-cb]', ctx);
    if (cb) cb.onclick = () => U.menu(cb, [{ header: 'Colour the model by' }, ...COLOR_BY.map(([id, l]) => ({ label: l, on: S.lens === id, fn: () => setLens(id) })), 'sep', { icon: 'shield-check', label: 'QA inspections & snags', fn: () => openSide('quality') }], { align: 'left' });
    $$('[data-li]', ctx).forEach((bt) => (bt.onclick = () => {
      const g = LEG[S.lens][+bt.dataset.li];
      const ids = Z.elements.filter(g[2]).map((e) => e.id);
      if (ids.length) highlight(ids, { tags: [{ ids, html: `<span class="status"><i class="dot ${Z.STATUS_CLASS[g[0]]}"></i>${esc(g[1])}</span><span class="faint num">${ids.length}</span>` }] });
      else U.toast(`No elements are ${g[1].toLowerCase()} right now`, { icon: 'info' });
    }));
    const qa = $('[data-qa]', ctx);
    if (qa) qa.onclick = () => openSide('quality');
    const bk = $('[data-back]', ctx);
    if (bk) bk.onclick = () => setLens(LEG[S.baseLens] ? S.baseLens : 'progress');
    const df = $('[data-diffoff]', ctx);
    if (df) df.onclick = () => { if (S.side && S.side.kind === 'versions') toggleOverlay('versions', false); else setDiff(false); };
  }
  function resetView() {
    select([]); clearHighlight(); hideAns();
    if (S.ov.versions) toggleOverlay('versions', false);
    setTool(null); closeFlyout();
    S.clip = null; S.secV = null; S.secBox = null; S.isolate = null; S.measures = [];
    S.hidden.clear(); S.hiddenIds.clear(); S.hiddenTypes.clear();
    S.paint = true;
    setLens('progress');
    setCtxLevel(null); sc.fit(null, { k: K0, yaw: -0.72, pitch: 0.42 });
    syncRail(); syncBim();
    if (S.layers) renderLayers();
  }
  W.resetView = resetView;
  function isolateLevel(l) {
    select([]);
    const ids = Z.elements.filter((e) => e.level === l).map((e) => e.id);
    highlight(ids, { k: 1.25, tags: [{ ids, html: `<b>${Z.LEVELS[l]}</b><span class="faint num">${Z.levelPct(l)}%</span>` }] });
    setCtxLevel(l);
  }
  W.isolateLevel = isolateLevel;

  function setLens(id, temp) {
    S.lens = id;
    if (!temp) S.baseLens = id;
    if (id === 'drawings') {
      setTags([{ anchor: [-2, 0.2, 16.5], html: `${I('file-text', 'sm')} S-204 · Level 4 slab reinforcement · Rev C`, fn: () => (location.href = 'drawing.html?no=S-204') },
        { anchor: [46, 0.2, 15], html: `${I('file-text', 'sm')} A-310 · Wall sections · Rev C`, fn: () => (location.href = 'drawing.html?no=A-310') }]);
      sc.fit(null, { k: 1.5, pitch: 0.75 });
    } else if (S.tags.some((t) => /S-204/.test(t.html))) setTags([]);
    sc.request();
    renderCtx();
  }
  W.setLens = setLens;

  /* ------------------------------------------------------------- Top right */
  function renderTR() {
    const tr = $('#tr');
    tr.innerHTML = `<button class="icon-btn" data-search title="Search elements, tasks, drawings">${I('search')}</button>
      <button class="icon-btn" data-bell title="Notifications">${I('bell')}<i style="position:absolute;top:8px;right:9px;width:7px;height:7px;border-radius:50%;background:var(--status-delayed)"></i></button>
      <button class="icon-btn" data-more title="View tools">${I('ellipsis')}</button>${U.avatar()}`;
    U.bindAvatar(tr);
    $('[data-search]', tr).onclick = () => focusInput('Search elements, tasks, drawings…');
    $('[data-bell]', tr).onclick = (ev) => U.menu(ev.currentTarget, [
      { header: 'Notifications' },
      { icon: 'circle-help', label: 'RFI-015 due tomorrow', hint: 'Structural', fn: () => openSide('rfis', { id: 'RFI-015' }) },
      { icon: 'git-compare', label: 'Model v3 uploaded · 3 decisions', fn: () => toggleOverlay('versions', true) },
      { icon: 'file-text', label: 'DPR 18 Nov awaits approval', fn: () => openSide('documents', { tab: 'approvals' }) },
      { icon: 'triangle-alert', label: 'Rebar runs short in 4 days', fn: () => openSide('resources', { tab: 'boq' }) },
    ]);
    $('[data-more]', tr).onclick = (ev) => U.menu(ev.currentTarget, [
      { header: 'Layout (mockup)' },
      { label: 'A · Quiet Cockpit', on: concept === 'a', href: 'workspace-a.html' },
      { label: 'B · Time Lens', on: concept === 'b', href: 'workspace-b.html' },
      { label: 'C · Command Space', on: concept === 'c', href: 'workspace-c.html' },
      'sep',
      { icon: 'bookmark', label: 'Save view as preset', fn: savePreset },
      { icon: 'link', label: 'Copy link to this view', fn: () => U.toast('Link copied · opens Tower A with this camera, colours and selection', { icon: 'link' }) },
    ]);
  }

  /* ------------------------------------------------------------------ Rail */
  const RAIL = [
    { id: 'layers', icon: 'layers', label: 'Layers', sub: 'disciplines, categories, levels, zones' },
    { id: 'versions', icon: 'git-compare', label: 'Model versions', sub: 'revisions, branches, compare', ov: true },
    { id: 'insights', icon: 'sparkles', label: 'AI insights', sub: 'risks, bottlenecks, action queue', ov: true, badge: () => Z.insights.filter((x) => !S.dismissed.has(x.id)).length },
    { id: 'status', icon: 'paint-bucket', label: 'Status colours', sub: 'one click on / off', toggle: true },
    { id: 'schedule', icon: 'calendar-range', label: 'Schedule', sub: '4D Gantt, taskboard, delays', where: 'bottom' },
    { id: 'rfis', icon: 'circle-help', label: 'RFIs', sub: 'open issues, ball in court', ov: true, badge: () => Z.rfis.filter((r) => r.status === 'Open').length },
    'sep',
    { id: 'resources', icon: 'package', label: 'Resources', sub: 'BOQ, materials, manpower', where: 'side' },
    { id: 'documents', icon: 'file-text', label: 'Documents', sub: 'sheets, submittals, approvals', where: 'side' },
    { id: 'reports', icon: 'chart-column', label: 'Reports', sub: 'DPR, analytics, library', where: 'bottom' },
    'sep',
    { id: 'project', icon: 'settings', label: 'Project settings', sub: 'sync, permissions', where: 'side' },
  ];
  function renderRail() {
    const rail = $('#rail');
    rail.innerHTML = RAIL.map((r) => (r === 'sep' ? '<div class="sep"></div>'
      : `<button class="icon-btn" data-r="${r.id}" aria-label="${r.label}">${I(r.icon)}${r.badge ? `<span class="badge num" data-badge="${r.id}"></span>` : ''}<span class="tip glass"><b>${r.label}</b>${r.sub ? `<span class="faint"> · ${r.sub}</span>` : ''}</span></button>`)).join('');
    $$('[data-r]', rail).forEach((b) => (b.onclick = () => {
      const r = RAIL.find((x) => x.id === b.dataset.r);
      if (r.id === 'layers') { if (S.layers) closeLayers(); else openLayers(); return; }
      if (r.toggle) { setPaint(!S.paint); return; }
      if (r.ov) {
        if (S.side && S.side.kind === r.id) toggleOverlay(r.id, false);
        else toggleOverlay(r.id, true);
      } else if (r.where === 'bottom') { if (S.bottom && S.bottom.kind === r.id) closeBottom(); else openBottom(r.id); }
      else if (S.side && S.side.kind === r.id) closeSide(); else openSide(r.id);
    }));
    syncRail();
  }
  function syncRail() {
    $$('#rail [data-r]').forEach((b) => {
      const id = b.dataset.r;
      const open = (S.side && S.side.kind === id) || (S.bottom && S.bottom.kind === id) || (id === 'layers' && S.layers);
      b.classList.toggle('on', !!open);
      b.classList.toggle('ov', !open && !!S.ov[id]);
      if (id === 'status') { b.classList.toggle('lit', S.paint); b.setAttribute('aria-pressed', S.paint); }
    });
    RAIL.forEach((r) => {
      if (!r.badge) return;
      const n = r.badge(), el = $(`[data-badge="${r.id}"]`);
      if (el) { el.textContent = n; el.style.display = n ? '' : 'none'; }
    });
  }
  function setPaint(on) {
    S.paint = on;
    if (on && !LEG[S.lens] && !TEMP_NOTE[S.lens]) setLens('progress');
    sc.request(); renderCtx(); syncRail();
    U.toast(on ? 'Status colours on' : 'Status colours off · model shown neutral', { icon: 'paint-bucket', ms: 1800 });
  }
  W.setPaint = setPaint;
  function setDiff(on) { S.ov.versions = on; sc.request(); renderCtx(); syncRail(); }
  W.setDiff = setDiff;

  /* Overlay toggles (S23 RFIs, S26 insights, S27 versions): stack on the model; one panel at a time. */
  function toggleOverlay(id, on, arg) {
    S.ov[id] = on;
    refreshOverlays();
    if (on) openSide(id, arg || {});
    else if (S.side && S.side.kind === id) closeSide();
    syncRail();
    renderCtx();
    if (S.card) showCard(byId(S.card.id));
  }
  W.toggleOverlay = toggleOverlay;
  function refreshOverlays() {
    const tags = [];
    if (S.ov.insights) Z.insights.filter((x) => !S.dismissed.has(x.id)).slice(0, 3).forEach((x) => tags.push({ cls: 'ins', anchor: byId(x.anchor).top, html: `<span class="spark">${I('sparkles', 'sm')}</span>${esc(x.type)} · ${esc(x.sev)}`, fn: () => openSide('insights', { id: x.id }) }));
    if (S.ov.rfis) Z.rfis.filter((r) => r.status !== 'Closed').forEach((r) => tags.push({ cls: 'pin', anchor: byId(r.anchor).top, html: `${I('circle-help', 'sm')}${r.id}<span class="faint">${r.status === 'Open' ? esc(r.court) : 'Answered'}</span>`, fn: () => openSide('rfis', { id: r.id }) }));
    setTags(tags);
    sc.request();
    syncRail();
    refreshPresets();
  }
  W.refreshOverlays = refreshOverlays;

  /* --------------------------------------------------------- Side & bottom */
  function container(root, st) {
    const d = st.def;
    root.innerHTML = `<div class="sh">${d.icon ? I(d.icon) : ''}<h3 class="grow ellipsis">${d.title}</h3>${d.actions || ''}<button class="icon-btn sm" data-close title="Close">${I('x', 'sm')}</button></div>
      ${d.tabs ? `<div class="tabs" style="padding:0 14px">${d.tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === st.tab ? 'on' : ''}">${t.label}</button>`).join('')}</div>` : ''}
      <div class="sb">${d.render(st.tab)}</div>`;
    $$('[data-tab]', root).forEach((b) => (b.onclick = () => { st.tab = b.dataset.tab; if (d.onTab) d.onTab(st.tab); container(root, st); }));
    $('[data-close]', root).onclick = () => (root.id === 'side' ? closeSide(true) : closeBottom());
    if (d.bind) d.bind($('.sb', root), st.tab, root);
  }
  function openSide(kind, arg) {
    arg = arg || {};
    if (S.bottom) closeBottom();
    if (S.layers) closeLayers();
    if (S.side) closeSide();
    const def = WD[kind](W, arg);
    S.side = { kind, def, tab: arg.tab || def.startTab || (def.tabs ? def.tabs[0].id : null) };
    const side = $('#side');
    side.className = 'side glass anim-in' + (def.wide ? ' wide' : '');
    container(side, S.side);
    if (def.onOpen) def.onOpen(S.side.tab);
    syncRail();
    sc.request();
  }
  function closeSide(user) {
    if (!S.side) return;
    const { kind, def } = S.side;
    if (def.onClose) def.onClose();
    S.side = null;
    $('#side').classList.add('hidden');
    if (user && S.ov[kind]) { S.ov[kind] = false; refreshOverlays(); renderCtx(); }
    syncRail();
    renderCtx();
    sc.request();
  }
  function openBottom(kind, arg) {
    arg = arg || {};
    if (S.side) closeSide();
    if (S.layers) closeLayers();
    if (S.bottom) closeBottom();
    hideCard();
    const def = WD[kind](W, arg);
    S.bottom = { kind, def, tab: arg.tab || (def.tabs ? def.tabs[0].id : null) };
    const b = $('#bottom');
    b.className = 'bottom glass anim-in';
    container(b, S.bottom);
    if (def.onOpen) def.onOpen(S.bottom.tab);
    document.body.classList.add('drawer-open');
    syncRail();
  }
  function closeBottom() {
    if (!S.bottom) return;
    if (S.bottom.def.onClose) S.bottom.def.onClose();
    S.bottom = null;
    $('#bottom').classList.add('hidden');
    document.body.classList.remove('drawer-open');
    syncRail();
  }
  Object.assign(W, { openSide, closeSide, openBottom, closeBottom });

  /* ------------------------------------------------------------- Layers (S07) */
  let layerTab = 'disciplines';
  const DISC = [['arch', 'Architecture', ['wall']], ['str', 'Structure', ['column', 'slab']]];
  const TYPE_NAME = { column: 'Columns · IfcColumn', slab: 'Slabs · IfcSlab', wall: 'Walls · IfcWall' };
  const open4 = new Set([4]);
  function openLayers() {
    if (S.side) closeSide();
    if (S.bottom) closeBottom();
    S.layers = true;
    $('#layers').classList.remove('hidden');
    renderLayers();
    syncRail();
  }
  function closeLayers() { S.layers = false; $('#layers').classList.add('hidden'); syncRail(); }
  W.openLayers = openLayers;
  function minibar(ids) {
    const els = ids.map(byId), n = els.length || 1;
    const c = (f) => (els.filter(f).length / n) * 100;
    return `<span class="minibar"><i style="--c:var(--status-completed);width:${c((e) => ['completed', 'qa'].includes(e.status))}%"></i><i style="--c:var(--status-in-progress);width:${c((e) => ['in-progress', 'reopened'].includes(e.status))}%"></i><i style="--c:var(--status-delayed);width:${c((e) => ['delayed', 'blocked'].includes(e.status))}%"></i></span>`;
  }
  function renderLayers() {
    const L = $('#layers');
    const selSet = new Set(S.sel);
    const allIn = (ids) => ids.length && ids.every((id) => selSet.has(id));
    const row = (key, label, ids, extra) => `<div class="lrow ${extra && extra.sub ? 'sub' : ''}">
      ${extra && extra.tog != null ? `<button class="tg" data-tog="${extra.tog}">${I(open4.has(extra.tog) ? 'chevron-down' : 'chevron-right', 'sm')}</button>` : ''}
      <input type="checkbox" data-k="${key}" ${allIn(ids) ? 'checked' : ''}><span class="grow ellipsis">${label}</span>${minibar(ids)}<span class="cnt num">${ids.length}</span>
      ${extra && extra.level != null ? `<button class="icon-btn sm" data-eye="${extra.level}" title="Show / hide">${I(S.hidden.has(extra.level) ? 'eye-off' : 'eye', 'sm')}</button><button class="icon-btn sm" data-iso="${extra.level}" title="Isolate">${I('crosshair', 'sm')}</button>` : ''}
      ${extra && extra.types ? `<button class="icon-btn sm" data-eyet="${extra.types}" title="Show / hide">${I(extra.types.split(',').every((t) => S.hiddenTypes.has(t)) ? 'eye-off' : 'eye', 'sm')}</button>` : ''}</div>`;
    const groups = {};
    let body = '';
    const reg = (k, ids) => { groups[k] = ids; return ids; };
    if (layerTab === 'disciplines') {
      DISC.forEach(([k, label, types]) => {
        body += row(k, `<b style="font-weight:500">${label}</b>`, reg(k, Z.elements.filter((e) => types.includes(e.type)).map((e) => e.id)), { types: types.join(',') });
        types.forEach((t) => { body += row(`${k}-${t}`, TYPE_NAME[t], reg(`${k}-${t}`, Z.elements.filter((e) => e.type === t).map((e) => e.id)), { sub: true, types: t }); });
      });
      body += `<div class="lrow"><span class="grow"><b style="font-weight:500">MEP</b><div class="faint tiny">No MEP model uploaded for Tower A</div></span><button class="btn sm ghost" data-mep>${I('upload', 'sm')} Upload</button></div>`;
    } else if (layerTab === 'levels') {
      body += `<div class="lrow"><span class="grow" style="font-weight:600">Tower A</span>${minibar(Z.elements.map((e) => e.id))}<span class="cnt num">${Z.elements.length}</span></div>`;
      for (let l = 6; l >= 0; l--) {
        const ids = reg('L' + l, Z.elements.filter((e) => e.level === l).map((e) => e.id));
        body += row('L' + l, Z.LEVELS[l], ids, { tog: l, level: l });
        if (open4.has(l)) ['column', 'slab', 'wall'].forEach((t) => {
          const sub = reg(`L${l}-${t}`, Z.elements.filter((e) => e.level === l && e.type === t).map((e) => e.id));
          body += row(`L${l}-${t}`, { column: 'Columns', slab: 'Slabs', wall: 'Walls' }[t], sub, { sub: true });
        });
      }
    } else if (layerTab === 'categories') {
      ['column', 'slab', 'wall'].forEach((t) => { body += row(t, TYPE_NAME[t], reg(t, Z.elements.filter((e) => e.type === t).map((e) => e.id)), { types: t }); });
      body += `<div class="faint small" style="padding:8px 6px">Systems (MEP) appear here when an MEP model is uploaded.</div>`;
    } else if (layerTab === 'zones') {
      ['East', 'West'].forEach((z) => { body += row('z' + z, z + ' wing', reg('z' + z, Z.elements.filter((e) => e.zone === z).map((e) => e.id))); });
      body += row('wf', 'Level 4 east · work front', reg('wf', Z.elements.filter((e) => e.level === 4 && e.zone === 'East').map((e) => e.id)));
    } else {
      body += row('s1', "Today's work front", reg('s1', [...Z.taskById.T15.els, ...Z.taskById.T16.els, ...Z.taskById.T12.els]));
      body += row('s2', 'Level 3 west · blocked', reg('s2', Z.taskById.T13.els));
      body += row('s3', 'Reopened elements', reg('s3', Z.elements.filter((e) => e.status === 'reopened').map((e) => e.id)));
    }
    const smart = [['Level 4 columns', Z.elements.filter((e) => e.level === 4 && e.type === 'column')], ['All walls on Level 3', Z.elements.filter((e) => e.level === 3 && e.type === 'wall')], ['Everything below Level 3', Z.elements.filter((e) => e.level < 3)]];
    L.innerHTML = `<div class="sh" style="display:flex;align-items:center;gap:8px;padding:12px 14px 0">${I('list')}<h3 class="grow">Layers</h3><button class="icon-btn sm" data-x>${I('x', 'sm')}</button></div>
      <div style="padding:10px 14px 4px"><div class="seg seg-sm">${['disciplines', 'categories', 'levels', 'zones', 'sets'].map((t) => `<button data-lt="${t}" class="${layerTab === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
      <div class="sb">${body}
        <div class="label" style="margin:14px 6px 6px">Smart selection</div>
        <div class="row wrap" style="padding:0 6px">${smart.map(([n], i) => `<button class="chip sm" data-smart="${i}">${n}</button>`).join('')}</div>
        <div style="padding:12px 6px 0"><button class="btn sm block" data-save ${S.sel.length ? '' : 'disabled'}>${I('bookmark', 'sm')} Save selection as set</button></div>
      </div>`;
    $('[data-x]', L).onclick = closeLayers;
    $$('[data-lt]', L).forEach((b) => (b.onclick = () => { layerTab = b.dataset.lt; renderLayers(); }));
    $$('[data-tog]', L).forEach((b) => (b.onclick = () => { const l = +b.dataset.tog; open4.has(l) ? open4.delete(l) : open4.add(l); renderLayers(); }));
    $$('[data-k]', L).forEach((cb) => (cb.onchange = () => {
      const ids = groups[cb.dataset.k];
      let next = S.sel.filter((id) => !ids.includes(id));
      if (cb.checked) next = next.concat(ids);
      select(next);
      renderLayers();
    }));
    $$('[data-eye]', L).forEach((b) => (b.onclick = () => { const l = +b.dataset.eye; S.hidden.has(l) ? S.hidden.delete(l) : S.hidden.add(l); sc.request(); renderLayers(); }));
    $$('[data-iso]', L).forEach((b) => (b.onclick = () => isolateLevel(+b.dataset.iso)));
    $$('[data-eyet]', L).forEach((b) => (b.onclick = () => {
      const ts = b.dataset.eyet.split(',');
      const allHidden = ts.every((t) => S.hiddenTypes.has(t));
      ts.forEach((t) => (allHidden ? S.hiddenTypes.delete(t) : S.hiddenTypes.add(t)));
      sc.request(); renderLayers(); syncBim();
    }));
    const mep = $('[data-mep]', L);
    if (mep) mep.onclick = () => { toggleOverlay('versions', true); U.toast('Upload the MEP IFC in Model versions. It is added as a new discipline on the same grid.', { icon: 'upload' }); };
    $$('[data-smart]', L).forEach((b) => (b.onclick = () => { select(smart[+b.dataset.smart][1].map((e) => e.id), { fly: true }); renderLayers(); }));
    const sv = $('[data-save]', L);
    if (sv) sv.onclick = () => U.toast(`Saved ${S.sel.length} elements as a set`);
  }

  /* -------------------------------------------------- Command bar & answers (S09) */
  const AI_CHIP = { I1: 'Fix Level 4 slab delay', I2: 'Reassign 8 idle carpenters', I3: 'Check Level 5 sequence', I4: 'Brickwork output down 12%', I5: 'Fill missing fire ratings' };
  const PRESETS = {
    ai: { label: 'Top AI suggestion', icon: 'sparkles', fn: presetAI },
    slice: { label: 'Show slicing plane', icon: 'crop', fn: presetSlice },
    cost: { label: 'Run cost simulation', icon: 'indian-rupee', fn: presetCost },
    rfi: { label: 'Resolve RFI-014', icon: 'circle-help', fn: () => toggleOverlay('rfis', true, { id: 'RFI-014' }) },
    today: { label: "Today's work front", icon: 'target', fn: presetToday },
    next: { label: "What's next today", icon: 'sparkles', fn: presetNext },
    delays: { label: 'Show delays', icon: 'trending-down', fn: presetDelays },
    changed: { label: 'Since yesterday', icon: 'history', fn: presetChanged },
    update: { label: 'Update my zone', icon: 'camera', fn: () => (location.href = 'capture.html?ctx=L4-East') },
    myzone: { label: 'Go to my zone', icon: 'map-pin', fn: presetMyZone },
    plan: { label: 'Plan vs actual', icon: 'git-compare', fn: () => { setLens('plan'); U.toast('Lens: Plan vs actual. Dashed = behind plan.', { icon: 'git-compare' }); } },
    done: { label: 'Mark selection done', icon: 'check', fn: () => (S.sel.length ? (location.href = `review.html?src=layers&to=completed&ids=${S.sel.join(',')}`) : U.toast('Select elements first (click, or shift-click for several)', { icon: 'info' })) },
  };
  const PRESET_SETS = {
    a: role === 'SM' ? ['ai', 'update', 'today', 'slice'] : ['ai', 'slice', 'cost', 'rfi'],
    b: role === 'SM' ? ['ai', 'update', 'today', 'slice'] : ['ai', 'delays', 'cost', 'rfi'],
    c: ['ai', 'next', 'update', 'delays'],
  };
  function presetChips(ids) {
    return ids.map((id) => {
      if (id === 'ai') { const x = aiInsight(); return x ? `<button class="chip ai" data-p="ai" title="${esc(x.line)}">${I('sparkles', 'sm')}${esc(AI_CHIP[x.id] || x.title)}</button>` : ''; }
      return `<button class="chip" data-p="${id}">${I(PRESETS[id].icon, 'sm')}${PRESETS[id].label}</button>`;
    }).join('');
  }
  function savePreset() { U.toast(`Saved preset “${lensLabel(S.lens)}${S.ctxLevel != null ? ' · ' + Z.LEVELS[S.ctxLevel] : ''}${S.clip != null ? ' · section' : ''}”`, { icon: 'bookmark' }); }
  function bindPresets(root) {
    $$('[data-p]', root).forEach((b) => (b.onclick = () => PRESETS[b.dataset.p].fn()));
    $$('[data-psave]', root).forEach((b) => (b.onclick = savePreset));
    $$('[data-pmore]', root).forEach((b) => (b.onclick = () => U.menu(b, [
      { header: 'All presets' },
      ...Object.keys(PRESETS).filter((k) => k !== 'ai' && !PRESET_SETS[concept].includes(k)).map((k) => ({ icon: PRESETS[k].icon, label: PRESETS[k].label, fn: PRESETS[k].fn })),
      'sep', { icon: 'bookmark', label: 'Save this view as preset', fn: savePreset },
    ], { up: true })));
  }
  function refreshPresets() {
    const host = $('#presets');
    if (!host) return;
    host.innerHTML = presetChips(PRESET_SETS[concept]);
    bindPresets(host);
  }
  function presetAI() {
    const x = aiInsight();
    if (!x) return;
    toggleOverlay('insights', true, { id: x.id });
    highlight(x.els, { tags: [{ ids: x.els, cls: 'ins', html: `<span class="spark">${I('sparkles', 'sm')}</span>${esc(x.title)}` }] });
  }
  function presetSlice() {
    S.clip = 4;
    sc.request();
    sc.fit(Z.elements.filter((e) => e.level <= 4).map((e) => e.id), { k: 1.15, pitch: 0.85 });
    openFlyout('section');
    syncBim();
  }
  function presetCost() {
    setLens('cost', true);
    const cr = (v) => '₹' + (v / 1e7).toFixed(2) + ' cr';
    const rem = (l) => Z.elements.filter((e) => l == null || e.level === l).reduce((a, e) => a + (e.cost * (100 - e.pct)) / 100, 0);
    const byLevel = Z.LEVELS.map((n, l) => [n, rem(l)]).sort((a, b) => b[1] - a[1]);
    answer({ anchor: Z.taskById.T16.els, html: `<b>Remaining work: ${cr(rem())}</b> at model rates.<ul><li>${byLevel[0][0]}: ${cr(byLevel[0][1])}</li><li>${byLevel[1][0]}: ${cr(byLevel[1][1])}</li><li>Level 4 (current work front): ${cr(rem(4))}</li></ul>Darker blue on the model = higher cost per element.`, chips: [['Open BOQ & cost', 'package', () => openSide('resources', { tab: 'boq' })]] });
  }

  function presetToday() {
    const zone = role === 'SM';
    const tasks = ['T15', 'T16', 'T12', 'T13'].map((t) => Z.taskById[t]).filter((t) => !zone || t.level === 4);
    const ids = tasks.flatMap((t) => t.els);
    highlight(ids, { tags: tasks.map((t) => ({ ids: t.els, html: `${U.status(Z.taskStatus(t), t.name)}<span class="faint num">${Z.taskPct(t)}%</span>` })) });
    answer({ text: `${tasks.length} work fronts are active today${zone ? ' in your zone (Level 4 east)' : ''}.`, chips: [['Update my zone', 'camera', () => PRESETS.update.fn()], ['Show delays', 'trending-down', presetDelays]] , silent: concept !== 'c' });
  }
  function presetNext() {
    const ids = ['L4-C03', 'L4-C04', 'L4-C08', 'L4-C09', 'L4-C10', 'L4-S7', 'L4-S8'];
    highlight(ids, { tags: [{ ids: ['L4-C03', 'L4-C04'], html: '<b>Pour</b> C-03, C-04' }, { ids: ['L4-C08', 'L4-C09', 'L4-C10'], html: '<b>Concrete pour</b> C-08–C-10' }, { ids: ['L4-S7', 'L4-S8'], html: '<b>Start shuttering</b> S-7, S-8' }] });
    answer({ anchor: ids, html: `<b>Next today on Level 4 east</b><ul><li>Pour C-03, C-04 (inspection passed)</li><li>Pour C-08 to C-10 after the 14:00 inspection</li><li>Start shuttering on slab S-7, S-8</li></ul>`, chips: [['Update my zone', 'camera', () => PRESETS.update.fn()], ['Show delays', 'trending-down', presetDelays]] });
  }
  function presetDelays() {
    setLens('delays');
    const late = ['L4-C14', 'L4-C15'], blocked = Z.taskById.T13.els, pred = Z.taskById.T16.els;
    highlight([...late, ...blocked, ...pred], { fly: true, tags: [
      { ids: late, html: `${U.status('delayed', 'C-14, C-15')}<span class="faint">3 days · Labour</span>` },
      { ids: blocked, html: `${U.status('blocked', 'Level 3 walls west')}<span class="faint">RFI-014</span>` },
      { ids: pred, html: `${I('sparkles', 'sm')}<span>Level 4 slab · predicted 3 days</span><span class="faint">Rebar PO</span>` },
    ] });
    answer({ anchor: late, html: '<b>3 delays affect the critical path</b><ul><li>C-14, C-15: 3 days late, bar benders short (18 of 24)</li><li>Level 4 slab: predicted 3 days late, rebar PO not raised</li><li>Level 3 walls west: blocked by RFI-014</li></ul>',
      chips: [['Open impact chain', 'git-compare', () => openBottom('schedule', { tab: 'delays' })], ['Apply AI fix', 'wand-sparkles', () => (location.href = 'review.html?src=insight&id=I1')]], silent: concept !== 'c' });
  }
  function presetChanged() {
    const ids = Z.recent.flatMap((r) => r.ids);
    const extra = Z.loadChanges().slice(-3).map((c) => ({ ids: c.ids, html: `${I('circle-check', 'sm')}${c.ids.length} updated · ${esc(c.src)} · ${esc(c.when)}` }));
    highlight(ids.concat(Z.loadChanges().flatMap((c) => c.ids)), { tags: Z.recent.map((r) => ({ ids: r.ids, cls: 'upd', html: `${esc(r.what)}<span class="faint">${r.how} · ${r.who} · ${r.when}</span>` })).concat(extra) });
    answer({ anchor: ids, text: `${ids.length} elements changed since yesterday's DPR. Sources: photo, voice and manual.`, silent: concept !== 'c' });
  }
  function presetMyZone() {
    const ids = Z.elements.filter((e) => e.level === 4 && e.zone === 'East').map((e) => e.id);
    highlight(ids, { k: 1.2, tags: [{ ids, html: '<b>My zone</b><span class="faint">Level 4 · East</span>' }] });
  }

  /* --- Answer surface: chat history (A/B) or anchored answer card (C) --- */
  function answer(o) {
    if (concept === 'c') return showAns(o);
    if (o.silent) return;
    pushChat('ai', o);
  }
  W.answer = answer;
  function pushChat(who, o) {
    S.chat.push({ who, o });
    renderChat();
  }
  function renderChat(typing) {
    const box = $('#chat');
    if (!box) return;
    if (!S.chat.length && !typing) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = `<div class="head"><span class="label">Ask the Building · context: ${S.ctxLevel != null ? Z.LEVELS[S.ctxLevel] : 'Tower A'}</span><button class="icon-btn sm" data-x title="Close">${I('x', 'sm')}</button></div>` +
      S.chat.slice(-6).map((m, i) => `<div class="msg ${m.who === 'me' ? 'me' : 'ai'}">${m.who === 'me' ? esc(m.o.text) : msgHTML(m.o, i)}</div>`).join('') +
      (typing ? '<div class="msg ai"><span class="typing"><i></i><i></i><i></i></span></div>' : '');
    $('[data-x]', box).onclick = () => { S.chat = []; renderChat(); clearHighlight(); };
    bindChips(box, S.chat.slice(-6));
    box.scrollTop = box.scrollHeight;
  }
  function msgHTML(o, i) {
    return `${o.html || esc(o.text || '')}${o.update ? updateCard(o.update) : ''}${o.chips && o.chips.length ? `<div class="chips">${o.chips.map((c, k) => `<button class="chip sm" data-chip="${i}-${k}">${I(c[1], 'sm')}${esc(c[0])}</button>`).join('')}</div>` : ''}`;
  }
  function bindChips(root, list) {
    $$('[data-chip]', root).forEach((b) => {
      const [i, k] = b.dataset.chip.split('-').map(Number);
      const o = list[i] && list[i].o ? list[i].o : list[i];
      if (o && o.chips && o.chips[k]) b.onclick = () => o.chips[k][2]();
    });
  }
  function updateCard(u) {
    return `<div class="update-card" style="margin-top:8px"><div class="row" style="gap:6px;font-weight:600">${I('zap', 'sm')} Progress update detected</div>
      <div class="small" style="margin-top:4px">${esc(u.summary)}</div><div class="faint tiny">${u.ids.length} elements · nothing is saved until you confirm</div>
      <div class="row" style="margin-top:8px"><a class="btn sm primary" href="${u.href}">Review changes ${I('chevron-right', 'sm')}</a></div></div>`;
  }
  function showAns(o) {
    hideAns();
    hideCard();
    const ids = o.anchor || o.ids || [];
    const node = U.el(`<div class="ans glass anim-in"><div class="row between"><span class="label">${I('sparkles', 'sm')} Zentri</span><button class="icon-btn sm" data-x>${I('x', 'sm')}</button></div>
      <div style="margin-top:6px">${msgHTML(o, 0)}</div></div>`);
    ov.appendChild(node);
    S.ans = { node, anchor: ids.length ? anchorOf(ids) : [12, 12, 6] };
    $('[data-x]', node).onclick = () => { hideAns(); clearHighlight(); };
    bindChips(node, [o]);
    sc.request();
  }
  function hideAns() { if (S.ans) { S.ans.node.remove(); S.ans = null; } }

  /* --- Intent routing (simulated) --- */
  function parseLevel(t) {
    if (/\bground\b|\bgf\b/.test(t)) return 0;
    const m = t.match(/\b(?:level|lvl|l)\s?-?(\d)\b/);
    return m ? +m[1] : null;
  }
  function route(raw) {
    const t = raw.toLowerCase();
    const lvl = parseLevel(t);
    const ctxL = lvl != null ? lvl : S.ctxLevel != null ? S.ctxLevel : 4;
    // drawing number
    const dm = raw.match(/\b([ASM]|SP)-\d{2,3}\b/i);
    if (dm) {
      const d = Z.docs.find((x) => x.no.toLowerCase() === dm[0].toLowerCase() && x.latest) || Z.docs.find((x) => x.no.toLowerCase() === dm[0].toLowerCase());
      if (d) { highlight(d.els, { tags: [{ ids: d.els, html: `${I('file-text', 'sm')}${d.no} · Rev ${d.rev}` }] }); return { anchor: d.els, html: `<b>${d.no} · ${esc(d.title)}</b> · Rev ${d.rev} · ${d.status}`, chips: [['Open drawing', 'file-text', () => (location.href = 'drawing.html?no=' + d.no)]] }; }
    }
    // element by name (C-14, W-N1, S-3)
    const em = raw.match(/\b([CWS])-?([NSEW]?\d{1,2})\b/i);
    if (em) {
      const key = em[1].toUpperCase() === 'C' ? `C${em[2].padStart(2, '0')}` : em[1].toUpperCase() === 'W' ? `W${em[2].toUpperCase()}` : `S${em[2]}`;
      const e = byId(`L${ctxL}-${key}`);
      if (e) { select([e.id], { fly: true }); return { anchor: [e.id], html: `Here is <b>${esc(e.label)}</b>: ${Z.STATUS[e.status].toLowerCase()}, ${e.pct}%.`, silent: false }; }
    }
    if (/rfi/.test(t)) { const r = Z.rfis.find((x) => t.includes(x.id.toLowerCase().replace('rfi-', ''))) || Z.rfis[0]; toggleOverlay('rfis', true, { id: r.id }); return { anchor: r.els, html: `<b>${r.id}</b> · ${esc(r.subject)}. Ball in court: ${esc(r.court)}, due ${r.due}.` }; }
    const isUpdate = /(done|complete|completed|finished|cast|poured|percent|%|started|fixed)/.test(t) && !/\?|what|why|which|show/.test(t);
    if (isUpdate) {
      const type = /(column|col\b)/.test(t) ? 'column' : /(slab|shutter|deck)/.test(t) ? 'slab' : /(wall|brick|block|masonry|plaster)/.test(t) ? 'wall' : null;
      const zone = /east/.test(t) ? 'East' : /west/.test(t) ? 'West' : null;
      const pm = t.match(/(\d{1,3})\s?(%|percent)/);
      const pct = pm ? Math.min(100, +pm[1]) : 100;
      const to = pct >= 100 ? (type === 'wall' ? 'qa' : 'completed') : 'in-progress';
      const ids = Z.elements.filter((e) => e.level === ctxL && (!type || e.type === type) && (!zone || e.zone === zone) && !['completed', 'qa'].includes(e.status)).map((e) => e.id);
      if (!ids.length) return { text: `Everything matching that on ${Z.LEVELS[ctxL]} is already complete.` };
      const from = byId(ids[0]);
      highlight(ids, { tags: [{ ids, html: `${I('zap', 'sm')}${Z.STATUS[from.status]} ${from.pct}% → ${pct}%` }] });
      const summary = `${Z.LEVELS[ctxL]} · ${type ? { column: 'Columns', slab: 'Slab', wall: 'Walls' }[type] : 'Elements'}${zone ? ' ' + zone.toLowerCase() : ''} · ${Z.STATUS[from.status]} ${from.pct}% → ${pct >= 100 ? Z.STATUS[to] : 'In progress ' + pct + '%'}`;
      return { anchor: ids, html: 'Got it.', update: { summary, ids, href: `review.html?src=prompt&to=${to}&pct=${pct}&ids=${ids.join(',')}&text=${encodeURIComponent(raw)}` } };
    }
    if (/(block|delay|behind|late|slip|why|stuck|risk)/.test(t)) {
      if (ctxL === 3 || /west/.test(t)) {
        const ids = Z.taskById.T13.els;
        highlight(ids, { tags: [{ ids, html: `${U.status('blocked', 'Level 3 walls west')}<span class="faint">RFI-014</span>` }] });
        return { anchor: ids, html: '<b>Level 3 walls west are blocked.</b><ul><li>RFI-014: opening sizes differ between A-310 Rev C and the model</li><li>Ball with the Architect, due 21 Nov</li><li>8 carpenters idle as a result</li></ul>', chips: [['Open RFI-014', 'circle-help', () => toggleOverlay('rfis', true, { id: 'RFI-014' })], ['Reassign crew', 'users', () => (location.href = 'review.html?src=insight&id=I2')]] };
      }
      presetDelays();
      return { anchor: ['L4-C14', 'L4-C15'], html: '<b>Level 4 is 3 days behind.</b> Two causes:<ul><li>C-14, C-15: shuttering not started, bar benders 18 of 24</li><li>Slab rebar: PO not raised, 18 t short from 24 Nov</li></ul>', chips: [['Show in 3D', 'crosshair', () => highlight(['L4-C14', 'L4-C15', ...Z.taskById.T16.els])], ['Create task', 'plus', () => U.toast('Task “Raise rebar PO (24 t)” created · assigned to Priya M.')], ['Apply fix', 'wand-sparkles', () => (location.href = 'review.html?src=insight&id=I1')]] };
    }
    if (/(schedule|gantt|timeline|critical)/.test(t)) { openBottom('schedule'); return { text: 'Opened the schedule. The critical path is outlined.' }; }
    if (/(rebar|concrete|material|stock|boq|cement|block)/.test(t)) { openSide('resources', { tab: 'boq' }); return { text: 'Rebar Fe500 runs short by 18 t from 24 Nov. The PO is not raised yet.', chips: [['Raise PO task', 'plus', () => U.toast('Task “Raise rebar PO (24 t)” created')]] }; }
    if (/(labour|labor|idle|crew|worker|attendance)/.test(t)) { openSide('resources', { tab: 'labour' }); return { text: '142 of 160 present today. 24 idle, including 8 carpenters on Level 3 west.' }; }
    if (/(change|yesterday|since|updated)/.test(t)) { presetChanged(); return { text: 'Highlighted everything updated since yesterday.' }; }
    if (/(next|today|plan for)/.test(t)) { presetNext(); return { silent: true }; }
    if (/(report|dpr)/.test(t)) { openBottom('reports'); return { text: "Today's DPR is compiled from confirmed updates. Review and submit it." }; }
    if (/(drawing|sheet|revision)/.test(t)) { openSide('documents'); return { text: 'Documents register: field users see the latest approved revisions only.' }; }
    if (/(quality|qa|snag|inspection)/.test(t)) { openSide('quality'); return { text: '2 inspections pending, 3 open snags.' }; }
    if (/(cost|budget|5d)/.test(t)) { setLens('cost', true); return { text: 'Cost 5D colours on: darker means higher cost per element.', chips: [['Open BOQ & cost', 'package', () => openSide('resources', { tab: 'boq' })]] }; }
    if (lvl != null) { isolateLevel(lvl); return { text: `${Z.LEVELS[lvl]} is ${Z.levelPct(lvl)}% complete.` }; }
    return { html: 'I can answer questions about progress, delays, materials and labour, or record an update. Try one of these:', chips: [["What's blocking Level 4?", 'sparkles', () => ask("What's blocking Level 4?")], ['Level 3 east brickwork 80% done', 'zap', () => ask('Level 3 east brickwork 80% done')], ['Go to Level 2', 'map-pin', () => ask('Go to Level 2')]] };
  }

  async function ask(text, scripted) {
    text = String(text || '').trim();
    if (!text) return;
    hideCard();
    if (concept === 'c') {
      if (window.ZV && !scripted) { ZV.handleText(text); return; }
      $('#said').innerHTML = `<b>“${esc(text)}”</b>`;
      await U.sleep(450);
      const r = route(text);
      if (!r.silent) showAns(r);
      return;
    }
    pushChat('me', { text });
    renderChat(true);
    await U.sleep(600);
    const r = route(text);
    if (!r.silent) pushChat('ai', r); else renderChat();
  }
  W.ask = ask;

  const UTTER = { PM: ["What's blocking Level 4?", 'Show RFI-014', 'Go to Level 2', 'What changed since yesterday?'], SM: ['Level 3 east brickwork 80% done', 'Level 4 east columns poured', "What's next today?", 'Go to Level 2'] };
  let utterIdx = 0;
  async function listen(target) {
    const list = UTTER[role] || UTTER.PM;
    const text = list[utterIdx++ % list.length];
    const orb = $('.orb');
    orb.classList.add('listening');
    if (concept === 'c') {
      const said = $('#said');
      said.innerHTML = '<span class="wave"><i></i><i></i><i></i><i></i><i></i></span> Listening…';
      await U.sleep(700);
      for (let i = 1; i <= text.length; i++) { said.innerHTML = `<b>“${esc(text.slice(0, i))}”</b>`; await U.sleep(28); }
      orb.classList.remove('listening');
      await U.sleep(250);
      ask(text, true);
      return;
    }
    const inp = target || $('#cmdInput');
    inp.value = '';
    inp.placeholder = 'Listening…';
    await U.sleep(600);
    for (let i = 1; i <= text.length; i++) { inp.value = text.slice(0, i); await U.sleep(24); }
    orb.classList.remove('listening');
    inp.placeholder = 'Ask or update · voice or text';
    await U.sleep(200);
    inp.value = '';
    ask(text);
  }
  W.listen = listen;
  W.listenScripted = listen; // offline fallback for the stage: Alt-click the orb or press `

  function focusInput(ph) {
    if (concept === 'c') { $('#typeWrap').classList.remove('hidden'); $('#typeBtn').classList.add('hidden'); const i = $('#cmdInput'); i.placeholder = ph || i.placeholder; i.focus(); return; }
    const i = $('#cmdInput');
    i.placeholder = ph || 'Ask or update · voice or text';
    i.focus();
  }

  /* The AI's top suggestion now lives in the first preset chip and the AI insights badge (no separate line). */
  function aiInsight() { return Z.insights.find((x) => !S.dismissed.has(x.id)); }

  /* ------------------------------------------------------- Bottom bar per concept */
  function renderBottom() {
    if (concept === 'c') {
      const cs = $('#cspace');
      cs.innerHTML = `<div class="said" id="said">Tap to speak, or pick a suggestion</div>
        <button class="orb" id="orb" title="Tap to speak">${I('mic')}</button>
        <div class="row wrap" style="justify-content:center;gap:8px" id="presets">${presetChips(PRESET_SETS.c)}</div>
        <button class="btn sm ghost" id="typeBtn">${I('message-square', 'sm')} Type instead</button>
        <div class="type hidden" id="typeWrap"><div class="cmd glass"><input id="cmdInput" placeholder="Ask or update…" autocomplete="off"><a class="icon-btn" href="capture.html?ctx=L4-East" title="Photo update">${I('camera')}</a><button class="icon-btn on" id="send">${I('send-horizontal')}</button></div></div>`;
      $('#orb').onclick = (ev) => (window.ZV && !ev.altKey ? ZV.toggle() : listen());
      $('#typeBtn').onclick = () => focusInput();
      bindPresets(cs);
    } else {
      const wsb = $('#wsb');
      wsb.innerHTML = `${concept === 'b' ? '<div class="timeline glass" id="timeline"></div>' : ''}
        <div class="chat glass hidden" id="chat"></div>
        <div class="ask glass" id="askBox">
          <div class="ask-p"><div class="presets" id="presets">${presetChips(PRESET_SETS[concept])}</div>
            <button class="icon-btn sm" data-psave title="Save this view as a preset">${I('plus', 'sm')}</button>
            <button class="icon-btn sm" data-pmore title="All presets">${I('layout-grid', 'sm')}</button></div>
          <div class="ask-i">
            <button class="orb" id="orb" title="Speak">${I('mic')}</button>
            <input id="cmdInput" placeholder="Ask or update · voice or text" autocomplete="off" aria-label="Ask the Building">
            <a class="icon-btn" href="capture.html?ctx=${role === 'SM' ? 'L4-East' : ''}" title="Photo update (Capture)">${I('camera')}</a>
            <button class="icon-btn on" id="send" title="Send">${I('send-horizontal')}</button>
          </div>
        </div>`;
      $('#orb').onclick = () => listen();
      bindPresets(wsb);
      if (concept === 'b') renderTimeline();
    }
    const inp = $('#cmdInput');
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = inp.value; inp.value = ''; ask(v); } });
    const send = $('#send');
    if (send) send.onclick = () => { const v = inp.value; inp.value = ''; ask(v); };
  }

  /* ------------------------------------------------------- Concept B · time lens */
  const TW0 = 26, TW1 = 56;
  const fin = (t) => t.af || t.ff || t.pf, sta = (t) => (t.as != null ? t.as : t.ps);
  const tx = (w) => ((w - TW0) / (TW1 - TW0)) * 100;
  function timelineRows(w) {
    const list = Z.tasks.filter((t) => !t.milestone);
    const done = list.filter((t) => fin(t) <= w).sort((a, b) => fin(b) - fin(a))[0];
    const active = list.filter((t) => sta(t) <= w && fin(t) > w).sort((a, b) => (b.critical ? 1 : 0) - (a.critical ? 1 : 0) || sta(a) - sta(b));
    const next = list.filter((t) => sta(t) > w).sort((a, b) => sta(a) - sta(b))[0];
    return [done, active[0], active[0] ? next : active[1] || next].filter(Boolean).slice(0, 3);
  }
  function renderTimeline() {
    const tl = $('#timeline');
    if (!tl) return;
    tl.innerHTML = '<div id="tlHead"></div><div class="track" id="track"><div id="tlBars"></div></div>';
    const track = $('#track', tl);
    const setFrom = (clientX) => {
      const r = track.getBoundingClientRect();
      S.cursorW = clamp(TW0 + ((clientX - r.left) / r.width) * (TW1 - TW0), TW0, TW1);
      if (Math.abs(S.cursorW - Z.TODAY_W) < 0.35) S.cursorW = Z.TODAY_W;
      sc.request();
      updateTimeline();
    };
    let dragging = false;
    track.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.bar')) return;
      track.setPointerCapture(e.pointerId);
      dragging = true;
      setFrom(e.clientX);
    });
    track.addEventListener('pointermove', (e) => { if (dragging) setFrom(e.clientX); });
    track.addEventListener('pointerup', () => { dragging = false; });
    track.addEventListener('pointercancel', () => { dragging = false; });
    updateTimeline();
  }
  function updateTimeline() {
    const head = $('#tlHead'), barsHost = $('#tlBars');
    if (!head) return;
    const w = S.cursorW;
    const mode = Math.abs(w - Z.TODAY_W) < 0.2 ? ['Live', 'Today'] : w < Z.TODAY_W ? ['Replay', Z.fmtWeek(w)] : ['Forecast', Z.fmtWeek(w)];
    const rows = timelineRows(w);
    let weeks = '';
    for (let k = TW0 + 2; k < TW1; k += 2) weeks += `<span class="wk" style="left:${tx(k)}%">${Z.fmtWeek(k)}</span><i class="tick" style="left:${tx(k)}%"></i>`;
    const bars = rows.map((t, i) => {
      const st = Z.taskStatus(t);
      const s = sta(t), f = fin(t), top = 20 + i * 24;
      const col = { completed: 'var(--status-completed)', 'in-progress': 'var(--status-in-progress)', delayed: 'var(--status-delayed)', blocked: 'var(--status-blocked)', 'not-started': 'var(--status-not-started)' }[st];
      const solidEnd = Math.min(f, Math.max(s, Z.TODAY_W));
      const late = Z.taskDelayDays(t);
      let h = '';
      if (solidEnd > s) h += `<div class="bar" data-t="${t.id}" style="top:${top}px;left:${tx(s)}%;width:${tx(solidEnd) - tx(s)}%;background:color-mix(in srgb, ${col} 28%, transparent);border-color:color-mix(in srgb, ${col} 60%, transparent)">${esc(t.name)}${late > 0 ? ` · ${late}d late` : ''}</div>`;
      if (f > solidEnd) h += `<div class="bar fc" data-t="${t.id}" style="top:${top}px;left:${tx(solidEnd)}%;width:${tx(f) - tx(solidEnd)}%;border-color:${col}">${solidEnd > s ? '' : esc(t.name) + ' · forecast'}</div>`;
      return h;
    }).join('');
    head.innerHTML = `<div class="row between">
        <div class="row" style="gap:6px"><button class="icon-btn sm" data-step="-1" title="Previous week">${I('chevron-left', 'sm')}</button>
        <button class="icon-btn sm" data-play title="${S.playing ? 'Pause' : 'Play'}">${I(S.playing ? 'pause' : 'play', 'sm')}</button>
        <button class="icon-btn sm" data-step="1" title="Next week">${I('chevron-right', 'sm')}</button>
        <span class="chip sm ${mode[0] === 'Live' ? '' : 'on'}">${mode[0]} · ${mode[1]}</span>
        ${mode[0] === 'Forecast' ? '<span class="faint small">Dashed = AI forecast</span>' : mode[0] === 'Replay' ? '<span class="faint small">Model shows the site on this date</span>' : '<span class="faint small">Drag the cursor to replay or forecast</span>'}</div>
        <div class="row" style="gap:6px">${mode[0] !== 'Live' ? `<button class="btn sm ghost" data-today>${I('rotate-ccw', 'sm')} Today</button>` : ''}
        <span class="faint small">Top-out ${Z.fmtWeek(51.43)} · plan ${Z.fmtWeek(51)}</span>
        <button class="icon-btn sm" data-expand title="Open full Gantt">${I('maximize-2', 'sm')}</button></div></div>`;
    barsHost.innerHTML = `${weeks}${bars}<div class="today" style="left:${tx(Z.TODAY_W)}%"><span>Today</span></div>
      <div class="cursor" style="left:${tx(w)}%">${mode[0] === 'Live' ? '' : `<span>${Z.fmtWeek(w)}</span>`}</div>`;
    $$('.bar', barsHost).forEach((b) => (b.onclick = () => {
      const t = Z.taskById[b.dataset.t];
      const ids = t.els;
      highlight(ids, { tags: [{ ids, html: `${U.status(Z.taskStatus(t), t.name)}<span class="faint num">${Z.taskPct(t)}%</span>` }] });
      const late = Z.taskDelayDays(t);
      if (late > 0 && !t.af) U.toast(`${esc(t.name)} · ${late} days late${t.cause ? ' · ' + t.cause : t.risk ? ' · ' + t.risk : ''}`, { icon: 'triangle-alert', action: { label: 'Impact chain', fn: () => openBottom('schedule', { tab: 'delays', task: t.id }) } });
    }));
    $$('[data-step]', head).forEach((b) => (b.onclick = () => { S.cursorW = clamp(Math.round(S.cursorW) + +b.dataset.step, TW0, TW1); sc.request(); updateTimeline(); }));
    $('[data-play]', head).onclick = play;
    const td = $('[data-today]', head);
    if (td) td.onclick = () => { S.cursorW = Z.TODAY_W; sc.request(); updateTimeline(); };
    $('[data-expand]', head).onclick = () => openBottom('schedule');
  }
  async function play() {
    if (S.playing) { S.playing = false; updateTimeline(); return; }
    S.playing = true;
    if (S.cursorW >= TW1 - 0.5) S.cursorW = TW0;
    updateTimeline();
    while (S.playing && S.cursorW < TW1) {
      S.cursorW = Math.min(TW1, S.cursorW + 0.25);
      sc.request();
      updateTimeline();
      await U.sleep(70);
    }
    S.playing = false;
    updateTimeline();
  }

  /* ------------------------------------------------- Right toolbar · model tools */
  const BIM = [
    { id: 'views', icon: 'rotate-3d', label: 'Camera views' },
    { id: 'isolate', icon: 'focus', label: 'Isolate / hide' },
    { id: 'section', icon: 'crop', label: 'Section planes' },
    { id: 'measure', icon: 'ruler', label: 'Measure', tool: true },
    { id: 'markup', icon: 'pencil-line', label: 'Markup', tool: true },
    'sep',
    { id: 'reset', icon: 'house', label: 'Reset view' },
  ];
  let fly = null;
  function renderBim() {
    const bar = $('#toolsR');
    bar.innerHTML = BIM.map((t) => (t === 'sep' ? '<div class="sep"></div>' : `<button class="icon-btn" data-b="${t.id}" aria-label="${t.label}">${I(t.icon)}<span class="tip glass">${t.label}</span></button>`)).join('');
    $$('[data-b]', bar).forEach((b) => (b.onclick = () => {
      const t = BIM.find((x) => x.id === b.dataset.b);
      if (t.id === 'reset') resetView();
      else if (t.tool) setTool(S.tool === t.id ? null : t.id);
      else if (fly === t.id) closeFlyout();
      else openFlyout(t.id);
    }));
    syncBim();
  }
  function syncBim() {
    $$('#toolsR [data-b]').forEach((b) => {
      const id = b.dataset.b;
      b.classList.toggle('on', S.tool === id || fly === id);
      const active = (id === 'section' && (S.clip != null || S.secV || S.secBox)) || (id === 'isolate' && (S.isolate || S.hiddenIds.size || S.hiddenTypes.size)) || (id === 'measure' && S.measures.length);
      b.classList.toggle('ov', fly !== id && S.tool !== id && !!active);
    });
  }
  const VIEWS = [['top', 'Top', 0, 1.45], ['bottom', 'Bottom', 0, -1.25], ['front', 'Front', 0, 0.06], ['back', 'Back', Math.PI, 0.06], ['left', 'Left', -Math.PI / 2, 0.06], ['right', 'Right', Math.PI / 2, 0.06], ['iso', 'Isometric', -0.72, 0.42]];
  const gridAt = (axis, v) => { const names = axis === 'x' ? Z.GRID_X : Z.GRID_Z; const i = Math.round(v / 6); const off = v - i * 6; return `grid ${names[clamp(i, 0, names.length - 1)]}${Math.abs(off) > 0.01 ? ` ${off > 0 ? '+' : '−'} ${Math.abs(off).toFixed(1)} m` : ''}`; };
  const FLY = {
    views: () => `<div class="fh">${I('rotate-3d', 'sm')} Camera views</div><div class="vgrid">${VIEWS.map((v) => `<button data-view="${v[0]}">${v[1]}</button>`).join('')}<button data-view="fit">${I('maximize-2', 'sm')} Fit all</button></div>`,
    isolate: () => `<div class="fh">${I('focus', 'sm')} Isolate / hide</div><p class="faint small" style="margin:0 0 8px">${S.sel.length ? `${S.sel.length} element${S.sel.length > 1 ? 's' : ''} selected` : 'Select elements first: click, or shift-click for several.'}</p>
      <button class="mi" data-isosel ${S.sel.length ? '' : 'disabled'}>${I('focus', 'sm')}<span>Isolate selection</span></button>
      <button class="mi" data-hidesel ${S.sel.length ? '' : 'disabled'}>${I('eye-off', 'sm')}<span>Hide selection</span></button>
      <button class="mi" data-showall>${I('eye', 'sm')}<span>Show all</span>${S.hiddenIds.size || S.isolate || S.hiddenTypes.size || S.hidden.size ? '<span class="faint small">hidden items</span>' : ''}</button>`,
    section: () => {
      const v = S.secV || { axis: secAxis, v: secV };
      return `<div class="fh">${I('crop', 'sm')} Section planes</div>
      <label class="row between small"><span>Horizontal · cut above</span><span class="switch"><input type="checkbox" data-hon ${S.clip != null ? 'checked' : ''}><i></i></span></label>
      <input type="range" min="0" max="6" step="1" value="${S.clip != null ? S.clip : 4}" data-h aria-label="Cut above level"><div class="faint tiny" data-hl>${Z.LEVELS[S.clip != null ? S.clip : 4]}</div>
      <label class="row between small" style="margin-top:10px"><span>Vertical · along the grid</span><span class="switch"><input type="checkbox" data-von ${S.secV ? 'checked' : ''}><i></i></span></label>
      <div class="seg" style="margin:6px 0"><button data-ax="x" class="${v.axis === 'x' ? 'on' : ''}">Grid A–E</button><button data-ax="z" class="${v.axis === 'z' ? 'on' : ''}">Grid 1–3</button></div>
      <input type="range" min="0" max="${v.axis === 'x' ? 24 : 12}" step="0.5" value="${v.v}" data-v aria-label="Cut position"><div class="faint tiny" data-vl>${gridAt(v.axis, v.v)}</div>
      <button class="btn sm block" data-box style="margin-top:10px" ${S.sel.length ? '' : 'disabled'}>${I('square-dashed', 'sm')} Section box around selection</button>
      <button class="btn sm ghost block" data-clear style="margin-top:6px">Clear all sections</button>`;
    },
  };
  let secAxis = 'x', secV = 12;
  const FLYBIND = {
    views(f) { $$('[data-view]', f).forEach((b) => (b.onclick = () => { const v = VIEWS.find((x) => x[0] === b.dataset.view); if (v) sc.fit(null, { k: K0, yaw: v[2], pitch: v[3] }); else sc.fit(null, { k: K0 }); })); },
    isolate(f) {
      const is = $('[data-isosel]', f), hs = $('[data-hidesel]', f);
      if (is) is.onclick = () => { S.isolate = new Set(S.sel); sc.fit(S.sel, { k: S.sel.length === 1 ? 5 : 1.4 }); sc.request(); syncBim(); openFlyout('isolate'); };
      if (hs) hs.onclick = () => { S.sel.forEach((id) => S.hiddenIds.add(id)); select([]); sc.request(); syncBim(); openFlyout('isolate'); };
      $('[data-showall]', f).onclick = () => { S.isolate = null; S.hiddenIds.clear(); S.hiddenTypes.clear(); S.hidden.clear(); sc.request(); syncBim(); if (S.layers) renderLayers(); openFlyout('isolate'); };
    },
    section(f) {
      const h = $('[data-h]', f), hon = $('[data-hon]', f), v = $('[data-v]', f), von = $('[data-von]', f);
      const upd = () => { sc.request(); syncBim(); };
      hon.onchange = () => { S.clip = hon.checked ? +h.value : null; upd(); };
      h.oninput = () => { $('[data-hl]', f).textContent = Z.LEVELS[+h.value]; S.clip = +h.value; hon.checked = true; upd(); };
      von.onchange = () => { S.secV = von.checked ? { axis: secAxis, v: +v.value } : null; upd(); };
      v.oninput = () => { secV = +v.value; $('[data-vl]', f).textContent = gridAt(secAxis, secV); S.secV = { axis: secAxis, v: secV }; von.checked = true; upd(); };
      $$('[data-ax]', f).forEach((b) => (b.onclick = () => { secAxis = b.dataset.ax; secV = secAxis === 'x' ? 12 : 6; if (S.secV) S.secV = { axis: secAxis, v: secV }; upd(); openFlyout('section'); }));
      const bx = $('[data-box]', f);
      if (bx) bx.onclick = () => { const b = sc.bounds(S.sel.map(byId)); S.secBox = [b[0] - 0.5, b[1] - 0.5, b[2] - 0.5, b[3] + 0.5, b[4] + 0.5, b[5] + 0.5]; sc.fit(S.sel, { k: 1.6 }); upd(); };
      $('[data-clear]', f).onclick = () => { S.clip = null; S.secV = null; S.secBox = null; upd(); openFlyout('section'); };
    },
  };
  function openFlyout(id) {
    if (S.tool) setTool(null);
    fly = id;
    const f = $('#flyout');
    f.innerHTML = FLY[id]();
    f.classList.remove('hidden');
    const b = $(`#toolsR [data-b="${id}"]`).getBoundingClientRect();
    f.style.top = clamp(b.top + b.height / 2 - f.offsetHeight / 2, 70, innerHeight - f.offsetHeight - 16) + 'px';
    FLYBIND[id](f);
    syncBim();
  }
  function closeFlyout() { if (!fly) return; fly = null; $('#flyout').classList.add('hidden'); syncBim(); }
  document.addEventListener('pointerdown', (e) => { if (fly && !e.target.closest('#flyout, #toolsR, .menu')) closeFlyout(); }, true);

  function setTool(id) {
    S.tool = id;
    S.meas = null;
    const h = $('#toolhint');
    if (!id) { h.classList.add('hidden'); cv.style.cursor = ''; }
    else {
      closeFlyout();
      h.innerHTML = id === 'measure'
        ? `${I('ruler', 'sm')}<span>Measure · click two elements · snaps to element centres</span><button class="btn sm ghost" data-mclear>Clear</button><button class="btn sm" data-done>Done</button>`
        : `${I('pencil-line', 'sm')}<span>Markup · click an element to pin a note</span><button class="btn sm" data-done>Done</button>`;
      h.classList.remove('hidden');
      cv.style.cursor = 'crosshair';
      $('[data-done]', h).onclick = () => setTool(null);
      const mc = $('[data-mclear]', h);
      if (mc) mc.onclick = () => { S.measures = []; S.meas = null; sc.request(); syncBim(); };
    }
    syncBim();
    sc.request();
  }
  function measureClick(el) {
    if (!S.meas) { S.meas = el.c.slice(); sc.request(); return; }
    S.measures.push({ a: S.meas, b: el.c.slice() });
    S.meas = null;
    sc.request();
    syncBim();
  }
  function markupClick(el) {
    U.modal({ title: `Note on ${esc(el.label)}`, body: '<textarea class="input" rows="3" placeholder="What should others see here?"></textarea>',
      actions: [{ label: 'Cancel', ghost: true }, { label: 'Pin note', primary: true, fn: (m) => { const t = $('textarea', m).value.trim(); if (!t) return true; addNote(el, t); return false; } }],
      onOpen: (m) => setTimeout(() => $('textarea', m).focus(), 50) });
  }
  function addNote(el, text) {
    const node = U.el(`<div class="t3 note"><div class="glass">${I('sticky-note', 'sm')}${esc(text.length > 38 ? text.slice(0, 36) + '…' : text)}</div></div>`);
    const note = { id: el.id, node, anchor: el.top.slice(), text };
    node.onclick = (ev) => {
      ev.stopPropagation();
      U.menu(node, [
        { header: el.label },
        { html: `<div class="small" style="padding:2px 10px 8px;max-width:260px">${esc(text)}<div class="faint tiny" style="margin-top:4px">${esc(me.name)} · just now</div></div>` },
        { icon: 'circle-help', label: 'Raise RFI from this note', fn: () => { toggleOverlay('rfis', true); U.toast(`RFI draft created from your note on ${esc(el.label)} · add the subject and send`, { icon: 'circle-help' }); } },
        { icon: 'trash-2', label: 'Delete note', fn: () => { node.remove(); S.notes = S.notes.filter((n) => n !== note); sc.request(); } },
      ], { align: 'left' });
    };
    ov.appendChild(node);
    S.notes.push(note);
    sc.request();
    U.toast(`Note pinned on ${esc(el.label)} · visible to the project team`, { icon: 'sticky-note' });
  }

  /* ------------------------------------------------------------- Hash routing */
  function applyHash() {
    const h = U.hash();
    if (h.select) { const e = byId(h.select); if (e) select([e.id], { fly: true }); }
    if (h.layers) openLayers();
    if (h.ask) { focusInput(); if (concept !== 'c') { S.chat = []; pushChat('ai', { html: 'Ask anything about the site, or tell me what was done. I use your current context.', chips: [["What's blocking Level 4?", 'sparkles', () => ask("What's blocking Level 4?")], ['Level 3 east brickwork 80% done', 'zap', () => ask('Level 3 east brickwork 80% done')]] }); } }
    if (h.lens) setLens(h.lens);
    if (h.status === 'off') setPaint(false);
    if (h.tool) { if (h.tool === 'measure' || h.tool === 'markup') setTool(h.tool); else if (FLY[h.tool]) openFlyout(h.tool); }
    if (h.panel && S.ov[h.panel] !== undefined) toggleOverlay(h.panel, true, { id: h.id });
    if (h.drawer) {
      if (['schedule', 'reports'].includes(h.drawer)) openBottom(h.drawer, { tab: h.tab });
      else if (WD[h.drawer]) openSide(h.drawer, { tab: h.tab, id: h.id });
    }
  }
  window.addEventListener('hashchange', applyHash);

  /* ---------------------------------------------------------------- Keyboard */
  document.addEventListener('keydown', (e) => {
    const typing = /input|textarea|select/i.test(document.activeElement.tagName);
    if (e.key === 'Escape') {
      if (typing) { document.activeElement.blur(); return; }
      if (S.tool) { setTool(null); return; }
      if (fly) { closeFlyout(); return; }
      if (S.card || S.sel.length) select([]);
      else if (S.ans) { hideAns(); clearHighlight(); }
      else if (S.side) closeSide(true);
      else if (S.bottom) closeBottom();
      else if (S.layers) closeLayers();
      else if (sc.focus) { clearHighlight(); setCtxLevel(null); }
    } else if (e.key === '/' && !typing) { e.preventDefault(); focusInput(); }
    else if (concept === 'c' && e.key === ' ' && !typing && !e.repeat && window.ZV && !/^(button|a)$/i.test(document.activeElement.tagName)) { e.preventDefault(); ZV.toggle(); }
    else if (concept === 'c' && e.key === '`' && !typing) { e.preventDefault(); listen(); }
  });

  /* ------------------------------------------------------------------- Boot */
  Object.assign(W, { renderCtx, syncRail, hideAns });
  renderCtx();
  renderTR();
  renderRail();
  renderBim();
  renderBottom();
  U.mockNav();

  const upd = U.params.get('updated');
  if (upd) {
    const ids = (U.params.get('ids') || '').split(',').filter((id) => byId(id));
    setTimeout(() => {
      if (ids.length) highlight(ids, { tags: [{ ids, cls: 'upd', html: `${I('circle-check', 'sm')}Updated just now · ${ids.length} elements` }] });
      U.toast(`${upd} change${upd === '1' ? '' : 's'} confirmed · progress updated · audit entry added`, { action: { label: 'DPR', fn: () => openBottom('reports') } });
    }, 400);
    history.replaceState(null, '', location.pathname + location.hash);
  } else if (U.params.get('baseline')) {
    U.toast('Baseline set. The site team can now keep the model current with photos, voice or a few taps.', { ms: 5000 });
  }
  applyHash();
  const pending = sessionStorage.getItem('zentri.toast');
  if (pending) { sessionStorage.removeItem('zentri.toast'); setTimeout(() => U.toast(esc(pending)), 300); }

  if (!sessionStorage.getItem('zentri.hint')) {
    sessionStorage.setItem('zentri.hint', '1');
    const hint = U.el(`<div class="hint glass chip-glass">${I('mouse-pointer-click', 'sm')} Drag to orbit · right-drag to pan · scroll to zoom · click an element · shift-click to select several</div>`);
    document.body.appendChild(hint);
    setTimeout(() => { hint.style.opacity = '0'; setTimeout(() => hint.remove(), 700); }, 6500);
  }
  window.addEventListener('ztheme', () => { renderCtx(); });
})();
