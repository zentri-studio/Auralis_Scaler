/* Zentri Bolo · voice-first layer for Concept C (Command Space).
   Mic → /api/stt (Sarvam Saaras) → /api/agent (Gemini or Claude tool calling) → tools run on the 3D model → /api/tts (Sarvam Bulbul).
   Without a Sarvam key (or with ?speech=browser) it listens and talks with the browser's own speech (Google Chrome).
   Loaded after workspace.js and drawers.js; uses the functions workspace.js exposes on window.WS. */
(function () {
  const W = window.WS;
  if (!W || W.concept !== 'c') return;
  const { $, esc } = U;
  const I = U.icon;
  const byId = (id) => Z.byId[id];
  const ZV = (window.ZV = {});

  const LANG = { 'hi-IN': 'हिंदी', 'kn-IN': 'ಕನ್ನಡ', 'en-IN': 'English', 'ta-IN': 'தமிழ்', 'te-IN': 'తెలుగు', 'bn-IN': 'বাংলা', 'mr-IN': 'मराठी' };
  const st = {
    phase: 'idle', // idle | listening | transcribing | thinking | speaking
    conv: [], deferred: null, pending: null, log: [], lastLang: 'hi-IN', audio: null, rec: null, ctxEl: null,
    recLang: localStorage.getItem('zentri.voiceLang') || 'hi-IN', // browser speech cannot auto-detect, so the user picks
  };

  /* ------------------------------------------------------------ Speech mode: Sarvam or the browser's own */
  const cfg = { speech: 'sarvam', llm: '', model: '', agent: true, agentKey: '' };
  const keyNotSet = () => {
    const msg = `Key not set · ${cfg.agentKey || 'GOOGLE_API_KEY or ANTHROPIC_API_KEY'}`;
    said(esc(msg));
    U.toast(esc(msg), { icon: 'triangle-alert', ms: 5000 });
  };
  const forced = new URLSearchParams(location.search).get('speech');
  const ready = fetch('/api/config').then((r) => r.json()).then((j) => Object.assign(cfg, j)).catch(() => {}).then(() => {
    if (forced === 'browser' || forced === 'sarvam') cfg.speech = forced;
    if (st.phase === 'idle') setPhase('idle');
  });
  const browserSpeech = () => cfg.speech === 'browser';
  // Models sometimes answer "hi" instead of "hi-IN".
  const normLang = (l) => { l = String(l || '').replace('_', '-'); return { hi: 'hi-IN', kn: 'kn-IN', en: 'en-IN' }[l.toLowerCase()] || l || st.lastLang; };

  /* ------------------------------------------------------------ Element naming */
  const short = (e) => e.name.split(' ').pop(); // "Column C-14" → "C-14"
  const key = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/([A-Z])0+(\d)/g, '$1$2');
  const INDEX = (() => {
    const l0 = Z.elements.filter((e) => e.level === 0);
    const names = (type, zone) => l0.filter((e) => e.type === type && e.zone === zone).map((e) => short(e) + (e.grid ? `(${e.grid})` : '')).join(', ');
    return [
      `Levels: ${Z.LEVELS.map((n, i) => `${i} = ${n}`).join(', ')}. Every level has the same 35 elements.`,
      `Columns (15 per level) · East: ${names('column', 'East')} · West: ${names('column', 'West')}. Grid letters A–E run west→east, rows 1–3.`,
      `Slab panels (8 per level) · East: ${names('slab', 'East')} · West: ${names('slab', 'West')}.`,
      `Walls (12 per level, AAC blockwork) · East: ${names('wall', 'East')} · West: ${names('wall', 'West')}.`,
      'Short names are unique within a level; always give levels in a selector.',
    ].join('\n');
  })();

  function resolve(s) {
    s = s || {};
    let els = Z.elements;
    let levels = (s.levels || []).filter((l) => l >= 0 && l <= 6);
    if (!levels.length && (s.include || []).length) levels = [W.S.ctxLevel != null ? W.S.ctxLevel : 4];
    if (levels.length) els = els.filter((e) => levels.includes(e.level));
    if ((s.types || []).length) els = els.filter((e) => s.types.includes(e.type));
    if (s.zone && s.zone !== 'Any') els = els.filter((e) => e.zone === s.zone);
    if ((s.include || []).length) { const k = new Set(s.include.map(key)); els = els.filter((e) => k.has(key(short(e)))); }
    if ((s.exclude || []).length) { const k = new Set(s.exclude.map(key)); els = els.filter((e) => !k.has(key(short(e)))); }
    return els.map((e) => e.id);
  }

  /* ------------------------------------------------------------ Live context for Claude */
  const now = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  function snapshot() {
    const L = ['STATUS (live; short names grouped by status and %):'];
    for (let l = 0; l < Z.LEVELS.length; l++) {
      const els = Z.elements.filter((e) => e.level === l);
      const u = new Set(els.map((e) => e.status + ' ' + e.pct));
      if (u.size === 1) { L.push(`${Z.LEVELS[l]}: all ${els.length} elements ${[...u][0]}%`); continue; }
      ['column', 'slab', 'wall'].forEach((t) => {
        const g = new Map();
        els.filter((e) => e.type === t).forEach((e) => { const k = `${e.status} ${e.pct}%`; if (!g.has(k)) g.set(k, []); g.get(k).push(short(e)); });
        L.push(`${Z.LEVELS[l]} ${t}s: ` + [...g].map(([k, n]) => `${k} [${n.join(' ')}]`).join(' · '));
      });
    }
    L.push('', 'ISSUES:');
    Z.insights.filter((x) => !W.S.dismissed.has(x.id)).forEach((x) => L.push(`- ${x.title}: ${x.body}`));
    Z.rfis.filter((r) => r.status === 'Open').forEach((r) => L.push(`- ${r.id} open: ${r.subject} · ball with ${r.court} · due ${r.due} · ${r.impact}`));
    L.push('', "TODAY'S WORK FRONTS:");
    Z.tasks.filter((t) => !t.milestone && ['in-progress', 'delayed', 'blocked'].includes(Z.taskStatus(t))).forEach((t) => {
      const d = Z.taskDelayDays(t);
      L.push(`- ${t.name}: ${Z.taskPct(t)}% · ${Z.taskStatus(t)}${d > 0 ? ` · ${d} days late` : ''}${t.cause ? ' · ' + t.cause : t.risk ? ' · ' + t.risk : ''}`);
    });
    L.push('', 'LABOUR (present/planned today):');
    Z.labour.forEach((x) => L.push(`- ${x.trade}: ${x.present}/${x.planned}, idle ${x.idle} · ${x.on}`));
    L.push('', 'MATERIALS:');
    Z.boq.forEach((b) => L.push(`- ${b.item}: stock ${b.stock} ${b.unit}, on order ${b.order}${b.short ? ' · ' + b.short : ''}`));
    L.push('', `PENDING PROPOSAL: ${st.pending ? st.pending.summary : 'none'}`);
    if (st.ctxEl) L.push(`SELECTED ELEMENT: ${Z.LEVELS[st.ctxEl.level]} · ${st.ctxEl.name} (${Z.STATUS[st.ctxEl.status]} ${st.ctxEl.pct}%)`);
    else if (W.S.ctxLevel != null) L.push(`CURRENT LEVEL IN VIEW: ${Z.LEVELS[W.S.ctxLevel]}`);
    L.push('', "TODAY'S VOICE LOG:", ...(st.log.length ? st.log.slice(-16).map((x) => `- ${x}`) : ['- (nothing yet)']));
    return L.join('\n');
  }

  /* ------------------------------------------------------------ UI: the "said" line and orb */
  const said = (html) => { const s = $('#said'); if (s) s.innerHTML = html; };
  const orb = () => $('#orb');
  const langChip = (l) => (l ? `<span class="vb-lang">${esc(LANG[l] || l)}</span>` : '');
  function setPhase(p, extra) {
    st.phase = p;
    const o = orb();
    if (o) {
      o.classList.toggle('listening', p === 'listening');
      o.classList.toggle('vb-busy', p === 'transcribing' || p === 'thinking');
      o.classList.toggle('vb-speaking', p === 'speaking');
      o.title = p === 'listening' ? 'Tap to stop' : p === 'speaking' ? 'Tap to interrupt and speak' : 'Tap to speak';
    }
    langBar();
    if (p === 'idle' && !extra) said(!cfg.agent ? esc(`Key not set · ${cfg.agentKey}`) : browserSpeech() ? `Tap to speak · ${LANG[st.recLang]}` : 'Tap to speak · हिंदी · ಕನ್ನಡ · English');
    if (p === 'listening') said(`<span class="wave vb-wave${browserSpeech() ? ' vb-auto' : ''}"><i></i><i></i><i></i><i></i><i></i></span> <span class="vb-interim">सुन रहा हूँ…</span> <span class="faint">tap to stop</span>`);
    if (p === 'transcribing') said(`<span class="vb-dots"><i></i><i></i><i></i></span> समझ रहा हूँ…`);
  }
  // Language picker, shown only for browser speech (Sarvam detects the language itself).
  const REC_LANGS = ['hi-IN', 'kn-IN', 'en-IN'];
  function langBar() {
    const s = $('#said');
    if (!s) return;
    let bar = $('#vbLangs');
    if (!browserSpeech()) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'vbLangs';
      bar.className = 'row vb-langs';
      bar.onclick = (ev) => {
        const b = ev.target.closest('[data-vlang]');
        if (!b || st.phase === 'listening') return;
        st.recLang = b.dataset.vlang;
        localStorage.setItem('zentri.voiceLang', st.recLang);
        langBar();
        if (st.phase === 'idle') said(`Tap to speak · ${LANG[st.recLang]}`);
      };
      s.after(bar);
    }
    bar.innerHTML = REC_LANGS.map((l) => `<button class="chip sm${l === st.recLang ? ' on' : ''}" data-vlang="${l}" title="Speech recognition language">${esc(LANG[l])}</button>`).join('');
  }
  function showUtterance(text, lang, thinking) {
    said(`<b>“${esc(text)}”</b> ${langChip(lang)}${thinking ? ' <span class="faint vb-think"><span class="vb-dots"><i></i><i></i><i></i></span></span>' : ''}`);
  }

  /* ------------------------------------------------------------ Recording with silence detection */
  async function startListening(opts) {
    opts = opts || {};
    stopSpeaking();
    st.ctxEl = opts.el || (W.S.sel.length === 1 ? byId(W.S.sel[0]) : null);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    } catch (e) {
      U.toast('Microphone blocked. Allow the mic for this page, or use “Type instead”.', { icon: 'triangle-alert', ms: 5000 });
      return;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    ac.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    const t0 = performance.now();
    let floor = 0.008, spoke = false, manual = false, lastVoice = t0, raf = 0, done = false;
    const finished = new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' })); });
    const stop = (byUser) => {
      if (done) return; done = true;
      manual = !!byUser;
      cancelAnimationFrame(raf);
      try { rec.state !== 'inactive' && rec.stop(); } catch (e) { /* already stopped */ }
      stream.getTracks().forEach((t) => t.stop());
      ac.close();
    };
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      const rms = Math.sqrt(s / buf.length), t = performance.now();
      if (t - t0 < 350) floor = Math.min(0.03, Math.max(floor, rms * 1.2));
      const thr = Math.max(0.018, floor * 2.2);
      if (rms > thr) { spoke = true; lastVoice = t; }
      const bars = document.querySelectorAll('.vb-wave i');
      bars.forEach((b, i) => (b.style.height = Math.min(16, 3 + rms * (220 + i * 40)) + 'px'));
      if ((spoke && t - lastVoice > 1700) || t - t0 > 28000 || (!spoke && t - t0 > 7000)) { stop(); return; }
      raf = requestAnimationFrame(tick);
    };
    st.rec = { stop };
    rec.start(250);
    setPhase('listening');
    raf = requestAnimationFrame(tick);
    const blob = await finished;
    const heard = spoke || manual;
    st.rec = null;
    if (!heard || blob.size < 1500) { setPhase('idle', true); said('कुछ सुनाई नहीं दिया · tap and speak again'); return; }
    await handleAudio(blob);
  }

  /* ------------------------------------------------------------ Browser speech recognition (Chrome) */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  async function listenBrowser(opts) {
    opts = opts || {};
    if (!SR) { U.toast('This browser has no speech recognition. Open the page in Google Chrome, or use “Type instead”.', { icon: 'triangle-alert', ms: 6000 }); return; }
    stopSpeaking();
    st.ctxEl = opts.el || (W.S.sel.length === 1 ? byId(W.S.sel[0]) : null);
    const lang = st.recLang;
    const r = new SR();
    r.lang = lang;
    r.continuous = true; // keep listening through short pauses; we stop on our own silence timer
    r.interimResults = true;
    r.maxAlternatives = 1;
    let finalText = '', interim = '', err = '', timer = 0;
    const t0 = performance.now();
    const stop = () => { clearTimeout(timer); try { r.stop(); } catch (e) { /* already stopped */ } };
    const arm = (ms) => { clearTimeout(timer); timer = setTimeout(stop, ms); };
    r.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += (finalText ? ' ' : '') + t.trim(); else interim += t;
      }
      const live = document.querySelector('.vb-interim');
      if (live) live.innerHTML = `<b>“${esc((finalText + ' ' + interim).trim())}”</b>`;
      arm(1800);
      if (performance.now() - t0 > 28000) stop();
    };
    r.onerror = (e) => { err = e.error; };
    const ended = new Promise((res) => { r.onend = res; });
    st.rec = { stop };
    try { r.start(); } catch (e) { U.toast('Could not start listening. Try again.', { icon: 'triangle-alert' }); return; }
    setPhase('listening');
    arm(7000); // nothing heard → give up after 7 s
    await ended;
    clearTimeout(timer);
    st.rec = null;
    const text = (finalText + ' ' + interim).trim();
    if (!text) {
      setPhase('idle', true);
      if (err === 'not-allowed' || err === 'service-not-allowed') U.toast('Microphone blocked. Allow the mic for this page, or use “Type instead”.', { icon: 'triangle-alert', ms: 5000 });
      else if (err === 'network') U.toast('Chrome’s speech service is unreachable. Check the internet, or use “Type instead”.', { icon: 'triangle-alert', ms: 5000 });
      else if (err === 'language-not-supported') U.toast(`${esc(LANG[lang] || lang)} speech is not supported in this browser.`, { icon: 'triangle-alert', ms: 5000 });
      said('कुछ सुनाई नहीं दिया · tap and speak again');
      return;
    }
    await handleText(text, lang);
  }

  async function handleAudio(blob) {
    setPhase('transcribing');
    let r;
    try {
      r = await postJSON('/api/stt', blob, blob.type);
    } catch (e) {
      if (e.offline) return offline(e);
      setPhase('idle', true);
      said(esc(e.message));
      U.toast(esc(e.message), { icon: 'triangle-alert', ms: 5000 });
      return;
    }
    const text = (r.transcript || '').trim();
    if (!text) { setPhase('idle', true); said('कुछ सुनाई नहीं दिया · tap and speak again'); return; }
    await handleText(text, r.language_code);
  }

  /* ------------------------------------------------------------ Fast yes/no for a pending proposal */
  // `\b` does not work next to Devanagari/Kannada letters, so match up to a space or the end instead.
  const YES = /^(ha+n?|ji|theek|thik|ok|okay|yes|yeah|save|confirm|kar|karo|done|हाँ|हां|हा|जी|ठीक|सेव|ओके|ಹೌದು|ಸರಿ|ಆಗಲಿ|ಓಕೆ|houdu|sari|aagli)(?=\s|$)/i;
  const NO = /^(nahi|nahin|na|no|cancel|mat|rehne|नहीं|नही|ना|मत|रहने|ಬೇಡ|ಇಲ್ಲ|beda|illa)(?=\s|$)/i;
  function quickDecision(text) {
    if (!st.pending) return null;
    const t = text.trim().toLowerCase().replace(/[.,!?।]+/g, ' ').trim();
    if (t.split(/\s+/).length > 5) return null;
    if (NO.test(t)) return 'cancel';
    if (YES.test(t)) return 'confirm';
    return null;
  }

  /* ------------------------------------------------------------ Main turn */
  async function handleText(text, lang) {
    if (lang) st.lastLang = lang;
    st.log.push(`${now()} [${lang || 'typed'}] “${text}”`);
    showUtterance(text, lang, true);
    setPhase('thinking');

    const quick = quickDecision(text);
    if (quick) {
      const p = st.pending;
      commitPending(quick === 'confirm');
      showUtterance(text, lang, false);
      if (quick === 'confirm') { renderReply({ spoken: p.confirm_spoken, lang: p.confirm_lang, display_en: `Saved · ${p.summary}` }, { anchor: p.ids }); await speak(p.confirm_spoken, p.confirm_lang); }
      else { renderReply({ spoken: lang === 'kn-IN' ? 'ಸರಿ, ಉಳಿಸಲಿಲ್ಲ.' : 'ठीक है, save नहीं किया।', lang: lang === 'kn-IN' ? 'kn-IN' : 'hi-IN', display_en: 'Cancelled · nothing was saved.' }, {}); }
      setPhase('idle', true);
      return;
    }

    if (st.conv.length > 18) { st.conv = []; st.deferred = null; } // start a fresh thread rather than editing history
    const content = [];
    if (st.deferred) { content.push(...st.deferred); st.deferred = null; }
    content.push({ type: 'text', text: `${snapshot()}\n\nUSER SAID (${lang || 'typed, language unknown'}): ${text}` });
    st.conv.push({ role: 'user', content });

    const turn = { anchor: [], updateHtml: '', chips: [], reply: null, utterance: text };
    try {
      for (let round = 0; round < 3; round++) {
        const r = await postJSON('/api/agent', JSON.stringify({ index: INDEX, messages: st.conv }), 'application/json');
        st.conv.push({ role: 'assistant', content: r.content });
        if (r.stop_reason === 'refusal') { st.conv = []; st.deferred = null; turn.reply = { spoken: 'Sorry, I can’t help with that one.', lang: 'en-IN', display_en: 'Sorry, I can’t help with that one.' }; break; }
        const uses = r.content.filter((b) => b.type === 'tool_use');
        if (!uses.length) {
          const t = r.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
          if (t) turn.reply = { spoken: t, lang: st.lastLang, display_en: t };
          break;
        }
        if (r.stop_reason === 'max_tokens') throw new Error('The answer was cut off. Please try again.');
        const results = [];
        for (const u of uses) {
          try { results.push({ type: 'tool_result', tool_use_id: u.id, content: String(await runTool(u.name, u.input || {}, turn)) }); }
          catch (e) { console.error(u.name, e); results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Error: ' + e.message, is_error: true }); }
        }
        if (turn.reply) { st.deferred = results; break; } // reply is the last tool: answer now, send results with the next turn
        st.conv.push({ role: 'user', content: results });
      }
    } catch (e) {
      console.error(e);
      if (e.offline) return offline(e);
      st.conv = []; st.deferred = null;
      setPhase('idle', true);
      said(`<b>“${esc(text)}”</b> ${langChip(lang)}`);
      U.toast(esc(e.message || 'Something went wrong'), { icon: 'triangle-alert', ms: 5000 });
      return;
    }
    showUtterance(text, lang, false);
    if (turn.reply) {
      renderReply(turn.reply, turn);
      await speak(turn.reply.spoken, turn.reply.lang);
    }
    setPhase('idle', true);
  }

  function renderReply(rp, turn) {
    const native = rp.lang && rp.lang !== 'en-IN' && rp.spoken && rp.spoken !== rp.display_en;
    const html = (native ? `<div class="vb-native">${esc(rp.spoken)}</div><div class="faint small" style="margin-top:4px">${esc(rp.display_en || '')}</div>` : `<div>${esc(rp.display_en || rp.spoken || '')}</div>`)
      + (turn.updateHtml || '');
    W.answer({ anchor: turn.anchor || [], html, chips: turn.chips || [] });
  }

  /* ------------------------------------------------------------ Tools (run on the model) */
  const TONE = { delayed: 'delayed', blocked: 'blocked', 'in-progress': 'in-progress', completed: 'completed' };
  async function runTool(name, x, turn) {
    switch (name) {
      case 'show_on_model': {
        const all = [], tags = [];
        (x.groups || []).forEach((g) => {
          const ids = resolve(g.selector);
          if (!ids.length) return;
          all.push(...ids);
          tags.push({ ids, html: TONE[g.tone] ? U.status(TONE[g.tone], g.label) : `${I('sparkles', 'sm')}${esc(g.label)}` });
        });
        if (!all.length) return 'No elements matched. Check levels and names against STATUS.';
        const ids = [...new Set(all)];
        W.highlight(ids, { tags });
        turn.anchor = ids;
        return `Showing ${ids.length} elements in ${tags.length} group(s).`;
      }
      case 'isolate_level': {
        if (!(x.level >= 0 && x.level <= 6)) return 'Level must be 0–6.';
        W.isolateLevel(x.level);
        turn.anchor = Z.elements.filter((e) => e.level === x.level).map((e) => e.id);
        return `Focused on ${Z.LEVELS[x.level]}.`;
      }
      case 'set_colour_mode': {
        W.setLens(x.mode, x.mode === 'cost');
        return `Colour mode: ${x.mode}.`;
      }
      case 'propose_progress_update': {
        const to = x.to_status, pct = Math.max(0, Math.min(100, Math.round(x.pct)));
        const ids = resolve(x.selector).filter((id) => { const e = byId(id); return e.status !== to || e.pct !== pct; });
        if (!ids.length) return 'Every matching element is already at that status. Nothing to propose.';
        const from = byId(ids[0]);
        st.pending = { ids, to, pct, summary: x.summary_en, confirm_spoken: x.confirm_spoken, confirm_lang: normLang(x.confirm_lang) };
        W.highlight(ids, { tags: [{ ids, html: `${I('zap', 'sm')}${esc(Z.STATUS[from.status])} ${from.pct}% → ${esc(Z.STATUS[to])}${to === 'in-progress' ? ' ' + pct + '%' : ''}` }] });
        turn.anchor = ids;
        turn.updateHtml = `<div class="update-card" style="margin-top:8px"><div class="row" style="gap:6px;font-weight:600">${I('zap', 'sm')} Progress update heard</div>
          <div class="small" style="margin-top:4px">${esc(x.summary_en)}</div><div class="faint tiny">${ids.length} elements · nothing is saved until you confirm · say “हाँ” / “ಹೌದು” or tap</div></div>`;
        turn.chips = [[normLang(x.confirm_lang) === 'kn-IN' ? 'ಹೌದು, ಉಳಿಸಿ' : 'हाँ, save करो', 'check', () => confirmByTap(true)], ['Cancel', 'x', () => confirmByTap(false)], ['Open Change Review', 'list-checks', () => (location.href = `review.html?src=prompt&to=${to}&pct=${pct}&ids=${ids.join(',')}&text=${encodeURIComponent(turn.utterance)}`)]];
        st.log.push(`${now()} proposed: ${x.summary_en}`);
        return `Proposal shown for ${ids.length} elements (${ids.map((id) => short(byId(id))).join(', ')}). Waiting for the user to confirm.`;
      }
      case 'confirm_pending_update': {
        if (!st.pending) return 'Nothing is pending.';
        const p = st.pending;
        commitPending(x.decision === 'confirm');
        turn.anchor = p.ids;
        return x.decision === 'confirm' ? `Saved ${p.ids.length} elements.` : 'Discarded.';
      }
      case 'log_labour': {
        const done = [];
        (x.entries || []).forEach((en) => {
          let row = findByName(Z.labour, 'trade', en.trade);
          if (!row) { row = { trade: en.trade, crew: 'Added by voice', present: 0, planned: en.present, idle: 0, on: '—' }; Z.labour.push(row); }
          row.present = Math.max(0, Math.round(en.present));
          row.voice = { when: now(), note: en.shortfall_note || '' };
          done.push(`${row.trade} ${row.present}/${row.planned}`);
          st.log.push(`${now()} labour: ${row.trade} ${row.present} present${en.shortfall_note ? ' · ' + en.shortfall_note : ''}`);
        });
        W.openSide('resources', { tab: 'labour' });
        U.toast(`Attendance updated by voice · ${esc(done.join(' · '))}`, { icon: 'audio-lines' });
        return `Updated: ${done.join('; ')}.`;
      }
      case 'log_material': {
        const done = [];
        (x.entries || []).forEach((en) => {
          const b = findByName(Z.boq, 'item', en.item);
          if (!b) { done.push(`${en.item}: not in BOQ`); return; }
          const q = Number(en.qty) || 0;
          if (en.kind === 'received') { b.stock += q; addReceipt(b, `${U.fmt(q)} ${b.unit}`); }
          else if (en.kind === 'consumed') { b.consumed += q; b.stock = Math.max(0, b.stock - q); }
          else if (en.kind === 'stock_left') b.stock = q;
          else if (en.kind === 'shortage') { b.short = en.note_en || `Short by ${q} ${b.unit}`; addShortageInsight(b, turn.utterance); }
          b.voice = { when: now(), note: en.note_en || en.kind };
          done.push(`${b.item} ${en.kind} ${q} ${b.unit}`);
          st.log.push(`${now()} material: ${b.item} · ${en.kind} ${q} ${b.unit}${en.note_en ? ' · ' + en.note_en : ''}`);
        });
        W.openSide('resources', { tab: 'inventory' });
        return `Updated: ${done.join('; ')}.`;
      }
      case 'draft_dpr': {
        W.S.dpr = Object.assign({}, x, { when: now(), lang: st.lastLang, transcript: turn.utterance });
        st.log.push(`${now()} DPR drafted`);
        W.openBottom('reports', { tab: 'dpr' });
        return 'DPR draft is on screen for review.';
      }
      case 'open_panel': {
        const p = x.panel;
        if (p === 'schedule' || p === 'reports') W.openBottom(p);
        else if (p === 'rfis' || p === 'insights') W.toggleOverlay(p, true);
        else if (p === 'labour') W.openSide('resources', { tab: 'labour' });
        else if (p === 'materials') W.openSide('resources', { tab: 'inventory' });
        else W.openSide(p);
        return `Opened ${p}.`;
      }
      case 'reply': {
        turn.reply = { spoken: String(x.spoken || ''), lang: normLang(x.lang), display_en: String(x.display_en || '') };
        return 'Spoken to the user.';
      }
      default:
        return `Unknown tool ${name}.`;
    }
  }

  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');
  function findByName(list, field, name) {
    const n = norm(name);
    if (!n) return null;
    return list.find((r) => norm(r[field]) === n) || list.find((r) => norm(r[field]).includes(n) || n.includes(norm(r[field]))) || list.find((r) => norm(r[field].split(' ')[0]) === norm(String(name).split(' ')[0]));
  }
  function addReceipt(b, qty) {
    Z.receipts = Z.receipts || [];
    Z.receipts.unshift([`Today ${now()}`, b.item, qty, `Voice entry · ${LANG[st.lastLang] || st.lastLang}`]);
  }
  let vIns = 0;
  function addShortageInsight(b, utterance) {
    const els = b.els || (b.task && Z.taskById[b.task] ? Z.taskById[b.task].els : null) || Z.elements.filter((e) => e.level === 4 && e.type === 'slab').map((e) => e.id);
    Z.insights.unshift({
      id: 'V' + ++vIns, type: 'Material shortage', sev: 'High', title: `${b.item}: ${b.short}`,
      body: `Reported on site by voice at ${now()}. Stock ${b.stock} ${b.unit}, on order ${b.order}.`, line: `${b.item} running short.`,
      anchor: els[0], els, evidence: [{ src: 'Voice', text: `“${utterance}”` }, { src: 'BOQ', text: `Stock ${b.stock} ${b.unit} · on order ${b.order}` }],
      fix: `Raise a purchase request for ${b.item} today.`, recovers: 'Avoids a stoppage',
    });
    if (W.syncRail) W.syncRail();
    U.toast(`AI insight added · ${esc(b.item)} short`, { icon: 'sparkles' });
  }

  function commitPending(yes) {
    const p = st.pending;
    if (!p) return;
    st.pending = null;
    if (!yes) { W.clearHighlight(); st.log.push(`${now()} cancelled: ${p.summary}`); return; }
    p.ids.forEach((id) => { const e = byId(id); e.status = p.to; e.pct = p.pct; e.updated = { how: 'Voice', when: 'just now' }; delete e.items; delete e.ticks; });
    Z.saveChanges([{ ids: p.ids, to: p.to, pct: p.pct, src: 'Voice', when: now() }]);
    W.scene.request();
    if (W.renderCtx) W.renderCtx();
    W.highlight(p.ids, { fly: false, tags: [{ ids: p.ids, cls: 'upd', html: `${I('circle-check', 'sm')}Saved by voice · ${p.ids.length} elements` }] });
    st.log.push(`${now()} SAVED: ${p.summary}`);
    U.toast(`${p.ids.length} elements updated · ${esc(p.summary)}`, { icon: 'circle-check', action: { label: 'DPR', fn: () => W.openBottom('reports') } });
  }
  async function confirmByTap(yes) {
    const p = st.pending;
    if (!p) return;
    commitPending(yes);
    if (yes) { renderReply({ spoken: p.confirm_spoken, lang: p.confirm_lang, display_en: `Saved · ${p.summary}` }, { anchor: p.ids }); await speak(p.confirm_spoken, p.confirm_lang); setPhase('idle', true); }
    else W.answer({ html: 'Cancelled · nothing was saved.' });
  }

  /* ------------------------------------------------------------ Speech out */
  async function speak(text, lang) {
    if (!text) return;
    lang = normLang(lang);
    if (browserSpeech()) return speakBrowser(text, lang);
    let failed = false;
    try {
      const r = await postJSON('/api/tts', JSON.stringify({ text, lang }), 'application/json');
      if (!r.audio) return;
      stopSpeaking();
      const a = new Audio(`data:audio/mpeg;base64,${r.audio}`);
      st.audio = a;
      setPhase('speaking');
      await new Promise((res) => { a.onended = res; a.onerror = res; a.onpause = res; a.play().catch(res); });
    } catch (e) {
      console.warn('Sarvam TTS failed, using the browser voice', e);
      failed = true;
    } finally {
      if (st.phase === 'speaking') setPhase('idle', true);
    }
    if (failed) await speakBrowser(text, lang);
  }

  // Browser voices load asynchronously; prefer Google's voices in Chrome, then any voice for the language.
  const TTS = window.speechSynthesis;
  let voices = [];
  const loadVoices = () => { voices = TTS ? TTS.getVoices() : []; };
  if (TTS) { loadVoices(); TTS.addEventListener('voiceschanged', loadVoices); }
  const noVoiceWarned = new Set();
  function pickVoice(lang) {
    const base = lang.split('-')[0].toLowerCase();
    const m = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().split('-')[0] === base);
    const exact = m.filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
    return exact.find((v) => /google/i.test(v.name)) || m.find((v) => /google/i.test(v.name)) || exact[0] || m[0] || null;
  }
  async function speakBrowser(text, lang) {
    if (!TTS) return;
    if (!voices.length) loadVoices();
    const v = pickVoice(lang);
    if (!v) {
      if (!noVoiceWarned.has(lang)) { noVoiceWarned.add(lang); U.toast(`No ${esc(LANG[lang] || lang)} voice in this browser · the reply is on screen`, { icon: 'triangle-alert', ms: 4000 }); }
      return;
    }
    stopSpeaking();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    st.utter = u; // keep a reference: Chrome can drop the end event of collected utterances
    setPhase('speaking');
    try {
      await new Promise((res) => {
        const guard = setTimeout(res, 4000 + text.length * 150);
        u.onend = u.onerror = () => { clearTimeout(guard); res(); };
        TTS.speak(u);
      });
    } finally {
      st.utter = null;
      if (st.phase === 'speaking') setPhase('idle', true);
    }
  }
  function stopSpeaking() {
    if (st.audio) { st.audio.pause(); st.audio = null; }
    if (TTS && (TTS.speaking || TTS.pending)) TTS.cancel();
  }

  /* ------------------------------------------------------------ Network + offline fallback */
  async function postJSON(url, body, type) {
    let r;
    try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body }); }
    catch (e) { throw Object.assign(new Error('Server not reachable'), { offline: true }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || `Request failed (${r.status})`), { status: r.status });
    return j;
  }
  function offline(e) {
    console.warn('Voice backend unavailable, using scripted demo:', e);
    setPhase('idle', true);
    U.toast('Voice service unreachable · running the scripted demo', { icon: 'wifi-off', ms: 4000 });
    W.listenScripted();
  }

  /* ------------------------------------------------------------ Public API */
  ZV.toggle = (opts) => {
    if (st.phase === 'listening' && st.rec) { st.rec.stop(true); return; }
    if (st.phase === 'transcribing' || st.phase === 'thinking') return;
    ready.then(() => (!cfg.agent ? keyNotSet() : browserSpeech() ? listenBrowser(opts) : startListening(opts)));
  };
  ZV.handleText = (text, lang) => {
    if (st.phase === 'transcribing' || st.phase === 'thinking') return Promise.resolve();
    stopSpeaking();
    return ready.then(() => (cfg.agent ? handleText(text, lang || null) : keyNotSet()));
  };
  ZV.state = st;
  ZV.snapshot = snapshot;
  ZV.index = INDEX;
  setPhase('idle');
})();
