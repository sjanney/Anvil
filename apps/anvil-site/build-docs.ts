import { mkdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const SITE = import.meta.dir;
const REPO = join(SITE, "../..");
const GITHUB = "https://github.com/sjanney/Anvil";
const SITE_URL = "https://anvil-ide.vercel.app";
const TRAINING = "docs/anvil/training.md";

interface Page {
	slug: string;
	title: string;
	group: string;
	lead: string;
	file: string;
	/** Titles of the `##` sections to use. Without it, the page is the whole file. */
	sections?: string[];
	picture?: { name: string; plate: string; alt: string; sample?: boolean };
}

const PAGES: Page[] = [
	{
		slug: "index",
		title: "Getting started",
		group: "Start",
		lead: "Install Anvil, connect a coding agent and train a first model.",
		file: TRAINING,
		sections: ["Train a first model"],
	},
	{
		slug: "questions",
		title: "Questions",
		group: "Start",
		lead: "Short answers about hardware, data, agents and privacy.",
		file: "README.md",
	},
	{
		slug: "fine-tuning",
		title: "Fine-tuning",
		group: "Training",
		lead: "Train a LoRA adapter on top of an open model with your own examples.",
		file: TRAINING,
		sections: ["Fine-tune a model"],
		picture: {
			name: "fine-tune",
			plate: "tools",
			alt: "A fine-tune of SmolLM2-135M at its last step, with its training and validation loss curves.",
		},
	},
	{
		slug: "playground-and-evals",
		title: "Playground and evals",
		group: "Training",
		lead: "Compare a checkpoint with its base model, or score both on your own examples.",
		file: TRAINING,
		sections: ["Test a model"],
		picture: {
			name: "playground",
			plate: "foundry",
			alt: "The Playground. A fine-tuned model and its base model answer the same support ticket.",
		},
	},
	{
		slug: "models-and-datasets",
		title: "Models and datasets",
		group: "Training",
		lead: "Find open models and datasets, and check what fits on your machine.",
		file: TRAINING,
		sections: ["Models and datasets"],
		picture: {
			name: "models",
			plate: "chimneys",
			alt: "Qwen3 4B fits on one GPU with 9.99 GB of room to train.",
		},
	},
	{
		slug: "experiments",
		title: "Experiments",
		group: "Training",
		lead: "Set a goal and a budget, repeat each setup with new seeds, and get a verdict.",
		file: TRAINING,
		sections: ["Experiments"],
		picture: {
			name: "experiment",
			plate: "plan",
			alt: "An experiment with five setups and three seeds each. Embedding 24 is better than the baseline, and a table shows every seed.",
		},
	},
	{
		slug: "compare-runs",
		title: "Compare runs",
		group: "Training",
		lead: "See the curves, results and changed settings of several runs together.",
		file: TRAINING,
		sections: ["Compare runs"],
	},
	{
		slug: "managing-runs",
		title: "Managing runs",
		group: "Training",
		lead: "How runs wait, when Anvil stops them, and how to repeat or resume one.",
		file: TRAINING,
		sections: ["The queue", "Limits", "Repeat and resume"],
	},
	{
		slug: "share-a-result",
		title: "Share a result",
		group: "Training",
		lead: "Export a run, open one from another person, or upload it to Hugging Face.",
		file: TRAINING,
		sections: ["Share a result"],
	},
	{
		slug: "protected-test-sets",
		title: "Protected test sets",
		group: "Training",
		lead: "Keep the rows of a test set out of training data, and count how often it is used.",
		file: "docs/anvil/protected-sets.md",
	},
	{
		slug: "agents",
		title: "Training with an agent",
		group: "Agents",
		lead: "Let a coding agent start runs, read the results and choose the next step.",
		file: TRAINING,
		sections: ["Let an agent run it"],
		picture: {
			name: "agent-chat",
			plate: "chimneys",
			alt: "A chat with an agent. Its reply holds live cards for an eval and a training run.",
			sample: true,
		},
	},
	{
		slug: "agent-teams",
		title: "Agent teams",
		group: "Agents",
		lead: "One agent leads a large job, and each worker gets its own workspace and branch.",
		file: TRAINING,
		sections: ["Agent teams"],
		picture: {
			name: "teams",
			plate: "tools",
			alt: "A team with four tasks: one is done, one is in work, one is blocked and one waits.",
			sample: true,
		},
	},
	{
		slug: "audit",
		title: "Audit an agent loop",
		group: "Agents",
		lead: "Run the kept changes of a loop again, and see which ones hold up.",
		file: "docs/anvil/audit.md",
	},
	{
		slug: "referee-plugin",
		title: "Referee plugin",
		group: "Agents",
		lead: "Use the audit and protected test sets in Claude Code or Codex, without the app.",
		file: "docs/anvil/referee-plugin.md",
	},
	{
		slug: "command-line",
		title: "Command line",
		group: "Reference",
		lead: "The anvil commands that start, read, repeat and compare runs.",
		file: TRAINING,
		sections: ["From the command line"],
	},
	{
		slug: "your-own-script",
		title: "Your own script",
		group: "Reference",
		lead: "Run any training command from your project and show its results in Anvil.",
		file: TRAINING,
		sections: ["Your own script"],
	},
	{
		slug: "other-machines",
		title: "Other machines",
		group: "Reference",
		lead: "Train on your own machines over SSH, or on rented GPUs from Runpod or Baseten.",
		file: TRAINING,
		sections: ["Other machines"],
		picture: {
			name: "compute",
			plate: "plan",
			alt: "The Compute page: how busy two GPUs are, which run used which machine in the last two hours, and the machines you can add.",
			sample: true,
		},
	},
	{
		slug: "contributing",
		title: "Contributing",
		group: "Project",
		lead: "How to propose a change, run the checks and open a pull request.",
		file: "CONTRIBUTING.md",
	},
	{
		slug: "security",
		title: "Security policy",
		group: "Project",
		lead: "How to report a vulnerability, and what to know before you start a run.",
		file: "SECURITY.md",
	},
	{
		slug: "license",
		title: "MIT license",
		group: "Project",
		lead: "Anvil is free to use, modify and share.",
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
const escapeHtml = (text: string) => Bun.escapeHTML(text);

function splitSections(markdown: string): Map<string, string> {
	const sections = new Map<string, string>();
	for (const part of markdown.split(/^## /m).slice(1)) {
		const end = part.indexOf("\n");
		sections.set(part.slice(0, end).trim(), part.slice(end + 1).trim());
	}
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

function pictureHtml({ picture }: Page): string {
	if (!picture) return "";
	const caption = picture.sample
		? "\n<figcaption>This picture shows sample data.</figcaption>"
		: "";
	return `<figure class="docs-figure">
<div class="docs-stage is-${picture.plate}"><img class="window" src="../assets/${picture.name}.webp" alt="${escapeHtml(picture.alt)}" /></div>${caption}
</figure>
`;
}

function startHtml(): string {
	const cards = PAGES.filter(
		(page) => page.slug !== "index" && page.group !== "Project",
	).map(
		(page) =>
			`<li><a class="goal" href="${hrefOf(page)}"><h3>${page.title}</h3><p>${page.lead}</p></a></li>`,
	);
	return `<h2 id="all-guides">All guides</h2>
<ul class="goals">
${cards.join("\n")}
</ul>
`;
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

/** The header and the footer come from the roadmap page. */
async function readShell(root: string) {
	const html = await Bun.file(join(SITE, "roadmap.html")).text();
	const pick = (tag: string) => {
		const found = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))?.[0];
		if (!found) throw new Error(`roadmap.html has no <${tag}>`);
		return found
			.replaceAll(' aria-current="page"', "")
			.replace(
				/href="(?!https?:|#)(?:\.\/)?([^"]*)"/g,
				(_, path) => `href="${root}${path}"`,
			);
	};
	return { header: pick("header"), footer: pick("footer") };
}

const shell = await readShell("../");
shell.header = shell.header.replaceAll(
	'<a href="../docs/">Docs',
	'<a href="../docs/" aria-current="page">Docs',
);
mkdirSync(join(SITE, "docs"), { recursive: true });
for (const [index, page] of PAGES.entries()) {
	const content = await bodyOf(page);
	const body = page.slug === "index" ? `${content}${startHtml()}` : content;
	const source = `${GITHUB}/blob/main/${page.file}`;
	const url = `${SITE_URL}/docs/${page.slug === "index" ? "" : `${page.slug}.html`}`;
	await Bun.write(
		join(SITE, "docs", `${page.slug}.html`),
		`<!doctype html>
<!-- Made by build-docs.ts from ${page.file}. Edit that file instead. -->
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${page.title} | Anvil</title>
<meta name="description" content="${escapeHtml(page.lead)}" />
<meta name="theme-color" content="#f5f2ec" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${page.title} | Anvil" />
<meta property="og:description" content="${escapeHtml(page.lead)}" />
<meta property="og:url" content="${url}" />
<meta property="og:site_name" content="Anvil" />
<meta property="og:image" content="${SITE_URL}/assets/social-preview.png" />
<meta property="og:image:width" content="1280" />
<meta property="og:image:height" content="640" />
<meta property="og:image:alt" content="Anvil: train open models with Claude Code, Codex, and any coding agent" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="${url}" />
<link rel="icon" href="../favicon.ico" sizes="32x32" />
<link rel="icon" href="../assets/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="../apple-touch-icon.png" />
<link rel="preload" href="../assets/fonts/inter.woff2" as="font" type="font/woff2" crossorigin />
<link rel="stylesheet" href="../styles.css" />
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
${shell.header}
<div class="docs container">
<main class="docs-page" id="main">
<header class="docs-title">
<a class="docs-jump link" href="#docs-nav">All pages</a>
<h1>${page.title}</h1>
<p>${page.lead}</p>
${page.slug === "index" ? '<a class="button button-primary" href="../download.html">Download Anvil</a>\n' : ""}</header>
${pictureHtml(page)}<div class="prose">
${page.slug === "index" ? '<h2 id="train-a-first-model">Train a first model</h2>\n' : ""}${body}</div>
<p class="docs-source"><a class="link" href="${source}">View the source on GitHub</a></p>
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
