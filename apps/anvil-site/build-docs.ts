import { mkdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import {
	GITHUB,
	headHtml,
	pictureSize,
	REPO,
	readShell,
	SITE,
	SITE_URL,
} from "./page";

const TRAINING = "docs/anvil/training.md";

interface Page {
	slug: string;
	title: string;
	group: string;
	lead: string;
	file: string;
	/** Titles of the `##` sections to use. Without it, the page is the whole file. */
	sections?: string[];
	/** For the card of a page that has no picture. */
	command?: string;
}

const PAGES: Page[] = [
	{
		slug: "index",
		title: "Getting started",
		group: "Start",
		lead: "From downloading Anvil to a model you trained yourself, in four steps.",
		file: TRAINING,
		sections: ["Train a first model"],
	},
	{
		slug: "questions",
		title: "Questions",
		group: "Start",
		lead: "The things people usually want to know, about hardware, data, agents and privacy.",
		file: "README.md",
	},
	{
		slug: "fine-tuning",
		title: "Fine-tuning",
		group: "Training",
		lead: "Teach an open model your own examples, even on an ordinary computer.",
		file: TRAINING,
		sections: ["Fine-tune a model"],
	},
	{
		slug: "playground-and-evals",
		title: "Playground and evals",
		group: "Training",
		lead: "Talk to your model next to the one it came from, or score both on your own examples.",
		file: TRAINING,
		sections: ["Test a model"],
	},
	{
		slug: "models-and-datasets",
		title: "Models and datasets",
		group: "Training",
		lead: "Find an open model and some data, and check what fits on your machine.",
		file: TRAINING,
		sections: ["Models and datasets"],
	},
	{
		slug: "experiments",
		title: "Experiments",
		group: "Training",
		lead: "Find out if an idea really helps, or if you just got lucky.",
		file: TRAINING,
		sections: ["Experiments"],
	},
	{
		slug: "compare-runs",
		title: "Compare runs",
		group: "Training",
		lead: "Put a few runs side by side and see what made the difference.",
		file: TRAINING,
		sections: ["Compare runs"],
	},
	{
		slug: "managing-runs",
		title: "Managing runs",
		group: "Training",
		lead: "Find a run again, see what needs you, set limits, and repeat or resume a run.",
		file: TRAINING,
		sections: ["Find a run", "The queue", "Limits", "Repeat and resume"],
	},
	{
		slug: "share-a-result",
		title: "Share a result",
		group: "Training",
		lead: "Let someone else check your result, or check theirs.",
		file: TRAINING,
		sections: ["Share a result"],
	},
	{
		slug: "protected-test-sets",
		title: "Protected test sets",
		group: "Training",
		lead: "Make sure your model never trains on its own exam.",
		file: "docs/anvil/protected-sets.md",
		command: "anvil protect",
	},
	{
		slug: "agents",
		title: "Training with an agent",
		group: "Agents",
		lead: "Let your coding agent start runs, read the results and work out what to try next.",
		file: TRAINING,
		sections: ["Let an agent run it"],
	},
	{
		slug: "agent-teams",
		title: "Agent teams",
		group: "Agents",
		lead: "When a job is too big for one agent, let it lead a few others.",
		file: TRAINING,
		sections: ["Agent teams"],
	},
	{
		slug: "audit",
		title: "Audit an agent loop",
		group: "Agents",
		lead: "Your agent says it found some wins. Run them again and see which ones hold up.",
		file: "docs/anvil/audit.md",
		command: "anvil audit",
	},
	{
		slug: "referee-plugin",
		title: "Referee plugin",
		group: "Agents",
		lead: "The audit and protected test sets inside Claude Code or Codex, without the app.",
		file: "docs/anvil/referee-plugin.md",
		command: "/plugin install",
	},
	{
		slug: "command-line",
		title: "Command line",
		group: "Reference",
		lead: "Everything you can do with runs from a terminal.",
		file: TRAINING,
		sections: ["From the command line"],
		command: "anvil run",
	},
	{
		slug: "your-own-script",
		title: "Your own script",
		group: "Reference",
		lead: "Already have a training script? Run it in Anvil and get the charts.",
		file: TRAINING,
		sections: ["Your own script"],
		command: "python3 train.py",
	},
	{
		slug: "other-machines",
		title: "Other machines",
		group: "Reference",
		lead: "Train on a bigger computer over SSH, or rent a GPU from Runpod or Baseten.",
		file: TRAINING,
		sections: ["Other machines"],
	},
	{
		slug: "themes",
		title: "Themes",
		group: "Reference",
		lead: "Change the colors of the app, the terminal and the editor, or make a theme of your own.",
		file: "docs/anvil/themes.md",
	},
	{
		slug: "contributing",
		title: "Contributing",
		group: "Project",
		lead: "Want to help? Here's how to make a change, run the checks and open a pull request.",
		file: "CONTRIBUTING.md",
	},
	{
		slug: "security",
		title: "Security policy",
		group: "Project",
		lead: "Found a security problem? Here's how to tell us privately, and what to know before you start a run.",
		file: "SECURITY.md",
	},
	{
		slug: "license",
		title: "MIT license",
		group: "Project",
		lead: "Anvil is yours to use, change and share.",
		file: "LICENSE.md",
	},
];

const read = (path: string) => Bun.file(join(REPO, path)).text();
const hrefOf = (page: Page) =>
	page.slug === "index" ? "./" : `${page.slug}.html`;
const anchorOf = (heading: string) =>
	heading
		.toLowerCase()
		.replace(/[^\w\- ]/g, "")
		.replaceAll(" ", "-");

function splitSections(markdown: string): Map<string, string> {
	const sections = new Map<string, string>();
	let title = "";
	let isCode = false;
	for (const line of markdown.split("\n")) {
		if (line.startsWith("```")) isCode = !isCode;
		if (!isCode && line.startsWith("## ")) {
			title = line.slice(3).trim();
			sections.set(title, "");
		} else if (title) sections.set(title, `${sections.get(title)}${line}\n`);
	}
	for (const [name, text] of sections) sections.set(name, text.trim());
	return sections;
}

/** Links between the Markdown files become links between pages, or go to GitHub. */
function resolveLink(href: string, from: Page): string {
	if (/^(https?:|mailto:)/.test(href)) return href;
	const [path = "", anchor] = href.split("#");
	if (!path && !from.sections) return href;
	const file = path ? normalize(join(dirname(from.file), path)) : from.file;
	const inFile = PAGES.filter((page) => page.file === file);
	const page = anchor
		? inFile.find((candidate) =>
				candidate.sections?.some((title) => anchorOf(title) === anchor),
			)
		: inFile.find((candidate) => !candidate.sections);
	if (page) {
		const isPart = page.sections && page.sections.length > 1;
		return hrefOf(page) + (isPart ? `#${anchor}` : "");
	}
	return `${GITHUB}/blob/main/${file}${anchor ? `#${anchor}` : ""}`;
}

function toHtml(markdown: string, page: Page): string {
	return Bun.markdown
		.html(markdown, { headings: { ids: true }, autolinks: { url: true } })
		.replace(
			/<a href="([^"]+)"/g,
			(_, href) => `<a class="link" href="${resolveLink(href, page)}"`,
		)
		.replace(
			/<blockquote>\s*<p>\[!(?:NOTE|WARNING)\]\s*([\s\S]*?)<\/blockquote>/g,
			'<aside class="note"><p>$1</aside>',
		)
		.replace(/<code>[^<]*<\/code>/g, (code) =>
			code
				.replaceAll("[", "&#91;")
				.replace(/--[\w-]+/g, '<span class="flag">$&</span>'),
		)
		.replaceAll("<pre>", '<pre class="command" tabindex="0">')
		.replaceAll("<table>", '<div class="table-scroll"><table>')
		.replaceAll("</table>", "</table></div>");
}

