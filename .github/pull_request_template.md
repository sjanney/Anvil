<!--
PR titles become the squash-merge commit subject, so use conventional commit format:
  feat(anvil): show the seed of a run
  fix(anvil): keep the newest checkpoint
-->

## What & why

<!-- What changed and the problem it solves. Link the issue if there is one (e.g. "fixes #123"). -->

## How I tested it

<!--
What you ran or clicked to verify this works. Screenshots are strongly preferred
for anything user-visible — before/after for bug fixes. See "Capturing screenshots
via CDP" in CONTRIBUTING.md: `bun run verify:anvil` saves them for you.
-->

## Checklist

- [ ] PR title follows conventional commits (`type(scope): subject`)
- [ ] `bun run check` passes (CI runs the same script, and fails on lint warnings too)
- [ ] "Allow edits from maintainers" is checked on fork PRs
- [ ] Edits to files that come from Paradev are small and marked with `ANVIL:`
