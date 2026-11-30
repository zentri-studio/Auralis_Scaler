// Zentri Bolo · local proxy for the voice-first prototype.
// Serves ./public on localhost (the mic needs a secure context) and keeps the API keys server-side.
//   POST /api/stt     raw audio body          → Sarvam Saaras v4 → { transcript, language_code }
//   POST /api/tts     { text, lang }          → Sarvam Bulbul v3 → { audio (base64 mp3) }
//   POST /api/agent   { index, messages }     → Gemini or Claude tool calling → { content, stop_reason }
//   GET  /api/config                          → { speech: 'sarvam' | 'browser', llm, model, agent, agentKey }
// Starts without any keys: each feature that needs one answers "Key not set: <NAME>".
// Without SARVAM_API_KEY the page uses the browser's own speech (Chrome) for listening and talking.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const here = path.dirname(fileURLToPath(import.meta.url));
try { process.loadEnvFile(path.join(here, '.env')); } catch { /* keys may come from the shell */ }

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1'; // 0.0.0.0 inside Docker
const PUBLIC = path.join(here, 'public');
const SARVAM = 'https://api.sarvam.ai';
const SARVAM_KEY = process.env.SARVAM_API_KEY || '';
const GOOGLE_KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || '';
const LLM = (process.env.LLM || (GOOGLE_KEY && !process.env.ANTHROPIC_API_KEY ? 'gemini' : 'claude')).toLowerCase();
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const GEMINI_THINKING = process.env.GEMINI_THINKING || 'minimal';
const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const AGENT_READY = LLM === 'gemini' ? !!GOOGLE_KEY : !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const AGENT_KEY = process.env.LLM ? (LLM === 'gemini' ? 'GOOGLE_API_KEY' : 'ANTHROPIC_API_KEY') : 'GOOGLE_API_KEY or ANTHROPIC_API_KEY';
const keyNotSet = (res, name) => send(res, 503, { error: `Key not set: ${name}`, keyNotSet: true });
const EFFORT = process.env.CLAUDE_EFFORT || 'low';
const TTS_SPEAKER = process.env.TTS_SPEAKER || 'priya';
const TTS_LANGS = new Set(['bn-IN', 'en-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN']);
// Site vocabulary that Saaras should keep in English / exact form.
const KEYTERMS = ['shuttering', 'slab', 'column', 'bar bender', 'rebar', 'cement', 'RMC', 'DPR', 'RFI', 'brickwork', 'AAC block', 'plaster', 'concrete', 'Level', 'east', 'west', 'C-14', 'C-15', 'carpenter', 'mason', 'helper'];

const anthropic = new Anthropic();
let useFallbacks = true;

/* ------------------------------------------------------------------ Claude */
const SYSTEM = `You are Zentri, the voice assistant inside a 3D construction progress model ("Zentri Bolo").
The person talking is usually a site supervisor or foreman on an Indian building site. They speak Hinglish (Hindi + English trade words), Kannada, or English, often mixed in one sentence. Transcripts come from speech recognition, so expect spelling noise ("colum", "shutring", "lewel"); map them to the closest real thing. Hindi or Kannada recognition may write English words and element names in Devanagari or Kannada script ("सी 14" = C-14, "लेवल 4" = Level 4, "स्लैब" = slab, "ಕಾಲಮ್" = column).

PROJECT: Riverside Residences · Tower A (G+6, RCC frame, AAC block walls). Today is Thu 19 Nov 2026.

HOW TO ACT
- Every turn: call the action tools needed, then ALWAYS call \`reply\` exactly once as the last tool. Put all calls in ONE response (parallel tool calls). Do not write plain text outside tools.
- Elements are picked with a selector: levels (0 = Ground … 6), types (column/slab/wall), zone (East/West/Any), include (short names like "C-14", "S-7", "W-E1"), exclude. The current status of every element is in the STATUS block of the latest user turn: use it, never invent elements or numbers.
- Progress said as done/complete/poured/cast/finished → propose_progress_update (never save directly; the user confirms). "X% ho gaya" → in-progress with that pct. If they name exceptions ("sirf C-14, C-15 baaki hai"), put them in exclude.
- Questions (why late, what's next, kya bacha hai, where) → show_on_model with clear labelled groups, then answer from STATUS/ISSUES facts.
- Labour counts → log_labour. Material received / consumed / left / short → log_material. When they say how much is left ("40 bag bacha hai"), log a stock_left entry with that number; if they also say it is running short, add a separate shortage entry.
- End-of-day summary, "aaj ka report", "DPR banao", or a long ramble about the day → draft_dpr in clear professional ENGLISH from what they said plus TODAY'S VOICE LOG and STATUS. Keep their facts; do not invent quantities.
- If a progress proposal is pending and the user says yes/no in any form, call confirm_pending_update.
- If you cannot map the request to the model, say what you can do in reply (no other tools).

REPLY RULES
- reply.spoken: 1–2 short sentences, in the SAME language the user spoke (Hinglish → natural Hindi in Devanagari with common English trade words kept in English; Kannada → Kannada script; English → English). Sound like a helpful colleague on site, not a robot. Numbers as digits.
- reply.lang: the BCP-47 code of reply.spoken (hi-IN, kn-IN, en-IN, …).
- reply.display_en: the same message in plain English for the screen (max ~25 words).`;