function questionsHtml(readme: string, page: Page): string {
	const questions = [
		...readme.matchAll(
			/<details>\s*<summary>(.+?)<\/summary>\s*<br \/>([\s\S]*?)<\/details>/g,
		),
	];
	return questions
		.map(
			([, question = "", answer = ""]) =>
				`<details class="question" id="${anchorOf(question)}"><summary>${question}</summary>\n${toHtml(answer.trim(), page)}</details>`,
		)
		.join("\n");
}

async function bodyOf(page: Page): Promise<string> {
	const markdown = await read(page.file);
	if (page.slug === "questions") return questionsHtml(markdown, page);
	if (page.slug === "license") {
		const text = markdown.replace(/^MIT License\s+/, "");
		return toHtml(text.replace(/^(Copyright .+)$/gm, "$1  "), page);
	}
	if (!page.sections) return toHtml(markdown.replace(/^# .+\n/, ""), page);
	const sections = splitSections(markdown);
	const parts = page.sections.map((title) => {
		const section = sections.get(title);
		if (!section) throw new Error(`${page.file} has no section "${title}"`);
		return { title, section };
	});
	if (parts.length > 1)
		return toHtml(
			parts.map((part) => `## ${part.title}\n\n${part.section}`).join("\n\n"),
			page,
		);
	return toHtml(
		parts.map((part) => part.section.replace(/^### /gm, "## ")).join(""),
		page,
	);
}

const PLATES = ["tools", "foundry", "chimneys", "plan"];

/** A picture that stands alone in the Markdown. Its title is the caption. */
function addFigures(html: string): string {
	let count = 0;
	const result = html.replace(
		/<p>(<img [^>]*>)<\/p>/g,
		(whole: string, image: string) => {
			const path = image.match(
				/src="[^"]*anvil-site\/assets\/([^"]+)\.webp"/,
			)?.[1];
			if (!path) return whole;
			const alt = image.match(/alt="([^"]*)"/)?.[1] ?? "";
			const caption = image.match(/title="([^"]*)"/)?.[1];
			const file = `../assets/${path}.webp`;
			const plate = PLATES[count % PLATES.length];
			const loading = count === 0 ? "" : ' loading="lazy"';
			count += 1;
			return `<figure class="docs-figure">
<div class="docs-stage is-${plate}"><a class="zoom" href="${file}"><img class="window" src="${file}" ${pictureSize(path)}${loading} alt="${alt}" /></a></div>
${caption ? `<figcaption>${caption}</figcaption>\n` : ""}</figure>`;
		},
	);
	if (result.includes('src="../../'))
		throw new Error("A picture needs an empty line above and below it");
	return result;
}

function cardHtml(page: Page, body: string): string {
	const picture = body.match(/<img class="window" src="([^"]+)"/)?.[1];
	if (!picture && !page.command)
		throw new Error(`${page.slug} needs a picture or a command for its card`);
	const preview = picture
		? `<img src="${picture}" loading="lazy" alt="" />`
		: `<code>${page.command}</code>`;
	return `<li><a class="guide" href="${hrefOf(page)}"><span class="guide-media${picture ? "" : " is-command"}">${preview}</span><h3>${page.title}</h3><p>${page.lead}</p></a></li>`;
}

function guidesHtml(bodies: Map<Page, string>): string {
	return [
		["Training", "Training guides"],
		["Agents", "Agent guides"],
		["Reference", "Reference"],
	]
		.map(([group, title = ""]) => {
			const cards = PAGES.filter((page) => page.group === group).map((page) =>
				cardHtml(page, bodies.get(page) ?? ""),
			);
			return `<h2 id="${anchorOf(title)}">${title}</h2>
<ul class="guides">
${cards.join("\n")}
</ul>
`;
		})
		.join("");
}

interface Entry {
	href: string;
	page: string;
	heading: string;
	text: string;
}

const textOf = (html: string) =>
	html
		.replace(/<[^>]+>/g, " ")
		.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
		.replaceAll("&quot;", '"')
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&")
		.replace(/\s+/g, " ")
		.trim();

/** One entry for each heading, so that a result opens at the right place. */
function searchEntries(page: Page, body: string): Entry[] {
	const [start = "", ...parts] = `\n${body}`.split(
		/(?=<h[23] id="|<details class="question" id=")/,
	);
	const entries = parts.map((part) => {
		const [opening = "", id = "", heading = ""] =
			part.match(
				/<(?:h[23]|details class="question") id="([^"]+)">(?:<summary>)?(.*?)<\/(?:h[23]|summary)>/,
			) ?? [];
		return {
			href: `${hrefOf(page)}#${id}`,
			page: page.title,
			heading: textOf(heading),
			text: textOf(part.slice(opening.length)),
		};
	});
	return [
		{
			href: hrefOf(page),
			page: page.title,
			heading: "",
			text: textOf(`${page.lead} ${start}`),
		},
		...entries,
	];
}

