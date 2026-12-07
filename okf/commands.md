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

This runs `node --test tests/`. Healthy output ends with a summary like `# fail 0`. [GUESS] Not run on 2026-12-07 because `node_modules` was absent.
