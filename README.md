> Maintained in [chirag127/captcha-auto-bypass-userscript](https://github.com/chirag127/captcha-auto-bypass-userscript). [Install](https://raw.githubusercontent.com/chirag127/captcha-auto-bypass-userscript/main/captcha-auto-bypass.user.js) · [Catalog](https://chirag127.github.io/userscripts/)

# captcha-auto-bypass

One userscript for Cloudflare Turnstile, reCAPTCHA v2/v3, hCaptcha, Arkose FunCaptcha and GeeTest sliders, plus an optional AI vision solver. It replaces eight older scripts: captcha-autopilot, captcha-solver, cf-turnstile-auto, funcaptcha-auto-bypass, geetest-auto-bypass, hcaptcha-auto-bypass, recaptcha-auto-bypass and turnstile-auto-bypass.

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
| AI text/grid solver | Adds menu actions that use an OpenAI-compatible vision key you supply (shared `shared-ai-key` in localStorage), plus a 2captcha relay. Auto-solve is **off** by default |

Per-site switches: **Auto-bypass on &lt;site&gt;** (on) and **Auto-submit on &lt;site&gt;** (off).

## Test

```sh
pnpm install && pnpm test
```

MIT licensed.
