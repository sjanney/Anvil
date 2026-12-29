import { join } from "node:path";
import {
	escapeHtml,
	GITHUB,
	headHtml,
	pictureSize,
	readShell,
	SITE,
} from "./page";
import { type Feature, RELEASES, type Release } from "./releases";

const ARROW =
	'<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg>';
const PLATES = ["tools", "foundry", "chimneys", "plan"];
const latest = RELEASES[0];
if (!latest) throw new Error("releases.ts has no release");

const idOf = ({ version }: Release) => `v${version.replaceAll(".", "-")}`;
const notesOf = ({ version }: Release) =>
	`${GITHUB}/releases/tag/desktop-v${version}`;
const guideOf = ({ guide }: Feature) => {
	if (!guide) return undefined;
	const [page, anchor] = guide.split("#");
	const file = page === "index" ? "" : `${page}.html`;
	return `docs/${file}${anchor ? `#${anchor}` : ""}`;
};
const textHtml = (text: string) =>
	escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
const timeHtml = ({ date }: Release) =>
	`<time datetime="${date}">${new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}</time>`;

function imageHtml(picture: NonNullable<Feature["picture"]>): string {
	return `<img class="window" src="assets/${picture.name}.webp" ${pictureSize(picture.name)} loading="lazy" alt="${escapeHtml(picture.alt)}" />`;
}

function showcaseHtml(feature: Feature, index: number): string {
	const guide = guideOf(feature);
	const { picture, terminal } = feature;
	const plate = PLATES[index % PLATES.length];
	const media = picture
		? `<figure class="docs-figure"><div class="docs-stage is-${plate}"><a class="zoom" href="assets/${picture.name}.webp">${imageHtml(picture)}</a></div>${picture.note ? `<figcaption>${picture.note}</figcaption>` : ""}</figure>`
		: terminal
			? `<pre class="command" tabindex="0"><code>${escapeHtml(terminal)}</code></pre>`
			: "";
	return `<li class="showcase">
<h3>${feature.title}</h3>
<p>${textHtml([feature.text, feature.details].filter(Boolean).join(" "))}</p>
${guide ? `<a class="link" href="${guide}">Read the guide</a>\n` : ""}${media}
</li>`;
}

function moreHtml(features: Feature[], list: string, level: "h3" | "h4") {
	const items = features.map((feature) => {
		const guide = guideOf(feature);
		const title = guide
			? `<a class="link" href="${guide}">${feature.title}</a>`
			: feature.title;
		return `<li><${level}>${title}</${level}><p>${textHtml(feature.text)}</p></li>`;
	});
	return `<ul class="${list}">\n${items.join("\n")}\n</ul>`;
}

function releaseHtml(release: Release): string {
	const { features, more } = release;
	return `<section class="release" id="${idOf(release)}" aria-labelledby="${idOf(release)}-title">
<div class="release-copy">
${timeHtml(release)}
<h2 class="heading-section" id="${idOf(release)}-title">${release.version}${release === latest ? ' <span class="tag">Latest</span>' : ""}</h2>
<p>${textHtml(release.summary)}</p>
<a class="link" href="${notesOf(release)}">Every change, on GitHub</a>
</div>
<div class="release-body">
${features.length ? `<ul class="showcases">\n${features.map(showcaseHtml).join("\n")}\n</ul>` : ""}
${more.length ? `<h3 class="release-more">Also in ${release.version}</h3>\n${moreHtml(more, "release-list", "h4")}` : ""}
</div>
</section>`;
}

