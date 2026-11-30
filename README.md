# Zentri Bolo

**Site supervisors on Indian building sites talk to the 3D model of their building, in Hinglish, Kannada or English. The model updates, answers out loud, and turns the day's talk into an English Daily Progress Report.**

Built for **India Runs on Voice**, a Scaler × Wispr Flow hackathon.

## The problem

- **Who has it:** site supervisors, foremen and junior site engineers. The project manager, the owner and the client all depend on what they report.
- **What goes wrong:** progress, labour and material live in paper registers, WhatsApp voice notes and memory. The Daily Progress Report (DPR) gets typed in English late at night, so delays reach the PM days late. BIM and 3D tools are built for office engineers with a mouse, a keyboard and English.
- **Why speaking is the way in:**
  - Their hands are busy (gloves, tools, scaffolding) and phones get dusty.
  - They already talk all day on calls and WhatsApp voice notes.
  - They mix Hindi or Kannada with English trade words ("shuttering", "slab", "bar bender"). That mix is easy to say and painful to type.

## What it does

| Say | What happens |
| --- | --- |
| "Level 4 east ke columns ka concrete ho gaya, sirf C-14 aur C-15 baaki hai." | The 7 matching columns light up with a before → after card. Nothing is saved until you say "Haan, save karo" or tap. Then the tower repaints. |
| "ಲೆವೆಲ್ 4 ಯಾಕೆ ಲೇಟ್ ಆಗಿದೆ?" (Why is level 4 late?) | The camera flies to the late columns and slabs and tags them. The answer is spoken in Kannada, with an English subtitle. |
| "Aaj 18 bar bender aaye, 6 kam hain. Cement 40 bag bacha hai." | Manpower and inventory update, and a shortage shows up as an AI insight. |
| "Aaj ka DPR bana do." | An English DPR opens: summary, work done, labour, materials, issues and tomorrow's plan, built from everything said today. |

Replies come back in the language the user spoke. The PM still gets English.

## Run it

You only need Docker:

```bash
docker compose up
```

Open **http://localhost:5173** in **Google Chrome** and allow the microphone. If port 5173 is busy, run `PORT=8080 docker compose up` and open http://localhost:8080.

**No keys needed to open it.** Without a `.env` file the main screen loads, and anything that needs a key shows "Key not set".

To use voice, copy `.env.example` to `.env`, add a key, and run `docker compose up` again:

| Variable | Needed for |
| --- | --- |
| `GOOGLE_API_KEY` | The model that understands requests and drives the 3D model (Gemini). This is the only key you need. |
| `ANTHROPIC_API_KEY` | Optional: use Claude instead of Gemini. |
| `SARVAM_API_KEY` | Optional: Sarvam speech-to-text and text-to-speech (auto-detects the language). Without it, the app uses Chrome's built-in speech, and you pick हिंदी / ಕನ್ನಡ / English with the chips under the prompt. |

Other optional settings: `LLM` (`gemini` or `claude`), `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `GEMINI_THINKING` (default `minimal`), `CLAUDE_MODEL` (default `claude-opus-5-5`), `CLAUDE_EFFORT` (default `low`) and `TTS_SPEAKER` (default `priya`).

Without Docker, you can run it with Node 22: `npm install`, then `npm start`.

### Controls

- **Tap the mic** or press **Space** to speak. Listening stops after a short pause.
- **Type instead** sends a typed line through the same flow.
- **`** (backtick) or **Alt + click** on the mic plays the original scripted walkthrough. It uses no AI and needs no key.

## How it works

```mermaid
flowchart LR
  A["Mic in Chrome"] --> B{"Sarvam key set?"}
  B -- yes --> C["/api/stt<br/>Sarvam Saaras v4<br/>auto language, code-mix"]
  B -- no --> D["Chrome speech recognition<br/>hi-IN / kn-IN / en-IN"]
  C --> E["/api/agent<br/>Gemini or Claude<br/>tool calling"]
  D --> E
  E --> F["Tools run in the browser<br/>on the 3D model"]
  F --> G["reply: spoken text + English subtitle"]
  G --> H{"Sarvam key set?"}
  H -- yes --> I["/api/tts<br/>Sarvam Bulbul v3"]
  H -- no --> J["Chrome speech synthesis"]
```

- **One request per sentence.** Each turn sends the live site status (status and % of every element, open issues, labour, material and today's voice log) along with what the user said. The model answers with tool calls in one go. The tools run in the browser against the 3D scene:
  - `show_on_model`, `isolate_level`, `set_colour_mode`
  - `propose_progress_update`, `confirm_pending_update`
  - `log_labour`, `log_material`
  - `draft_dpr`, `open_panel`
  - `reply`
- **Saving needs a confirmation.** A progress update is only proposed. "हाँ", "save karo", "ಹೌದು" or a tap saves it. Short yes/no answers are handled in the browser without another model call.
- **Speech mistakes are expected.** The prompt maps spelling noise and script mixing ("सी 14" = C-14, "लेवल 4" = Level 4) to the real element names.
- **Keys stay on the server.** `server.mjs` is a small Node server that serves the page and calls Gemini, Claude and Sarvam. API keys never reach the browser.

The building is a fictional sample project, Riverside Residences · Tower A. It has 7 levels (Ground to Level 6) with 35 elements each: columns, slab panels and walls. Saved voice updates are stored in the browser (localStorage).

## Deploy on Railway

Railway builds the included `Dockerfile` and passes in its own `PORT`. No extra config is needed.

1. Run `railway up` from this folder. Files in `.gitignore`, including `.env`, are not uploaded.
2. Add `GOOGLE_API_KEY` (and optionally `SARVAM_API_KEY`) in the service's **Variables**. Don't set `PORT` or `HOST`.
3. Go to **Settings → Networking → Generate Domain**. The domain is served over HTTPS, which Chrome needs to use the microphone.

## Project layout

```
server.mjs                 Node server: static files, /api/agent, /api/stt, /api/tts, /api/config
public/workspace-c.html    Main screen (Command Space)
public/assets/js/voice.js  Voice layer: recording, speech, model loop, tools on the 3D model
public/assets/js/          3D scene, workspace, drawers and sample project data
Dockerfile, compose.yaml   docker compose up / Railway
.env.example               All settings, with comments
```
