/* Zentri mockups · Settings area (organisation, members, templates, theme S29, QR, integrations, notifications). */
(function () {
  const { $, $$, esc } = U;
  const I = U.icon;
  const NAV = [
    ['organisation', 'Organisation', 'building-2'], ['members', 'Members & roles', 'users'], ['templates', 'Checklist templates', 'list-checks'],
    ['theme', 'Theme & branding', 'sliders-horizontal'], ['qr', 'Site QR codes', 'qr-code'], ['integrations', 'Integrations', 'link'], ['notifications', 'Notifications', 'bell'],
  ];
  const S = (window.Settings = {});

  S.mount = (id) => {
    U.topbar({ title: 'Settings', search: false, right: `<a class="btn sm ghost" href="${Z.wsUrl()}">${I('cuboid', 'sm')} Back to workspace</a>` });
    U.mockNav();
    document.body.insertAdjacentHTML('beforeend', `<div class="scene"></div><main class="page"><div class="page-inner" style="display:grid;grid-template-columns:230px 1fr;gap:24px;align-items:start">
      <nav class="glass" style="padding:8px;position:sticky;top:0">${NAV.map((n) => `<a href="settings-${n[0]}.html" class="row" style="padding:10px 12px;border-radius:10px;${n[0] === id ? 'background:var(--hover);font-weight:600' : 'color:var(--text-2)'}">${I(n[2], 'sm')}${n[1]}</a>`).join('')}</nav>
      <section id="sec"></section></div></main>`);
    S[id]($('#sec'));
  };
  const card = (title, body, foot) => `<div class="glass" style="padding:24px;margin-bottom:16px"><h3 style="margin-bottom:16px">${title}</h3>${body}${foot ? `<div class="row" style="justify-content:flex-end;margin-top:20px">${foot}</div>` : ''}</div>`;
  const field = (l, v, t) => `<label class="field"><span>${l}</span><input class="input" ${t ? `type="${t}"` : ''} value="${esc(v)}"></label>`;
  const saveBtns = '<button class="btn ghost">Cancel</button><button class="btn primary" data-save>Save</button>';
  const bindSave = (root, msg) => $$('[data-save]', root).forEach((b) => (b.onclick = () => U.toast(msg || 'Saved')));

  S.organisation = (root) => {
    root.innerHTML = `<h2 style="margin-bottom:16px">Organisation</h2>${card('Profile', `<div class="col" style="gap:14px">${field('Name', Z.org)}${field('Address', 'Gachibowli, Hyderabad')}
      <div class="row" style="gap:12px"><label class="field grow"><span>Time zone</span><select class="select"><option>IST (UTC+5:30)</option></select></label><label class="field grow"><span>Units</span><select class="select"><option>Metric</option><option>Imperial</option></select></label><label class="field grow"><span>Currency</span><select class="select"><option>₹ INR</option><option>$ USD</option></select></label></div></div>`, saveBtns)}`;
    bindSave(root);
  };

  S.members = (root) => {
    const draw = () => {
      root.innerHTML = `<div class="row between" style="margin-bottom:16px"><h2>Members & roles</h2><button class="btn primary" id="inv">${I('plus', 'sm')} Invite</button></div>
        <div class="glass" style="padding:8px 16px"><table class="t"><tr><th>Name</th><th>Role</th><th>Access</th><th>Last active</th></tr>
        ${Z.members.map((m) => `<tr><td><div class="row"><span class="avatar sm">${esc(m.name[0])}</span><div><div>${esc(m.name)}</div><div class="faint tiny">${esc(m.email)}</div></div></div></td><td><span class="tag">${Z.ROLES[m.role]}</span> <span class="faint tiny">${esc(m.title)}</span></td><td class="small">${esc(m.access)}</td><td class="faint small">${m.last}</td></tr>`).join('')}</table></div>`;
      $('#inv').onclick = () => U.modal({ title: 'Invite member', body: `<div class="col"><input class="input" placeholder="name@company.com"><select class="select">${Object.entries(Z.ROLES).map(([k, v]) => `<option>${v}</option>`).join('')}</select></div>`, actions: [{ label: 'Cancel', ghost: true }, { label: 'Send invite', primary: true, fn: (m) => { const v = $('input', m).value.trim(); if (!v) return true; Z.members.push({ name: v.split('@')[0], email: v, role: 'SM', title: 'Invited', access: 'Tower A', last: 'Pending' }); draw(); U.toast('Invite sent'); } }] });
    };
    draw();
  };

  S.templates = (root) => {
    let cur = 'column';
    const draw = () => {
      const t = Z.templates[cur];
      const tot = t.items.reduce((a, b) => a + b.w, 0);
      const count = Z.elements.filter((e) => e.type === cur).length, done = Z.elements.filter((e) => e.type === cur && e.status === 'completed').length;
      root.innerHTML = `<h2 style="margin-bottom:16px">Checklist templates</h2><div style="display:grid;grid-template-columns:230px 1fr;gap:16px">
        <div class="glass" style="padding:8px">${Object.entries(Z.templates).map(([k, v]) => `<button class="row" data-t="${k}" style="width:100%;padding:10px 12px;border-radius:10px;text-align:left;${k === cur ? 'background:var(--hover)' : ''}"><div class="grow"><div>${esc(v.name.split(' · ')[0])}</div><div class="faint tiny">${v.ifc}</div></div><span class="faint small num">${Z.elements.filter((e) => e.type === k).length}</span></button>`).join('')}</div>
        <div class="glass" style="padding:20px"><div class="row between"><h3>${esc(t.name)}</h3><span class="tag">${t.version} · ${count} elements</span></div>
        <table class="t" style="margin-top:12px"><tr><th>#</th><th>Item</th><th class="r">Weight</th><th>Photo</th><th>QA</th></tr>
        ${t.items.map((it, i) => `<tr><td class="faint">${i + 1}</td><td>${esc(it.name)}</td><td class="r num">${it.w}%</td><td><span class="switch"><input type="checkbox" ${it.photo ? 'checked' : ''}><i></i></span></td><td><span class="switch"><input type="checkbox" ${it.qa ? 'checked' : ''}><i></i></span></td></tr>`).join('')}</table>
        <div class="row between" style="margin-top:12px"><button class="btn sm" id="add">${I('plus', 'sm')} Add item</button><span class="small ${tot === 100 ? 'faint' : ''}" style="${tot === 100 ? '' : 'color:var(--status-delayed)'}">Weights total ${tot}%</span></div></div></div>`;
      $$('[data-t]', root).forEach((b) => (b.onclick = () => { cur = b.dataset.t; draw(); }));
      $('#add').onclick = () => U.modal({ title: `Add “Primer coat” to ${esc(t.name)}?`, body: `<p class="muted small">This changes live progress on site.</p><div class="update-card" style="margin-top:12px;padding:12px;border-radius:12px;border:1px solid var(--status-in-progress)"><div>Applies to <b>${count} ${cur === 'wall' ? 'walls' : cur === 'column' ? 'columns' : 'slab panels'}</b></div><div style="margin-top:4px"><b>${done}</b> Completed will be <span class="tag">↺ reopened · In progress</span></div></div>`,
        actions: [{ label: 'Cancel', ghost: true }, { label: 'New elements only', fn: () => U.toast('Added to new elements only · no change on site') }, { label: 'Apply to all', primary: true, fn: () => { t.items.push({ name: 'Primer coat', w: 0 }); U.toast(`${done} completed elements reopened · audit entries added`); draw(); } }] });
    };
    draw();
  };

  S.qr = (root) => {
    const zones = Z.LEVELS.flatMap((l, i) => ['West', 'East'].map((z) => ({ key: `L${i}-${z}`, label: `${l} · ${z}` })));
    root.innerHTML = `<div class="row between" style="margin-bottom:16px"><div><h2>Site QR codes</h2><p class="muted small">Post one placard per zone. Scanning it sets the context for Capture, so photos map to the right elements.</p></div><button class="btn primary" id="pr">${I('printer', 'sm')} Print all</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px">${zones.map((z) => `<div class="glass" style="padding:14px;text-align:center"><div style="display:inline-block">${U.qr('zentri/' + z.key, 110)}</div><div style="margin-top:8px;font-weight:500" class="small">${z.label}</div><div class="faint tiny">Tower A</div></div>`).join('')}</div>
      <p class="faint small" style="margin-top:12px">Illustrative pattern, not scannable. When a model version changes levels or zones, affected placards are flagged for reprint.</p>`;
    $('#pr').onclick = () => U.toast(`${zones.length} placards sent to the print dialog`, { icon: 'printer' });
  };

  S.integrations = (root) => {
    const items = [['Schedule import', 'Primavera XER · MS Project · CSV', 'calendar-range', true], ['Cloud storage', 'Drawings and photos', 'folder', false], ['Email', 'Report delivery and invites', 'mail', true]];
    root.innerHTML = `<h2 style="margin-bottom:16px">Integrations</h2>${items.map((x) => `<div class="glass row" style="padding:16px 20px;margin-bottom:10px">${I(x[2])}<div class="grow"><b>${x[0]}</b><div class="faint small">${x[1]}</div></div><button class="btn sm ${x[3] ? '' : 'primary'}">${x[3] ? 'Connected' : 'Connect'}</button></div>`).join('')}`;
  };

  S.notifications = (root) => {
    const rows = ['Delay predicted', 'Idle labour', 'Material shortage', 'RFI due', 'Approval requested', 'Daily report ready'];
    root.innerHTML = `<h2 style="margin-bottom:16px">Notifications</h2><div class="glass" style="padding:8px 16px"><table class="t"><tr><th>Alert</th><th>PM</th><th>SM</th><th>Email</th><th>Push</th></tr>
      ${rows.map((r, i) => `<tr><td>${r}</td>${[1, i % 2, 1, i < 4].map((v) => `<td><span class="switch"><input type="checkbox" ${v ? 'checked' : ''}><i></i></span></td>`).join('')}</tr>`).join('')}</table></div>`;
  };

  /* ---------- S29 Theme & branding ---------- */
  S.theme = (root) => {
    const saved = ZTheme.load();
    let mode = ZTheme.mode();
    let draft = JSON.parse(JSON.stringify({ light: saved.light || {}, dark: saved.dark || {}, brand: saved.brand || {} }));
    const tok = () => ZTheme.tokensFor(draft, mode);
    const set = (k, v) => { draft[mode] = draft[mode] || {}; draft[mode][k] = v; preview(); warn(); };
    const color = (k, label) => `<label class="field"><span>${label}</span><div class="row"><input type="color" data-k="${k}" value="${tok()[k]}" style="width:40px;height:34px;border:0;background:none;padding:0"><input class="input" data-kt="${k}" value="${tok()[k]}" style="width:110px"></div></label>`;
    const range = (k, label, min, max, step, unit) => `<label class="field"><span>${label} · <b data-v="${k}">${tok()[k]}${unit || ''}</b></span><input type="range" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${tok()[k]}"></label>`;
    const sel = (k, label, opts) => `<label class="field"><span>${label}</span><select class="select" data-s="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(tok()[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;

    function draw() {
      root.innerHTML = `<div class="row between" style="margin-bottom:16px"><div><h2>Theme & branding</h2><p class="muted small">One set of tokens drives every screen. Save to restyle the whole product.</p></div>
        <div class="seg"><button data-md="light" class="${mode === 'light' ? 'on' : ''}">${I('sun', 'sm')} Light matte</button><button data-md="dark" class="${mode === 'dark' ? 'on' : ''}">${I('moon', 'sm')} Dark smoked</button></div></div>
        <div style="display:grid;grid-template-columns:minmax(340px,420px) 1fr;gap:20px;align-items:start">
        <div class="glass" style="padding:20px"><div class="col" style="gap:16px">
          <div class="label">Colours</div><div class="row wrap" style="gap:12px">${color('color-primary', 'Primary')}${color('color-secondary', 'Secondary')}${color('accent-cyan', 'Accent')}</div>
          <div class="row wrap" style="gap:12px">${color('glass-tint', 'Surface tint')}${color('bg-scene-top', 'Scene top')}${color('bg-scene-bottom', 'Scene bottom')}</div>
          <div class="label">Glass</div>${range('glass-opacity', 'Opacity', 0.2, 0.95, 0.01)}${range('glass-blur', 'Blur', 0, 40, 1, 'px')}${range('glass-grain', 'Grain', 0, 0.08, 0.005)}${range('glass-border-alpha', 'Border strength', 0, 0.9, 0.01)}
          <div class="label">Shape & type</div>${range('radius-panel', 'Panel radius', 0, 28, 1, 'px')}
          ${sel('font-family', 'Font', Object.entries(ZTheme.FONTS).map(([k, v]) => [k, v.label]))}${range('font-size-base', 'Base size', 12, 17, 1, 'px')}
          <div class="row" style="gap:12px">${sel('font-weight-heading', 'Heading', [[500, '500'], [600, '600'], [700, '700']])}${sel('font-weight-body', 'Body', [[300, '300'], [400, '400'], [500, '500']])}${sel('font-weight-label', 'Label', [[400, '400'], [500, '500'], [600, '600']])}</div>
          ${sel('space-unit', 'Density', [[3, 'Compact'], [4, 'Comfortable'], [5, 'Spacious']])}
          <div class="label">Status colours</div><div class="row wrap" style="gap:10px">${[['status-completed', 'Done'], ['status-in-progress', 'Active'], ['status-delayed', 'Delayed'], ['status-blocked', 'Blocked'], ['status-qa', 'QA'], ['status-not-started', 'Idle']].map(([k, l]) => `<label class="row small" style="gap:6px"><input type="color" data-k="${k}" value="${tok()[k]}" style="width:26px;height:26px;border:0;padding:0;background:none">${l}</label>`).join('')}</div>
          <div class="label">Brand</div>${`<label class="field"><span>Product name in the top bar</span><input class="input" id="bn" value="${esc((draft.brand && draft.brand.name) || 'ZENTRI')}"></label>`}
          <label class="field"><span>Logo (PNG or SVG)</span><input type="file" id="logo" accept="image/*"></label>
          <div id="warn"></div></div></div>
        <div style="position:sticky;top:0"><div class="label" style="margin-bottom:8px">Live preview</div><div id="pv" class="theme-scope" style="border-radius:16px;overflow:hidden;height:420px;position:relative;font-family:var(--font-family);font-size:var(--font-size-base);color:var(--text-1);background:linear-gradient(180deg,var(--bg-scene-top),var(--bg-scene-bottom))"></div>
          <div class="row" style="margin-top:14px;justify-content:space-between"><div class="row"><button class="btn sm" id="reset">${I('rotate-ccw', 'sm')} Reset</button><button class="btn sm" id="imp">${I('upload', 'sm')} Import JSON</button><button class="btn sm" id="exp">${I('download', 'sm')} Export JSON</button></div><button class="btn primary" id="save">Save theme</button></div></div></div>`;
      bind(); preview(); warn();
    }
    function preview() {
      const pv = $('#pv'); if (!pv) return;
      ZTheme.applyTokens(pv, tok(), mode);
      pv.innerHTML = `<div style="position:absolute;inset:0;background:radial-gradient(500px 250px at 50% 25%,rgb(255 255 255/0.4),transparent)"></div>
        <div style="position:absolute;left:18px;top:14px"><div class="row"><span class="home" style="display:inline-grid;place-items:center;width:24px;height:24px;border-radius:8px;background:var(--color-primary);color:var(--on-primary)">${I('cuboid', 'sm')}</span><b>Tower A</b></div><div class="small" style="color:var(--text-2);margin-top:4px">● At risk · 3 days</div></div>
        <div class="glass" style="position:absolute;right:18px;top:60px;width:200px;padding:12px"><div class="label">Level 4 · Column C-14</div><div class="row between" style="margin-top:8px"><span class="status"><i class="dot s-in-progress"></i>In progress</span><b class="num">60%</b></div><div class="bar" style="margin-top:8px"><i style="width:60%;--c:var(--status-in-progress)"></i></div><div class="row" style="margin-top:10px;gap:6px"><span class="chip sm">Voice</span><span class="chip sm on">Done</span></div></div>
        <div style="position:absolute;left:60px;top:110px;display:flex;gap:6px;flex-wrap:wrap;width:200px">${['completed', 'in-progress', 'delayed', 'blocked', 'qa', 'not-started'].map((s) => `<div style="width:56px;height:56px;border-radius:8px;background:var(--status-${s})"></div>`).join('')}</div>
        <div class="glass chip-glass" style="position:absolute;left:50%;bottom:16px;transform:translateX(-50%);width:80%;padding:6px 8px;display:flex;align-items:center;gap:8px"><span style="width:34px;height:34px;border-radius:50%;background:var(--color-primary);color:var(--on-primary);display:grid;place-items:center">${I('mic', 'sm')}</span><span style="color:var(--text-2);flex:1">Ask or update…</span><span class="chip sm">Show delays</span></div>`;
    }
    function warn() {
      const w = $('#warn'); if (!w) return;
      const t = tok(), glass = ZTheme.hexToRgb(t['glass-tint']), op = t['glass-opacity'];
      const top = ZTheme.hexToRgb(t['bg-scene-top']);
      const bg = '#' + glass.map((c, i) => Math.round(c * op + top[i] * (1 - op)).toString(16).padStart(2, '0')).join('');
      const txt = mode === 'dark' ? '#A4ACB8' : '#5B6370';
      const c = ZTheme.contrast(txt, bg);
      const bad = Object.keys(t).filter((k) => k.startsWith('status-') && ZTheme.contrast(t[k], bg) < 1.8);
      w.innerHTML = c < 4.5 ? `<div class="update-card small" style="padding:10px;border-radius:10px;border:1px solid var(--status-in-progress)">${I('triangle-alert', 'sm')} Secondary text on glass is ${c.toFixed(1)}:1, below AA (4.5:1). Raise opacity or darken the text.</div>` : `<div class="faint small">${I('circle-check', 'sm')} Secondary text contrast ${c.toFixed(1)}:1 (AA)</div>${bad.length ? `<div class="small" style="margin-top:4px;color:var(--text-2)">${bad.length} status colour(s) are very pale on the glass: icon + label keep them readable.</div>` : ''}`;
    }
    function bind() {
      $$('[data-md]', root).forEach((b) => (b.onclick = () => { mode = b.dataset.md; draw(); }));
      $$('[data-k]', root).forEach((i) => (i.oninput = () => { set(i.dataset.k, i.value); const t = $(`[data-kt="${i.dataset.k}"]`, root); if (t) t.value = i.value; }));
      $$('[data-kt]', root).forEach((i) => (i.onchange = () => { if (/^#[0-9a-f]{6}$/i.test(i.value)) { set(i.dataset.kt, i.value); $(`[data-k="${i.dataset.kt}"]`, root).value = i.value; } }));
      $$('[data-r]', root).forEach((i) => (i.oninput = () => { set(i.dataset.r, +i.value); const v = $(`[data-v="${i.dataset.r}"]`, root); v.textContent = i.value + (/radius|blur|size/.test(i.dataset.r) ? 'px' : ''); }));
      $$('[data-s]', root).forEach((i) => (i.onchange = () => { const k = i.dataset.s; set(k, /weight|unit/.test(k) ? +i.value : i.value); }));
      $('#bn').oninput = (e) => { draft.brand.name = e.target.value; };
      $('#logo').onchange = (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { draft.brand.logo = r.result; U.toast('Logo added · save to apply'); }; r.readAsDataURL(f); };
      $('#save').onclick = () => { ZTheme.save({ mode: saved.mode, light: draft.light, dark: draft.dark, brand: draft.brand }); U.toast('Theme saved · every screen now uses it'); };
      $('#reset').onclick = () => { ZTheme.reset(); draft = { light: {}, dark: {}, brand: {} }; draw(); U.toast('Reset to defaults'); };
      $('#exp').onclick = () => { const a = document.createElement('a'); a.href = 'data:application/json,' + encodeURIComponent(JSON.stringify(draft, null, 2)); a.download = 'zentri-theme.json'; a.click(); };
      $('#imp').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = () => { const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); draft = { light: d.light || {}, dark: d.dark || {}, brand: d.brand || {} }; draw(); U.toast('Theme imported · save to apply'); } catch (e) { U.toast('That file is not a theme JSON', { icon: 'triangle-alert' }); } }; r.readAsText(i.files[0]); }; i.click(); };
    }
    draw();
  };
})();
