# Campaign Target Panels

A tiny framework for running ultra-minimal dark campaign drops. It ships with:

- **Landing experience (`index.html`)** – shows a fully wired sample story with timers, background art, branching logic, credits, chart panels, and the final reveal state.
- **Shared player (`assets/js/app.js`)** – renders any `window.campaignPanels` definition, handles timers, transitions, branching, credits, forms, and navigation.
- **Visual editor (`editor.html`)** – design panels, upload imagery, configure multiple-choice branches, and export either a single inlined HTML file or a ZIP bundle with separate assets.
- **Styles (`assets/css/styles.css`)** – global campaign look plus editor UI tokens.

## Running the sample

Open `index.html` in a browser (serve it via `npx serve .` or `python -m http.server` to load fonts/images cleanly). The stage autoplays each panel based on `2 seconds × word count + 2 bonus seconds` and advances with a swipe-left animation. Multi-choice panels pause until someone answers. The last panel always unveils the backer logo, CTA button, and email form.

## Editor workflow

1. Launch `editor.html` in the browser (again, use a lightweight dev server so the editor can fetch CSS/JS templates).
2. Use the **Panel graph** sidebar to add story, question, or final panels. Selecting a card opens the right-hand editor.
3. Configure:
   - ID, next panel target, timer override, autoplay toggle.
   - Background color/image + credit.
   - Unlimited text/media/chart blocks with individual fonts, colors, alignments, and credit tags.
   - Questions with 2–4 branching answers.
   - Final panel extras (logo upload, CTA copy, opt-in note).
4. Upload imagery anywhere you see a file picker. Credits remain mandatory and render in tiny uppercase text.
5. Switch the **Export format** toggle to choose **Single HTML** (everything embedded in one file) or **ZIP bundle** (HTML + JS + CSS + decoded images). The export log will confirm the action.

## Data format

Panels are described through `window.campaignPanels`, an ordered array of objects with these keys:

| Field | Notes |
| --- | --- |
| `id` | Unique anchor used for branching and navigation. |
| `background` | `{ color, image }`; images can be URLs, relative paths, or data URLs. |
| `textColor` | Overrides default text color per panel. |
| `blocks` | Array of `{ type }` items. Supported types: `text` (size, font, align, color), `media` (side imagery), `chart` (treated like media). Each media/chart needs `credit`. |
| `question` | `{ prompt, options: [{ label, next }] }` when `type === 'question'`. Autoplay is forced off. |
| `next` | Default next panel if no branching path is taken. If omitted, the order of the array is used. |
| `autoplay` | Boolean (default true). Disable for interactions/final states. |
| `timerSeconds` | Optional manual override for timer duration. |
| `type: 'final'` | Adds the reveal screen with `logo`, `buttonLabel`, `formNote`, and optional `formMessage`. |
| `video` | Optional `{ mode, src, loop, poster }`. Use `mode: 'background'` for looping, muted ambient clips that sit behind copy without affecting the timer. Use `mode: 'full'` for fullscreen autoplay video panels – they hide other blocks, expose a speaker toggle to unmute audio, sync the timer to the clip duration, and advance automatically once playback ends. |

Background videos always autoplay muted and either loop (default) or freeze on the last frame when `loop: false`. Full-bleed videos ignore `autoplay: false` (they always drive the timer themselves) and never play audio until the viewer taps the speaker control. If a full-frame clip has no `loop` flag, it plays once and triggers the next panel when finished.

The player automatically computes timer durations from visible copy, animates the green bar, and jumps to the next panel once the timer runs out (unless autoplay is disabled).

## Export details

- **Single HTML** – CSS, JS, and any reachable local images are pulled in, converted to base64 data URLs, and injected. Perfect for one-file handoffs.
- **ZIP bundle** – Packs `index.html`, `assets/css/styles.css`, `assets/js/app.js`, and every uploaded/referenced asset in `assets/images/`. The editor uses a lightweight ZIP writer (no external CDN) so it works offline.

## Assets & credits

All demo SVGs (`assets/images/*.svg`) are generated placeholders. Update them freely, but remember to keep a credit line for every image/chart/background – the player renders it automatically via the `credit` field.