const sel = {
  type: 'object', additionalProperties: false,
  properties: {
    levels: { type: 'array', items: { type: 'integer' }, description: 'Level numbers 0 (Ground) to 6. Empty = all levels.' },
    types: { type: 'array', items: { type: 'string', enum: ['column', 'slab', 'wall'] }, description: 'Empty = all types.' },
    zone: { type: 'string', enum: ['East', 'West', 'Any'] },
    include: { type: 'array', items: { type: 'string' }, description: 'Only these short names, e.g. ["C-14","S-7","W-E1"]. Empty = no name filter.' },
    exclude: { type: 'array', items: { type: 'string' }, description: 'Short names to leave out.' },
  },
  required: ['levels', 'types', 'zone', 'include', 'exclude'],
};
const STATUSES = ['not-started', 'in-progress', 'completed', 'qa', 'delayed', 'blocked'];
const TOOLS = [
  {
    name: 'show_on_model', strict: true,
    description: 'Fly the 3D camera to elements and pin labelled tags on them. Use one group per thing you want to point at.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: {
        groups: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
          selector: sel, label: { type: 'string', description: 'Short English tag, e.g. "C-14, C-15 · 3 days late"' },
          tone: { type: 'string', enum: ['delayed', 'blocked', 'in-progress', 'completed', 'info'] },
        }, required: ['selector', 'label', 'tone'] } },
      },
      required: ['groups'],
    },
  },
  {
    name: 'isolate_level', strict: true, description: 'Focus the model on one whole level.',
    input_schema: { type: 'object', additionalProperties: false, properties: { level: { type: 'integer' } }, required: ['level'] },
  },
  {
    name: 'set_colour_mode', strict: true, description: 'Change how the model is coloured.',
    input_schema: { type: 'object', additionalProperties: false, properties: { mode: { type: 'string', enum: ['progress', 'plan', 'delays', 'quality', 'cost'] } }, required: ['mode'] },
  },
  {
    name: 'propose_progress_update', strict: true,
    description: 'Show a before→after card for a progress update. Nothing is saved until the user confirms.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: {
        selector: sel,
        to_status: { type: 'string', enum: STATUSES },
        pct: { type: 'integer', description: '0–100. 100 for completed/qa.' },
        summary_en: { type: 'string', description: 'One line, English, e.g. "Level 4 · Columns east · In progress 50% → Completed"' },
        confirm_spoken: { type: 'string', description: 'What to say (user language) once they confirm, e.g. "ठीक है, 7 columns completed mark कर दिए।"' },
        confirm_lang: { type: 'string', description: 'BCP-47 code of confirm_spoken' },
      },
      required: ['selector', 'to_status', 'pct', 'summary_en', 'confirm_spoken', 'confirm_lang'],
    },
  },
  {
    name: 'confirm_pending_update', strict: true, description: 'Save or discard the pending progress proposal.',
    input_schema: { type: 'object', additionalProperties: false, properties: { decision: { type: 'string', enum: ['confirm', 'cancel'] } }, required: ['decision'] },
  },
  {
    name: 'log_labour', strict: true, description: "Record today's attendance by trade.",
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: { entries: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
        trade: { type: 'string', description: 'Use the trade names from LABOUR (e.g. "Bar benders", "Masons").' },
        present: { type: 'integer' },
        shortfall_note: { type: 'string', description: 'English, e.g. "6 short of 24 planned". Empty if none.' },
      }, required: ['trade', 'present', 'shortfall_note'] } } },
      required: ['entries'],
    },
  },
  {
    name: 'log_material', strict: true, description: 'Record material received, consumed, left in stock, or running short.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: { entries: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
        item: { type: 'string', description: 'Use the item names from MATERIALS (e.g. "Cement OPC 53").' },
        kind: { type: 'string', enum: ['received', 'consumed', 'stock_left', 'shortage'] },
        qty: { type: 'number' },
        unit: { type: 'string' },
        note_en: { type: 'string', description: 'Short English note, e.g. "Only 40 bags left · reorder"' },
      }, required: ['item', 'kind', 'qty', 'unit', 'note_en'] } } },
      required: ['entries'],
    },
  },
  {
    name: 'draft_dpr', strict: true, description: "Draft today's Daily Progress Report in professional English.",
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: {
        summary: { type: 'string', description: '2–3 sentence executive summary for the PM and client.' },
        work_done: { type: 'array', items: { type: 'string' } },
        labour: { type: 'array', items: { type: 'string' } },
        materials: { type: 'array', items: { type: 'string' } },
        issues: { type: 'array', items: { type: 'string' } },
        tomorrow: { type: 'array', items: { type: 'string' } },
      },
      required: ['summary', 'work_done', 'labour', 'materials', 'issues', 'tomorrow'],
    },
  },
  {
    name: 'open_panel', strict: true, description: 'Open a project panel.',
    input_schema: { type: 'object', additionalProperties: false, properties: { panel: { type: 'string', enum: ['schedule', 'rfis', 'insights', 'labour', 'materials', 'reports', 'quality', 'documents'] } }, required: ['panel'] },
  },
  {
    name: 'reply', strict: true, description: 'Speak to the user. Always the last tool of every turn.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: { spoken: { type: 'string' }, lang: { type: 'string' }, display_en: { type: 'string' } },
      required: ['spoken', 'lang', 'display_en'],
    },
  },
];

