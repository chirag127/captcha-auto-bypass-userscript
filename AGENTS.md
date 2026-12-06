# captcha-auto-bypass

Single-file userscript: `captcha-auto-bypass.user.js` is the product. It has no build step.

- Each challenge type is a module with a `mod:<name>` GM toggle that defaults to ON. Per-site keys are `on:<site>` and `submit:<site>`.
- Every module needs a test in `tests/captcha.test.mjs` that fails if the module is removed. Run with `pnpm test` (jsdom).
- AI auto-solve stays opt-in. Do not make a paid or keyed service default-on.
- Keep `@updateURL`/`@downloadURL` pointed at this repo's `main` raw file.
- This is the only instruction file. Do not add CLAUDE.md.
