> Maintained in [chirag127/captcha-auto-bypass-userscript](https://github.com/chirag127/captcha-auto-bypass-userscript). [Install](https://raw.githubusercontent.com/chirag127/captcha-auto-bypass-userscript/main/captcha-auto-bypass.user.js) · [Catalog](https://chirag127.github.io/userscripts/)

# captcha-auto-bypass

One userscript for Cloudflare Turnstile, reCAPTCHA v2/v3, hCaptcha, Arkose FunCaptcha, GeeTest sliders and the AWS WAF press-and-hold button, plus an optional AI vision solver. It replaces nine older scripts: awswaf-auto-bypass, captcha-autopilot, captcha-solver, cf-turnstile-auto, funcaptcha-auto-bypass, geetest-auto-bypass, hcaptcha-auto-bypass, recaptcha-auto-bypass and turnstile-auto-bypass.

## Install

[Install in Tampermonkey / Violentmonkey / ScriptCat](https://raw.githubusercontent.com/chirag127/captcha-auto-bypass-userscript/main/captcha-auto-bypass.user.js)

## Modules (userscript menu, all ON by default)

| Module | What it does |
|---|---|
| Cloudflare Turnstile | Hooks `attachShadow`, clicks the checkbox with events that report `isTrusted`, calls `turnstile.execute()`, and reloads stuck "Just a moment" pages (at most 3 times per 10 min) |
| reCAPTCHA | Ticks `#recaptcha-anchor` in the anchor frame and calls `grecaptcha.execute()` |
| hCaptcha | Ticks `#checkbox` in the frame and calls `hcaptcha.execute()` |
| Arkose FunCaptcha | Presses Begin/Verify and fires token change events. Image puzzles still need a human |
| GeeTest slider | Drags the slider with humanised pointer steps |
| AWS WAF press-and-hold | In `captcha.awswaf.com` frames (and child frames with the button), holds the "Press and hold" button for 2.8 to 3.6 s with pointer events. At most 6 tries, one at a time, and it stops when the button is gone. Picture puzzles still need a human |
| AI text/grid solver | Adds menu actions that use an OpenAI-compatible vision key you supply (shared `shared-ai-key` in localStorage), plus a 2captcha relay. Auto-solve is **off** by default |

Per-site switches: **Auto-bypass on &lt;site&gt;** (on) and **Auto-submit on &lt;site&gt;** (off).

## Run

There is no build step. Install the raw `captcha-auto-bypass.user.js` file in a userscript manager. It runs at `document-start` on every page and inside provider frames.

## Test

```sh
pnpm install && pnpm test
```

`pnpm test` runs `node --test tests/`. The tests load the script into jsdom (`jsdom` dev dependency).

## Configuration

- `mod:<module>`: module toggle, default ON. Modules: `turnstile`, `recaptcha`, `hcaptcha`, `funcaptcha`, `geetest`, `awswaf`, `aiSolver`.
- `on:<site>`: auto-bypass for a site, default ON.
- `submit:<site>`: auto-submit after the token arrives, default OFF.
- AI solver options live in localStorage key `captcha-solver`. The shared keys `shared-ai-key`, `shared-ai-endpoint` and `shared-ai-model` are fallbacks. The default endpoint is `https://api.openai.com/v1` and the default model is `gpt-4o-mini`.

## Project layout

- `captcha-auto-bypass.user.js`: the whole product.
- `tests/captcha.test.mjs`: node:test suite with jsdom. `tests/fixtures/`: HTML fixtures.
- `okf/`: knowledge bundle. `AGENTS.md`: agent rules.

MIT licensed.