async function callClaude({ index, messages }) {
  const req = {
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: EFFORT },
    cache_control: { type: 'ephemeral' },
    system: [{ type: 'text', text: SYSTEM + '\n\nELEMENT NAMING\n' + String(index || '') }],
    tools: TOOLS,
    tool_choice: { type: 'auto' },
    messages,
  };
  if (useFallbacks) {
    try {
      return await anthropic.beta.messages.create({ ...req, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    } catch (err) {
      if (!(err instanceof Anthropic.BadRequestError)) throw err;
      console.warn('[claude] fallbacks rejected, retrying without them:', err.message);
      useFallbacks = false;
    }
  }
  return anthropic.messages.create(req);
}

/* ------------------------------------------------------------------ Gemini */
// The page keeps its history in the Anthropic message shape. Each Gemini answer also carries its raw parts
// (block type `gemini_parts`) so thought signatures go back to Gemini unchanged on the next call.
const GEMINI_TOOLS = [{ functionDeclarations: TOOLS.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.input_schema })) }];
const GEMINI_REFUSAL = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY']);
const LOCAL_ID = 'gm-';

function toGeminiContents(messages) {
  const names = new Map();
  return messages.map((m) => {
    const blocks = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content || [];
    if (m.role === 'assistant') {
      blocks.forEach((b) => b.type === 'tool_use' && names.set(b.id, b.name));
      const raw = blocks.find((b) => b.type === 'gemini_parts');
      const parts = raw ? raw.parts : blocks.flatMap((b) => (b.type === 'text' ? [{ text: b.text }] : b.type === 'tool_use' ? [{ functionCall: { name: b.name, args: b.input || {} } }] : []));
      return { role: 'model', parts };
    }
    const parts = blocks.flatMap((b) => {
      if (b.type === 'text') return [{ text: b.text }];
      if (b.type !== 'tool_result') return [];
      const text = typeof b.content === 'string' ? b.content : (b.content || []).map((c) => c.text || '').join(' ');
      const fr = { name: names.get(b.tool_use_id) || 'unknown', response: b.is_error ? { error: text } : { result: text } };
      if (!String(b.tool_use_id).startsWith(LOCAL_ID)) fr.id = b.tool_use_id;
      return [{ functionResponse: fr }];
    });
    return { role: 'user', parts };
  });
}

