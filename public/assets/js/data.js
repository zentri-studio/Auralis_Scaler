/* Zentri mockups · illustrative sample project.
   One fictional project (Riverside Residences · Tower A, G+6) used by every screen.
   It exists only in this mockup folder. Counts, percentages and lists are derived
   from the element model below so all screens agree with each other. */
(function () {
  const Z = (window.Z = window.Z || {});

  /* ---------- Dates & weeks ---------- */
  Z.START = new Date(2026, 2, 3); // project start · Tue 03 Mar 2026
  Z.TODAY = new Date(2026, 10, 19, 18, 24); // Thu 19 Nov 2026, 18:24 site time
  const DAY = 864e5;
  Z.TODAY_W = 1 + (Z.TODAY - Z.START) / DAY / 7; // ≈ 38.3
  Z.weekDate = (w) => new Date(Z.START.getTime() + (w - 1) * 7 * DAY);
  Z.fmtDate = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  Z.fmtWeek = (w) => Z.fmtDate(Z.weekDate(w));
  Z.SITE_TIME = '18:24';

  Z.project = {
    id: 'tower-a', name: 'Riverside Residences', building: 'Tower A', client: 'Horizon Developers',
    city: 'Gachibowli, Hyderabad', tz: 'IST (UTC+5:30)', start: '03 Mar 2026', end: '30 Jun 2027',
  };

  Z.STATUS = {
    'not-started': 'Not started', 'in-progress': 'In progress', completed: 'Completed', delayed: 'Delayed',
    blocked: 'Blocked', qa: 'Awaiting QA', reopened: 'Reopened',
  };
  Z.STATUS_CLASS = { 'not-started': 's-not-started', 'in-progress': 's-in-progress', completed: 's-completed', delayed: 's-delayed', blocked: 's-blocked', qa: 's-qa', reopened: 's-reopened' };

  /* ---------- Checklist templates (S08) ---------- */
  Z.templates = {
    column: { name: 'Column · Standard', ifc: 'IfcColumn', version: 'v2', requiresQA: false, items: [
      { name: 'Rebar tied & checked', w: 20, photo: true }, { name: 'Shuttering fixed', w: 20, photo: true },
      { name: 'Pre-pour inspection', w: 10, qa: true }, { name: 'Concrete pour', w: 30, photo: true },
      { name: 'De-shuttering & curing', w: 20 } ] },
    slab: { name: 'Slab · Standard', ifc: 'IfcSlab', version: 'v3', requiresQA: false, items: [
      { name: 'Shuttering', w: 25, photo: true }, { name: 'Rebar', w: 25, photo: true }, { name: 'MEP sleeves', w: 10 },
      { name: 'Pre-pour inspection', w: 10, qa: true }, { name: 'Concrete pour', w: 20, photo: true }, { name: 'Curing', w: 10 } ] },
    wall: { name: 'Blockwork wall · Standard', ifc: 'IfcWall', version: 'v4', requiresQA: true, items: [
      { name: 'Blockwork', w: 50, photo: true }, { name: 'Lintels', w: 10 }, { name: 'MEP chasing', w: 10 },
      { name: 'Plaster', w: 30, photo: true } ] },
  };

  /* ---------- Element model ---------- */
  const H = 3.2, COL = 0.5, WALL = 0.2, SLAB = 0.2;
  const XS = [0, 6, 12, 18, 24], ZS = [0, 6, 12];
  Z.LEVELS = ['Ground', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5', 'Level 6'];
  Z.LSHORT = ['G', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6'];
  Z.GRID_X = ['A', 'B', 'C', 'D', 'E'];
  Z.GRID_Z = ['1', '2', '3'];
  Z.levelY = (l) => l * H;

  function mk(o) {
    const b = o.box;
    o.c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    o.top = [o.c[0], b[4], o.c[2]];
    o.label = Z.LSHORT[o.level] + ' · ' + o.name;
    o.levelName = Z.LEVELS[o.level];
    return o;
  }

  function buildTower() {
    const els = [];
    for (let l = 0; l < 7; l++) {
      const y0 = l * H, yc = y0 + H - SLAB, y1 = (l + 1) * H;
      // columns C-01..C-15
      ZS.forEach((z, iz) => XS.forEach((x, ix) => {
        const n = iz * 5 + ix + 1;
        els.push(mk({ id: `L${l}-C${String(n).padStart(2, '0')}`, type: 'column', ifc: 'IfcColumn', level: l,
          zone: ix >= 2 ? 'East' : 'West', name: `Column C-${String(n).padStart(2, '0')}`, grid: Z.GRID_X[ix] + Z.GRID_Z[iz],
          box: [x - COL / 2, y0, z - COL / 2, x + COL / 2, yc, z + COL / 2], material: 'RCC M30' }));
      }));
      // slab panels S-1..S-8
      for (let pz = 0; pz < 2; pz++) for (let px = 0; px < 4; px++) {
        const n = pz * 4 + px + 1;
        els.push(mk({ id: `L${l}-S${n}`, type: 'slab', ifc: 'IfcSlab', level: l, zone: px >= 2 ? 'East' : 'West',
          name: `Slab panel S-${n}`, box: [px * 6, yc, pz * 6, (px + 1) * 6, y1, (pz + 1) * 6], material: 'RCC M25 · 200 mm' }));
      }
      // walls
      for (let bx = 0; bx < 4; bx++) {
        els.push(mk({ id: `L${l}-WN${bx + 1}`, type: 'wall', ifc: 'IfcWall', level: l, zone: bx >= 2 ? 'East' : 'West', side: 'North',
          name: `Wall W-N${bx + 1}`, box: [bx * 6 + COL / 2, y0, -WALL / 2, (bx + 1) * 6 - COL / 2, yc, WALL / 2], material: 'AAC block 200 mm' }));
        els.push(mk({ id: `L${l}-WS${bx + 1}`, type: 'wall', ifc: 'IfcWall', level: l, zone: bx >= 2 ? 'East' : 'West', side: 'South',
          name: `Wall W-S${bx + 1}`, box: [bx * 6 + COL / 2, y0, 12 - WALL / 2, (bx + 1) * 6 - COL / 2, yc, 12 + WALL / 2], material: 'AAC block 200 mm' }));
      }
      for (let bz = 0; bz < 2; bz++) {
        els.push(mk({ id: `L${l}-WW${bz + 1}`, type: 'wall', ifc: 'IfcWall', level: l, zone: 'West', side: 'West',
          name: `Wall W-W${bz + 1}`, box: [-WALL / 2, y0, bz * 6 + COL / 2, WALL / 2, yc, (bz + 1) * 6 - COL / 2], material: 'AAC block 200 mm' }));
        els.push(mk({ id: `L${l}-WE${bz + 1}`, type: 'wall', ifc: 'IfcWall', level: l, zone: 'East', side: 'East',
          name: `Wall W-E${bz + 1}`, box: [24 - WALL / 2, y0, bz * 6 + COL / 2, 24 + WALL / 2, yc, (bz + 1) * 6 - COL / 2], material: 'AAC block 200 mm' }));
      }
    }
    return els;
  }

  const els = buildTower();
  Z.elements = els;
  Z.byId = {};
  els.forEach((e) => { Z.byId[e.id] = e; });
  const at = (id) => Z.byId[id];

  /* ---------- Status narrative ---------- */
  function set(filter, status, pct) { els.filter(filter).forEach((e) => { e.status = status; e.pct = pct; }); }
  els.forEach((e) => { e.status = 'not-started'; e.pct = 0; });
  set((e) => e.level <= 2, 'completed', 100);
  ['L2-WS3', 'L2-WS4'].forEach((id) => { const e = at(id); e.status = 'reopened'; e.pct = 91; e.reopened = 'New checklist item “Fire sealant” added to Blockwork wall template (v4)'; });
  set((e) => e.level === 3 && e.type !== 'wall', 'completed', 100);
  set((e) => e.level === 3 && e.type === 'wall' && e.zone === 'East', 'in-progress', 60);
  ['L3-WE1', 'L3-WE2'].forEach((id) => { at(id).status = 'qa'; at(id).pct = 100; });
  set((e) => e.level === 3 && e.type === 'wall' && e.zone === 'West', 'blocked', 0);
  set((e) => e.level === 4 && e.type === 'column' && e.zone === 'West', 'completed', 100);
  set((e) => e.level === 4 && e.type === 'column' && e.zone === 'East', 'in-progress', 50);
  ['L4-C03', 'L4-C04'].forEach((id) => { at(id).pct = 80; });
  ['L4-C14', 'L4-C15'].forEach((id) => { at(id).status = 'delayed'; at(id).pct = 40; at(id).delay = '3 days behind'; });
  set((e) => e.level === 4 && e.type === 'slab' && e.zone === 'East', 'in-progress', 25);

  /* Recent updates (for “What changed since yesterday”) */
  Z.recent = [
    { ids: ['L4-C08', 'L4-C09', 'L4-C10'], what: 'Pre-pour inspection passed · 50%', how: 'Photo', who: 'Ravi S.', when: '18 Nov 16:40' },
    { ids: ['L3-WN3', 'L3-WN4'], what: 'Blockwork 60%', how: 'Voice', who: 'Ravi S.', when: '19 Nov 11:05' },
    { ids: ['L4-S3', 'L4-S4'], what: 'Shuttering started', how: 'Manual', who: 'Ravi S.', when: '19 Nov 09:40' },
  ];

  /* Extra per-element facts */
  els.forEach((e) => {
    const b = e.box;
    const vol = (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
    e.qty = e.type === 'wall' ? { label: 'Area', value: ((Math.max(b[3] - b[0], b[5] - b[2])) * (b[4] - b[1])).toFixed(1), unit: 'm²' }
      : { label: 'Volume', value: vol.toFixed(2), unit: 'm³' };
    e.cost = e.type === 'slab' ? vol * 7200 : e.type === 'column' ? vol * 9800 : vol * 4200;
    e.crew = e.type === 'wall' ? 'Crew C · Masonry' : 'Crew B · Civil';
    e.guid = '3' + (Math.abs(hash(e.id)) % 1e10).toString(36).toUpperCase().padStart(7, 'X') + '$' + e.id.replace(/-/g, '');
  });
  function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  Z.hash = hash;

  /* QA states (Quality lens) */
  els.forEach((e) => { e.qa = e.status === 'completed' || e.status === 'reopened' ? 'passed' : e.status === 'qa' ? 'pending' : 'na'; });
  at('L3-C07').qa = 'failed';
  ['L4-C01', 'L4-C02', 'L4-C06', 'L4-C07', 'L4-C11', 'L4-C12'].forEach((id) => { at(id).qa = 'passed'; });

  /* ---------- Tasks (schedule) ---------- */
  const sel = (l, type, zone) => (e) => e.level === l && e.type === type && (!zone || e.zone === zone);
  Z.tasks = [
    { id: 'T01', name: 'Ground · Columns', level: 0, f: sel(0, 'column'), ps: 6, pf: 8, as: 6, af: 8 },
    { id: 'T02', name: 'Ground · Slab', level: 0, f: sel(0, 'slab'), ps: 8, pf: 11, as: 8, af: 11 },
    { id: 'T03', name: 'Ground · Walls', level: 0, f: sel(0, 'wall'), ps: 12, pf: 15, as: 12, af: 15 },
    { id: 'T04', name: 'Level 1 · Columns', level: 1, f: sel(1, 'column'), ps: 11, pf: 13, as: 11, af: 13 },
    { id: 'T05', name: 'Level 1 · Slab', level: 1, f: sel(1, 'slab'), ps: 13, pf: 16, as: 13, af: 16.4 },
    { id: 'T06', name: 'Level 1 · Walls', level: 1, f: sel(1, 'wall'), ps: 17, pf: 20, as: 17, af: 20 },
    { id: 'T07', name: 'Level 2 · Columns', level: 2, f: sel(2, 'column'), ps: 16, pf: 18, as: 16, af: 18 },
    { id: 'T08', name: 'Level 2 · Slab', level: 2, f: sel(2, 'slab'), ps: 18, pf: 21, as: 18, af: 21.5 },
    { id: 'T09', name: 'Level 2 · Walls', level: 2, f: sel(2, 'wall'), ps: 22, pf: 25, as: 22, af: 25 },
    { id: 'T10', name: 'Level 3 · Columns', level: 3, f: sel(3, 'column'), ps: 21, pf: 23, as: 21, af: 23 },
    { id: 'T11', name: 'Level 3 · Slab', level: 3, f: sel(3, 'slab'), ps: 23, pf: 27, as: 23, af: 27.6 },
    { id: 'T14', name: 'Level 4 · Columns west', level: 4, f: sel(4, 'column', 'West'), ps: 30, pf: 33, as: 30, af: 33 },
    { id: 'T12', name: 'Level 3 · Walls east', level: 3, f: sel(3, 'wall', 'East'), ps: 33, pf: 39, as: 33, ff: 39.4, crew: 'Crew C · Masonry' },
    { id: 'T13', name: 'Level 3 · Walls west', level: 3, f: sel(3, 'wall', 'West'), ps: 33, pf: 39, as: 33, ff: 39.72, blocked: 'RFI-014', cause: 'Design clarification', crew: 'Crew C · Masonry' },
    { id: 'T15', name: 'Level 4 · Columns east', level: 4, f: sel(4, 'column', 'East'), ps: 34, pf: 38, as: 34, ff: 38.43, cause: 'Labour', critical: true, crew: 'Crew B · Civil' },
    { id: 'T16', name: 'Level 4 · Slab shuttering', level: 4, f: sel(4, 'slab'), ps: 37, pf: 39, as: 37.5, ff: 39.43, critical: true, crew: 'Crew B · Carpentry', preds: ['T15'] },
    { id: 'T17', name: 'Level 4 · Slab rebar', level: 4, f: () => false, ps: 39, pf: 40, ff: 40.43, risk: 'Rebar PO not raised', critical: true, crew: 'Crew B · Bar benders', preds: ['T16'], material: 'short' },
    { id: 'T18', name: 'Level 4 · Slab pour', level: 4, f: () => false, ps: 40.5, pf: 41, ff: 41.43, critical: true, preds: ['T17'], material: 'ok', milestone: false },
    { id: 'T20', name: 'Level 5 · Columns', level: 5, f: sel(5, 'column'), ps: 41, pf: 43, ff: 43.43, critical: true, preds: ['T18'] },
    { id: 'T19', name: 'Level 4 · Walls', level: 4, f: sel(4, 'wall'), ps: 43, pf: 48, preds: ['T18', 'T12', 'T13'] },
    { id: 'T21', name: 'Level 5 · Slab', level: 5, f: sel(5, 'slab'), ps: 43, pf: 46, ff: 46.43, critical: true, preds: ['T20'] },
    { id: 'T23', name: 'Level 6 · Columns', level: 6, f: sel(6, 'column'), ps: 46, pf: 48, ff: 48.43, critical: true, preds: ['T21'] },
    { id: 'T22', name: 'Level 5 · Walls', level: 5, f: sel(5, 'wall'), ps: 48, pf: 52, preds: ['T21'] },
    { id: 'T24', name: 'Level 6 · Slab', level: 6, f: sel(6, 'slab'), ps: 48, pf: 51, ff: 51.43, critical: true, preds: ['T23'] },
    { id: 'M1', name: 'Structure top-out', level: 6, f: () => false, ps: 51, pf: 51, ff: 51.43, critical: true, preds: ['T24'], milestone: true },
    { id: 'T25', name: 'Level 6 · Walls', level: 6, f: sel(6, 'wall'), ps: 52, pf: 56, preds: ['T24'] },
  ];
  Z.taskById = {};
  Z.tasks.forEach((t) => {
    Z.taskById[t.id] = t;
    t.els = els.filter(t.f).map((e) => e.id);
    t.els.forEach((id) => { at(id).task = t.id; });
  });
  // L4 slab rebar / pour act on the slab panels too
  Z.taskById.T17.els = Z.taskById.T16.els.slice();
  Z.taskById.T18.els = Z.taskById.T16.els.slice();

  Z.taskPct = (t) => {
    if (!t.els.length) return t.af ? 100 : 0;
    if (t.id === 'T17' || t.id === 'T18') return 0;
    return Math.round(t.els.reduce((s, id) => s + at(id).pct, 0) / t.els.length);
  };
  Z.taskStatus = (t) => {
    const p = Z.taskPct(t);
    if (t.af || p === 100) return 'completed';
    if (t.blocked) return 'blocked';
    if (t.cause && t.ff > t.pf) return 'delayed';
    if (t.as != null && t.as <= Z.TODAY_W) return 'in-progress';
    return 'not-started';
  };
  Z.taskDelayDays = (t) => Math.round(((t.af || t.ff || t.pf) - t.pf) * 7);

  /* Per-element start/finish weeks for the 4D time lens */
  Z.tasks.forEach((t) => {
    if (t.id === 'T17' || t.id === 'T18') return;
    const list = t.els.map(at).sort((a, b) => a.c[0] - b.c[0] || a.c[2] - b.c[2]);
    const s = t.as != null ? t.as : t.ps;
    const f = t.af || t.ff || t.pf;
    list.forEach((e, i) => {
      const n = list.length;
      e.ps = t.ps + (t.pf - t.ps) * (i / n) * 0.6;
      e.pf = t.ps + (t.pf - t.ps) * (0.4 + 0.6 * (i + 1) / n);
      e.startW = s + (f - s) * (i / n) * 0.6;
      e.doneW = s + (f - s) * (0.4 + 0.6 * (i + 1) / n);
      const done = ['completed', 'qa', 'reopened'].includes(e.status);
      if (done) e.doneW = Math.min(e.doneW, Z.TODAY_W - 0.1);
      else e.doneW = Math.max(e.doneW, Z.TODAY_W + 0.15);
      if (e.status !== 'not-started') e.startW = Math.min(e.startW, Z.TODAY_W - 0.1);
      else e.startW = Math.max(e.startW, Z.TODAY_W + 0.05);
    });
  });

  /* Status of an element at a given week (Concept B · Time Lens) */
  Z.statusAt = (e, w) => {
    if (Math.abs(w - Z.TODAY_W) < 0.2) return { status: e.status };
    const future = w > Z.TODAY_W;
    if (e.doneW != null && e.doneW <= w) return { status: 'completed', forecast: future && e.doneW > Z.TODAY_W };
    if (e.startW != null && e.startW <= w) {
      if (future && (e.status === 'delayed' || e.status === 'blocked')) return { status: e.status, forecast: true };
      return { status: 'in-progress', forecast: future };
    }
    return { status: 'not-started' };
  };

  /* ---------- Derived progress ---------- */
  Z.levelPct = (l) => {
    const list = els.filter((e) => e.level === l);
    return Math.round(list.reduce((s, e) => s + e.pct, 0) / list.length);
  };
  Z.overallPct = () => Math.round(els.reduce((s, e) => s + e.pct, 0) / els.length);
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  Z.plannedPct = (w) => Math.round(100 * smooth((w - 2) / 58));
  Z.scurve = () => {
    const planned = [], actual = [];
    const actualNow = Z.overallPct(), planNow = 100 * smooth((Z.TODAY_W - 2) / 58);
    for (let w = 2; w <= 60; w += 2) planned.push([w, +(100 * smooth((w - 2) / 58)).toFixed(1)]);
    for (let w = 2; w <= Math.floor(Z.TODAY_W); w += 2) {
      const k = w <= 20 ? 1 : 1 - (1 - actualNow / planNow) * ((w - 20) / (Z.TODAY_W - 20));
      actual.push([w, +(100 * smooth((w - 2) / 58) * k).toFixed(1)]);
    }
    actual.push([+Z.TODAY_W.toFixed(2), actualNow]);
    return { planned, actual };
  };
  Z.counts = () => {
    const c = {};
    els.forEach((e) => { c[e.status] = (c[e.status] || 0) + 1; });
    return c;
  };

  /* ---------- RFIs (S23) ---------- */
  Z.rfis = [
    { id: 'RFI-014', subject: 'Wall openings on Level 3 west differ between A-310 Rev C and the model', anchor: 'L3-WW1',
      els: els.filter(sel(3, 'wall', 'West')).map((e) => e.id), drawing: 'A-310', raisedBy: 'Ravi S. (SM)', court: 'Architect',
      due: '21 Nov', status: 'Open', impact: 'Blocks Level 3 · Walls west (T13)',
      thread: [
        { who: 'Ravi S.', role: 'SM', when: '14 Nov 10:12', text: 'Openings W-N1 and W-N2 are 1200 mm on A-310 Rev C but 900 mm in the model. Which one do we build?' },
        { who: 'Ananya R.', role: 'BIM', when: '14 Nov 15:30', text: 'Model follows Rev B. Waiting for the architect to confirm Rev C.' },
      ] },
    { id: 'RFI-015', subject: 'Rebar lap length at column C-14, Level 4', clash: 'Clash CL-11 · lap zone vs C-14 resize', anchor: 'L4-C14', els: ['L4-C14', 'L4-C15'], drawing: 'S-201',
      raisedBy: 'Ravi S. (SM)', court: 'Structural consultant', due: '20 Nov', status: 'Open', impact: 'Level 4 · Columns east (T15)',
      thread: [{ who: 'Ravi S.', role: 'SM', when: '18 Nov 09:02', text: 'S-201 shows 50d lap; spec SP-01 says 45d. Please confirm before pour.' }] },
    { id: 'RFI-013', subject: 'MEP sleeve positions in Level 4 slab east', clash: 'Clash CL-07 · sleeve vs slab rebar', anchor: 'L4-S4', els: ['L4-S3', 'L4-S4'], drawing: 'M-401',
      raisedBy: 'Priya M. (PM)', court: 'Site team', due: '18 Nov', status: 'Answered', impact: 'None',
      thread: [{ who: 'MEP consultant', role: 'CON', when: '17 Nov 17:45', text: 'Use M-401 Rev A. Sleeves at 600 mm from grid D.' }] },
  ];

  /* ---------- Snags & inspections (S19) ---------- */
  Z.snags = [
    { id: 'SN-033', what: 'Exposed rebar at slab edge', el: 'L3-S5', sev: 'High', who: 'Crew B · Civil', due: '21 Nov', status: 'Open' },
    { id: 'SN-031', what: 'Honeycombing at column base', el: 'L3-C07', sev: 'Medium', who: 'Crew B · Civil', due: '22 Nov', status: 'Open' },
    { id: 'SN-032', what: 'Hairline crack in blockwork', el: 'L2-WS3', sev: 'Low', who: 'Crew C · Masonry', due: '26 Nov', status: 'Open' },
  ];
  Z.inspections = [
    { id: 'IR-091', what: 'Level 3 east walls W-E1, W-E2 · sign-off', els: ['L3-WE1', 'L3-WE2'], when: 'Today 16:00', who: 'Meera K.', result: 'Pending' },
    { id: 'IR-092', what: 'Level 4 column C-13 · pre-pour', els: ['L4-C13'], when: '20 Nov 09:00', who: 'Meera K.', result: 'Scheduled' },
    { id: 'IR-088', what: 'Level 4 columns west · pre-pour', els: ['L4-C01', 'L4-C02', 'L4-C06', 'L4-C07', 'L4-C11', 'L4-C12'], when: '17 Nov', who: 'Meera K.', result: 'Passed' },
    { id: 'IR-084', what: 'Level 3 column C-07 · post-pour', els: ['L3-C07'], when: '12 Nov', who: 'Meera K.', result: 'Failed' },
  ];

  /* ---------- BOQ (S16) & labour (S17) ---------- */
  Z.boq = [
    { item: 'Rebar Fe500', unit: 't', model: 212, wastage: 4, consumed: 131, stock: 6, order: 0, task: 'T17', short: 'Short 18 t from 24 Nov · PO not raised', els: Z.taskById.T16.els },
    { item: 'Concrete M25 (RMC)', unit: 'm³', model: 1840, wastage: 3, consumed: 1182, stock: 0, order: 60, task: 'T18', note: '86 m³ for L4 slab pour · on call' },
    { item: 'AAC blocks 600×200×200', unit: 'nos', model: 38400, wastage: 5, consumed: 21940, stock: 3200, order: 8000, task: 'T12', flag: 'Consumed 8% above progress on L3 east' },
    { item: 'Cement OPC 53', unit: 'bags', model: 6200, wastage: 3, consumed: 3910, stock: 420, order: 600 },
    { item: 'Shuttering ply 12 mm', unit: 'sheets', model: 640, wastage: 0, consumed: 410, stock: 190, order: 0, task: 'T16' },
    { item: 'Binding wire', unit: 'kg', model: 2100, wastage: 5, consumed: 1320, stock: 240, order: 0 },
  ];
  Z.labour = [
    { trade: 'Masons', crew: 'Crew C · Masonry', present: 38, planned: 40, idle: 0, on: 'Level 3 · Walls east' },
    { trade: 'Carpenters', crew: 'Crew B · Carpentry', present: 26, planned: 28, idle: 8, on: 'Level 4 · Slab shuttering', idleWhy: 'Level 3 walls west blocked by RFI-014' },
    { trade: 'Bar benders', crew: 'Crew B · Civil', present: 18, planned: 24, idle: 0, on: 'Level 4 · Columns east' },
    { trade: 'Helpers', crew: 'Mixed', present: 44, planned: 48, idle: 12, on: 'Stores & shifting', idleWhy: 'No material movement planned after 15:00' },
    { trade: 'Electricians', crew: 'Volt Services', present: 8, planned: 10, idle: 4, on: 'Level 3 · Conduits', idleWhy: 'Waiting for Level 4 sleeves' },
    { trade: 'Plumbers', crew: 'Aqua Lines', present: 8, planned: 10, idle: 0, on: 'Level 2 · Risers' },
  ];
  Z.zoneCrew = { 'L4-East': 46, 'L3-East': 38, 'L3-West': 8, 'L4-West': 14, 'L2-East': 10, 'L2-West': 6 };
  Z.productivity = [1.24, 1.22, 1.27, 1.21, 1.25, 1.19, 1.18, 1.06];

  /* ---------- Model versions (S27) ---------- */
  const added = els.filter(sel(6, 'wall')).map((e) => e.id);
  const modified = ['L4-C14', 'L4-C15', 'L4-C13', 'L4-S4', 'L4-S8', 'L5-C03', 'L5-C04', 'L5-C05', 'L5-C08'];
  const deleted = ['L3-WN1', 'L5-WE2'];
  added.forEach((id) => { at(id).diff = 'added'; });
  modified.forEach((id) => { at(id).diff = 'modified'; });
  deleted.forEach((id) => { at(id).diff = 'deleted'; });
  Z.versions = [
    { id: 'v3', rev: 'Rev C', disc: 'Structure + Architecture', date: '19 Nov', by: 'Ananya R.', status: 'Active' },
    { id: 'v2', rev: 'Rev B', disc: 'Structure + Architecture', date: '02 Oct', by: 'Ananya R.', status: 'Superseded' },
    { id: 'v1', rev: 'Rev A', disc: 'Structure', date: '03 Mar', by: 'Ananya R.', status: 'Superseded' },
  ];
  Z.branches = [
    { id: 'v2-mep', from: 'v2', to: 'v3', label: 'MEP coordination', by: 'Ananya R.', date: '28 Oct', status: 'Merged into v3' },
    { id: 'v3-facade', from: 'v3', to: null, label: 'Façade option B', by: 'Architect', date: '18 Nov', status: 'Open · not on site' },
  ];
  Z.diff = { added: added.length, modified: modified.length, deleted: deleted.length, unchanged: els.length - added.length - modified.length - deleted.length };
  Z.decisions = [
    { el: 'L3-WN1', what: 'Wall W-N1 deleted', was: 'was Blocked · checklist started', opts: ['Keep', 'Reset', 'Map'] },
    { el: 'L4-C14', what: 'Column C-14 resized 500 → 600 mm', was: 'was Delayed · 40%', opts: ['Keep', 'Reset', 'Map'] },
    { el: 'L4-S4', what: 'Slab panel S-4 split in two', was: 'was In progress · 25%', opts: ['Keep', 'Reset', 'Map'] },
  ];

  /* ---------- Documents (S20) & approvals (S22) ---------- */
  Z.docs = [
    { no: 'S-204', title: 'Level 4 slab reinforcement', disc: 'Structural', rev: 'C', status: 'Approved', latest: true, area: 'Level 4', updated: '18 Nov', comments: 3, rfis: 0, els: Z.taskById.T16.els },
    { no: 'S-201', title: 'Level 4 column schedule', disc: 'Structural', rev: 'B', status: 'Under review', latest: false, area: 'Level 4', updated: '17 Nov', comments: 5, rfis: 1, els: Z.taskById.T15.els },
    { no: 'A-310', title: 'Wall sections & openings', disc: 'Architectural', rev: 'C', status: 'Approved', latest: true, area: 'Level 3', updated: '12 Nov', comments: 2, rfis: 1, els: els.filter(sel(3, 'wall')).map((e) => e.id) },
    { no: 'A-101', title: 'Ground floor plan', disc: 'Architectural', rev: 'D', status: 'Approved', latest: true, area: 'Ground', updated: '28 Oct', comments: 0, rfis: 0, els: els.filter((e) => e.level === 0).map((e) => e.id) },
    { no: 'M-401', title: 'Level 4 MEP sleeves', disc: 'MEP', rev: 'A', status: 'Approved', latest: true, area: 'Level 4', updated: '17 Nov', comments: 1, rfis: 0, els: ['L4-S3', 'L4-S4'] },
    { no: 'S-204', title: 'Level 4 slab reinforcement', disc: 'Structural', rev: 'B', status: 'Superseded', latest: false, area: 'Level 4', updated: '04 Nov', comments: 0, rfis: 0, els: Z.taskById.T16.els },
    { no: 'SP-01', title: 'Concrete & reinforcement specification', disc: 'Specs', rev: '2', status: 'Approved', latest: true, area: 'All', updated: '10 Mar', comments: 0, rfis: 0, els: [] },
  ];
  Z.approvals = [
    { doc: 'S-201 · Level 4 column schedule', rev: 'Rev B', type: 'Drawing', by: 'Ananya R. (BIM)', due: '21 Nov' },
    { doc: 'DPR · 18 Nov', rev: '', type: 'DPR', by: 'Ravi S. (SM)', due: 'Today' },
    { doc: 'Model v3 · Structure + Architecture', rev: 'Rev C', type: 'Model', by: 'Ananya R. (BIM)', due: '22 Nov' },
  ];
  Z.submittals = [
    { no: 'SUB-021', title: 'Rebar Fe500 mill test certificates', type: 'Material', by: 'Crew B · Civil', due: '12 Nov', status: 'Approved' },
    { no: 'SUB-024', title: 'AAC block sample & compressive test report', type: 'Material', by: 'Crew C · Masonry', due: '22 Nov', status: 'Under review' },
    { no: 'SUB-025', title: 'Waterproofing method statement · Level 4 wet areas', type: 'Method statement', by: 'Aqua Lines', due: '25 Nov', status: 'Revise & resubmit' },
    { no: 'SUB-026', title: 'Shop drawing · Level 4 slab sleeves', type: 'Shop drawing', by: 'Volt Services', due: '24 Nov', status: 'Open' },
  ];
  Z.projectSync = [
    { name: 'Autodesk Revit', what: 'Model publish → IFC → Zentri', icon: 'box', status: 'Connected', last: '19 Nov 09:12' },
    { name: 'Autodesk Construction Cloud', what: 'Docs folder · Tower A / IFC and Sheets', icon: 'folder-open', status: 'Connected', last: '19 Nov 09:15' },
    { name: 'Procore', what: 'RFIs and daily logs', icon: 'plug', status: 'Not connected', last: '' },
    { name: 'Primavera P6', what: 'Schedule import · XER', icon: 'calendar-range', status: 'Connected', last: '17 Nov 18:40' },
  ];
  Z.audit = [
    { when: '19 Nov 18:02', who: 'Ravi S.', what: 'Confirmed 3 changes · Level 4 columns east', src: 'Photo → Change Review' },
    { when: '19 Nov 11:05', who: 'Ravi S.', what: 'Level 3 walls east 40% → 60%', src: 'Voice → Change Review' },
    { when: '19 Nov 09:40', who: 'Ravi S.', what: 'Level 4 slab S-3, S-4 → In progress', src: 'Manual' },
    { when: '19 Nov 09:12', who: 'Ananya R.', what: 'Uploaded model v3 · Rev C', src: 'Model versions' },
    { when: '18 Nov 17:30', who: 'Priya M.', what: 'Approved DPR · 17 Nov', src: 'Approvals' },
    { when: '18 Nov 09:02', who: 'Ravi S.', what: 'Raised RFI-015', src: 'Spatial card' },
  ];

  /* ---------- AI insights (S26) ---------- */
  const l4slab = Z.taskById.T16.els;
  Z.insights = [
    { id: 'I1', type: 'Delay risk', sev: 'High', title: 'Level 4 slab predicted 3 days late',
      body: `Rebar PO not raised (18 t short) and 2 east columns are behind. Structure top-out moves from ${Z.fmtWeek(51)} to ${Z.fmtWeek(51.43)}.`,
      line: 'Level 4 slab may slip 3 days: rebar not ordered.', anchor: 'L4-S4', els: l4slab.concat(['L4-C14', 'L4-C15']),
      evidence: [
        { src: 'BOQ', text: 'PO for 24 t rebar not raised · 6 t in stock' },
        { src: 'Schedule', text: 'Level 4 columns east 3 days behind' },
        { src: 'Labour', text: 'Bar benders 18 of 24 present' },
        { src: 'Site', text: 'Photo update 18 Nov 16:40 · C-14, C-15 shuttering not started' },
      ],
      fix: 'Raise the rebar PO today and move 4 idle carpenters from Level 3 west to Level 4 slab shuttering.', recovers: 'Recovers 2 of 3 days' },
    { id: 'I2', type: 'Idle labour', sev: 'Medium', title: '8 carpenters idle since 09:30',
      body: 'Level 3 walls west are blocked by RFI-014. Level 4 slab shuttering east has a free work front.',
      line: '8 carpenters idle on Level 3 west.', anchor: 'L3-WW1', els: els.filter(sel(3, 'wall', 'West')).map((e) => e.id).concat(l4slab),
      evidence: [{ src: 'Labour', text: 'Carpenters 26 present · 8 not allocated' }, { src: 'RFIs', text: 'RFI-014 open · ball with Architect · due 21 Nov' }],
      fix: 'Reassign 8 carpenters to Level 4 slab shuttering east.', recovers: 'Uses 8 idle man-days' },
    { id: 'I3', type: 'Sequence', sev: 'Medium', title: 'Level 5 columns start before Level 4 slab has cured',
      body: 'Level 5 columns are planned for Wk 41, the same week as the Level 4 slab pour. The slab needs 7 days of curing.',
      line: 'Level 5 columns clash with Level 4 slab curing.', anchor: 'L5-C08', els: els.filter(sel(5, 'column')).map((e) => e.id).concat(l4slab),
      evidence: [{ src: 'Schedule', text: 'T18 pour ends Wk 41 · T20 starts Wk 41' }, { src: 'Spec', text: 'SP-01 §4.2 · 7 days curing before loading' }],
      fix: 'Start Level 5 columns one week later. Top-out is unchanged (2 days of float).', recovers: 'Removes the clash' },
    { id: 'I4', type: 'Productivity', sev: 'Low', title: 'Brickwork output on Level 3 east down 12% this week',
      body: 'Output fell from 1.21 to 1.06 m³ per mason-day. AAC blocks consumed 8% above progress.',
      line: 'Brickwork output down 12% on Level 3 east.', anchor: 'L3-WN4', els: els.filter(sel(3, 'wall', 'East')).map((e) => e.id),
      evidence: [{ src: 'Labour', text: '38 masons · output 1.06 m³/mason-day (norm 1.25)' }, { src: 'BOQ', text: 'AAC blocks consumed 8% above progress' }],
      fix: 'Check block wastage on Level 3 east with Crew C.', recovers: '—' },
    { id: 'I5', type: 'Data quality', sev: 'Low', title: '12 Level 3 walls have no fire rating property',
      body: 'Needed for the QA checklist and handover documents.', line: '12 walls are missing fire rating.', anchor: 'L3-WS2',
      els: els.filter(sel(3, 'wall')).map((e) => e.id),
      evidence: [{ src: 'IFC', text: 'Pset_WallCommon.FireRating empty on 12 IfcWall' }], fix: 'Ask the BIM team to fill FireRating in the next model version.', recovers: '—' },
  ];

  /* ---------- People ---------- */
  Z.members = [
    { name: 'Priya M.', email: 'priya@example.com', role: 'PM', title: 'Project Manager', access: 'All projects', last: 'Online' },
    { name: 'Ravi S.', email: 'ravi@example.com', role: 'SM', title: 'Site Manager', access: 'Tower A, Tower B', last: '12 min ago' },
    { name: 'Ananya R.', email: 'ananya@example.com', role: 'BIM', title: 'BIM Engineer', access: 'All projects', last: '1 h ago' },
    { name: 'Meera K.', email: 'meera@example.com', role: 'SM', title: 'QA Engineer', access: 'Tower A', last: 'Yesterday' },
    { name: 'Crew B · Civil', email: 'crewb@example.com', role: 'CON', title: 'Contractor', access: 'Tower A', last: 'Today' },
    { name: 'Horizon Developers', email: 'client@example.com', role: 'CL', title: 'Client (read-only)', access: 'Tower A, Tower B', last: '3 days ago' },
  ];
  Z.ROLES = { PM: 'Project Manager', SM: 'Site Manager', BIM: 'BIM Engineer', CON: 'Contractor', CL: 'Client / Auditor' };

  /* ---------- Portfolio (S01) ---------- */
  Z.org = 'Apex Constructions';
  Z.clients = [
    { id: 'horizon', name: 'Horizon Developers' },
    { id: 'metrorail', name: 'Metro Rail Corp' },
    { id: 'coastal', name: 'Coastal Logistics' },
    { id: 'lakeview', name: 'Lakeview Estates' },
  ];
  const openRfis = Z.rfis.filter((r) => r.status === 'Open').length;
  const idleNow = Z.labour.reduce((a, l) => a + l.idle, 0);
  Z.projects = [
    { id: 'tower-b', client: 'horizon', name: 'Riverside Residences · Tower B', city: 'Hyderabad', status: 'delayed', pct: 41, planned: 55, days: -9, line: 'Level 3 slab · 9 days late', levels: 6, bays: 3, rfis: 9, idle: 11, attention: 3 },
    { id: 'clubhouse', client: 'horizon', name: 'Clubhouse & Podium', city: 'Hyderabad', status: 'at-risk', pct: 28, planned: 30, days: -2, line: 'Rebar runs short in 4 days', levels: 3, bays: 3, rfis: 4, idle: 6, attention: 2 },
    { id: 'tower-a', client: 'horizon', name: 'Riverside Residences · Tower A', city: 'Hyderabad', status: 'at-risk', pct: null, planned: null, days: -3, line: 'Level 4 slab may slip 3 days', levels: 7, bays: 4, rfis: openRfis, idle: idleNow, attention: 1, open: true },
    { id: 'station', client: 'metrorail', name: 'Line 2 · Shivajinagar Station', city: 'Pune', status: 'at-risk', pct: 33, planned: 38, days: -4, line: 'Concourse slab formwork 4 days behind', levels: 3, bays: 4, rfis: 6, idle: 5, attention: 1 },
    { id: 'tower-c', client: 'horizon', name: 'Riverside Residences · Tower C', city: 'Hyderabad', status: 'on-track', pct: 6, planned: 5, days: 2, line: 'Next: Raft foundation pour', levels: 7, bays: 3, rfis: 1, idle: 0, attention: 0 },
    { id: 'depot', client: 'metrorail', name: 'Line 2 · Depot Workshop', city: 'Pune', status: 'on-track', pct: 54, planned: 52, days: 1, line: 'Next: Roof trusses', levels: 2, bays: 5, rfis: 3, idle: 0, attention: 0 },
    { id: 'metro', client: 'metrorail', name: 'Metro Office Park', city: 'Pune', status: 'processing', pct: 72, line: 'Building project database · step 6 of 8', levels: 5, bays: 3, rfis: 0, idle: 0, attention: 0 },
    { id: 'harbor', client: 'coastal', name: 'Harbor Logistics Hub', city: 'Chennai', status: 'on-track', pct: 12, planned: 10, days: 1, line: 'Next: Footings complete', levels: 2, bays: 4, rfis: 2, idle: 0, attention: 0 },
    { id: 'coldstore', client: 'coastal', name: 'Cold Storage Block', city: 'Chennai', status: 'on-track', pct: 67, planned: 65, days: 1, line: 'Next: Insulated wall panels', levels: 3, bays: 4, rfis: 1, idle: 3, attention: 0 },
    { id: 'yard', client: 'coastal', name: 'Container Yard Office', city: 'Mumbai', status: 'on-track', pct: 91, planned: 90, days: 0, line: 'Next: Façade glazing', levels: 4, bays: 2, rfis: 0, idle: 0, attention: 0 },
    { id: 'lakeview', client: 'lakeview', name: 'Lakeview Villas · Phase 1', city: 'Bengaluru', status: 'on-track', pct: 86, planned: 84, days: 3, line: 'Next: Handover block C', levels: 2, bays: 4, rfis: 0, idle: 0, attention: 0 },
    { id: 'lakeview2', client: 'lakeview', name: 'Lakeview Villas · Phase 2', city: 'Bengaluru', status: 'on-track', pct: 18, planned: 17, days: 0, line: 'Next: Plinth beams', levels: 2, bays: 4, rfis: 1, idle: 2, attention: 0 },
  ];
  const ta = Z.projects.find((p) => p.id === 'tower-a');
  ta.pct = Z.overallPct();
  ta.planned = Z.plannedPct(Z.TODAY_W);
  Z.clientOf = (p) => Z.clients.find((c) => c.id === p.client);
  /* Portfolio metrics shown on the Projects screen, derived from the list above. */
  Z.portfolio = () => {
    const P = Z.projects;
    const pick = (f) => P.filter(f);
    return {
      attention: { label: 'Needs attention', list: pick((p) => p.attention > 0), of: P.length },
      active: { label: 'Active', list: pick((p) => p.status !== 'processing') },
      delayed: { label: 'Delayed', list: pick((p) => p.status === 'delayed') },
      risk: { label: 'At risk', list: pick((p) => p.status === 'at-risk') },
      rfis: { label: 'Open RFIs', list: pick((p) => p.rfis > 0), sum: P.reduce((a, p) => a + (p.rfis || 0), 0), key: 'rfis' },
      idle: { label: 'Idle labour today', list: pick((p) => p.idle > 0), sum: P.reduce((a, p) => a + (p.idle || 0), 0), key: 'idle' },
    };
  };

  /* ---------- Persisted demo changes (Change Review → workspace) ---------- */
  const CH = 'zentri.changes';
  Z.loadChanges = () => { try { return JSON.parse(localStorage.getItem(CH)) || []; } catch (e) { return []; } };
  Z.saveChanges = (list) => {
    const all = Z.loadChanges().concat(list);
    localStorage.setItem(CH, JSON.stringify(all));
  };
  Z.applyChanges = () => {
    Z.loadChanges().forEach((c) => (c.ids || []).forEach((id) => {
      const e = at(id); if (!e) return;
      e.status = c.to; e.pct = c.pct != null ? c.pct : e.pct; e.updated = { how: c.src, when: c.when };
    }));
    ta.pct = Z.overallPct();
  };
  Z.applyChanges();
  Z.resetDemo = () => {
    ['zentri.changes', 'zentri.theme', 'zentri.userMode', 'zentri.concept', 'zentri.role', 'zentri.newProject', 'zentri.presets', 'zentri.templates']
      .forEach((k) => localStorage.removeItem(k));
  };

  /* ---------- Roles & layout defaults ---------- */
  Z.role = () => localStorage.getItem('zentri.role') || 'PM';
  Z.setRole = (r) => localStorage.setItem('zentri.role', r);
  Z.ROLE_LAYOUT = { PM: 'b', SM: 'c', BIM: 'a', CON: 'c', CL: 'a' };
  Z.concept = () => localStorage.getItem('zentri.concept') || 'a';
  Z.setConcept = (c) => localStorage.setItem('zentri.concept', c);
  Z.wsUrl = (hash) => `workspace-${Z.concept()}.html${hash ? '#' + hash : ''}`;
  Z.me = () => (Z.role() === 'SM' ? { name: 'Ravi S.', initials: 'RS', role: 'SM', zone: { level: 4, zone: 'East' } } : { name: 'Priya M.', initials: 'PM', role: 'PM', zone: { level: 4, zone: 'East' } });
})();
