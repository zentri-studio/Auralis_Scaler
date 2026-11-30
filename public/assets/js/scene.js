/* Zentri mockups · lightweight 3D scene (canvas 2D, no dependencies).
   Draws the element model as shaded boxes over a ground grid, with orbit / pan / zoom,
   picking, focus dimming, selection outlines, camera fly-to and per-lens colouring. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  function rgb(v) {
    if (Array.isArray(v)) return v;
    v = String(v || '').trim();
    if (v.startsWith('#')) {
      let h = v.slice(1);
      if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      const n = parseInt(h.slice(0, 6), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = v.match(/(\d+(\.\d+)?)/g);
    return m ? [+m[0], +m[1], +m[2]] : [150, 150, 150];
  }

  // corner order: 0 x0y0z0, 1 x1y0z0, 2 x1y1z0, 3 x0y1z0, 4 x0y0z1, 5 x1y0z1, 6 x1y1z1, 7 x0y1z1
  const corners = (b) => [[b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[4], b[2]], [b[0], b[4], b[2]],
    [b[0], b[1], b[5]], [b[3], b[1], b[5]], [b[3], b[4], b[5]], [b[0], b[4], b[5]]];
  const FACES = [
    { i: [0, 1, 2, 3], sh: 0.86, vis: (C, b) => C[2] < b[2] },
    { i: [5, 4, 7, 6], sh: 0.9, vis: (C, b) => C[2] > b[5] },
    { i: [4, 0, 3, 7], sh: 0.72, vis: (C, b) => C[0] < b[0] },
    { i: [1, 5, 6, 2], sh: 0.78, vis: (C, b) => C[0] > b[3] },
    { i: [4, 5, 1, 0], sh: 0.55, vis: (C, b) => C[1] < b[1] },
    { i: [3, 2, 6, 7], sh: 1.0, vis: (C, b) => C[1] > b[4] },
  ];

  function inPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > y) !== (yj > y)) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  class ZScene {
    constructor(canvas, o) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ interactive: true, grid: true, gridLabels: true, shadow: true, autoOrbit: false, minDist: 8, maxDist: 240, gridRadius: 42 }, o || {});
      this.cam = Object.assign({ target: [12, 9, 6], yaw: -0.72, pitch: 0.42, dist: 58, fov: 0.72 }, this.o.cam || {});
      this.style = null;
      this.focus = null;
      this.sel = new Set();
      this.hoverId = null;
      this.hide = null;
      this.ev = {};
      this.under = [];
      this.over = [];
      this.hits = [];
      this.anim = null;
      this.lastInteract = -1e9;
      this.setElements(this.o.elements || []);
      this.readTheme();
      this.resize();
      if (window.ResizeObserver) new ResizeObserver(() => { this.resize(); this.render(); }).observe(canvas);
      window.addEventListener('ztheme', () => { this.readTheme(); this.request(); });
      if (this.o.interactive) this.bind();
      this.request();
    }

    setElements(els) {
      this.els = els;
      this.map = {};
      els.forEach((e) => { this.map[e.id] = e; });
      const bb = this.bounds(els);
      this.foot = bb;
    }
    byId(id) { return this.map[id]; }
    bounds(list) {
      const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      list.forEach((e) => { for (let i = 0; i < 3; i++) { bb[i] = Math.min(bb[i], e.box[i]); bb[i + 3] = Math.max(bb[i + 3], e.box[i + 3]); } });
      return bb;
    }

    on(n, f) { (this.ev[n] = this.ev[n] || []).push(f); return this; }
    emit(n, ...a) { (this.ev[n] || []).forEach((f) => f(...a)); }

    readTheme() {
      const cs = getComputedStyle(this.c);
      const g = (k) => cs.getPropertyValue(k).trim();
      const scope = this.c.closest('[data-mode]') || document.documentElement;
      this.dark = scope.getAttribute('data-mode') === 'dark';
      this.col = {
        'not-started': rgb(g('--status-not-started') || '#A3ACB9'), 'in-progress': rgb(g('--status-in-progress') || '#F59E0B'),
        completed: rgb(g('--status-completed') || '#10B981'), delayed: rgb(g('--status-delayed') || '#F43F5E'),
        blocked: rgb(g('--status-blocked') || '#8B5CF6'), qa: rgb(g('--status-qa') || '#06B6D4'), reopened: rgb(g('--status-reopened') || '#F59E0B'),
      };
      this.accent = rgb(g('--accent-cyan') || '#0E7490');
      this.ink = rgb(g('--text-1') || '#1F2328');
      this.ink2 = rgb(g('--text-2') || '#5B6370');
      this.neutral = this.dark ? [96, 104, 116] : [202, 206, 213];
      this.font = g('--font-family') || 'system-ui';
    }

    resize() {
      const r = this.c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = r.width; this.h = r.height;
      this.c.width = Math.round(r.width * this.dpr);
      this.c.height = Math.round(r.height * this.dpr);
    }

    basis() {
      const { target: t, yaw, pitch, dist, fov } = this.cam;
      const cp = Math.cos(pitch);
      this.C = [t[0] + dist * cp * Math.sin(yaw), t[1] + dist * Math.sin(pitch), t[2] + dist * cp * Math.cos(yaw)];
      this.f = norm(sub(t, this.C));
      this.r = norm(cross(this.f, [0, 1, 0]));
      this.u = cross(this.r, this.f);
      this.focal = (this.h / 2) / Math.tan(fov / 2);
    }
    proj(p) {
      const v = sub(p, this.C);
      const z = dot(v, this.f);
      if (z < 0.3) return null;
      return [this.w / 2 + (dot(v, this.r) * this.focal) / z, this.h / 2 - (dot(v, this.u) * this.focal) / z, z];
    }
    /* Public: 3D point → CSS pixel position inside the canvas, or null if behind the camera. */
    project(p) {
      if (!this.C) this.basis();
      const s = this.proj(p);
      return s ? { x: s[0], y: s[1] } : null;
    }

    styleOf(e) {
      const s = (this.style && this.style(e, this)) || { status: e.status };
      if (s.hidden) return null;
      const st = {};
      st.base = s.color ? rgb(s.color) : (s.status && s.status !== 'not-started' ? this.col[s.status] : null);
      st.glass = !!s.glass || !st.base;
      st.wire = !!s.wire;
      st.dashed = !!s.dashed;
      st.alpha = s.alpha != null ? s.alpha : 1;
      st.dim = this.focus ? !this.focus.has(e.id) : !!s.dim;
      st.sel = this.sel.has(e.id);
      st.hover = this.hoverId === e.id;
      return st;
    }

    render() {
      if (!this.w) { this.resize(); if (!this.w) return; }
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      this.basis();
      if (this.o.grid) this.drawGrid();
      if (this.o.shadow) this.drawShadow();
      this.under.forEach((f) => f(ctx, this));

      const C = this.C;
      const list = [];
      for (const e of this.els) {
        if (this.hide && this.hide(e)) continue;
        const st = this.styleOf(e);
        if (!st) continue;
        const b = e.box;
        const vd = b[4] <= C[1] ? C[1] - b[4] : b[1] >= C[1] ? b[1] - C[1] : 0;
        list.push({ e, st, vd, hd: Math.hypot(e.c[0] - C[0], e.c[2] - C[2]) });
      }
      list.sort((a, b) => b.vd - a.vd || b.hd - a.hd);

      const hits = [];
      const outlines = [];
      for (const it of list) {
        const b = it.e.box;
        const P = corners(b).map((p) => this.proj(p));
        if (P.some((p) => !p)) continue;
        for (const F of FACES) {
          if (!F.vis(C, b)) continue;
          const pts = F.i.map((i) => P[i]);
          this.face(ctx, pts, F, it.st);
          hits.push({ id: it.e.id, pts });
          if (it.st.sel || it.st.hover) outlines.push({ pts, sel: it.st.sel });
        }
      }
      this.hits = hits;
      // selection / hover outlines on top of everything ("x-ray" edges)
      outlines.forEach((o) => {
        ctx.beginPath();
        o.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.setLineDash([]);
        ctx.lineWidth = o.sel ? 1.6 : 1.2;
        ctx.strokeStyle = o.sel ? rgba(this.accent, 0.95) : rgba(this.ink, 0.55);
        ctx.stroke();
      });
      this.over.forEach((f) => f(ctx, this));
      this.emit('render', this);
    }

    face(ctx, pts, F, st) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.setLineDash([]);
      if (st.wire) {
        ctx.strokeStyle = rgba(this.accent, st.dim ? 0.15 : 0.55);
        ctx.lineWidth = 0.8;
        ctx.stroke();
        return;
      }
      if (st.glass) {
        ctx.fillStyle = this.dark ? `rgba(150,170,195,${st.dim ? 0.025 : 0.06})` : `rgba(255,255,255,${st.dim ? 0.1 : 0.3 * st.alpha})`;
        ctx.fill();
        ctx.strokeStyle = this.dark ? `rgba(170,185,205,${st.dim ? 0.07 : 0.2})` : `rgba(80,92,110,${st.dim ? 0.07 : 0.2})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        return;
      }
      let c = st.base;
      if (st.dim) c = mix(c, this.neutral, 0.8);
      let r = c.map((v) => v * (0.5 + 0.5 * F.sh));
      if (st.sel) r = mix(r, [255, 255, 255], 0.14);
      if (st.dashed) {
        ctx.fillStyle = rgba(r, 0.22);
        ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(c, 0.85);
        ctx.lineWidth = 1;
        ctx.stroke();
        return;
      }
      const a = (st.dim ? 0.4 : 1) * st.alpha;
      ctx.fillStyle = rgba(r, a);
      ctx.fill();
      ctx.strokeStyle = rgba(r.map((v) => v * 0.8), a * 0.85);
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    drawGrid() {
      const ctx = this.ctx;
      const bb = this.foot;
      const cx = (bb[0] + bb[3]) / 2, cz = (bb[2] + bb[5]) / 2;
      const R = this.o.gridRadius, step = 3;
      const buckets = [[], [], [], []];
      const add = (a, b) => {
        const m = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
        const d = Math.hypot(m[0] - cx, m[1] - cz) / R;
        if (d > 1) return;
        const pa = this.proj(a), pb = this.proj(b);
        if (!pa || !pb) return;
        buckets[Math.min(3, Math.floor(d * 4))].push(pa, pb);
      };
      const x0 = Math.round((cx - R) / step) * step, z0 = Math.round((cz - R) / step) * step;
      for (let x = x0; x <= cx + R; x += step) for (let z = z0; z < cz + R; z += step) {
        add([x, 0, z], [x, 0, z + step]);
        add([z - cz + cx, 0, x - cx + cz], [z - cz + cx + step, 0, x - cx + cz]);
      }
      const base = this.dark ? [200, 210, 225] : [60, 70, 85];
      const alphas = this.dark ? [0.1, 0.07, 0.045, 0.02] : [0.13, 0.09, 0.055, 0.025];
      ctx.lineWidth = 0.6;
      ctx.setLineDash([]);
      buckets.forEach((segs, i) => {
        if (!segs.length) return;
        ctx.beginPath();
        for (let k = 0; k < segs.length; k += 2) { ctx.moveTo(segs[k][0], segs[k][1]); ctx.lineTo(segs[k + 1][0], segs[k + 1][1]); }
        ctx.strokeStyle = rgba(base, alphas[i]);
        ctx.stroke();
      });
      if (this.o.gridLabels && this.o.gridX) this.drawGridAxes();
    }

    drawGridAxes() {
      const ctx = this.ctx;
      const { gridX, gridZ } = this.o;
      const bb = this.foot;
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = rgba(this.ink2, 0.35);
      const bubble = (p, t) => {
        const s = this.proj(p);
        if (!s) return;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(s[0], s[1], 9, 0, Math.PI * 2);
        ctx.fillStyle = this.dark ? 'rgba(30,34,41,0.7)' : 'rgba(255,255,255,0.7)';
        ctx.fill();
        ctx.strokeStyle = rgba(this.ink2, 0.5);
        ctx.stroke();
        ctx.fillStyle = rgba(this.ink2, 0.95);
        ctx.font = `600 10px ${this.font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t, s[0], s[1] + 0.5);
      };
      const line = (a, b) => {
        const pa = this.proj(a), pb = this.proj(b);
        if (!pa || !pb) return;
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = rgba(this.ink2, 0.3);
        ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
      };
      gridX.forEach((g) => { line([g.v, 0, bb[2] - 4], [g.v, 0, bb[5] + 4]); bubble([g.v, 0, bb[2] - 5.2], g.t); });
      gridZ.forEach((g) => { line([bb[0] - 4, 0, g.v], [bb[3] + 4, 0, g.v]); bubble([bb[0] - 5.2, 0, g.v], g.t); });
      ctx.setLineDash([]);
    }

    drawShadow() {
      const ctx = this.ctx;
      const bb = this.foot;
      const pts = [[bb[0] - 0.6, 0, bb[2] - 0.6], [bb[3] + 0.6, 0, bb[2] - 0.6], [bb[3] + 3.6, 0, bb[5] + 2.4], [bb[0] + 2.4, 0, bb[5] + 2.4]]
        .map((p) => this.proj(p));
      if (pts.some((p) => !p)) return;
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(14px)';
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fillStyle = this.dark ? 'rgba(0,0,0,0.35)' : 'rgba(30,38,52,0.11)';
      ctx.fill();
      ctx.restore();
    }

    pick(x, y) {
      for (let i = this.hits.length - 1; i >= 0; i--) if (inPoly(x, y, this.hits[i].pts)) return this.hits[i].id;
      return null;
    }

    bind() {
      const c = this.c;
      let down = null;
      const pts = new Map();
      c.style.cursor = 'grab';
      const local = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointerdown', (e) => {
        c.setPointerCapture(e.pointerId);
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        down = { x: e.clientX, y: e.clientY, moved: false, pan: e.button === 2 || e.button === 1 || e.shiftKey && e.altKey, shift: e.shiftKey };
        this.anim = null;
        this.lastInteract = performance.now();
      });
      c.addEventListener('pointermove', (e) => {
        if (!down) {
          const [x, y] = local(e);
          const id = this.pick(x, y);
          if (id !== this.hoverId) {
            this.hoverId = id;
            c.style.cursor = id ? 'pointer' : 'grab';
            this.emit('hover', id ? this.byId(id) : null, e);
            this.request();
          }
          return;
        }
        const prev = pts.get(e.pointerId);
        if (!prev) return;
        if (pts.size === 2) {
          const other = [...pts.entries()].find(([k]) => k !== e.pointerId)[1];
          const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
          if (d0 > 0 && d1 > 0) this.cam.dist = clamp(this.cam.dist * (d0 / d1), this.o.minDist, this.o.maxDist);
          down.moved = true;
        } else {
          const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
          if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 4) down.moved = true;
          if (down.moved) {
            if (down.pan) this.pan(dx, dy);
            else {
              this.cam.yaw -= dx * 0.006;
              this.cam.pitch = clamp(this.cam.pitch + dy * 0.005, 0.04, 1.45);
            }
            c.style.cursor = 'grabbing';
          }
        }
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.lastInteract = performance.now();
        this.request();
      });
      const up = (e) => {
        pts.delete(e.pointerId);
        if (down && !down.moved && pts.size === 0) {
          const [x, y] = local(e);
          const id = this.pick(x, y);
          this.emit('click', id ? this.byId(id) : null, e);
        }
        if (pts.size === 0) down = null;
        c.style.cursor = this.hoverId ? 'pointer' : 'grab';
        this.lastInteract = performance.now();
      };
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
      c.addEventListener('pointerleave', () => {
        if (!down && this.hoverId) { this.hoverId = null; this.emit('hover', null); this.request(); }
      });
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.anim = null;
        this.cam.dist = clamp(this.cam.dist * Math.exp(e.deltaY * 0.0012), this.o.minDist, this.o.maxDist);
        this.lastInteract = performance.now();
        this.request();
      }, { passive: false });
      c.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    pan(dx, dy) {
      const k = this.cam.dist / this.focal;
      const t = this.cam.target, r = this.r;
      this.cam.target = [t[0] - r[0] * dx * k, t[1] + dy * k, t[2] - r[2] * dx * k];
    }

    request() {
      if (this._raf) return;
      this._raf = requestAnimationFrame((t) => this.tick(t));
    }
    tick(t) {
      this._raf = 0;
      let again = false;
      if (this.anim) {
        const a = this.anim;
        const k = clamp((t - a.t0) / a.ms, 0, 1);
        const e = ease(k);
        const L = (x, y) => x + (y - x) * e;
        this.cam.target = [0, 1, 2].map((i) => L(a.from.target[i], a.to.target[i]));
        this.cam.yaw = L(a.from.yaw, a.to.yaw);
        this.cam.pitch = L(a.from.pitch, a.to.pitch);
        this.cam.dist = L(a.from.dist, a.to.dist);
        if (k < 1) again = true;
        else { this.anim = null; if (a.cb) a.cb(); }
      }
      if (this.o.autoOrbit && !this.anim && !this.hoverId && t - this.lastInteract > 2500) {
        this.cam.yaw += 0.0016;
        again = true;
      }
      this.render();
      if (again) this.request();
      else if (this.o.autoOrbit) { clearTimeout(this._to); this._to = setTimeout(() => this.request(), 700); }
    }

    flyTo(to, ms, cb) {
      const from = { target: this.cam.target.slice(), yaw: this.cam.yaw, pitch: this.cam.pitch, dist: this.cam.dist };
      const dest = Object.assign({}, from, to);
      while (dest.yaw - from.yaw > Math.PI) dest.yaw -= Math.PI * 2;
      while (dest.yaw - from.yaw < -Math.PI) dest.yaw += Math.PI * 2;
      this.anim = { t0: performance.now(), ms: ms == null ? 750 : ms, from, to: dest, cb };
      this.lastInteract = performance.now();
      this.request();
    }

    /* Fly so that the given elements (ids or objects) fill the view. */
    fit(list, opts) {
      opts = opts || {};
      const els = (list && list.length ? list : this.els).map((x) => (typeof x === 'string' ? this.map[x] : x)).filter(Boolean);
      if (!els.length) return;
      const bb = this.bounds(els);
      const center = [(bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2];
      const radius = Math.max(3, 0.5 * Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]));
      const aspect = this.w && this.h ? this.w / this.h : 1.6;
      let dist = (radius / Math.sin(this.cam.fov / 2)) * (opts.k || 1.05) * Math.max(1, 1.2 / aspect);
      dist = clamp(dist, this.o.minDist, this.o.maxDist);
      const to = { target: center, dist };
      if (opts.yaw != null) to.yaw = opts.yaw;
      if (opts.pitch != null) to.pitch = opts.pitch;
      if (opts.instant) { Object.assign(this.cam, to); this.request(); return; }
      this.flyTo(to, opts.ms, opts.cb);
    }

    setFocus(ids) { this.focus = ids && ids.length ? new Set(ids) : null; this.request(); }
    setSelection(ids) { this.sel = new Set(ids || []); this.request(); }
  }

  window.ZScene = ZScene;
  window.ZScene.rgb = rgb;
})();
