---
name: cdp-verification
description: Verify UI behavior end-to-end by driving the running desktop app over the Chrome DevTools Protocol. Use when asked to verify, reproduce, or confirm a UI change, bug, or regression in the real app rather than in tests.
---

# CDP UI Verification

Start the app with the `verify-anvil` skill. This file is the reference for the steps of a flow, and
the rules for valid evidence.

## Flows

Put the steps of a check in one flow file and run the file. Do not send one command for each
click: each command costs a model turn, and a later change needs the same steps again.

```bash
bun run verify:anvil flow plans/local/cdp-flow/<name>.json
```

It prints the URL of the renderer it attached to.

A flow is a JSON array of steps. The driver checks the full flow before the first step: a step with
two actions, an unknown key, or an option that the step does not use is an error. It waits for each
target (10 s by default) and stops at the first step that fails. Then it prints the route and the
visible controls and saves `failed.png`. On PASS and on FAIL it prints the number of
`console.error` calls and page exceptions since it attached. The exit code is 0 only on PASS.

| Step | What it does |
| --- | --- |
| `{ "click": T }` | Scrolls the target into view and clicks its centre. Fails when the target is disabled, covered, or does not stop moving |
| `{ "hover": T }` | Scrolls the target into view and moves the pointer to its centre. A disabled target is permitted |
| `{ "drag": T, "to": T }` | Press, move in 12 steps, release at the first position of `to`. The two targets must be in view at the same time. When `to` moves during the drag, the output line says so |
| `{ "type": "text" }` | Inserts text into the field that has the focus, as a paste does: no key events, and a line break does not submit. Fails when no editable text field has the focus. Text typed into a password field is not printed |
| `{ "press": "Control+A" }` | One key with key events, into the focused element |
| `{ "waitFor": T }` | Waits for a visible match. With `"count": 3`, waits for that exact number of matches (`0` is permitted) |
| `{ "waitGone": T }` | Waits until no visible match is left. When the `within` container closes, the match is gone too |
| `{ "expect": "js" }` | Evaluates a page expression until it is truthy. An expression that throws is not truthy |
| `{ "eval": "js" }` | Prints the value of a page expression. Statements are not permitted |
| `{ "read": T }` | Prints the text of a target, or the value of a field. A password value is not printed |
| `{ "list": true }` | Prints the route and the visible controls |
| `{ "screenshot": "name" }` | Saves `NN-name.png` in the output directory |
| `{ "wait": 500 }` | Fixed delay. Use `waitFor` or `expect` when you can |

Only `click`, `hover` and `drag` scroll the page, so a `scrollTop` that you read stays valid. Use
`hover` to bring a target into view before a screenshot.

A target `T` is a CSS selector, `text=Exact text`, or a role with a name: `button=Save`,
`menuitem=Remove…`, `radio~=API key`, `heading=Agents`, `dialog=`. `=` matches the full name, `~=`
matches a part of it, and an empty name matches each element with that role. Only visible elements
match. `text=` and `text~=` compare with the visible text of an element, or with its own text when
CSS changes the case.

- Roles that also match native elements: `button`, `link`, `menuitem`, `tab`, `option`,
  `checkbox`, `switch`, `radio`, `dialog`, `textbox`, `heading`, `row`, `combobox`, `treeitem`.
  Any other word matches `[role=<word>]`.
- The name is the first of: `aria-label`, `aria-labelledby`, the visible text (for a field: its
  `<label>`, then its placeholder; for an input button: its value), `title`.
- `press` takes the modifiers `Control`, `Meta`, `Alt`, `Shift` and one key of a US layout: a
  letter, a digit, one of ``- = [ ] \ ; ' , . / ` ``, `Enter`, `Escape`, `Tab`, `Backspace`,
  `Delete`, `Space`, `ArrowLeft`, `ArrowUp`, `ArrowRight`, `ArrowDown`, `Home`, `End`, `PageUp`,
  `PageDown`, `F1` to `F12`. It was checked on Linux only.

Options:

- `"within": T` searches in the first match of a second target. It applies to steps that have a
  target, and to `list`. A `within` that matches nothing fails the step, but `waitGone` and
  `"count": 0` pass and the output line says that the container is gone.
- `"nth": 2` uses the second match. The first match is 1. In a drag, `nth` selects the dragged
  target and `"toNth"` selects the `to` target. With `nth`, `waitGone` waits until that match
  number does not exist.
- `"timeout": 30000` changes the wait for one step that has a target, or for `eval` and `expect`.
- `"optional": true` prints `skip` and continues when the step fails.

To write and keep a flow:

