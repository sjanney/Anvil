# Contributing to Anvil

Thanks for contributing! Please follow our [code of conduct](./CODE_OF_CONDUCT.md).

## Before you start

- **Bug fixes, docs, and small improvements**: open a PR directly. No issue needed.
- **New features or larger changes**: [open an issue](https://github.com/sjanney/Anvil/issues/new/choose) first so we can agree on the approach before you build it.
- **Questions**: [open an issue](https://github.com/sjanney/Anvil/issues/new/choose). There is no chat server.
- **Changes that are not about training**: Anvil is a fork of [Paradev](https://github.com/paradevai/paradev) and takes its updates. If your change to the terminal, chat, diff viewer or browser helps Paradev users too, propose it there, and Anvil gets it with the next merge.

## Local development

```bash
git clone https://github.com/sjanney/Anvil.git
cd Anvil
bun install --frozen-lockfile
bun run dev:anvil
```

This opens the desktop app with a local account. You do not need Docker, a cloud service, or credentials. See [**DEVELOPMENT.md**](./DEVELOPMENT.md) for the full guide.

## Where code goes

Small, clear differences from Paradev keep upstream merges easy. Read the [fork strategy](docs/anvil/FORK_STRATEGY.md) first. In short:

- Put training code in `packages/anvil-core`, `packages/host-service/src/runtime/anvil-runs`, and the desktop's `training` routes.
- When you must edit a file that comes from Paradev, keep the edit small and mark it with an `ANVIL:` comment.
- Do not rename Paradev's packages, environment variables, or config folders.

The [codebase map](docs/anvil/CODEBASE_MAP.md) and [`AGENTS.md`](./AGENTS.md) describe the structure and the conventions.

## Opening a pull request

1. [Fork the repo](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) and branch from `main`.
2. Make your change, then check it locally:
   ```bash
   bun run lint      # Fails on warnings too. Run `bun run lint:fix` first.
   bun run typecheck
   bun run test
   bun run check:i18n  # Only if you touched user-facing strings; commit the catalogs it regenerates.
   ```
   [Anvil CI](.github/workflows/anvil-ci.yml) runs the same checks, and the Storybook tests, on each pull request.
3. [Open a PR from your fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request-from-a-fork) and fill in the template. Check **"Allow edits from maintainers"** so we can touch up your branch.

You keep the copyright in your work. By opening a pull request, you agree to license it under the [MIT License](LICENSE.md).

### What gets a PR merged fast

- **A conventional-commit title.** The title becomes the commit subject, so it needs to look like `feat(anvil): show the seed of a run` or `fix(anvil): keep the newest checkpoint`.
- **One change per PR.** If you found an unrelated bug along the way, open a second PR.
- **Proof it works.** Say what you ran or clicked, and show it. A user-visible change needs a screenshot or recording. For training code, include the run: the model, the hardware, and the result.
- **A linked issue for non-trivial changes** so reviewers have the context.

### Capturing screenshots via CDP

The dev desktop app exposes the Chrome DevTools Protocol, so you (or your coding agent) can drive the real app and capture screenshots:

1. Start the app with a debugging port: `RENDERER_REMOTE_DEBUG_PORT=9222 bun run dev:anvil`.
2. Confirm that you reached *this* app: fetch `http://127.0.0.1:<port>/json/list` and check the URL of the page target.
3. Go to the state you changed with real clicks and input, then capture with `Page.captureScreenshot`.

For the full workflow, see [`.agents/skills/cdp-verification/SKILL.md`](./.agents/skills/cdp-verification/SKILL.md). Turn on **Demo mode** in **Settings → General** to fill the training pages with sample data, and check that no email address or home folder shows in the picture.

## Style

We follow [Clean Code](https://gist.github.com/wojteklu/73c6914cc446146b8b533c0988cf8d29) and the boy scout rule: leave the code cleaner than you found it. Biome enforces formatting and linting. Run `bun run lint:fix` and you're done.