function navHtml(current: Page): string {
	const groups = [...new Set(PAGES.map((page) => page.group))];
	return groups
		.map((group) => {
			const links = PAGES.filter((page) => page.group === group).map(
				(page) =>
					`<a href="${hrefOf(page)}"${page === current ? ' aria-current="page"' : ""}>${page.title}</a>`,
			);
			return `<h2>${group}</h2>\n${links.join("\n")}`;
		})
		.join("\n");
}

function contentsHtml(body: string): string {
	const headings = [...body.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)];
	if (headings.length < 3) return "";
	const links = headings.map(
		([, id, title]) => `<a href="#${id}">${title}</a>`,
	);
	return `<nav class="docs-contents" aria-label="On this page">
<h2>On this page</h2>
${links.join("\n")}
</nav>`;
}

function pagerHtml(index: number): string {
	const link = (page: Page | undefined, label: string) =>
		page
			? `<a href="${hrefOf(page)}"><span class="muted">${label}</span>${page.title}</a>`
			: "<span></span>";
	return `<nav class="docs-pager" aria-label="Next and previous page">
${link(PAGES[index - 1], "Previous")}
${link(PAGES[index + 1], "Next")}
</nav>`;
}

const shell = await readShell("../", "docs/");
mkdirSync(join(SITE, "docs"), { recursive: true });
const bodies = new Map<Page, string>();
for (const page of PAGES) bodies.set(page, addFigures(await bodyOf(page)));

