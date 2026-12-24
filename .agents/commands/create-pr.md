---
description: Check the change, prove it in the real app, and open a pull request on sjanney/Anvil
---

# 1. Review the diff

Read `git diff origin/main...HEAD` and the uncommitted changes. Compare them with `AGENTS.md`, and
with `apps/desktop/AGENTS.md` for desktop work. Look for:

- unrelated changes, debug code, and comments that repeat the code
- an edit to one of Paradev's files with no `ANVIL:` mark
- a changed or removed procedure that a released app still calls
- personal data: email addresses, home folders, keys, and pictures that show them
- the details of an unfixed security problem

Fix clear problems. Ask the user only about a real choice.

# 2. Check

Run `/ci-check`. All checks must pass on the commit that you push.

# 3. Prove it

If the change affects what the app, the CLI or an agent tool does, use the `verify-anvil` skill.
Run the flows of the features it touches, look at the pictures, and note the results. For a bug,
show the failure before the fix. For training code, include a real run.

Skip this step only for docs, comments, and code that no user or agent can reach. Say so in the PR.

# 4. Open it

- Work on a branch, never on `main`. Use commits that each make sense alone.
- `git push -u origin <branch>`, then `gh pr create -R sjanney/Anvil`. Without `-R`, `gh` can open
  the PR on Paradev's repository.
- The title is a conventional commit: `fix(anvil): keep the newest checkpoint`.
- Follow `.github/pull_request_template.md`. Write for a person who has not seen the work: the
  problem, what changed, and how you know it works. Name each check and flow that you ran, with its
  result, and what you did not check. Delete parts that do not apply.
- Link an issue with "Fixes #123" only if the PR finishes it.

Then watch the checks with `gh pr checks -R sjanney/Anvil <number> --watch` and fix failures. Give
the user the link.

$ARGUMENTS
