---
type: Reference
description: Commands to install and test the userscript.
tags: [commands, test]
generated: {by: claude-code, at: 2026-12-07}
---

# Commands

## Install dependencies

```sh
pnpm install
```

Healthy output: pnpm reports `jsdom` added under devDependencies. [GUESS] Not run here.

## Test

```sh
pnpm test
```

This runs `node --test tests/`. Healthy output (run 2026-12-10): `ℹ tests 17`, `ℹ pass 17`, `ℹ fail 0`, in about 90 s.
