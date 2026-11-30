/* Zentri mockups · shared UI helpers (icons, toasts, menus, modals, rings, illustrations). */
(function () {
  const U = (window.U = {});

  U.icon = (n, cls) => `<svg class="i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${(window.ZI || {})[n] || ''}</svg>`;
  U.$ = (s, r) => (r || document).querySelector(s);
  U.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  U.el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  U.fmt = (n, d) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: d == null ? 0 : d });
  U.params = new URLSearchParams(location.search);
  U.hash = () => Object.fromEntries(new URLSearchParams(location.hash.replace(/^#/, '')));
  U.status = (st, text) => `<span class="status"><i class="dot ${Z.STATUS_CLASS[st] || ''}"></i>${U.esc(text || Z.STATUS[st] || st)}</span>`;
  U.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- Toasts ---------- */
  U.toast = (msg, o) => {
    o = o || {};
    let host = U.$('.toast-host');
    if (!host) { host = U.el('<div class="toast-host"></div>'); document.body.appendChild(host); }
    const t = U.el(`<div class="toast glass">${o.icon !== false ? U.icon(o.icon || 'circle-check', 'sm') : ''}<span>${msg}</span></div>`);
    if (o.action) {
      const b = U.el(`<button class="btn sm ghost">${U.esc(o.action.label)}</button>`);
      b.onclick = () => { o.action.fn && o.action.fn(); if (o.action.href) location.href = o.action.href; };
      t.appendChild(b);
    }
    host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 220); }, o.ms || 3200);
  };

  /* ---------- Menus ---------- */
  let openMenu = null;
  U.closeMenu = () => { if (openMenu) { openMenu.remove(); openMenu = null; } };
  U.menu = (anchor, items, o) => {
    o = o || {};
    U.closeMenu();
    const m = U.el('<div class="menu glass strong anim-in" role="menu"></div>');
    items.forEach((it) => {
      if (it === 'sep') { m.appendChild(U.el('<div class="sep"></div>')); return; }
      if (it.header) { m.appendChild(U.el(`<div class="mh label">${U.esc(it.header)}</div>`)); return; }
      if (it.html) { m.appendChild(U.el(it.html)); return; }
      const tag = it.href ? 'a' : 'button';
      const b = U.el(`<${tag} class="mi" ${it.href ? `href="${it.href}"` : ''}>${it.icon ? U.icon(it.icon, 'sm') : ''}<span>${U.esc(it.label)}</span>${it.on ? `<span class="faint">${U.icon('check', 'sm')}</span>` : it.hint ? `<span class="faint small">${U.esc(it.hint)}</span>` : ''}</${tag}>`);
      if (it.fn) b.onclick = (e) => { e.preventDefault(); U.closeMenu(); it.fn(); };
      m.appendChild(b);
    });
    m.style.position = 'fixed';
    m.style.visibility = 'hidden';
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(), mr = m.getBoundingClientRect();
    let left = o.align === 'left' ? r.left : r.right - mr.width;
    let top = o.up ? r.top - mr.height - 8 : r.bottom + 8;
    left = Math.max(8, Math.min(left, innerWidth - mr.width - 8));
    top = Math.max(8, Math.min(top, innerHeight - mr.height - 8));
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    m.style.visibility = '';
    openMenu = m;
    setTimeout(() => {
      const close = (e) => { if (openMenu && !openMenu.contains(e.target)) { U.closeMenu(); document.removeEventListener('pointerdown', close, true); } };
      document.addEventListener('pointerdown', close, true);
    });
    return m;
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') U.closeMenu(); });

  /* ---------- Modal ---------- */
  U.modal = (o) => {
    const back = U.el(`<div class="modal-back"><div class="modal glass anim-in" role="dialog" aria-modal="true">
      ${o.title ? `<div class="row between" style="margin-bottom:var(--s4)"><h3>${o.title}</h3><button class="icon-btn sm" data-x>${U.icon('x', 'sm')}</button></div>` : ''}
      <div class="mbody">${o.body || ''}</div>
      ${o.actions ? '<div class="row" style="justify-content:flex-end;margin-top:var(--s6)" data-actions></div>' : ''}
    </div></div>`);
    const close = () => back.remove();
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
    U.$$('[data-x]', back).forEach((b) => (b.onclick = close));
    if (o.width) U.$('.modal', back).style.width = o.width;
    (o.actions || []).forEach((a) => {
      const b = U.el(`<button class="btn ${a.primary ? 'primary' : a.ghost ? 'ghost' : ''}">${U.esc(a.label)}</button>`);
      b.onclick = () => { const keep = a.fn && a.fn(back); if (keep !== true) close(); };
      U.$('[data-actions]', back).appendChild(b);
    });
    document.body.appendChild(back);
    if (o.onOpen) o.onOpen(back);
    return { el: back, close };
  };

  /* ---------- Brand ---------- */
  U.brand = (href) => {
    const b = window.ZTheme ? ZTheme.brand() : { name: 'ZENTRI' };
    const mark = b.logo ? `<img src="${b.logo}" alt="">` : `<span class="mark">${U.icon('cuboid')}</span>`;
    return `<a class="brand" href="${href || 'projects.html'}">${mark}<span>${U.esc(b.name || 'ZENTRI')}</span></a>`;
  };

  /* ---------- Rings ---------- */
  U.ring = (pct, o) => {
    o = o || {};
    const s = o.size || 40, w = o.stroke || 4, r = (s - w) / 2, c = 2 * Math.PI * r;
    const plan = o.planned != null ? o.planned : null;
    const pa = plan != null ? (plan / 100) * 2 * Math.PI - Math.PI / 2 : 0;
    return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="flex:none">
      <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="var(--hairline)" stroke-width="${w}"/>
      <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${o.color || 'var(--text-1)'}" stroke-width="${w}" stroke-linecap="round"
        stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 ${s / 2} ${s / 2})"/>
      ${plan != null ? `<line x1="${s / 2 + Math.cos(pa) * (r - w)}" y1="${s / 2 + Math.sin(pa) * (r - w)}" x2="${s / 2 + Math.cos(pa) * (r + w)}" y2="${s / 2 + Math.sin(pa) * (r + w)}" stroke="var(--text-2)" stroke-width="1.5"/>` : ''}
      ${o.text ? `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${o.fs || 10}" font-weight="600" fill="var(--text-1)" class="num">${o.text}</text>` : ''}
    </svg>`;
  };
  /* Segmented checklist ring: one segment per item, sized by weight. Segments carry data-i. */
  U.checkRing = (items, ticks, o) => {
    o = o || {};
    const s = o.size || 54, w = o.stroke || 6, r = (s - w) / 2, cx = s / 2;
    const total = items.reduce((a, b) => a + b.w, 0);
    let a0 = -Math.PI / 2;
    const gap = 0.07;
    const pct = Math.round((items.reduce((a, it, i) => a + (ticks[i] ? it.w : 0), 0) / total) * 100);
    const segs = items.map((it, i) => {
      const span = (it.w / total) * Math.PI * 2;
      const s0 = a0 + gap / 2, s1 = a0 + span - gap / 2;
      a0 += span;
      const p = (a) => [cx + Math.cos(a) * r, cx + Math.sin(a) * r];
      const [x0, y0] = p(s0), [x1, y1] = p(s1);
      const large = s1 - s0 > Math.PI ? 1 : 0;
      return `<path data-i="${i}" d="M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1} ${y1}" fill="none" stroke="${ticks[i] ? 'var(--status-completed)' : 'var(--hairline)'}" stroke-width="${w}" stroke-linecap="butt" style="cursor:pointer"><title>${U.esc(it.name)} · ${it.w}%</title></path>`;
    }).join('');
    return `<svg class="check-ring" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="flex:none">${segs}
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${o.fs || 12}" font-weight="600" fill="var(--text-1)" class="num">${pct}%</text></svg>`;
  };

  /* ---------- Illustrative site photo (SVG) ---------- */
  U.photo = (kind, seed, o) => {
    o = o || {};
    const W = o.w || 640, Hh = o.h || 400;
    const rnd = (() => { let x = (Z.hash(String(seed || kind)) >>> 0) || 7; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    const sky = '<linearGradient id="sk' + seed + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd6de"/><stop offset="1" stop-color="#e9ecef"/></linearGradient>';
    let g = `<rect width="${W}" height="${Hh}" fill="url(#sk${seed})"/>`;
    g += `<polygon points="0,${Hh * 0.62} ${W},${Hh * 0.55} ${W},${Hh} 0,${Hh}" fill="#b9b2a6"/>`;
    g += `<polygon points="0,${Hh * 0.62} ${W},${Hh * 0.55} ${W},${Hh * 0.6} 0,${Hh * 0.68}" fill="#a39b8e"/>`;
    const cols = 5;
    if (kind === 'walls') {
      for (let i = 0; i < 3; i++) {
        const x = 40 + i * (W - 80) / 3, w = (W - 80) / 3 - 18, top = Hh * (0.2 + rnd() * 0.05), bot = Hh * 0.6 - i * 4;
        const h = bot - top, done = i === 2 ? 0.55 : 1;
        g += `<rect x="${x}" y="${bot - h * done}" width="${w}" height="${h * done}" fill="#d9d3c7" stroke="#b8b0a2"/>`;
        for (let r = 0; r < 12 * done; r++) {
          const yy = bot - (r + 1) * (h / 12);
          g += `<line x1="${x}" y1="${yy}" x2="${x + w}" y2="${yy}" stroke="#bdb5a6" stroke-width="1"/>`;
          for (let c = 0; c < 6; c++) g += `<line x1="${x + (c + (r % 2) * 0.5) * (w / 6)}" y1="${yy}" x2="${x + (c + (r % 2) * 0.5) * (w / 6)}" y2="${yy + h / 12}" stroke="#bdb5a6"/>`;
        }
        g += `<rect x="${x - 6}" y="${top - 8}" width="${w + 12}" height="10" fill="#9a9ea4"/>`;
      }
    } else {
      g += `<rect x="20" y="${Hh * 0.16}" width="${W - 40}" height="${Hh * 0.06}" fill="#9fa4aa"/>`;
      for (let i = 0; i < cols; i++) {
        const x = 50 + i * (W - 120) / (cols - 1), w = 26 + rnd() * 4, top = Hh * 0.22, bot = Hh * 0.6 - i * 2;
        const isRebar = kind === 'rebar' ? true : kind === 'mixed' ? i >= 3 : false;
        if (isRebar) {
          for (let b = 0; b < 4; b++) g += `<line x1="${x + 4 + b * 6}" y1="${top - 30}" x2="${x + 4 + b * 6}" y2="${bot}" stroke="#7b5a3c" stroke-width="2.2"/>`;
          for (let s = 0; s < 8; s++) g += `<line x1="${x}" y1="${top + s * (bot - top) / 8}" x2="${x + w}" y2="${top + s * (bot - top) / 8}" stroke="#8c6a4a" stroke-width="1.2"/>`;
        } else if (kind === 'shutter') {
          g += `<rect x="${x - 4}" y="${top}" width="${w + 8}" height="${bot - top}" fill="#c99a5b" stroke="#a87c43"/>`;
          for (let s = 1; s < 4; s++) g += `<line x1="${x - 4}" y1="${top + s * (bot - top) / 4}" x2="${x + w + 4}" y2="${top + s * (bot - top) / 4}" stroke="#8e6a3a" stroke-width="2"/>`;
        } else {
          g += `<rect x="${x}" y="${top}" width="${w}" height="${bot - top}" fill="#c4c6c8" stroke="#a5a8ab"/><rect x="${x}" y="${top}" width="${w * 0.35}" height="${bot - top}" fill="#d4d6d8"/>`;
        }
      }
      if (kind === 'slab') {
        for (let i = 0; i < 14; i++) g += `<line x1="${30 + i * (W - 60) / 13}" y1="${Hh * 0.22}" x2="${36 + i * (W - 60) / 13}" y2="${Hh * 0.6}" stroke="#8c8f94" stroke-width="2"/>`;
        g += `<rect x="20" y="${Hh * 0.13}" width="${W - 40}" height="${Hh * 0.04}" fill="#c99a5b"/>`;
      }
    }
    // person for scale
    g += `<circle cx="${W * 0.8}" cy="${Hh * 0.47}" r="7" fill="#e3b04b"/><rect x="${W * 0.8 - 6}" y="${Hh * 0.49}" width="12" height="28" rx="4" fill="#3e5a7a"/>`;
    return `<svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block"><defs>${sky}</defs>${g}</svg>`;
  };

  /* ---------- Illustrative QR pattern (not scannable) ---------- */
  U.qr = (text, size) => {
    const n = 25, s = size || 120, m = s / n;
    let x = (Z.hash(text) >>> 0) || 1;
    const rnd = () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296);
    let r = '';
    const finder = (cx, cy) => { r += `<rect x="${cx * m}" y="${cy * m}" width="${7 * m}" height="${7 * m}" fill="#111"/><rect x="${(cx + 1) * m}" y="${(cy + 1) * m}" width="${5 * m}" height="${5 * m}" fill="#fff"/><rect x="${(cx + 2) * m}" y="${(cy + 2) * m}" width="${3 * m}" height="${3 * m}" fill="#111"/>`; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const inF = (i < 8 && j < 8) || (i > n - 9 && j < 8) || (i < 8 && j > n - 9);
      if (!inF && rnd() > 0.52) r += `<rect x="${i * m}" y="${j * m}" width="${m + 0.2}" height="${m + 0.2}" fill="#111"/>`;
    }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="background:#fff;display:block">${r}</svg>`;
  };

  /* ---------- Screen map (shared by index.html and the mockup navigator) ---------- */
  U.SCREENS = [
    { area: '1 · Intro', items: [['S01', 'Projects home', 'projects.html']] },
    { area: '2 · Operation', items: [
      ['S02', 'Create project & upload IFC', 'new-project.html'], ['S03', 'IFC processing', 'processing.html'], ['S04', 'Initial status baseline', 'baseline.html'],
      ['S05·A', 'Workspace · Quiet Cockpit', 'workspace-a.html'], ['S05·B', 'Workspace · Time Lens', 'workspace-b.html'], ['S05·C', 'Workspace · Command Space', 'workspace-c.html'],
      ['S06', 'Spatial card & element detail', 'ws#select=L4-C14'], ['S07', 'Layers & bulk status', 'ws#layers=1'], ['S09', 'Ask bar & presets', 'ws#ask=1'],
      ['', 'Status colours · plan vs actual', 'ws#lens=plan'], ['', 'Model tools · section planes', 'ws#tool=section'], ['', 'Model tools · measure', 'ws#tool=measure'],
      ['S13', 'Schedule · Gantt', 'ws#drawer=schedule'], ['S14', 'Taskboard', 'ws#drawer=schedule&tab=board'], ['S15', 'Delays · plan vs actual', 'ws#drawer=schedule&tab=plan'],
      ['S16', 'BOQ, cost & inventory', 'ws#drawer=resources'], ['S17', 'Manpower & idle labour', 'ws#drawer=resources&tab=labour'], ['S18', 'Daily progress report', 'ws#drawer=reports'],
      ['S19', 'QA inspections & snags', 'ws#drawer=quality'], ['S20', 'Drawings, sheets & submittals', 'ws#drawer=documents'], ['S21', 'Drawing viewer & compare', 'drawing.html'],
      ['S22', 'Approvals & audit trail', 'ws#drawer=documents&tab=approvals'], ['S23', 'RFIs (toggle)', 'ws#panel=rfis'], ['S24', 'Analytics', 'ws#drawer=reports&tab=analytics'],
      ['S25', 'Reports library & builder', 'ws#drawer=reports&tab=library'], ['S26', 'AI insights & action queue', 'ws#panel=insights'], ['S27', 'Model versions & branches', 'ws#panel=versions'],
      ['', 'Project settings · sync & permissions', 'ws#drawer=project'],
    ] },
    { area: '3 · Automated workflow', items: [['S10', 'Capture (context-first)', 'capture.html'], ['S12', 'Change review', 'review.html?src=capture'], ['S28', 'Site manager mobile', 'mobile.html']] },
    { area: '4 · Settings', items: [
      ['', 'Organisation', 'settings-organisation.html'], ['', 'Members & roles', 'settings-members.html'], ['S08', 'Checklist templates', 'settings-templates.html'],
      ['S29', 'Theme & branding', 'settings-theme.html'], ['', 'Site QR codes', 'settings-qr.html'], ['', 'Integrations', 'settings-integrations.html'], ['', 'Notifications', 'settings-notifications.html'],
    ] },
  ];
  U.resolve = (href) => (href.startsWith('ws#') ? Z.wsUrl(href.slice(3)) : href);

  /* Small floating navigator for the mockup itself (not part of the product UI). */
  U.mockNav = () => {
    const here = location.pathname.split('/').pop() + location.hash;
    const nav = U.el(`<div class="mock-nav"><button title="Jump to any screen in this mockup">${U.icon('layout-grid', 'sm')} Screens</button><div class="mock-list"></div></div>`);
    const list = U.$('.mock-list', nav);
    list.innerHTML = `<a href="index.html"><b>${U.icon('house', 'sm')}</b>Screen map</a>` + U.SCREENS.map((g) => `<span class="ma">${g.area}</span>` +
      g.items.map(([id, name, href]) => { const h = U.resolve(href); return `<a href="${h}" class="${h === here ? 'cur' : ''}"><b>${id}</b>${U.esc(name)}</a>`; }).join('')).join('');
    U.$('button', nav).onclick = () => nav.classList.toggle('open');
    document.addEventListener('pointerdown', (e) => { if (!nav.contains(e.target)) nav.classList.remove('open'); });
    list.addEventListener('click', (e) => { if (e.target.closest('a')) nav.classList.remove('open'); });
    document.body.appendChild(nav);
  };

  /* ---------- Avatar / user menu ---------- */
  U.avatar = () => {
    const me = Z.me();
    return `<button class="avatar" data-avatar title="${U.esc(me.name)} · ${Z.ROLES[me.role]}">${me.initials}</button>`;
  };
  U.bindAvatar = (root) => {
    U.$$('[data-avatar]', root).forEach((b) => (b.onclick = () => {
      const me = Z.me(), mode = ZTheme.mode(), role = Z.role();
      const setRole = (r) => {
        Z.setRole(r);
        Z.setConcept(Z.ROLE_LAYOUT[r]);
        U.toast(`Signed in as ${Z.ROLES[r]}. Default layout: ${{ a: 'Quiet Cockpit', b: 'Time Lens', c: 'Command Space' }[Z.ROLE_LAYOUT[r]]}.`);
        if (/workspace-/.test(location.pathname)) setTimeout(() => (location.href = Z.wsUrl()), 600);
        else setTimeout(() => location.reload(), 600);
      };
      U.menu(b, [
        { html: `<div class="mh"><div style="font-weight:600">${U.esc(me.name)}</div><div class="faint small">${Z.ROLES[me.role]} · ${U.esc(Z.org)}</div></div>` },
        'sep',
        { header: 'View as (mockup)' },
        { icon: 'user', label: 'Project Manager', on: role === 'PM', fn: () => setRole('PM') },
        { icon: 'hard-hat', label: 'Site Manager', on: role === 'SM', fn: () => setRole('SM') },
        'sep',
        { header: 'Appearance' },
        { icon: 'sun', label: 'Light', on: mode === 'light', fn: () => ZTheme.setUserMode('light') },
        { icon: 'moon', label: 'Dark', on: mode === 'dark', fn: () => ZTheme.setUserMode('dark') },
        'sep',
        { icon: 'building-2', label: 'All projects', href: 'projects.html' },
        { icon: 'settings', label: 'Settings', href: 'settings-organisation.html' },
        { icon: 'log-out', label: 'Sign out', href: 'index.html' },
      ]);
    }));
  };

  /* ---------- Standard top bar for non-workspace pages ---------- */
  U.topbar = (o) => {
    o = o || {};
    const bar = U.el(`<header class="topbar">
      ${U.brand()}
      ${o.title ? `<span class="faint">/</span><span style="font-weight:500">${o.title}</span>` : ''}
      <div class="grow"></div>
      ${o.right || ''}
      ${o.search !== false ? `<button class="icon-btn" title="Search">${U.icon('search')}</button>` : ''}
      <button class="icon-btn" title="Notifications">${U.icon('bell')}</button>
      ${U.avatar()}
    </header>`);
    document.body.appendChild(bar);
    U.bindAvatar(bar);
    return bar;
  };
})();
