/* Zentri mockups · theme tokens (S29 Theme & Branding).
   Loaded in <head> on every page. Reads the saved theme from localStorage and
   writes CSS variables, so a change on the Theme screen restyles every page. */
(function () {
  const KEY = 'zentri.theme';
  const USER_MODE = 'zentri.userMode';

  const FONTS = {
    system: { label: 'System UI', css: 'system-ui, -apple-system, "Segoe UI", "Noto Sans", Roboto, sans-serif' },
    inter: { label: 'Inter', css: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif' },
    noto: { label: 'Noto Sans', css: '"Noto Sans", system-ui, sans-serif' },
    humanist: { label: 'Humanist (Segoe / Helvetica)', css: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif' },
    serif: { label: 'Serif (Georgia)', css: 'Georgia, "Times New Roman", serif' },
    mono: { label: 'Mono', css: 'ui-monospace, "SF Mono", "Cascadia Mono", "Noto Sans Mono", monospace' },
  };

  const STATUS = {
    'status-not-started': '#A3ACB9', 'status-in-progress': '#F59E0B', 'status-completed': '#10B981',
    'status-delayed': '#F43F5E', 'status-blocked': '#8B5CF6', 'status-qa': '#06B6D4', 'status-reopened': '#F59E0B',
  };
  const SHARED = {
    'radius-panel': 14, 'radius-chip': 999, 'font-family': 'system', 'font-size-base': 14,
    'font-weight-heading': 600, 'font-weight-body': 400, 'font-weight-label': 500, 'space-unit': 4,
    'glass-blur': 24, 'glass-grain': 0.025,
  };
  const DEFAULTS = {
    light: Object.assign({
      'color-primary': '#1E2530', 'color-secondary': '#64748B', 'accent-cyan': '#0E7490',
      'glass-tint': '#ECEEF1', 'bg-scene-top': '#EEF0F2', 'bg-scene-bottom': '#D6DAE0',
      'glass-opacity': 0.55, 'glass-border-alpha': 0.45,
    }, SHARED, STATUS),
    dark: Object.assign({
      'color-primary': '#E7EAEE', 'color-secondary': '#64748B', 'accent-cyan': '#22D3EE',
      'glass-tint': '#1E2229', 'bg-scene-top': '#1C2128', 'bg-scene-bottom': '#0D1014',
      'glass-opacity': 0.58, 'glass-border-alpha': 0.16,
    }, SHARED, STATUS),
  };
  const PX = ['radius-panel', 'radius-chip', 'font-size-base', 'glass-blur', 'space-unit'];

  function hexToRgb(hex) {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    if (Number.isNaN(n) || h.length !== 6) return [128, 128, 128];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function luminance(hex) {
    const c = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function grainImage(g) {
    const a = Math.max(0, Math.min(0.6, g * 5)).toFixed(3);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${a} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
    return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\s+/g, ' ')}")`;
  }

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function userMode() {
    try { return localStorage.getItem(USER_MODE); } catch (e) { return null; }
  }
  function modeOf(theme) { return userMode() || theme.mode || 'light'; }
  function tokensFor(theme, mode) { return Object.assign({}, DEFAULTS[mode], (theme && theme[mode]) || {}); }

  /* Write tokens as CSS variables on an element (the page root, or a preview scope). */
  function applyTokens(el, tokens, mode) {
    el.setAttribute('data-mode', mode);
    const st = el.style;
    Object.keys(tokens).forEach((k) => {
      let v = tokens[k];
      if (k === 'glass-tint') v = hexToRgb(v).join(' ');
      else if (k === 'font-family') v = (FONTS[v] || FONTS.system).css;
      else if (PX.indexOf(k) >= 0) v = v + 'px';
      st.setProperty('--' + k, String(v));
    });
    st.setProperty('--on-primary', luminance(tokens['color-primary']) > 0.45 ? '#0E1116' : '#FFFFFF');
    st.setProperty('--grain-img', grainImage(Number(tokens['glass-grain'])));
  }

  function apply() {
    const theme = load();
    const mode = modeOf(theme);
    applyTokens(document.documentElement, tokensFor(theme, mode), mode);
    window.dispatchEvent(new Event('ztheme'));
  }

  window.ZTheme = {
    KEY, FONTS, DEFAULTS, load, tokensFor, applyTokens, apply, contrast, luminance, hexToRgb,
    mode: () => modeOf(load()),
    save(theme) { localStorage.setItem(KEY, JSON.stringify(theme)); apply(); },
    reset() { localStorage.removeItem(KEY); apply(); },
    setUserMode(m) { if (m) localStorage.setItem(USER_MODE, m); else localStorage.removeItem(USER_MODE); apply(); },
    brand() { const t = load(); return Object.assign({ name: 'ZENTRI', logo: null }, t.brand || {}); },
  };

  apply();
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === USER_MODE) apply(); });
})();