const shell = await readShell("./", "releases.html");
await Bun.write(
	join(SITE, "releases.html"),
	`<!doctype html>
<!-- Made by build-releases.ts from releases.ts. Edit that file instead. -->
<html lang="en">
${headHtml({ title: "Releases", description: "The big new features of each version of Anvil, with pictures.", path: "releases.html", root: "", script: "docs.js" })}
<body>
<a class="skip-link" href="#main">Skip to content</a>
${shell.header}
<main id="main">
<section class="opening container" id="top">
<div class="opening-copy">
<h1>Releases</h1>
<div class="opening-side">
<p>What's new in Anvil, version by version. When a new one comes out, Anvil tells you and installs it for you.</p>
<p class="muted">The pictures all show the newest version, so older features may have looked a little different back then.</p>
<div class="actions"><a class="button button-primary" href="download.html">Download ${latest.version}</a><a class="button button-secondary" href="roadmap.html">What comes next</a></div>
</div>
</div>
<nav class="versions" aria-label="Versions">
${RELEASES.map((release) => `<a href="#${idOf(release)}"><b>${release.version}</b>${timeHtml(release)}</a>`).join("\n")}
</nav>
</section>
<div class="releases container">
${RELEASES.map(releaseHtml).join("\n")}
</div>
</main>
${shell.footer}
</body>
</html>
`,
);

/** A release with only fixes has nothing to show, so the one before it stays. */
const shown = RELEASES.filter(({ features }) => features.length > 0);
const [front, ...earlier] = shown;
if (!front) throw new Error("releases.ts has no release with a feature");
const cards = front.features.filter(({ picture }) => picture).slice(0, 3);
const others = [
	...front.features.filter((feature) => !cards.includes(feature)),
	...front.more,
].slice(0, 6);

const whatsNew = `<div class="section-head"><h2 class="heading-section" id="new-title">New in ${front.version}</h2><a class="link" href="releases.html">All releases</a></div>
<ul class="card-grid news-cards">
${cards
	.map(
		(feature, index) =>
			`<li><a class="card card-link" href="releases.html#${idOf(front)}"><span class="news-media is-${PLATES[index % PLATES.length]}">${feature.picture ? imageHtml(feature.picture) : ""}</span><h3>${feature.title}</h3><p>${textHtml(feature.text)}</p></a></li>`,
	)
	.join("\n")}
</ul>
${moreHtml(others, "release-list news-list", "h3")}
<ul class="earlier">
${earlier
	.slice(0, 3)
	.map(
		(release) =>
			`<li><a href="releases.html#${idOf(release)}"><b>${release.version}</b><span>${release.features.map(({ title }) => title).join(", ")}</span>${ARROW}</a></li>`,
	)
	.join("\n")}
</ul>`;

const events = [...RELEASES]
	.reverse()
	.map(
		(
			release,
		) => `<li class="event" id="${idOf(release)}" data-reveal><i class="node" aria-hidden="true"></i>${timeHtml(release)}<h3>Anvil ${release.version}${release === latest ? ' <span class="tag">Latest</span>' : ""}</h3><p>${textHtml(release.summary)}</p>
${moreHtml([...release.features, ...release.more], "release-list", "h4")}
<a class="link" href="releases.html#${idOf(release)}">See it in pictures</a></li>`,
	)
	.join("\n");

/** Replaces what is between `<!-- name -->` and `<!-- /name -->`. */
async function fill(file: string, parts: Record<string, string>) {
	const path = join(SITE, file);
	let html = await Bun.file(path).text();
	for (const [name, part] of Object.entries(parts)) {
		const start = `<!-- ${name} -->`;
		const end = `<!-- /${name} -->`;
		const from = html.indexOf(start);
		const to = html.indexOf(end);
		if (from < 0 || to < from) throw new Error(`${file} has no ${start}`);
		html = html.slice(0, from + start.length) + part + html.slice(to);
	}
	await Bun.write(path, html);
}

await fill("index.html", {
	"newest release": `<a class="news" href="releases.html#${idOf(latest)}"><b>${latest.version} is out</b> <span>See what's new</span>${ARROW}</a>`,
	"new features": `\n${whatsNew}\n`,
});
await fill("roadmap.html", {
	"newest version": `Anvil ${latest.version} is the latest version`,
	releases: `\n${events}\n`,
});
console.log(`${RELEASES.length} releases, the landing page and the roadmap`);
