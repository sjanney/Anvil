# Anvil website

Live at <https://anvil-ide.vercel.app>.

Static pages with no dependencies. Scripts make the docs, the releases page and the marked parts
of two other pages, and the result is committed. `bun apps/anvil-site/build.ts` runs them all.
Paths are relative, so the pages work from any folder of any static host. The exceptions are
`404.html`, which any path can lead to, and the full addresses in the page heads, `sitemap.xml`
and `robots.txt`.

```bash
python3 -m http.server 4870 -d apps/anvil-site    # then open http://localhost:4870
```

## Hosting

`vercel.json` holds the settings for Vercel. Use `apps/anvil-site` as the root directory of the
project. There is no install or build step. `trailingSlash` sends `/docs` to `/docs/`, which the
relative links on that page need. `headers` lets the pages load only their own files, so a
script or a picture from another site needs a change there first.

A merge does not update the live site. To publish, run this from `apps/anvil-site`:

```bash
vercel link --project anvil-ide    # once
vercel deploy --prod
```

### Visitors

Vercel Web Analytics counts visits. Each page loads `/_vercel/insights/script.js`, which only exists
on Vercel, so a local copy shows a 404 for it and counts nothing. `page.ts` adds the line to the
pages that the scripts make. A page written by hand needs it in its head. `404.html` has none. The
numbers are in the project on Vercel, under Analytics.

## Docs pages

The pages in `docs/` come from the Markdown in this repository: the training guide, the FAQ
in the main README, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE.md` and other files in
`docs/anvil/`. Do not edit the HTML. Edit the Markdown, then run:

```bash
bun apps/anvil-site/build.ts
```

`build-docs.ts` holds the list of pages and their titles. It takes the header and the footer from
`roadmap.html`, and stops if a section it needs was renamed. It also writes `404.html` and
`sitemap.xml`, so run it after you add a page. The address of the site is in `page.ts`, in
`robots.txt` and in the head of each page that is written by hand.

- **Pictures** are in the Markdown, so GitHub shows them too. Put one in `assets/docs/` as WebP,
  at twice the size that it should have on the page, with an empty line above and below it:
  `![What it shows](../../apps/anvil-site/assets/docs/form.webp "The caption")`. The first
  picture of a page is also on its card on the docs home. A page without one needs a `command`.
- **`docs.js`** adds the search, the copy buttons, the mark in "On this page" and the pictures
  that open in full size. The pages work without it. The search reads `docs/search.json`, which
  the build writes.

## Releases

Every release has an entry in `releases.ts`, newest first. `build-releases.ts` makes these from it:

- `releases.html`, with a picture of each big feature.
- "New in …" and the link above the headline on the landing page. The first three features with a
  picture are the cards. A release with only fixes leaves "New in …" as it was.
- "Released" and the latest version on the roadmap.

The parts of `index.html` and `roadmap.html` between comments such as `<!-- new features -->` are
written by the script. The release workflow stops if the new version is not on these pages. All
steps of a release are in `scripts/release/README.md`.

The pictures of old releases show the app of today, and the page says so. When a new picture
replaces one, use the same file name.

## Blog

A post is an HTML file in `blog/`, with a card in `blog/index.html`. Copy `blog/medidog.html` to
start a new one. The landing page shows the three newest posts, so update "From the blog" there
too. `blog/seeds.html` and `blog/audit.html` have charts that you can copy. They are plain HTML,
and each one needs a table with the same numbers. The data behind them is in `blog/data/`.

If the menu or the footer changes, change it in these files too.

## Download page

`download.html` links to the newest release by file name, so a release doesn't need a change
here. The Mac steps match the ones in the main README. The Apple and Linux marks come from
Simple Icons (CC0); all marks belong to their owners.

## Roadmap

`roadmap.html` is written by hand from the GitHub milestones and the "Done when" lists of their
issues. Only "Released" comes from `releases.ts`. A goal is `is-done` only when its issue is closed. `is-started` means that
part of it is in a release, and the card says what is still missing.

"Someday" and "The big goals" are ideas without an issue. When one gets an issue, move it to its
milestone.

After a release, update the date at the top and the goals that changed. `roadmap.js` counts the
goals for the overview and draws the line on scroll. Without it, or with reduced motion, the whole
timeline is visible.

## Try your luck

`luck.js` runs the demo on the landing page. It draws runs from the 100 baseline rows in
`blog/data/seeds.csv` and uses the same test as `packages/anvil-core/src/seed-comparison.ts`, for
one try. If that rule changes, change it here too. The demo stays hidden until the data has loaded.

## Pictures

- The app pictures and the clips are captures of the real app in a custom cream theme. The
  approval, chat, Compute, Models and Teams pictures use demo mode. The fine-tune and Playground
  ones show a real run of SmolLM2-135M on four Linux CPU cores, with made-up support tickets.
  The clip plays the form at 1.25 times the speed and the training at 24 times.
- `hero.mp4` and `experiment.webp` show a real experiment: `blog/data/train.py` with five setups
  and three seeds, on four Linux CPU cores. The middle of the clip plays at 6 times the speed.
  Scroll bars and pop-up messages are hidden.
- `assets/docs/` holds captures of the real app from a separate copy with its own data. They show
  a real fine-tune of SmolLM2-135M on a processor, with made-up support tickets, and a real
  experiment with a small character model.
- `assets/blog/` holds the picture of each post: a `.webp` for its card, and a `.jpg` for links
  that people share.
- `coding.mp4` is Claude Code at work on a small sample project, in real time and without cuts.
- The `-narrow` files are the crops that phones get. `coding-narrow.mp4` puts the terminal above
  the diff.
- The workbench backdrop is
  [Forging the Shaft](https://commons.wikimedia.org/wiki/File:Forging_the_Shaft_MET_DT2074.jpg)
  by John Ferguson Weir (The Met, CC0).
- The `plate-` files are tinted details of the Forges plates in Diderot's Encyclopédie, in
  the public domain:
  [tools](https://commons.wikimedia.org/wiki/File:Encyclopedie_volume_3-209.jpg),
  [chimneys](https://commons.wikimedia.org/wiki/File:Encyclopedie_volume_3-210.jpg),
  [plan](https://commons.wikimedia.org/wiki/File:Encyclopedie_volume_3-208.jpg) and
  [foundry](https://commons.wikimedia.org/wiki/File:Encyclopedie_volume_3-224a.png).
- The Medidog clips and text come from the project's own page. `in-anvil.webp` is a real screenshot, cut
  so that no account details show. Update the numbers beside it when the final test has run.
- The agent marks come from `packages/ui/src/assets/icons/preset-icons` and belong to their owners.