- Start with `[{ "list": true }]` to see the names. A line with a name is a target. `(x3)` after
  it means three controls have that name: add `nth`. A name of more than 60 characters is printed
  as a `~=` target, which can match more controls than the count shows. A line with an empty name,
  such as `button=  (x2)`, counts controls without a name. Do not use it as a target, because
  `button=` matches every button: use a CSS selector. A list of more than 120 lines is cut and says
  so: add `within`.
- Navigate with clicks. The router does not follow a change to `location.hash`.
- `location.hash` changes before the new screen renders. Before a screenshot, `waitFor` a control
  or heading of the new screen.
- The driver deletes `failed.png` and the numbered screenshots in the output directory when it
  starts, so each file in it is from the last run.
- After a later code change, run the saved flow again. Do not do the same check by hand.
- Keep flows and their output in `plans/local/`. A cloud workspace keeps `/workspace` when it
  restarts, but not `/tmp`.

`apps/desktop/scripts/cdp-smoke-integrations.ts` is an example of a check that needs its own
script.

## Rules

1. **Target the correct app instance.** Confirm and report the worktree, renderer URL/port, and
   active route before testing. Follow any task-provided CDP/auth guidance and verify the expected
   signed-in session. Another running desktop instance is not equivalent.

2. **Reproduce the exact user journey.** Use real browser input and visible UI navigation for the
   steps the user performs. Assigning DOM properties, invoking internal app APIs, or running
   component-only scripts is diagnostic support, not proof of end-to-end behavior.

3. **Capture visual and numeric evidence.** Take before/after screenshots paired with relevant CDP
   measurements (`scrollTop`, focused element, route, persisted state). Confirm the screenshot and
   the measured state agree.

4. **Exercise the relevant lifecycle.** Include the actual route change, workspace/pane/file switch,
   remount, or close/reopen from the report. A narrower synthetic flow cannot substitute for the
   reported interaction.

5. **Treat a mismatch as an incomplete reproduction.** If the test passes but the user still observes
   the bug, re-check the target instance, exact steps, input method, persisted keys, and lifecycle
   timing. Reproduce the failure before changing code; a synthetic smoke test does not disprove the
   report.

6. **Use an evidence gate.** For a reported bug or regression, do not claim verification until the
   original interaction demonstrably fails before the fix and passes after it under the same
   observations. For a new feature, record equivalent baseline evidence and demonstrate the expected
   behavior. State clearly which checks were end-to-end, which were synthetic, and whether
   screenshots were actually captured.

7. **Test in the real layout, not a staged one.** Do not rearrange the UI to make coordinates
   convenient (e.g. moving a target project next to the section under test) and then generalize from
   that pass. Layout-dependent failures live exactly in the configurations a staged setup removes:
   elements far apart, ambiguous zones between valid targets, scrolled containers, collapsed/empty
   states. Verify in the user's actual data shape; if a mutation was needed for setup, rerun the key
   journey in the unstaged arrangement too.

   Case study: sidebar drag-and-drop passed every staged test, then crashed with "Maximum update
   depth exceeded" in the real layout because closest-target collision oscillated across the large
   gap between the Pinned section and a bottom-of-list project.

8. **Drive interactions adversarially, not just happy-path.** A scripted A-to-B gesture proves the
   feature works once, not that it is stable. For anything continuous (drag-and-drop, resize,
   scroll-linked UI), also test: back-and-forth oscillation across boundaries, mid-gesture dwells
   (hold still 0.5-1s where layout can shift under a stationary pointer), long sweeps that trigger
   autoscroll, repeats of the same gesture, and runs with induced main-thread stalls
   (`setInterval` busy-loop, e.g. 120ms every 400ms) to force event batching. Watch for feedback
   loops where the interaction's own state change re-triggers its trigger (transfer → layout shift →
   re-measure → transfer). Capture `console.error` (hook it and assert empty afterward): "Maximum
   update depth exceeded" and "Cannot update a component while rendering" are regressions even when
   the screenshot looks fine.

## Attaching by hand

`bun run verify:anvil` finds the right window by itself. For another one, for example
`RENDERER_REMOTE_DEBUG_PORT=9333 bun run dev:anvil`:

- Never assume a port. Fetch `http://127.0.0.1:<port>/json/list` and require a `page` target whose
  URL has the `DESKTOP_VITE_PORT` of this checkout.
- Use `Runtime.evaluate` with `awaitPromise` and `returnByValue`. `Network.*` misses answers that
  React Query keeps in its cache.
- A change to `window.location.hash` may not open the route. Navigate with clicks.