for (const [index, page] of PAGES.entries()) {
	const isStart = page.slug === "index";
	const body = `${bodies.get(page)}${isStart ? guidesHtml(bodies) : ""}`;
	const file = isStart ? "" : `${page.slug}.html`;
	await Bun.write(
		join(SITE, "docs", `${page.slug}.html`),
		`<!doctype html>
<!-- Made by build-docs.ts from ${page.file}. Edit that file instead. -->
<html lang="en">
${headHtml({ title: page.title, description: page.lead, path: `docs/${file}`, root: "../", script: "docs.js" })}
<body>
<a class="skip-link" href="#main">Skip to content</a>
${shell.header}
<div class="docs container">
<main class="docs-page" id="main">
<search class="docs-search" hidden>
<label class="visually-hidden" for="docs-query">Search the docs</label>
<input id="docs-query" type="search" placeholder="Search the docs" autocomplete="off" spellcheck="false" />
<ul class="docs-results" hidden></ul>
<p class="visually-hidden" aria-live="polite"></p>
</search>
<header class="docs-title">
<a class="docs-jump link" href="#docs-nav">All pages</a>
<p class="docs-group">${page.group}</p>
<h1>${page.title}</h1>
<p>${page.lead}</p>
${isStart ? '<a class="button button-primary" href="../download.html">Download Anvil</a>\n' : ""}</header>
<div class="prose">
${body}</div>
<p class="docs-source"><a class="link" href="${GITHUB}/blob/main/${page.file}">View the source on GitHub</a></p>
${pagerHtml(index)}
</main>
<nav class="docs-nav" id="docs-nav" aria-label="Documentation">
${navHtml(page)}
</nav>
${contentsHtml(body)}
</div>
${shell.footer}
</body>
</html>
`,
	);
}
await Bun.write(
	join(SITE, "docs", "search.json"),
	`${JSON.stringify(
		PAGES.flatMap((page) => searchEntries(page, bodies.get(page) ?? "")),
		null,
		"\t",
	)}\n`,
);

// Any path can lead to this page, so its links start at the root of the site.
const rootShell = await readShell("/");
await Bun.write(
	join(SITE, "404.html"),
	`<!doctype html>
<!-- Made by build-docs.ts. Edit that file instead. -->
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Page not found | Anvil</title>
<meta name="robots" content="noindex" />
<meta name="theme-color" content="#f5f2ec" />
<link rel="icon" href="/favicon.ico" sizes="32x32" />
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml" />
<link rel="stylesheet" href="/styles.css" />
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
${rootShell.header}
<main class="not-found container" id="main">
<h1>Page not found</h1>
<p>This page doesn't exist, or it has moved.</p>
<div class="actions"><a class="button button-primary" href="/">Go to the home page</a><a class="button button-secondary" href="/docs/">Read the docs</a></div>
</main>
${rootShell.footer}
</body>
</html>
`,
);

const paths = [
	"",
	"download.html",
	"releases.html",
	"roadmap.html",
	"blog/",
	...[...new Bun.Glob("*.html").scanSync(join(SITE, "blog"))]
		.filter((name) => name !== "index.html")
		.sort()
		.map((name) => `blog/${name}`),
	...PAGES.map(({ slug }) => `docs/${slug === "index" ? "" : `${slug}.html`}`),
];
await Bun.write(
	join(SITE, "sitemap.xml"),
	`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `<url><loc>${SITE_URL}/${path}</loc></url>`).join("\n")}
</urlset>
`,
);
console.log(`${PAGES.length} docs pages, 404.html and sitemap.xml`);