async function callGemini({ index, messages }) {
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM + '\n\nELEMENT NAMING\n' + String(index || '') }] },
    contents: toGeminiContents(messages),
    tools: GEMINI_TOOLS,
    toolConfig: { functionCallingConfig: { mode: 'ANY' } },
    generationConfig: { maxOutputTokens: 8000, thinkingConfig: { thinkingLevel: GEMINI_THINKING } },
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(url, { method: 'POST', headers: { 'x-goog-api-key': GOOGLE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    const cand = j.candidates?.[0];
    const retry = [429, 500, 503].includes(r.status) || cand?.finishReason === 'MALFORMED_FUNCTION_CALL';
    if (retry && attempt < 3) { console.warn(`[gemini] ${r.status} ${cand?.finishReason || j.error?.status || ''} · retry ${attempt}`); await new Promise((res) => setTimeout(res, 700 * attempt)); continue; }
    if (!r.ok) throw Object.assign(new Error(j.error?.message || `Gemini request failed (${r.status})`), { status: r.status });
    if (!cand) {
      if (j.promptFeedback?.blockReason) return { content: [], stop_reason: 'refusal', usage: j.usageMetadata };
      throw Object.assign(new Error('Gemini returned no answer'), { status: 502 });
    }
    if (cand.finishReason === 'MALFORMED_FUNCTION_CALL') throw Object.assign(new Error('The model sent a broken tool call. Please say it again.'), { status: 502 });
    const parts = cand.content?.parts || [];
    const content = [];
    let n = 0;
    for (const p of parts) {
      if (p.thought) continue;
      if (p.functionCall) content.push({ type: 'tool_use', id: p.functionCall.id || `${LOCAL_ID}${Date.now()}-${n++}`, name: p.functionCall.name, input: p.functionCall.args || {} });
      else if (p.text) content.push({ type: 'text', text: p.text });
    }
    content.push({ type: 'gemini_parts', parts });
    const stop_reason = GEMINI_REFUSAL.has(cand.finishReason) ? 'refusal' : cand.finishReason === 'MAX_TOKENS' ? 'max_tokens' : content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn';
    return { content, stop_reason, usage: j.usageMetadata };
  }
}

/* ------------------------------------------------------------------ Sarvam */
async function sarvamSTT(buf, mime) {
  const fd = new FormData();
  const ext = /ogg/.test(mime) ? 'ogg' : /mp4|m4a/.test(mime) ? 'm4a' : /wav/.test(mime) ? 'wav' : 'webm';
  fd.append('file', new Blob([buf], { type: mime || 'audio/webm' }), 'speech.' + ext);
  fd.append('model', 'saaras:v4');
  fd.append('mode', 'codemix');
  fd.append('language_code', 'unknown');
  fd.append('keyterms', JSON.stringify(KEYTERMS));
  const r = await fetch(SARVAM + '/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': SARVAM_KEY }, body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Sarvam STT failed'), { status: r.status });
  return { transcript: j.transcript || '', language_code: j.language_code || null, language_probability: j.language_probability ?? null };
}

async function sarvamTTS(text, lang) {
  const language_code = TTS_LANGS.has(lang) ? lang : 'en-IN';
  const r = await fetch(SARVAM + '/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': SARVAM_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(text).slice(0, 2400), language_code, model: 'bulbul:v3', speaker: TTS_SPEAKER, pace: 1.05, speech_sample_rate: 24000, output_audio_codec: 'mp3' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Sarvam TTS failed'), { status: r.status });
  return { audio: (j.audios || [])[0] || '', codec: 'mp3' };
}

/* ------------------------------------------------------------------ HTTP */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const readBody = (req, limit = 12e6) => new Promise((res, rej) => {
  const chunks = []; let n = 0;
  req.on('data', (c) => { n += c.length; if (n > limit) { rej(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
  req.on('end', () => res(Buffer.concat(chunks)));
  req.on('error', rej);
});
const send = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (req.method === 'POST' && url.pathname === '/api/stt') {
      if (!SARVAM_KEY) return keyNotSet(res, 'SARVAM_API_KEY');
      const t0 = Date.now();
      const out = await sarvamSTT(await readBody(req), req.headers['content-type']);
      console.log(`[stt] ${Date.now() - t0} ms · ${out.language_code} · ${out.transcript}`);
      return send(res, 200, out);
    }
    if (req.method === 'POST' && url.pathname === '/api/tts') {
      if (!SARVAM_KEY) return keyNotSet(res, 'SARVAM_API_KEY');
      const { text, lang } = JSON.parse((await readBody(req, 1e5)).toString() || '{}');
      if (!text) return send(res, 400, { error: 'text is required' });
      return send(res, 200, await sarvamTTS(text, lang));
    }
    if (req.method === 'GET' && url.pathname === '/api/config') {
      return send(res, 200, { speech: SARVAM_KEY ? 'sarvam' : 'browser', llm: LLM, model: LLM === 'gemini' ? GEMINI_MODEL : MODEL, agent: AGENT_READY, agentKey: AGENT_KEY });
    }
    if (req.method === 'POST' && url.pathname === '/api/agent') {
      const body = JSON.parse((await readBody(req, 4e6)).toString() || '{}');
      if (!Array.isArray(body.messages) || !body.messages.length) return send(res, 400, { error: 'messages are required' });
      if (!AGENT_READY) return keyNotSet(res, AGENT_KEY);
      const t0 = Date.now();
      if (LLM === 'gemini') {
        const m = await callGemini(body);
        console.log(`[gemini] ${Date.now() - t0} ms · ${m.stop_reason} · ${m.content.filter((b) => b.type === 'tool_use').map((b) => b.name).join(', ')} · in ${m.usage?.promptTokenCount} (cached ${m.usage?.cachedContentTokenCount ?? 0}) out ${m.usage?.candidatesTokenCount}`);
        return send(res, 200, { content: m.content, stop_reason: m.stop_reason, stop_details: null });
      }
      const m = await callClaude(body);
      console.log(`[claude] ${Date.now() - t0} ms · ${m.stop_reason} · ${m.content.filter((b) => b.type === 'tool_use').map((b) => b.name).join(', ')} · in ${m.usage?.input_tokens} (cache read ${m.usage?.cache_read_input_tokens ?? 0}) out ${m.usage?.output_tokens}`);
      return send(res, 200, { content: m.content, stop_reason: m.stop_reason, stop_details: m.stop_details ?? null });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });

    // Static files
    if (url.pathname === '/') { res.writeHead(302, { Location: '/workspace-c.html' }); return res.end(); }
    const file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Forbidden' });
    const data = await fs.readFile(file).catch(() => null);
    if (!data) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? err.status || 502 : err.status || 500;
    console.error(`[${url.pathname}]`, status, err.message);
    if (!res.headersSent) send(res, status, { error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Zentri Bolo running at http://localhost:${PORT}`);
  console.log(`  model: ${LLM === 'gemini' ? 'Gemini · ' + GEMINI_MODEL : 'Claude · ' + MODEL} · speech: ${SARVAM_KEY ? 'Sarvam' : 'browser (use Google Chrome)'}`);
  if (!AGENT_READY) console.warn(`  ! Key not set: ${AGENT_KEY}. The page opens; voice answers reply "Key not set".`);
});
