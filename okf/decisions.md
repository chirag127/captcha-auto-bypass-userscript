---
type: Reference
description: Design decisions evident from the code and AGENTS.md.
tags: [decisions]
generated: {by: claude-code, at: 2026-12-07}
---

# Decisions

- One file, no build step. The user script file is the product.
- Eight older scripts were merged into this one in 2026-09.
- `awswaf-auto-bypass-userscript` was merged in on 2026-12-10 (owner decision a1/r1). The old script let holds overlap and never checked success; the module now runs one hold at a time and stops when the button disappears.
- Every module is a `mod:<name>` toggle, ON by default.
- Auto-submit is OFF by default per site.
- AI auto-solve is opt-in. A paid or keyed service is never default-on.
- Settings are keyed by the user's site, not the provider frame host.
- `@updateURL` and `@downloadURL` point at this repo's `main` raw file.
- Each module needs a test that fails if the module is removed.
