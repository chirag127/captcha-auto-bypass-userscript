---
type: Architecture
description: Structure of captcha-auto-bypass.user.js.
tags: [userscript, captcha, architecture]
generated: {by: claude-code, at: 2026-12-07}
---

# Architecture

- One IIFE in `captcha-auto-bypass.user.js`. It runs at `document-start`.
- `MODULES` lists seven modules. `on(m)` reads `mod:<m>`, default true.
- `HOSTS` regexes detect if the script runs in a provider frame (`VENDOR`).
- `site` is the user's site. In a provider frame it comes from `ancestorOrigins` or `document.referrer`.
- The menu shows only in the top page, not in provider frames. It uses `CAT_registerMenuInput` (ScriptCat) when present, else `GM_registerMenuCommand`.
- Fake trusted events: listeners are wrapped so the handler sees `isTrusted` as true. Firefox uses `cloneInto`.
- Turnstile hooks `attachShadow` to reach closed shadow roots.
- `FRAME` handlers run inside provider frames and tick checkboxes, press buttons or drag the slider.
- `runAwsWaf` (FRAME `awswaf`) holds the AWS WAF "Press and hold" button 2.8 to 3.6 s with spoofed-trusted pointer events. It runs at most 6 tries, never two at once, and stops once the button is gone. Puzzles are logged and left to the user.
- `PAGE` entries run on the host page. They call `execute()`, wait for the token field and fire `input`/`change`. They auto-submit if `submit:<site>` is on.
- `reloadOnce` reloads a stuck Cloudflare interstitial (key `tsb:reload:<site>`).
- The AI solver calls an OpenAI-compatible endpoint or relays to 2captcha. Auto-solve is off by default.
