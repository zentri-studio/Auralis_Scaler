/* Zentri mockups · panels & drawers opened over the model (ERP, documents, AI, element detail).
   Each entry returns { title, icon, tabs, wide, render(tab), bind(root, tab), onOpen, onClose, onTab }. */
(function () {
  const { $, $$, esc } = U;
  const I = U.icon;
  const WD = (window.WD = {});
  const byId = (id) => Z.byId[id];
  const fin = (t) => t.af || t.ff || t.pf, sta = (t) => (t.as != null ? t.as : t.ps);
  const stCol = { completed: 'var(--status-completed)', 'in-progress': 'var(--status-in-progress)', delayed: 'var(--status-delayed)', blocked: 'var(--status-blocked)', 'not-started': 'var(--status-not-started)', qa: 'var(--status-qa)' };
  const successors = (id) => Z.tasks.filter((t) => (t.preds || []).includes(id));
  const chainOf = (id) => { const out = []; let cur = Z.taskById[id]; const seen = new Set(); while (cur && !seen.has(cur.id)) { seen.add(cur.id); out.push(cur); cur = successors(cur.id).find((t) => t.critical) || successors(cur.id)[0]; } return out; };
  const downstream = (id) => { const seen = new Set(); const walk = (x) => successors(x).forEach((t) => { if (!seen.has(t.id)) { seen.add(t.id); walk(t.id); } }); walk(id); return seen.size; };
  const taskTag = (t) => ({ ids: t.els, html: `${U.status(Z.taskStatus(t), t.name)}<span class="faint num">${Z.taskPct(t)}%</span>` });

  /* ================================================================ Schedule (S13–S15) */
  WD.schedule = (W, arg) => {
    let critical = true;
    let picked = arg.task || 'T15';
    const tasks = Z.tasks.slice().sort((a, b) => a.ps - b.ps);
    const G0 = 4, G1 = 58, WK = 24, RH = 28;
    const gx = (w) => (w - G0) * WK;

    function gantt() {
      const width = (G1 - G0) * WK;
      const h = (tasks.length + 1) * RH;
      let svg = `<svg width="${width}" height="${h}" style="display:block">`;
      for (let w = G0; w <= G1; w += 2) {
        svg += `<line x1="${gx(w)}" x2="${gx(w)}" y1="${RH}" y2="${h}" stroke="var(--hairline)"/>`;
        if (w % 4 === 0) svg += `<text x="${gx(w) + 3}" y="17">${Z.fmtWeek(w)}</text>`;
      }
      tasks.forEach((t, i) => {
        const y = RH * (i + 1);
        const st = Z.taskStatus(t), col = stCol[st];
        if (t.milestone) {
          const cx = gx(t.pf), cf = gx(fin(t));
          svg += `<path d="M${cx} ${y + 8} l6 6 l-6 6 l-6 -6 z" fill="none" stroke="var(--text-3)"/>`;
          svg += `<path d="M${cf} ${y + 8} l6 6 l-6 6 l-6 -6 z" fill="var(--text-1)"/><text x="${cf + 10}" y="${y + 18}" style="fill:var(--text-2)">${t.name} · ${Z.fmtWeek(fin(t))}</text>`;
          return;
        }
        svg += `<rect x="${gx(t.ps)}" y="${y + 20}" width="${Math.max(2, gx(t.pf) - gx(t.ps))}" height="3" rx="1.5" fill="var(--text-3)" opacity="0.5"><title>Baseline ${Z.fmtWeek(t.ps)} → ${Z.fmtWeek(t.pf)}</title></rect>`;
        const x0 = gx(sta(t)), x1 = gx(fin(t)), pct = Z.taskPct(t) / 100;
        const forecastFrom = t.af ? x1 : Math.max(x0, gx(Z.TODAY_W));
        svg += `<g data-t="${t.id}" style="cursor:pointer"><rect x="${x0}" y="${y + 6}" width="${Math.max(3, x1 - x0)}" height="12" rx="4" fill="color-mix(in srgb, ${col} 25%, transparent)" stroke="${critical && t.critical ? 'var(--text-1)' : 'transparent'}" stroke-width="1.2"/>`;
        svg += `<rect x="${x0}" y="${y + 6}" width="${Math.max(0, (x1 - x0) * pct)}" height="12" rx="4" fill="${col}"/>`;
        if (!t.af && x1 > forecastFrom) svg += `<rect x="${forecastFrom}" y="${y + 6}" width="${x1 - forecastFrom}" height="12" rx="4" fill="none" stroke="${col}" stroke-dasharray="3 2"/>`;
        svg += `<title>${t.name} · ${Z.STATUS[st]} · ${Z.taskPct(t)}% · ${Z.fmtWeek(sta(t))} → ${Z.fmtWeek(fin(t))}</title></g>`;
      });
      // dependencies (finish-to-start)
      tasks.forEach((t, i) => (t.preds || []).forEach((pid) => {
        const j = tasks.findIndex((x) => x.id === pid);
        if (j < 0) return;
        const p = tasks[j];
        const xa = gx(fin(p)), ya = RH * (j + 1) + 12, xb = gx(t.milestone ? fin(t) : sta(t)), yb = RH * (i + 1) + 12;
        const crit = critical && t.critical && p.critical;
        svg += `<path d="M${xa} ${ya} H${xa + 6} V${yb} H${xb - 2}" fill="none" stroke="${crit ? 'var(--text-1)' : 'var(--text-3)'}" stroke-width="${crit ? 1.2 : 0.8}" opacity="0.8"/><path d="M${xb - 5} ${yb - 3} l4 3 l-4 3" fill="none" stroke="${crit ? 'var(--text-1)' : 'var(--text-3)'}"/>`;
      }));
      svg += `<line x1="${gx(Z.TODAY_W)}" x2="${gx(Z.TODAY_W)}" y1="${RH - 6}" y2="${h}" stroke="var(--accent-cyan)" stroke-width="1.5"/><text x="${gx(Z.TODAY_W) + 4}" y="${RH - 8}" style="fill:var(--accent-cyan)">Today</text></svg>`;
      const names = `<div class="gr grp">Task</div>` + tasks.map((t) => `<div class="gr" data-t="${t.id}">${t.milestone ? I('flag', 'sm') : `<i class="dot ${Z.STATUS_CLASS[Z.taskStatus(t)]}"></i>`}<span class="grow ellipsis">${esc(t.name)}</span><span class="faint num tiny">${t.milestone ? '' : Z.taskPct(t) + '%'}</span></div>`).join('');
      return `<div class="row wrap" style="margin-bottom:10px">
          <label class="row small"><span class="switch"><input type="checkbox" data-crit ${critical ? 'checked' : ''}><i></i></span> Critical path</label>
          <span class="faint small">Thin bar = baseline · dashed = forecast · click a task to see it in the model</span><div class="grow"></div>
          <button class="btn sm" data-import>${I('upload', 'sm')} Import XER / MPP / CSV</button>
          <button class="btn sm" data-gen>${I('wand-sparkles', 'sm')} Generate from model</button>
          <button class="btn sm" data-link>${I('link', 'sm')} Auto-link by level & category</button></div>
        <div class="gantt"><div class="names">${names}</div><div class="chart" data-chart>${svg}</div></div>`;
    }

    function board() {
      const col = (title, list) => `<div class="kcol"><div class="label">${title} · ${list.length}</div>${list.map((t) => {
        const mat = t.material === 'short' || t.id === 'T17' ? `<span class="tag sev-high">${I('triangle-alert', 'sm')} Rebar short</span>` : t.id === 'T18' ? '<span class="tag">RMC on call</span>' : '<span class="tag">Materials ready</span>';
        return `<div class="kcard" data-t="${t.id}"><div style="font-weight:500">${esc(t.name)}</div>
          <div class="faint tiny" style="margin:2px 0 8px">${esc(t.crew || 'Crew B · Civil')} · due ${Z.fmtWeek(fin(t))}</div>
          <div class="bar" style="--c:${stCol[Z.taskStatus(t)]}"><i style="width:${Z.taskPct(t)}%"></i></div>
          <div class="row between" style="margin-top:8px">${t.blocked ? `<span class="tag">${I('circle-help', 'sm')} ${t.blocked}</span>` : mat}<span class="num small">${Z.taskPct(t)}%</span></div></div>`;
      }).join('')}</div>`;
      const open = Z.tasks.filter((t) => !t.milestone);
      return `<div class="row" style="margin-bottom:10px"><div class="seg"><button class="on">Kanban</button><button>List</button><button>My tasks</button></div><div class="grow"></div><button class="btn sm">${I('plus', 'sm')} New task</button></div>
        <div class="kanban">${col('To do', open.filter((t) => Z.taskStatus(t) === 'not-started').slice(0, 4))}${col('In progress', open.filter((t) => ['in-progress', 'delayed'].includes(Z.taskStatus(t))))}${col('Blocked', open.filter((t) => Z.taskStatus(t) === 'blocked'))}${col('Done', open.filter((t) => Z.taskStatus(t) === 'completed').slice(-3).reverse())}</div>`;
    }

    function delays() {
      const late = ['T15', 'T16', 'T17', 'T13', 'T12'].map((id) => Z.taskById[id]);
      const chain = chainOf(picked);
      const spi = (Z.overallPct() / Z.plannedPct(Z.TODAY_W)).toFixed(2);
      return `<div class="split2">
        <div><div data-scurve></div><div class="row" style="margin-top:8px"><span class="chip sm">SPI ${spi}</span><span class="faint small">Actual ${Z.overallPct()}% vs planned ${Z.plannedPct(Z.TODAY_W)}% today</span></div></div>
        <div><table class="t"><tr><th>Task</th><th>Plan</th><th>Forecast</th><th class="r">Late</th><th>Cause</th><th class="r">Impact</th></tr>
          ${late.map((t) => `<tr class="click ${t.id === picked ? 'warn' : ''}" data-pick="${t.id}"><td>${esc(t.name)}</td><td class="num">${Z.fmtWeek(t.pf)}</td><td class="num">${Z.fmtWeek(fin(t))}</td><td class="r num">${Z.taskDelayDays(t)}d</td>
          <td><span class="tag">${esc(t.cause || (t.risk ? 'Material' : t.blocked ? 'Design clarification' : 'Predecessor'))}</span></td><td class="r num">${downstream(t.id)} tasks</td></tr>`).join('')}</table>
          <div class="label" style="margin:14px 0 6px">Impact chain · ${esc(Z.taskById[picked].name)}</div>
          <div class="chain">${chain.map((t, i) => `${i ? I('arrow-right', 'sm') : ''}<span class="chip sm" data-chain="${t.id}"><i class="dot ${Z.STATUS_CLASS[Z.taskStatus(t)]}"></i>${esc(t.name.replace('Level ', 'L'))} · ${Z.fmtWeek(fin(t))}</span>`).join('')}</div>
          <div class="fix">${I('sparkles', 'sm')} <b>Recovery suggestion.</b> ${esc(Z.insights[0].fix)} <span class="faint">${Z.insights[0].recovers}.</span>
            <div class="row" style="margin-top:8px"><a class="btn sm primary" href="review.html?src=insight&id=I1">Apply via Change Review</a><button class="btn sm ghost" data-show>Show in 3D</button></div></div>
        </div></div>`;
    }

    function planVsActual() {
      const spi = (Z.overallPct() / Z.plannedPct(Z.TODAY_W)).toFixed(2);
      const rows = Z.LEVELS.map((name, l) => {
        const list = Z.elements.filter((e) => e.level === l);
        const plan = Math.round((list.filter((e) => e.pf <= Z.TODAY_W).length / list.length) * 100);
        return { l, name, plan, act: Z.levelPct(l) };
      }).reverse();
      return `<div class="split2">
        <div><div data-scurve></div><div class="row" style="margin-top:8px"><span class="chip sm">SPI ${spi}</span><span class="faint small">Actual ${Z.overallPct()}% vs planned ${Z.plannedPct(Z.TODAY_W)}% today · the model is coloured by plan vs actual</span></div></div>
        <div><table class="t"><tr><th>Level</th><th class="r">Planned today</th><th class="r">Actual</th><th class="r">Variance</th><th></th></tr>
          ${rows.map((r) => { const v = r.act - r.plan; return `<tr class="click" data-lvl="${r.l}"><td>${r.name}</td><td class="r num">${r.plan}%</td><td class="r num">${r.act}%</td><td class="r num" style="${v < 0 ? 'color:var(--status-delayed)' : ''}">${v > 0 ? '+' : ''}${v}</td><td style="width:90px"><div class="bar" style="--c:${v < 0 ? 'var(--status-delayed)' : 'var(--status-completed)'}"><i style="width:${Math.min(100, Math.abs(v) * 4)}%"></i></div></td></tr>`; }).join('')}</table>
          <p class="faint small" style="margin-top:8px">Planned today = share of a level's elements whose planned finish is on or before today. Click a level to isolate it.</p></div></div>`;
    }

    return {
      title: 'Schedule', icon: 'calendar-range', tabs: [{ id: 'gantt', label: 'Gantt · 4D' }, { id: 'board', label: 'Taskboard' }, { id: 'delays', label: 'Delays' }, { id: 'plan', label: 'Plan vs actual' }],
      render: (tab) => (tab === 'board' ? board() : tab === 'delays' ? delays() : tab === 'plan' ? planVsActual() : gantt()),
      bind(root, tab) {
        const pick = (id) => { const t = Z.taskById[id]; if (t.els.length) W.highlight(t.els, { tags: [taskTag(t)] }); $$('.gr', root).forEach((r) => r.classList.toggle('on', r.dataset.t === id)); };
        $$('[data-t]', root).forEach((el) => (el.onclick = () => pick(el.dataset.t)));
        const ch = $('[data-chart]', root);
        if (ch) ch.scrollLeft = gx(Z.TODAY_W) - 320;
        const cr = $('[data-crit]', root);
        if (cr) cr.onchange = () => { critical = cr.checked; root.innerHTML = gantt(); this.bind(root, tab); };
        const imp = $('[data-import]', root);
        if (imp) imp.onclick = () => U.modal({ title: 'Import schedule', body: '<div class="drop">Drop a Primavera <b>.xer</b>, MS Project <b>.mpp</b> or <b>.csv</b> file<br><span class="faint small">Activities are matched to the model by level and category. You confirm the links.</span></div>', actions: [{ label: 'Cancel', ghost: true }] });
        const gen = $('[data-gen]', root);
        if (gen) gen.onclick = () => U.toast('AI proposed 28 activities from 7 storeys × 3 element classes. Edit durations, then confirm.', { icon: 'wand-sparkles' });
        const ln = $('[data-link]', root);
        if (ln) ln.onclick = () => U.toast('245 elements linked to 25 tasks by level and category', { icon: 'link' });
        const scEl = $('[data-scurve]', root);
        if (scEl) {
          const sc = Z.scurve();
          ZC.line(scEl, { title: 'Cumulative progress', series: [{ name: 'Planned', short: 'planned', data: sc.planned, color: 'var(--series-1)', dash: true, labelDy: -8 }, { name: 'Actual', short: 'actual', data: sc.actual, color: 'var(--series-2)', labelDy: 8 }],
            xMin: 2, xMax: 60, xTicks: [10, 20, 30, 40, 50, 60], xFmt: (w) => Z.fmtWeek(w), yFmt: (v) => Math.round(v) + '%', xName: 'Week of', marker: { x: Z.TODAY_W, label: 'Today' }, height: 170, snap: 1.2 });
        }
        $$('[data-lvl]', root).forEach((r) => (r.onclick = () => W.isolateLevel(+r.dataset.lvl)));
        if (tab === 'delays') {
          $$('[data-pick]', root).forEach((r) => (r.onclick = () => { picked = r.dataset.pick; root.innerHTML = delays(); this.bind(root, tab); const t = Z.taskById[picked]; const ids = chainOf(picked).flatMap((x) => x.els); W.setLens('delays', true); W.highlight(ids.length ? ids : t.els, { tags: [taskTag(t)] }); }));
          $$('[data-chain]', root).forEach((c) => (c.onclick = () => pick(c.dataset.chain)));
          $('[data-show]', root).onclick = () => W.highlight(Z.insights[0].els, { tags: [{ ids: Z.insights[0].els, cls: 'ins', html: `${I('sparkles', 'sm')}${esc(Z.insights[0].title)}` }] });
        }
      },
      onOpen(tab) { if (tab === 'plan') W.setLens('plan', true); },
      onTab(tab) { W.setLens(tab === 'plan' ? 'plan' : W.S.baseLens, true); },
      onClose() { if (W.S.lens !== W.S.baseLens) W.setLens(W.S.baseLens, true); W.clearHighlight(); },
    };
  };

  /* ================================================================ Resources (S16, S17) */
  WD.resources = (W, arg) => {
    const balance = (b) => Math.round(b.model * (1 + b.wastage / 100) - b.consumed - b.stock - b.order);
    const crore = (v) => '₹' + (v / 1e7).toFixed(2) + ' cr';
    const total = Z.elements.reduce((a, e) => a + e.cost, 0), earned = Z.elements.reduce((a, e) => a + (e.cost * e.pct) / 100, 0);
    const boq = () => `<div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="faint small">Model value · structure & walls</div><div class="v num">${crore(total)}</div></div><div class="kpi"><div class="faint small">Earned to date</div><div class="v num">${crore(earned)}</div><div class="faint tiny">${Math.round((earned / total) * 100)}% of value</div></div><div class="kpi"><div class="faint small">Remaining</div><div class="v num">${crore(total - earned)}</div></div></div>
      <p class="faint small" style="margin:0 0 10px">Cost 5D on the model while this tab is open: darker blue = higher cost per element.</p>
      <table class="t"><tr><th>Item</th><th class="r">Model</th><th class="r">+Waste</th><th class="r">Consumed</th><th class="r">Stock</th><th class="r">On order</th><th class="r">Balance</th></tr>
      ${Z.boq.map((b, i) => `<tr class="click ${b.short ? 'warn' : ''}" data-b="${i}"><td><div>${esc(b.item)}</div><div class="faint tiny">${b.unit}${b.short ? ` · <span style="color:var(--status-delayed)">${esc(b.short)}</span>` : b.flag ? ' · ' + esc(b.flag) : b.note ? ' · ' + esc(b.note) : ''}</div></td>
        <td class="r num">${U.fmt(b.model)}</td><td class="r num">${b.wastage}%</td><td class="r num">${U.fmt(b.consumed)}</td><td class="r num">${U.fmt(b.stock)}</td><td class="r num">${U.fmt(b.order)}</td><td class="r num">${U.fmt(balance(b))}</td></tr>`).join('')}</table>
      <p class="faint small" style="margin-top:10px">Quantities come from the model. Click a row to see the elements it feeds.</p>`;
    const receipts = Z.receipts || (Z.receipts = [['Today 11:40', 'AAC blocks 600×200×200', '2,400 nos', 'Challan CH-1182 · scanned'], ['18 Nov 16:05', 'Cement OPC 53', '300 bags', 'Challan CH-1179 · scanned'], ['17 Nov 10:20', 'Concrete M25 (RMC)', '42 m³', 'Voice entry · confirmed']]);
    const inventory = () => `<div class="row" style="margin-bottom:10px"><span class="small">${I('triangle-alert', 'sm')} <b>${Z.boq.filter((b) => b.short).length} shortage forecast</b> · ${Z.boq.filter((b) => b.flag).length} consumption flag</span><div class="grow"></div>
        <a class="btn sm" href="capture.html?mode=doc&doc=challan">${I('scan-text', 'sm')} Scan challan</a><button class="btn sm" data-voice>${I('mic', 'sm')} Voice entry</button></div>
      <table class="t"><tr><th>Material</th><th>Stock vs on order</th><th class="r">Stock</th><th class="r">On order</th><th>Status</th><th></th></tr>
      ${Z.boq.map((b, i) => { const tot = Math.max(1, b.stock + b.order); return `<tr class="click ${b.short ? 'warn' : ''}" data-b="${i}"><td><div>${esc(b.item)}</div><div class="faint tiny">${b.unit}</div>${b.voice ? `<div class="tiny" style="color:var(--color-primary);margin-top:2px">${I('audio-lines', 'sm')} Voice · ${esc(b.voice.when)}${b.voice.note ? ' · ' + esc(b.voice.note) : ''}</div>` : ''}</td>
        <td style="width:120px"><div class="bar" style="--c:var(--text-2)"><i style="width:${(b.stock / tot) * 100}%"></i></div></td><td class="r num">${U.fmt(b.stock)}</td><td class="r num">${U.fmt(b.order)}</td>
        <td>${b.short ? `<span class="tag sev-high">${esc(b.short)}</span>` : b.flag ? `<span class="tag sev-med">${esc(b.flag)}</span>` : '<span class="tag">OK</span>'}</td>
        <td class="r">${b.short ? `<button class="btn sm primary" data-po="${i}">Raise PO</button>` : ''}</td></tr>`; }).join('')}</table>
      <div class="label" style="margin:14px 0 6px">Recent receipts</div>
      <table class="t">${receipts.map((r) => `<tr><td class="num small faint" style="white-space:nowrap">${r[0]}</td><td>${r[1]}</td><td class="r num">${r[2]}</td><td class="faint small">${r[3]}</td></tr>`).join('')}</table>`;
    const present = Z.labour.reduce((a, b) => a + b.present, 0), planned = Z.labour.reduce((a, b) => a + b.planned, 0), idle = Z.labour.reduce((a, b) => a + b.idle, 0);
    const labour = () => `<div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="faint small">Present</div><div class="v num">${present}<span class="faint small"> / ${planned}</span></div></div><div class="kpi"><div class="faint small">Idle now</div><div class="v num">${idle}</div></div><div class="kpi"><div class="faint small">Brickwork output</div><div class="v num">1.06<span class="faint small"> m³/day</span></div></div></div>
      <div class="fix" style="margin:0 0 12px">${I('sparkles', 'sm')} <b>8 carpenters idle since 09:30.</b> Level 3 walls west are blocked by RFI-014. Level 4 slab shuttering east has a free work front.
        <div class="row" style="margin-top:8px"><a class="btn sm primary" href="review.html?src=insight&id=I2">Reassign via Change Review</a></div></div>
      <table class="t"><tr><th>Trade</th><th>Present / planned</th><th class="r">Idle</th><th>Working on</th></tr>
      ${Z.labour.map((l) => `<tr><td><div>${esc(l.trade)}</div><div class="faint tiny">${esc(l.crew)}</div>${l.voice ? `<div class="tiny" style="color:var(--color-primary);margin-top:2px">${I('audio-lines', 'sm')} Voice · ${esc(l.voice.when)}${l.voice.note ? ' · ' + esc(l.voice.note) : ''}</div>` : ''}</td><td><div class="row"><div class="bar" style="width:80px;--c:var(--text-2)"><i style="width:${(l.present / l.planned) * 100}%"></i></div><span class="num small">${l.present}/${l.planned}</span></div></td><td class="r num">${l.idle || '—'}</td><td class="small">${esc(l.on)}${l.idleWhy ? `<div class="faint tiny">${esc(l.idleWhy)}</div>` : ''}</td></tr>`).join('')}</table>
      <div class="label" style="margin:14px 0 6px">Attendance entry</div>
      <div class="row wrap"><a class="btn sm" href="capture.html?mode=doc&doc=register">${I('scan-text', 'sm')} Scan paper register</a><a class="btn sm" href="capture.html?mode=doc&doc=crewboard">${I('camera', 'sm')} Photo of crew board</a><button class="btn sm" data-voice>${I('mic', 'sm')} “Mason crew 12 present”</button></div>
      <div style="margin-top:16px" data-prod></div>
      <p class="faint small">The model shows crew density by zone while this panel is open.</p>`;
    return {
      title: 'Resources', icon: 'package', wide: true, tabs: [{ id: 'boq', label: 'BOQ & cost' }, { id: 'inventory', label: 'Material inventory' }, { id: 'labour', label: 'Manpower' }],
      render: (tab) => (tab === 'labour' ? labour() : tab === 'inventory' ? inventory() : boq()),
      bind(root, tab) {
        $$('[data-b]', root).forEach((r) => (r.onclick = () => {
          const b = Z.boq[+r.dataset.b];
          const t = b.task && Z.taskById[b.task];
          const ids = (b.els || (t && t.els) || []);
          if (ids.length) W.highlight(ids, { tags: [{ ids, html: `${I('package', 'sm')}${esc(b.item)}${b.short ? ' · short' : ''}` }] });
          else U.toast(`${esc(b.item)} is used across the building`, { icon: 'info' });
        }));
        $$('[data-po]', root).forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); U.toast(`Purchase request raised · ${esc(Z.boq[+b.dataset.po].item)} 24 t · sent to procurement`, { icon: 'check' }); b.outerHTML = '<span class="tag">PO requested</span>'; }));
        $$('[data-voice]', root).forEach((b) => (b.onclick = async () => { if (window.ZV) { ZV.toggle(); return; } b.innerHTML = '<span class="wave"><i></i><i></i><i></i><i></i><i></i></span> Listening'; await U.sleep(1500); b.innerHTML = `${I('mic', 'sm')} Voice entry`; U.toast(tab === 'labour' ? 'Logged: Mason crew 12 present · Level 3 east' : 'Logged: 2,400 AAC blocks received · scan the challan to confirm', { icon: 'audio-lines' }); }));
        if (tab === 'labour') ZC.line($('[data-prod]', root), { title: 'Brickwork output · m³ per mason-day', series: [{ name: 'Output', data: Z.productivity.map((v, i) => [31 + i, v]), color: 'var(--series-1)', endLabel: true, short: 'this week' }], xMin: 31, xMax: 38, xTicks: [32, 34, 36, 38], xFmt: (w) => Z.fmtWeek(w), yMin: 0.9, yMax: 1.4, yTicks: [1.0, 1.2, 1.4], yFmt: (v) => v.toFixed(2), ref: { y: 1.25, label: 'norm' }, xName: 'Week of', height: 140, snap: 0.6 });
      },
      onOpen(tab) { W.setLens(tab === 'labour' ? 'heat' : tab === 'boq' ? 'cost' : W.S.baseLens, true); },
      onTab(tab) { W.setLens(tab === 'labour' ? 'heat' : tab === 'boq' ? 'cost' : W.S.baseLens, true); },
      onClose() { if (W.S.lens === 'heat' || W.S.lens === 'cost') W.setLens(W.S.baseLens, true); W.clearHighlight(); },
    };
  };

  /* ================================================================ Documents (S20, S22) */
  WD.documents = (W, arg) => {
    let disc = 'All';
    let latestOnly = Z.role() === 'SM';
    const extra = [];
    const register = () => {
      const docs = Z.docs.concat(extra).filter((d) => (disc === 'All' || d.disc === disc) && (!latestOnly || d.latest));
      return `<div class="row wrap" style="margin-bottom:10px">${['All', 'Architectural', 'Structural', 'MEP', 'Specs'].map((d) => `<button class="chip sm ${disc === d ? 'on' : ''}" data-disc="${d}">${d}</button>`).join('')}<div class="grow"></div>
          <label class="row small"><span class="switch"><input type="checkbox" data-sheets ${W.S.lens === 'drawings' ? 'checked' : ''}><i></i></span> Sheets on the model</label>
          <label class="row small"><span class="switch"><input type="checkbox" data-latest ${latestOnly ? 'checked' : ''}><i></i></span> Only latest approved</label></div>
        <table class="t"><tr><th>No.</th><th>Title</th><th>Rev</th><th>Status</th><th>Area</th><th class="r">RFIs</th><th></th></tr>
        ${docs.map((d) => `<tr class="click" data-open="${d.no}" data-rev="${d.rev}"><td class="num">${d.no}</td><td>${esc(d.title)}${d.ai ? ' <span class="tag">AI-filled · confirm</span>' : ''}</td><td>${d.rev}</td>
          <td>${d.latest ? `<span class="tag">${I('circle-check', 'sm')} Latest approved</span>` : `<span class="tag">${d.status}</span>`}</td><td class="small">${d.area}</td><td class="r num">${d.rfis || '—'}</td>
          <td class="r"><button class="icon-btn sm" data-3d="${d.no}|${d.rev}" title="Show in 3D">${I('cuboid', 'sm')}</button></td></tr>`).join('')}</table>
        <div class="drop" data-drop style="margin-top:12px;cursor:pointer">${I('upload')}<div>Drop drawings or documents</div><div class="faint small">The AI reads the title block (number, revision, title) and fills the register. You confirm.</div></div>`;
    };
    const approvals = () => `<div class="label" style="margin-bottom:6px">Waiting for you · ${Z.approvals.length}</div>
      ${Z.approvals.map((a, i) => `<div class="icard" data-ap="${i}" style="cursor:default"><div class="row between"><div><b>${esc(a.doc)}</b> <span class="faint">${a.rev}</span><div class="faint small">${a.type} · from ${esc(a.by)} · due ${a.due}</div></div>
        <div class="row" style="gap:6px"><button class="btn sm primary" data-ok="${i}">Approve</button><button class="btn sm" data-cm="${i}">With comments</button><button class="btn sm ghost danger" data-no="${i}">Reject</button></div></div></div>`).join('')}
      <div class="faint small" style="margin:12px 0">Workflow · Structural drawing: BIM Engineer → Structural consultant → Project Manager</div>`;
    const audit = () => `<div class="row" style="margin-bottom:10px"><span class="small faint">Every status change, approval and upload is recorded with who, when and the source. Read-only.</span><div class="grow"></div><button class="btn sm" data-exp>${I('download', 'sm')} Export for ISO 9001 audit</button></div>
      <table class="t">${Z.audit.map((a) => `<tr><td class="num small faint" style="white-space:nowrap">${a.when}</td><td><b>${esc(a.who)}</b> · ${esc(a.what)}<div class="faint tiny">${esc(a.src)}</div></td></tr>`).join('')}</table>`;
    const subTag = { Approved: '', 'Under review': 'sev-med', 'Revise & resubmit': 'sev-high', Open: '' };
    const submittals = () => `<div class="row" style="margin-bottom:10px"><span class="small faint">${Z.submittals.filter((x) => x.status !== 'Approved').length} waiting · material samples, method statements and shop drawings</span><div class="grow"></div><button class="btn sm" data-newsub>${I('plus', 'sm')} New submittal</button></div>
      <table class="t"><tr><th>No.</th><th>Title</th><th>Type</th><th>From</th><th>Due</th><th>Status</th></tr>
      ${Z.submittals.map((x) => `<tr><td class="num">${x.no}</td><td>${esc(x.title)}</td><td class="small">${x.type}</td><td class="small">${esc(x.by)}</td><td class="num small">${x.due}</td><td><span class="tag ${subTag[x.status] || ''}">${x.status}</span></td></tr>`).join('')}</table>`;
    return {
      title: 'Documents', icon: 'file-text', wide: true, tabs: [{ id: 'register', label: 'Drawings & sheets' }, { id: 'submittals', label: 'Submittals' }, { id: 'approvals', label: 'Approvals' }, { id: 'audit', label: 'Audit trail' }],
      render: (tab) => (tab === 'approvals' ? approvals() : tab === 'audit' ? audit() : tab === 'submittals' ? submittals() : register()),
      bind(root, tab) {
        const rerender = () => { root.innerHTML = register(); this.bind(root, tab); };
        $$('[data-disc]', root).forEach((b) => (b.onclick = () => { disc = b.dataset.disc; rerender(); }));
        const lt = $('[data-latest]', root);
        if (lt) lt.onchange = () => { latestOnly = lt.checked; rerender(); };
        const shs = $('[data-sheets]', root);
        if (shs) shs.onchange = () => W.setLens(shs.checked ? 'drawings' : W.S.baseLens, true);
        const ex = $('[data-exp]', root);
        if (ex) ex.onclick = () => U.toast('Audit trail exported · RR_TowerA_audit_19Nov.pdf (signed, read-only)', { icon: 'download' });
        const ns = $('[data-newsub]', root);
        if (ns) ns.onclick = () => U.modal({ title: 'New submittal', body: '<div class="col"><label class="field"><span>Title</span><input class="input" placeholder="What is being submitted?"></label><label class="field"><span>Type</span><select class="select"><option>Material</option><option>Method statement</option><option>Shop drawing</option></select></label><div class="drop">Drop attachments</div></div>', actions: [{ label: 'Cancel', ghost: true }, { label: 'Submit for review', primary: true, fn: () => U.toast('SUB-027 submitted · Architect and PM notified') }] });
        $$('[data-open]', root).forEach((r) => (r.onclick = (e) => { if (e.target.closest('[data-3d]')) return; location.href = `drawing.html?no=${r.dataset.open}&rev=${r.dataset.rev}`; }));
        $$('[data-3d]', root).forEach((b) => (b.onclick = () => { const [no, rev] = b.dataset['3d'].split('|'); const d = Z.docs.find((x) => x.no === no && x.rev === rev); W.setLens('drawings', true); if (d && d.els.length) W.highlight(d.els, { fly: false, tags: [{ ids: d.els, html: `${I('file-text', 'sm')}${d.no} · Rev ${d.rev}` }] }); }));
        const dr = $('[data-drop]', root);
        if (dr) dr.onclick = async () => { dr.innerHTML = `${I('scan-text')}<div>Reading title block…</div>`; await U.sleep(1200); extra.push({ no: 'S-206', title: 'Level 5 column schedule', disc: 'Structural', rev: 'A', status: 'Draft', latest: false, area: 'Level 5', rfis: 0, els: Z.taskById.T20.els, ai: true }); U.toast('S-206 · Level 5 column schedule · Rev A added as Draft (AI-filled)', { icon: 'scan-text' }); latestOnly = false; rerender(); };
        const done = (i, msg) => { Z.approvals.splice(i, 1); U.toast(msg); root.innerHTML = approvals(); this.bind(root, tab); };
        $$('[data-ok]', root).forEach((b) => (b.onclick = () => done(+b.dataset.ok, 'Approved · audit entry added')));
        $$('[data-no]', root).forEach((b) => (b.onclick = () => done(+b.dataset.no, 'Rejected · sender notified')));
        $$('[data-cm]', root).forEach((b) => (b.onclick = () => U.modal({ title: 'Approve with comments', body: '<textarea class="input" rows="4" placeholder="Comment for the sender"></textarea>', actions: [{ label: 'Cancel', ghost: true }, { label: 'Approve', primary: true, fn: () => done(+b.dataset.cm, 'Approved with comments') }] })));
      },
      onClose() { if (W.S.lens === 'drawings') W.setLens(W.S.baseLens, true); W.clearHighlight(); },
    };
  };

  /* ================================================================ Reports (S18, S24, S25) */
  WD.reports = (W, arg) => {
    let showNums = false;
    const li = (a) => (a && a.length ? a.map((x) => `<li>${esc(x)}</li>`).join('') : '<li class="faint">Nothing reported</li>');
    const voiceDpr = (d) => {
      const LN = { 'hi-IN': 'Hindi', 'kn-IN': 'Kannada', 'en-IN': 'English' };
      const ch = Z.loadChanges().filter((c) => c.src === 'Voice');
      return `<div class="vb-dpr"><div class="vb-dpr-head"><span class="chip sm on">${I('audio-lines', 'sm')} Drafted from voice · ${esc(d.when)}</span><span class="faint small">Spoken in ${esc(LN[d.lang] || d.lang || '—')} · written in English for the PM and client</span></div>
        <p class="summary">${esc(d.summary)}</p>
        <div class="split2"><div>
          <div class="label">Work done today</div><ul class="small">${li(d.work_done)}${ch.map((c) => `<li>${c.ids.length} elements → ${esc(Z.STATUS[c.to] || c.to)} <span class="faint">(confirmed by voice, ${esc(c.when)})</span></li>`).join('')}</ul>
          <div class="label">Labour</div><ul class="small">${li(d.labour)}</ul>
          <div class="label">Materials</div><ul class="small">${li(d.materials)}</ul>
        </div><div>
          <div class="label">Issues & risks</div><ul class="small">${li(d.issues)}</ul>
          <div class="label">Plan for tomorrow</div><ul class="small">${li(d.tomorrow)}</ul>
          <div class="label">What the supervisor said</div><div class="vb-transcript small">“${esc(d.transcript || '')}”</div>
          <div class="row" style="margin-top:12px"><button class="btn sm" data-snap>${I('cuboid', 'sm')} Show today's changes in 3D</button><div class="grow"></div>
            <button class="btn sm ghost" data-redo>${I('mic', 'sm')} Re-dictate</button><button class="btn sm primary" data-submit>Submit to PM</button></div>
        </div></div></div>`;
    };
    const dpr = () => {
      if (W.S.dpr) return voiceDpr(W.S.dpr);
      const ch = Z.loadChanges();
      const work = Z.recent.map((r) => `<li>${esc(r.what)} · ${r.ids.length} elements <span class="faint">(${r.how}, ${r.when})</span></li>`).join('') + ch.map((c) => `<li>${c.ids.length} elements → ${esc(Z.STATUS[c.to] || c.to)} <span class="faint">(${esc(c.src)}, ${esc(c.when)})</span></li>`).join('');
      const days = ['13', '14', '15', '16', '17', '18', '19'];
      return `<div class="row" style="margin-bottom:10px">${days.map((d, i) => `<button class="chip sm ${i === 6 ? 'on' : ''}">${d} Nov${i === 6 ? ' · draft' : i === 5 ? ' · submitted' : ''}</button>`).join('')}</div>
        <div class="split2"><div>
          <div class="label">Work done today · from confirmed updates</div><ul class="small" style="margin:6px 0 12px;padding-left:18px">${work}</ul>
          <div class="update-card small" style="margin-bottom:12px">${I('triangle-alert', 'sm')} <b>Gap:</b> no update for Level 3 west today. <a href="capture.html?ctx=L3-West" style="text-decoration:underline">Add one</a></div>
          <div class="label">Labour</div><p class="small" style="margin:6px 0 12px">142 of 160 present · 24 idle (8 carpenters, Level 3 west)</p>
          <div class="label">Materials</div><p class="small" style="margin:6px 0 12px">Received: AAC blocks 2,400 nos · Consumed: cement 64 bags · Shortage forecast: rebar 18 t</p>
        </div><div>
          <div class="label">Issues & RFIs</div><p class="small" style="margin:6px 0 12px">RFI-015 raised (lap length, C-14). RFI-014 still open, blocking Level 3 west.</p>
          <div class="label">Weather</div><p class="small" style="margin:6px 0 12px">29°C · clear · no lost hours</p>
          <div class="label">Tomorrow</div><p class="small" style="margin:6px 0 12px">Pour C-08 to C-10 · start slab shuttering S-7, S-8 · QA sign-off W-E1, W-E2</p>
          <div class="row"><button class="btn sm" data-snap>${I('cuboid', 'sm')} Show today's changes in 3D</button><div class="grow"></div>
            ${Z.role() === 'SM' ? `<button class="btn sm primary" data-submit>Submit to PM</button>` : `<button class="btn sm" data-submit>Comment</button><button class="btn sm primary" data-approve>Approve & share with client</button>`}</div>
        </div></div>`;
    };
    const analytics = () => {
      const kpi = (l, v, s) => `<div class="kpi"><div class="faint small">${l}</div><div class="v num">${v}</div>${s ? `<div class="faint tiny">${s}</div>` : ''}</div>`;
      return `<div class="row" style="margin-bottom:10px"><select class="select" style="width:auto;height:32px"><option>Last 12 weeks</option><option>Month to date</option><option>Since start</option></select>
          <select class="select" style="width:auto;height:32px"><option>All levels</option>${Z.LEVELS.map((l) => `<option>${l}</option>`).join('')}</select>
          <select class="select" style="width:auto;height:32px"><option>All contractors</option><option>Crew B · Civil</option><option>Crew C · Masonry</option></select></div>
        <div class="fix" style="margin:0 0 12px">${I('sparkles', 'sm')} Tower A is <b>${Z.overallPct()}% complete against ${Z.plannedPct(Z.TODAY_W)}% planned</b> (SPI ${(Z.overallPct() / Z.plannedPct(Z.TODAY_W)).toFixed(2)}). Most of the gap is on Level 4 (east columns, slab) and Level 3 west (RFI-014). Top-out is forecast for ${Z.fmtWeek(51.43)}, 3 days after plan.
          <div style="margin-top:6px"><button class="btn sm ghost" data-nums>${showNums ? 'Hide numbers' : 'Show numbers'}</button></div></div>
        ${showNums ? `<div class="kpis" style="margin-bottom:12px">${kpi('Overall', Z.overallPct() + '%', 'plan ' + Z.plannedPct(Z.TODAY_W) + '%')}${kpi('SPI', (Z.overallPct() / Z.plannedPct(Z.TODAY_W)).toFixed(2))}${kpi('Days behind', '3', 'critical path')}${kpi('Idle labour', '24', 'today')}${kpi('QA pass rate', '92%', 'last 30 days')}${kpi('Open RFIs', '2')}${kpi('Shortages', '1', 'rebar')}</div>` : ''}
        <div class="split2"><div data-c1></div><div data-c2></div></div><div style="margin-top:16px" data-c3></div>`;
    };
    const library = () => {
      const lib = [['Weekly progress', 'Every Monday 09:00 · PM, Client', true], ['Monthly client report', '1st of month · Client', true], ['Delay analysis', 'On demand', false], ['Labour report', 'Daily 19:00 · PM', true], ['BOQ reconciliation', 'Weekly · Procurement', true], ['QA report', 'Weekly · QA lead', false]];
      return `<div class="split2"><div>${lib.map((r, i) => `<div class="icard ${i === 0 ? 'open' : ''}"><div class="row between"><b>${r[0]}</b>${r[2] ? `<span class="tag">${I('clock', 'sm')} Scheduled</span>` : ''}</div><div class="faint small">${r[1]}</div></div>`).join('')}</div>
        <div><div class="label">Weekly progress · builder</div>
          ${['Executive summary (AI)', 'S-curve & SPI', 'Progress by level', '3D snapshots', 'Delays & causes', 'Labour', 'Materials', 'Photos'].map((s, i) => `<label class="row small" style="padding:5px 0"><input type="checkbox" ${[0, 1, 2, 3, 4, 7].includes(i) ? 'checked' : ''}> ${s}</label>`).join('')}
          <div class="row" style="margin-top:10px"><select class="select" style="width:auto"><option>Every Monday 09:00 IST</option><option>Every Friday 17:00 IST</option></select><div class="seg"><button class="on">PDF</button><button>Excel</button><button>Link</button></div></div>
          <div class="row" style="margin-top:10px"><button class="btn sm" data-send>Send now</button><button class="btn sm primary" data-save>Save schedule</button></div>
          <div class="label" style="margin-top:14px">Sent</div>
          <table class="t"><tr><td>Weekly progress · 16 Nov</td><td class="faint small">PM, Client</td></tr><tr><td>Labour report · 18 Nov</td><td class="faint small">PM</td></tr><tr><td>Weekly progress · 09 Nov</td><td class="faint small">PM, Client</td></tr></table></div></div>`;
    };
    return {
      title: 'Reports', icon: 'chart-column', tabs: [{ id: 'dpr', label: 'Daily progress report' }, { id: 'analytics', label: 'Analytics' }, { id: 'library', label: 'Reports library' }],
      render: (tab) => (tab === 'analytics' ? analytics() : tab === 'library' ? library() : dpr()),
      bind(root, tab) {
        const redo = $('[data-redo]', root);
        if (redo && window.ZV) redo.onclick = () => ZV.toggle();
        const sub = $('[data-submit]', root);
        if (sub) sub.onclick = () => U.toast(Z.role() === 'SM' ? 'DPR · 19 Nov submitted to Priya M. for approval' : 'Comment added to DPR · 19 Nov');
        const ap = $('[data-approve]', root);
        if (ap) ap.onclick = () => U.toast('DPR · 19 Nov approved and shared with Horizon Developers (PDF + link)');
        const sn = $('[data-snap]', root);
        if (sn) sn.onclick = () => { const ids = Z.recent.flatMap((r) => r.ids).concat(Z.loadChanges().flatMap((c) => c.ids)); W.highlight(ids, { tags: Z.recent.map((r) => ({ ids: r.ids, cls: 'upd', html: esc(r.what) })) }); };
        const nb = $('[data-nums]', root);
        if (nb) nb.onclick = () => { showNums = !showNums; root.innerHTML = analytics(); this.bind(root, tab); };
        if (tab === 'analytics') {
          const sc = Z.scurve();
          ZC.line($('[data-c1]', root), { title: 'S-curve · cumulative progress', series: [{ name: 'Planned', short: 'planned', data: sc.planned, color: 'var(--series-1)', dash: true, labelDy: -8 }, { name: 'Actual', short: 'actual', data: sc.actual, color: 'var(--series-2)', labelDy: 8 }], xMin: 2, xMax: 60, xTicks: [10, 20, 30, 40, 50, 60], xFmt: (w) => Z.fmtWeek(w), yFmt: (v) => Math.round(v) + '%', xName: 'Week of', marker: { x: Z.TODAY_W, label: 'Today' }, height: 180, snap: 1.2 });
          ZC.bars($('[data-c2]', root), { title: 'Progress by level', data: Z.LEVELS.map((l, i) => ({ label: l, value: Z.levelPct(i) })).reverse(), max: 100, fmt: (v) => v + '%', labelName: 'Level', valueName: 'Complete', labelW: 64 });
          ZC.bars($('[data-c3]', root), { title: 'Delay causes · open delays', data: [{ label: 'Design clarification', value: 2, note: 'RFI-014, RFI-015' }, { label: 'Material', value: 1, note: 'Rebar PO' }, { label: 'Labour', value: 1, note: 'Bar benders 18/24' }, { label: 'Approval', value: 1, note: 'S-201 Rev B' }, { label: 'Weather', value: 0 }], max: 3, labelW: 140, labelName: 'Cause', valueName: 'Delays' });
        }
        const sd = $('[data-send]', root);
        if (sd) sd.onclick = () => U.toast('Weekly progress sent to Priya M. and Horizon Developers');
        const sv = $('[data-save]', root);
        if (sv) sv.onclick = () => U.toast('Schedule saved · next run Monday 09:00 IST');
      },
    };
  };

  /* ================================================================ Quality (S19) */
  WD.quality = (W, arg) => {
    const view = () => `<div class="label" style="margin-bottom:6px">Inspections</div>
      ${Z.inspections.map((x, i) => `<div class="icard" data-in="${i}"><div class="row between"><div><b>${esc(x.what)}</b><div class="faint small">${x.id} · ${esc(x.who)} · ${x.when}</div></div>
        ${x.result === 'Pending' ? `<div class="row" style="gap:6px"><button class="btn sm primary" data-pass="${i}">Sign off</button><button class="btn sm ghost danger" data-fail="${i}">Fail</button></div>` : `<span class="tag ${x.result === 'Failed' ? 'sev-high' : ''}">${x.result}</span>`}</div></div>`).join('')}
      <div class="label" style="margin:16px 0 6px">Open snags · pinned in 3D</div>
      ${Z.snags.map((s) => `<div class="icard" data-sn="${s.el}"><div class="row between"><div><b>${esc(s.what)}</b><div class="faint small">${s.id} · ${esc(byId(s.el).label)} · ${esc(s.who)} · due ${s.due}</div></div><span class="tag ${s.sev === 'High' ? 'sev-high' : s.sev === 'Medium' ? 'sev-med' : ''}">${s.sev}</span></div></div>`).join('')}
      <div style="margin-top:16px" data-rate></div>`;
    return {
      title: 'QA inspections & snags', icon: 'shield-check', wide: true,
      render: () => view(),
      bind(root) {
        $$('[data-in]', root).forEach((c) => (c.onclick = (e) => { if (e.target.closest('button')) return; const x = Z.inspections[+c.dataset.in]; W.highlight(x.els, { tags: [{ ids: x.els, html: `${I('shield-check', 'sm')}${x.id} · ${x.result}` }] }); }));
        $$('[data-sn]', root).forEach((c) => (c.onclick = () => W.select([c.dataset.sn], { fly: true })));
        const sign = (i, ok) => {
          const x = Z.inspections[i];
          x.result = ok ? 'Passed' : 'Failed';
          x.els.forEach((id) => { const e = byId(id); e.qa = ok ? 'passed' : 'failed'; if (ok && e.status === 'qa') { e.status = 'completed'; } });
          if (ok) Z.saveChanges([{ ids: x.els, to: 'completed', pct: 100, src: 'QA sign-off', when: 'just now' }]);
          U.toast(ok ? `${x.id} signed off · ${x.els.length} elements Completed` : `${x.id} failed · snag created and assigned`, { icon: ok ? 'shield-check' : 'triangle-alert' });
          W.scene.request();
          root.innerHTML = view();
          this.bind(root);
        };
        $$('[data-pass]', root).forEach((b) => (b.onclick = () => sign(+b.dataset.pass, true)));
        $$('[data-fail]', root).forEach((b) => (b.onclick = () => sign(+b.dataset.fail, false)));
        ZC.bars($('[data-rate]', root), { title: 'QA pass rate by contractor · 30 days', data: [{ label: 'Crew B · Civil', value: 94 }, { label: 'Crew C · Masonry', value: 88 }, { label: 'Volt Services', value: 96 }], max: 100, fmt: (v) => v + '%', labelW: 120, labelName: 'Contractor', valueName: 'Pass rate' });
      },
      onOpen() { W.setLens('quality', true); W.setTags(Z.snags.map((s) => ({ ids: [s.el], cls: 'pin', html: `${I('triangle-alert', 'sm')}${s.id} · ${s.sev}`, fn: () => W.select([s.el], { fly: true }) }))); },
      onClose() { W.setLens(W.S.baseLens, true); W.setTags([]); W.clearHighlight(); },
    };
  };

  /* ================================================================ AI insights (S26) */
  const BOTTLENECK = ['Idle labour', 'Productivity'];
  WD.insights = (W, arg) => {
    let open = arg.id || Z.insights[0].id;
    const snoozed = new Set();
    const tabOf = (x) => (BOTTLENECK.includes(x.type) ? 'bottlenecks' : 'risks');
    const startTab = arg.tab || (arg.id ? tabOf(Z.insights.find((x) => x.id === arg.id) || Z.insights[0]) : 'risks');
    const queue = () => {
      const list = Z.insights.filter((x) => !W.S.dismissed.has(x.id) && !snoozed.has(x.id));
      return `<p class="faint small" style="margin:0 0 10px">The AI prepared these actions. One tap sends each one to Change Review; nothing changes on site until you confirm there.</p>
        ${list.map((x) => `<div class="icard" style="cursor:default"><div class="row between"><span class="tag ${x.sev === 'High' ? 'sev-high' : x.sev === 'Medium' ? 'sev-med' : ''}">${x.type}</span><span class="faint tiny">${x.recovers !== '—' ? esc(x.recovers) : ''}</span></div>
          <div style="font-weight:600;margin-top:6px">${esc(x.fix)}</div><div class="faint small" style="margin-top:2px">For: ${esc(x.title)}</div>
          <div class="row wrap" style="margin-top:10px"><a class="btn sm primary" href="review.html?src=insight&id=${x.id}">${I('check', 'sm')} Approve</a><button class="btn sm" data-show="${x.id}">${I('crosshair', 'sm')} Show</button><button class="btn sm ghost" data-snooze="${x.id}">${I('clock', 'sm')} Snooze</button><button class="btn sm ghost" data-dis="${x.id}">Dismiss</button></div></div>`).join('') || '<p class="faint small">Queue is empty.</p>'}`;
    };
    const view = (tab) => {
      if (tab === 'queue') return queue();
      const list = Z.insights.filter((x) => !W.S.dismissed.has(x.id) && tabOf(x) === tab);
      return `<p class="faint small" style="margin:0 0 10px">${tab === 'risks' ? 'Auto-detected risks to dates, sequence and model data.' : 'Where crews, materials or output are stuck right now.'}</p>
        ${list.map((x) => `<div class="icard ${open === x.id ? 'open' : ''}" data-x="${x.id}">
          <div class="row between"><span class="tag ${x.sev === 'High' ? 'sev-high' : x.sev === 'Medium' ? 'sev-med' : ''}">${x.type} · ${x.sev}</span></div>
          <div style="font-weight:600;margin-top:6px">${esc(x.title)}</div><div class="muted small" style="margin-top:2px">${esc(x.body)}</div>
          ${open === x.id ? `<div style="margin-top:8px">${x.evidence.map((e) => `<div class="ev"><b>${e.src}</b><span>${esc(e.text)}</span></div>`).join('')}</div>
            <div class="fix">${I('sparkles', 'sm')} <b>Suggested fix.</b> ${esc(x.fix)} ${x.recovers !== '—' ? `<span class="faint">${x.recovers}.</span>` : ''}</div>
            <div class="row wrap" style="margin-top:10px"><button class="btn sm" data-show="${x.id}">${I('crosshair', 'sm')} Show in 3D</button>
              <a class="btn sm primary" href="review.html?src=insight&id=${x.id}">${I('wand-sparkles', 'sm')} Apply via review</a>
              <button class="btn sm ghost" data-task="${x.id}">${I('plus', 'sm')} Task</button><button class="btn sm ghost" data-dis="${x.id}">Dismiss</button></div>` : ''}
        </div>`).join('')}
        ${list.length ? '' : '<p class="faint small">Nothing here right now.</p>'}
        <div class="cmd glass" style="margin-top:12px;min-height:44px;padding:4px 4px 4px 12px"><input data-follow placeholder="Ask a follow-up about these insights…"><button class="icon-btn sm on" data-send>${I('send-horizontal', 'sm')}</button></div>`;
    };
    const showIns = (x) => W.highlight(x.els, { tags: [{ ids: x.els, cls: 'ins', html: `<span class="spark">${I('sparkles', 'sm')}</span>${esc(x.title)}` }] });
    return {
      title: 'AI insights', icon: 'sparkles', tabs: [{ id: 'risks', label: 'Risks' }, { id: 'bottlenecks', label: 'Bottlenecks' }, { id: 'queue', label: 'Action queue' }], startTab,
      render: (tab) => view(tab),
      bind(root, tab) {
        const re = () => { root.innerHTML = view(tab); this.bind(root, tab); };
        $$('[data-snooze]', root).forEach((b) => (b.onclick = () => { snoozed.add(b.dataset.snooze); U.toast('Snoozed until tomorrow 08:00', { icon: 'clock' }); re(); }));
        $$('[data-x]', root).forEach((c) => (c.onclick = (e) => { if (e.target.closest('button,a,input')) return; open = c.dataset.x; re(); showIns(Z.insights.find((x) => x.id === open)); }));
        $$('[data-show]', root).forEach((b) => (b.onclick = () => showIns(Z.insights.find((x) => x.id === b.dataset.show))));
        $$('[data-task]', root).forEach((b) => (b.onclick = () => U.toast('Task created from insight · assigned to Priya M.', { icon: 'plus' })));
        $$('[data-dis]', root).forEach((b) => (b.onclick = () => U.menu(b, [{ header: 'Why dismiss?' }, ...['Already handled', 'Not relevant', 'Data is wrong'].map((r) => ({ label: r, fn: () => { W.S.dismissed.add(b.dataset.dis); W.refreshOverlays(); re(); U.toast('Dismissed · the AI learns from your reason', { icon: 'sparkles' }); } }))])));
        const f = $('[data-follow]', root), s = $('[data-send]', root);
        const go = () => { if (f.value.trim()) { W.ask(f.value); f.value = ''; } };
        if (s) s.onclick = go;
        if (f) f.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      },
      onOpen() { const x = Z.insights.find((i) => i.id === open); if (x && arg.id) showIns(x); },
    };
  };

  /* ================================================================ RFIs (S23) */
  WD.rfis = (W, arg) => {
    let cur = arg.id || null;
    let court = 'All';
    const courts = ['All', ...new Set(Z.rfis.map((r) => r.court))];
    const list = () => `<div class="row" style="margin-bottom:8px"><span class="faint small">${Z.rfis.filter((r) => r.status === 'Open').length} open · pins shown on the model</span><div class="grow"></div><button class="btn sm" data-new>${I('plus', 'sm')} New RFI</button></div>
      <div class="row wrap" style="margin-bottom:10px;gap:6px"><span class="faint tiny">Ball in court</span>${courts.map((c) => `<button class="chip sm ${court === c ? 'on' : ''}" data-court="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      ${Z.rfis.filter((r) => court === 'All' || r.court === court).map((r) => `<div class="icard" data-r="${r.id}"><div class="row between"><b>${r.id}</b><span class="tag ${r.status === 'Open' ? 'sev-med' : ''}">${r.status}</span></div><div class="small" style="margin-top:4px">${esc(r.subject)}</div>
        ${r.clash ? `<div style="margin-top:6px"><span class="tag">${I('box-select', 'sm')} Clash-linked · ${esc(r.clash)}</span></div>` : ''}
        <div class="faint tiny" style="margin-top:4px">Ball in court: ${esc(r.court)} · due ${r.due}${r.impact !== 'None' ? ' · ' + esc(r.impact) : ''}</div></div>`).join('')}`;
    const detail = (r) => `<button class="btn sm ghost" data-back>${I('chevron-left', 'sm')} All RFIs</button>
      <h3 style="margin:10px 0 4px">${r.id}</h3><div class="small">${esc(r.subject)}</div>
      <div class="row wrap" style="margin:10px 0"><span class="tag">${r.status}</span><span class="tag">Ball in court: ${esc(r.court)}</span><span class="tag">Due ${r.due}</span>${r.clash ? `<span class="tag">${I('box-select', 'sm')} ${esc(r.clash)}</span>` : ''}</div>
      ${r.impact !== 'None' ? `<div class="update-card small">${I('triangle-alert', 'sm')} ${esc(r.impact)} · shown as Blocked on the board and in Delays</div>` : ''}
      <div class="row" style="margin:10px 0"><a class="btn sm" href="drawing.html?no=${r.drawing}">${I('file-text', 'sm')} ${r.drawing}</a><button class="btn sm" data-show>${I('crosshair', 'sm')} Show in 3D</button></div>
      <div class="label" style="margin:12px 0 6px">Thread</div>
      ${r.thread.map((m) => `<div class="icard" style="cursor:default"><div class="row between"><b class="small">${esc(m.who)} <span class="faint">${m.role}</span></b><span class="faint tiny">${m.when}</span></div><div class="small" style="margin-top:4px">${esc(m.text)}</div></div>`).join('')}
      <textarea class="input" rows="3" style="margin-top:10px" placeholder="Reply, or attach a markup…"></textarea>
      <div class="row" style="margin-top:8px;justify-content:flex-end"><button class="btn sm ghost" data-close-rfi>Close RFI</button><button class="btn sm primary" data-reply>Send</button></div>`;
    return {
      title: 'RFIs · open issues', icon: 'circle-help',
      render: () => { const r = cur && Z.rfis.find((x) => x.id === cur); return r ? detail(r) : list(); },
      bind(root) {
        const re = () => { root.innerHTML = this.render(); this.bind(root); };
        $$('[data-court]', root).forEach((b) => (b.onclick = () => { court = b.dataset.court; re(); }));
        $$('[data-r]', root).forEach((c) => (c.onclick = () => { cur = c.dataset.r; re(); const r = Z.rfis.find((x) => x.id === cur); W.highlight(r.els, { fly: true, tags: [{ ids: r.els, cls: 'pin', html: `${I('circle-help', 'sm')}${r.id}` }] }); }));
        const b = $('[data-back]', root);
        if (b) b.onclick = () => { cur = null; re(); W.refreshOverlays(); W.scene.setFocus(null); };
        const sh = $('[data-show]', root);
        if (sh) sh.onclick = () => { const r = Z.rfis.find((x) => x.id === cur); W.highlight(r.els, { tags: [{ ids: r.els, cls: 'pin', html: `${I('circle-help', 'sm')}${r.id}` }] }); };
        const rp = $('[data-reply]', root);
        if (rp) rp.onclick = () => { const ta = $('textarea', root); if (!ta.value.trim()) return; Z.rfis.find((x) => x.id === cur).thread.push({ who: Z.me().name, role: Z.me().role, when: 'just now', text: ta.value }); re(); };
        const cl = $('[data-close-rfi]', root);
        if (cl) cl.onclick = () => { const r = Z.rfis.find((x) => x.id === cur); r.status = 'Closed'; U.toast(`${r.id} closed · linked tasks unblocked`); cur = null; re(); W.refreshOverlays(); };
        const nw = $('[data-new]', root);
        if (nw) nw.onclick = () => {
          const sel = W.S.sel.map(byId);
          U.modal({ title: 'New RFI', body: `<div class="col"><label class="field"><span>Subject</span><input class="input" placeholder="What needs clarifying?"></label>
            <div class="small faint">Linked to: ${sel.length ? sel.map((e) => esc(e.label)).join(', ') : 'current view · ' + (W.S.ctxLevel != null ? Z.LEVELS[W.S.ctxLevel] : 'Tower A')}</div>
            <label class="field"><span>Ball in court</span><select class="select"><option>Architect</option><option>Structural consultant</option><option>MEP consultant</option></select></label></div>`,
            actions: [{ label: 'Cancel', ghost: true }, { label: 'Raise RFI', primary: true, fn: () => U.toast('RFI-016 raised · pinned in the model') }] });
        };
      },
      onOpen() { if (cur) { const r = Z.rfis.find((x) => x.id === cur); if (r) W.highlight(r.els, { fly: true, tags: [{ ids: r.els, cls: 'pin', html: `${I('circle-help', 'sm')}${r.id}` }] }); } },
      onClose() { W.scene.setFocus(null); },
    };
  };

  /* ================================================================ Model versions (S27) */
  WD.versions = (W, arg) => {
    const decided = {};
    const branchSvg = () => {
      const X = { v1: 24, v2: 140, v3: 256 }, Y = 22, YB = 58;
      const main = Z.versions.map((v) => `<circle cx="${X[v.id]}" cy="${Y}" r="${v.status === 'Active' ? 7 : 5}" fill="${v.status === 'Active' ? 'var(--text-1)' : 'var(--text-3)'}"/><text x="${X[v.id]}" y="${Y - 12}" text-anchor="middle" style="font-size:10px;fill:var(--text-2)">${v.id} · ${v.rev}</text>`).join('');
      const b1 = Z.branches[0], b2 = Z.branches[1];
      return `<svg viewBox="0 0 320 84" style="width:100%;height:auto;display:block">
        <line x1="${X.v1}" y1="${Y}" x2="300" y2="${Y}" stroke="var(--text-3)" stroke-width="1.5"/>
        <path d="M${X.v2} ${Y} C ${X.v2 + 20} ${YB}, ${X.v2 + 30} ${YB}, ${X.v2 + 50} ${YB} L ${X.v3 - 50} ${YB} C ${X.v3 - 30} ${YB}, ${X.v3 - 20} ${YB}, ${X.v3} ${Y}" fill="none" stroke="var(--series-1)" stroke-width="1.5"/>
        <text x="${(X.v2 + X.v3) / 2}" y="${YB + 14}" text-anchor="middle" style="font-size:10px;fill:var(--text-2)">${esc(b1.label)} · merged</text>
        <path d="M${X.v3} ${Y} C ${X.v3 + 14} ${YB}, ${X.v3 + 22} ${YB}, 300 ${YB}" fill="none" stroke="var(--series-2)" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="300" y="${YB + 14}" text-anchor="end" style="font-size:10px;fill:var(--text-2)">${esc(b2.label)} · open</text>
        ${main}</svg>`;
    };
    const view = () => `<div class="label" style="margin-bottom:6px">Branch history</div>${branchSvg()}
      <div class="row between" style="margin:10px 0 4px"><label class="row small"><span class="switch"><input type="checkbox" data-cmp ${W.S.ov.versions ? 'checked' : ''}><i></i></span> Compare v2 ↔ v3 on the model</label></div>
      ${Z.versions.map((v) => `<div class="icard" style="cursor:default"><div class="row between"><b>${v.id} · ${v.rev}</b><span class="tag">${v.status}</span></div><div class="faint small">${v.disc} · ${v.date} · ${v.by}</div></div>`).join('')}
      ${Z.branches.map((b) => `<div class="icard" style="cursor:default"><div class="row between"><b>${I('git-branch', 'sm')} ${esc(b.label)}</b><span class="tag">${esc(b.status)}</span></div><div class="faint small">from ${b.from} · ${b.date} · ${esc(b.by)}</div></div>`).join('')}
      <div class="label" style="margin:14px 0 6px">What changed · v2 → v3</div>
      <div class="legend-row">${[['completed', 'Added', Z.diff.added], ['in-progress', 'Modified', Z.diff.modified], ['delayed', 'Deleted', Z.diff.deleted], ['not-started', 'Unchanged', Z.diff.unchanged]].map(([s, l, n]) => `<span class="status"><i class="dot ${Z.STATUS_CLASS[s]}"></i>${l} <b class="num">${n}</b></span>`).join('')}</div>
      <div class="label" style="margin:14px 0 6px">Needs a decision · ${Z.decisions.length - Object.keys(decided).length}</div>
      ${Z.decisions.map((d, i) => `<div class="icard" data-d="${d.el}"><div class="row between"><div><b class="small">${esc(d.what)}</b><div class="faint tiny">${esc(d.was)}</div></div>
        ${decided[i] ? `<span class="tag">${decided[i]}</span>` : `<div class="row" style="gap:4px">${d.opts.map((o) => `<button class="btn sm" data-opt="${i}|${o}">${o}</button>`).join('')}</div>`}</div></div>`).join('')}
      <div class="fix">${I('circle-check', 'sm')} <b>${Z.diff.unchanged + Z.diff.modified} elements matched by GUID.</b> Status, checklists, photos and comments carried over to v3.</div>
      <div class="row wrap" style="margin-top:12px"><button class="btn sm" data-up>${I('upload', 'sm')} Upload new version</button><button class="btn sm primary" data-exp>${I('download', 'sm')} Export IFC with progress</button></div>`;
    return {
      title: 'Model versions · IFC ↔ DB', icon: 'git-compare',
      render: () => view(),
      bind(root) {
        $$('[data-d]', root).forEach((c) => (c.onclick = (e) => { if (e.target.closest('button')) return; W.select([c.dataset.d], { fly: true }); }));
        const cmp = $('[data-cmp]', root);
        if (cmp) cmp.onchange = () => W.setDiff(cmp.checked);
        $$('[data-opt]', root).forEach((b) => (b.onclick = () => { const [i, o] = b.dataset.opt.split('|'); decided[i] = o; U.toast(`${Z.decisions[i].what}: ${o}`); root.innerHTML = view(); this.bind(root); }));
        $('[data-up]', root).onclick = () => U.modal({ title: 'Upload new model version', body: '<div class="drop">Drop IFC files (IFC2x3 / IFC4)<br><span class="faint small">Elements are matched by GUID. You decide on deleted or changed elements that had progress.</span></div>', actions: [{ label: 'Cancel', ghost: true }] });
        $('[data-exp]', root).onclick = () => U.toast('Exported RR_TowerA_v3_progress.ifc · Pset_ZentriProgress (status, %, dates) on 245 elements', { icon: 'download' });
      },
    };
  };

  /* ================================================================ Project settings (this project only) */
  WD.project = (W, arg) => {
    const syncRows = () => Z.projectSync.map((x) => `<div class="icard row" style="cursor:default;gap:12px">${I(x.icon)}<div class="grow"><b>${esc(x.name)}</b><div class="faint small">${esc(x.what)}</div></div>
        ${x.status === 'Connected' ? `<span class="status small"><i class="dot s-completed"></i>Synced ${esc(x.last)}</span><button class="btn sm" data-sync="${esc(x.name)}">${I('refresh-cw', 'sm')} Sync now</button>` : `<span class="faint small">Not connected</span><button class="btn sm primary" data-conn="${esc(x.name)}">Connect</button>`}</div>`).join('');
    const sync = () => `<p class="faint small" style="margin:0 0 10px">Connections for Tower A only. Organisation-wide integrations live in Settings.</p>${syncRows()}
      <div class="label" style="margin:14px 0 6px">IFC ↔ database health</div>
      <table class="t"><tr><td>IFC → database</td><td class="r small">In sync · 19 Nov 09:12</td></tr><tr><td>Database → IFC</td><td class="r small">Last export 18 Nov</td></tr><tr><td>GUID match rate</td><td class="r num">${(((Z.diff.unchanged + Z.diff.modified) / (Z.elements.length - Z.diff.added)) * 100).toFixed(1)}%</td></tr></table>`;
    const ACCESS = { PM: 'Admin', BIM: 'Edit model', SM: 'Update progress', CON: 'Update own tasks', CL: 'View only' };
    const perms = () => `<div class="row" style="margin-bottom:10px"><span class="faint small">${Z.members.length} people on this project</span><div class="grow"></div><button class="btn sm" data-invite>${I('user-plus', 'sm')} Add to project</button></div>
      <table class="t"><tr><th>Person</th><th>Role</th><th>Access on Tower A</th></tr>
      ${Z.members.map((m) => `<tr><td><div class="row"><span class="avatar sm">${esc(m.name[0])}</span><div>${esc(m.name)}<div class="faint tiny">${esc(m.title)}</div></div></div></td><td><span class="tag">${Z.ROLES[m.role]}</span></td>
        <td><select class="select" style="height:30px;width:auto">${['Admin', 'Edit model', 'Update progress', 'Update own tasks', 'View only'].map((a) => `<option ${ACCESS[m.role] === a ? 'selected' : ''}>${a}</option>`).join('')}</select></td></tr>`).join('')}</table>
      <p class="faint small" style="margin-top:10px">${I('lock', 'sm')} Clients see approved drawings, reports and the model only. Changes to access are recorded in the audit trail.</p>`;
    const general = () => `<div class="col" style="gap:12px">
      <label class="field"><span>Project</span><input class="input" value="${esc(Z.project.name)} · ${esc(Z.project.building)}"></label>
      <div class="row" style="gap:12px"><label class="field grow"><span>Client</span><input class="input" value="${esc(Z.project.client)}"></label><label class="field grow"><span>Location</span><input class="input" value="${esc(Z.project.city)}"></label></div>
      <div class="row" style="gap:12px"><label class="field grow"><span>Start</span><input class="input" value="${Z.project.start}"></label><label class="field grow"><span>Planned completion</span><input class="input" value="${Z.project.end}"></label><label class="field grow"><span>Time zone</span><input class="input" value="${Z.project.tz}"></label></div></div>
      <div class="label" style="margin:16px 0 6px">Checklist templates in use</div>
      <table class="t">${Object.entries(Z.templates).map(([k, t]) => `<tr><td>${esc(t.name)}</td><td class="faint small">${t.ifc}</td><td class="r small">${t.version} · ${Z.elements.filter((e) => e.type === k).length} elements</td></tr>`).join('')}</table>
      <div class="row" style="margin-top:12px"><a class="btn sm ghost" href="settings-templates.html">${I('list-checks', 'sm')} Edit templates (organisation)</a><div class="grow"></div><button class="btn sm primary" data-save>Save</button></div>`;
    return {
      title: 'Project settings · Tower A', icon: 'settings', wide: true, tabs: [{ id: 'sync', label: 'Sync' }, { id: 'perms', label: 'Permissions' }, { id: 'general', label: 'General' }],
      render: (tab) => (tab === 'perms' ? perms() : tab === 'general' ? general() : sync()),
      bind(root) {
        $$('[data-sync]', root).forEach((b) => (b.onclick = async () => { b.innerHTML = `${I('refresh-cw', 'sm')} Syncing…`; await U.sleep(900); b.innerHTML = `${I('check', 'sm')} Up to date`; U.toast(`${b.dataset.sync} · synced just now`); }));
        $$('[data-conn]', root).forEach((b) => (b.onclick = () => U.modal({ title: `Connect ${b.dataset.conn}`, body: `<p class="small muted">You will sign in to ${esc(b.dataset.conn)} and pick the project to link. RFIs and daily logs then sync both ways.</p>`, actions: [{ label: 'Cancel', ghost: true }, { label: 'Continue', primary: true, fn: () => U.toast(`${b.dataset.conn}: sign-in opened (not drawn in this mockup)`) }] })));
        const inv = $('[data-invite]', root);
        if (inv) inv.onclick = () => U.toast('Pick people from the organisation, then set their access on Tower A (not drawn in this mockup)', { icon: 'user-plus' });
        $$('select', root).forEach((s) => (s.onchange = () => U.toast('Access updated · audit entry added')));
        const sv = $('[data-save]', root);
        if (sv) sv.onclick = () => U.toast('Project settings saved');
      },
    };
  };

  /* ================================================================ Element detail (S06 · More) */
  WD.detail = (W, arg) => {
    const e = byId(arg.id);
    const t = Z.taskById[e.task];
    const tabs = [{ id: 'overview', label: 'Overview' }, { id: 'checklist', label: 'Checklist' }, { id: 'activity', label: 'Activity' }, { id: 'docs', label: 'Docs' }, { id: 'qty', label: 'Quantities' }, { id: 'ifc', label: 'IFC' }];
    const overview = () => `<div class="row" style="gap:14px">${U.ring(e.pct, { size: 64, stroke: 6, text: e.pct + '%', fs: 13, color: stCol[e.status] || 'var(--text-1)' })}<div>${U.status(e.status)}<div class="faint small" style="margin-top:4px">${esc(e.crew)} · ${esc(e.zone)} wing</div></div></div>
      <table class="t" style="margin-top:12px"><tr><td class="faint">Task</td><td>${t ? `<button class="btn sm ghost" data-task>${esc(t.name)}</button>` : '—'}</td></tr>
        <tr><td class="faint">Planned</td><td class="num">${e.ps ? Z.fmtWeek(e.ps) + ' → ' + Z.fmtWeek(e.pf) : '—'}</td></tr>
        <tr><td class="faint">${['completed', 'qa', 'reopened'].includes(e.status) ? 'Actual finish' : 'Forecast finish'}</td><td class="num">${e.doneW ? Z.fmtWeek(e.doneW) : '—'}</td></tr>
        <tr><td class="faint">Material</td><td>${esc(e.material)}</td></tr>
        ${e.reopened ? `<tr><td class="faint">Reopened</td><td class="small">${esc(e.reopened)}</td></tr>` : ''}</table>`;
    const checklistV = () => {
      const { items, ticks } = W.checklist(e);
      const tm = Z.templates[e.type];
      return `<div class="row between" style="margin-bottom:8px"><span class="small">${esc(tm.name)} (${tm.version})</span><span class="num small">${e.pct}%</span></div>
        ${items.map((it, i) => `<label class="lrow" style="padding:8px"><input type="checkbox" data-ck="${i}" ${ticks[i] ? 'checked' : ''}><span class="grow">${esc(it.name)}${it.isNew ? ' <span class="tag">new</span>' : ''}${ticks[i] ? `<div class="faint tiny">Done by Ravi S. · ${Z.fmtWeek(Math.min(e.doneW || Z.TODAY_W, Z.TODAY_W) - (items.length - i) * 0.15)}</div>` : ''}</span>
          ${it.photo ? `<span class="faint" title="Photo required">${I('camera', 'sm')}</span>` : ''}${it.qa ? '<span class="tag">QA</span>' : ''}<span class="num small faint">${it.w}%</span></label>`).join('')}
        ${tm.requiresQA ? `<div class="faint small" style="margin-top:8px">${I('shield-check', 'sm')} QA sign-off required: the last item sets “Awaiting QA” instead of Completed.</div>` : ''}
        <button class="btn sm" style="margin-top:10px" data-add>${I('plus', 'sm')} Add item to this element only</button>`;
    };
    const activity = () => {
      const ev = [];
      if (e.updated) ev.push(['just now', `${Z.STATUS[e.status]} · ${e.pct}%`, e.updated.how]);
      if (e.status === 'delayed') ev.push(['18 Nov 16:40', 'Flagged 3 days behind · shuttering not started', 'Photo · AI']);
      if (e.status !== 'not-started') ev.push([Z.fmtWeek(Math.min(e.startW, Z.TODAY_W)), 'Work started', 'Photo']);
      if (e.reopened) ev.push(['17 Nov', 'Reopened · template v4 added “Fire sealant”', 'System']);
      ev.push(['19 Nov 09:12', 'Carried over to model v3 · GUID match', 'Model versions']);
      return ev.map((x) => `<div class="ev" style="display:flex;gap:10px;padding:8px 0;border-top:1px solid var(--hairline)"><span class="faint small num" style="width:90px;flex:none">${x[0]}</span><span class="small grow">${esc(x[1])}</span><span class="tag">${x[2]}</span></div>`).join('');
    };
    const docs = () => {
      const ds = Z.docs.filter((d) => d.latest && d.els.includes(e.id));
      const rs = Z.rfis.filter((r) => r.els.includes(e.id));
      return `<div class="faint small" style="margin-bottom:8px">Latest approved revisions only</div>${ds.length ? ds.map((d) => `<a class="icard" style="display:block" href="drawing.html?no=${d.no}&rev=${d.rev}"><b>${d.no}</b> · ${esc(d.title)} <span class="faint">Rev ${d.rev}</span></a>`).join('') : '<div class="faint small">No linked drawings.</div>'}
        ${rs.length ? `<div class="label" style="margin:12px 0 6px">RFIs</div>${rs.map((r) => `<div class="icard" style="cursor:default"><b>${r.id}</b> · ${esc(r.subject)}</div>`).join('')}` : ''}`;
    };
    const qty = () => {
      const lines = { column: ['Concrete M25 (RMC)', 'Rebar Fe500'], slab: ['Concrete M25 (RMC)', 'Rebar Fe500', 'Shuttering ply 12 mm'], wall: ['AAC blocks 600×200×200', 'Cement OPC 53'] }[e.type];
      return `<table class="t"><tr><td class="faint">${e.qty.label}</td><td class="num">${e.qty.value} ${e.qty.unit}</td></tr><tr><td class="faint">Cost (5D)</td><td class="num">₹${Math.round(e.cost).toLocaleString('en-IN')}</td></tr></table>
        <div class="label" style="margin:12px 0 6px">Linked BOQ lines</div>${lines.map((l) => `<div class="lrow">${I('package', 'sm')}<span class="grow">${l}</span></div>`).join('')}`;
    };
    const ifc = () => `<div class="row" style="margin-bottom:8px"><span class="tag">${I('refresh-cw', 'sm')} In sync with model v3</span><span class="faint small">Read-only</span></div>
      <table class="t"><tr><td class="faint">GlobalId</td><td class="mono small">${e.guid}</td></tr><tr><td class="faint">Class</td><td>${e.ifc}</td></tr><tr><td class="faint">Name</td><td>${esc(e.name)}</td></tr>
        <tr><td class="faint">Storey</td><td>${e.levelName}</td></tr>${e.grid ? `<tr><td class="faint">Grid</td><td>${e.grid}</td></tr>` : ''}
        <tr><td class="faint">Pset_${e.ifc.replace('Ifc', '')}Common.LoadBearing</td><td>${e.type === 'wall' ? 'FALSE' : 'TRUE'}</td></tr>
        <tr><td class="faint">Pset_${e.ifc.replace('Ifc', '')}Common.FireRating</td><td>${e.type === 'wall' && e.level === 3 ? '<span class="faint">missing</span>' : e.type === 'wall' ? '2 h' : '—'}</td></tr>
        <tr><td class="faint">Pset_ZentriProgress.Status</td><td>${Z.STATUS[e.status]}</td></tr><tr><td class="faint">Pset_ZentriProgress.Percent</td><td class="num">${e.pct}</td></tr></table>`;
    const R = { overview, checklist: checklistV, activity, docs, qty, ifc };
    return {
      title: esc(e.label), icon: 'cuboid', wide: true, tabs,
      render: (tab) => R[tab](),
      bind(root, tab) {
        const tk = $('[data-task]', root);
        if (tk) tk.onclick = () => W.openBottom('schedule', { tab: 'gantt' });
        $$('[data-ck]', root).forEach((c) => (c.onchange = () => { W.toggleTick(e, +c.dataset.ck, c.checked); root.innerHTML = checklistV(); this.bind(root, tab); }));
        const ad = $('[data-add]', root);
        if (ad) ad.onclick = () => U.modal({ title: 'Add checklist item to ' + esc(e.label), body: '<label class="field"><span>Item</span><input class="input" value="Cover block check"></label><label class="field" style="margin-top:10px"><span>Weight %</span><input class="input" type="number" value="10"></label>',
          actions: [{ label: 'Cancel', ghost: true }, { label: 'Add', primary: true, fn: (m) => { const name = $('input', m).value || 'New item'; const w = +$$('input', m)[1].value || 10; W.checklist(e); e.items.push({ name, w, isNew: true }); e.ticks.push(false); U.toast(`Added “${esc(name)}” to ${esc(e.label)} only`); root.innerHTML = checklistV(); this.bind(root, tab); } }] });
      },
      onOpen() { W.select([e.id]); },
    };
  };
})();
