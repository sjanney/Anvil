---
description: Run the checks of a pull request on this machine and fix what fails
allowed-tools: Bash, Read, Edit, Write
---

1. Run `bun run lint:fix`, which rewrites files that the other checks read.
2. Run `bun run check`. CI runs the same file, `scripts/check.ts`. Use `bun run check --changed`
   while you work, and a group name (`static`, `typecheck`, `test`, `stories`) to repeat one part.
3. Fix each failure and repeat that group. The full output is in `plans/local/check/`.

A lint warning fails the check too. If `translations` lists missing messages, write them into each
`packages/i18n/locales/<locale>/messages.po` that it names, and commit the catalogs.

Report each check with its result. If one fails and your change did not cause it, show that it
also fails on `main`. Do not say so from memory.

$ARGUMENTS
