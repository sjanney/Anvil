import { readFileSync } from "node:fs";
import { join } from "node:path";

export const SITE = import.meta.dir;
export const REPO = join(SITE, "../..");
export const GITHUB = "https://github.com/sjanney/Anvil";
export const SITE_URL = "https://anvil-ide.vercel.app";

/** Vercel serves this file. The pages written by hand have the same line. */
const VISITOR_COUNT = `<script src="/_vercel/insights/script.js" defer></script>`;

export const escapeHtml = (text: string) => Bun.escapeHTML(text);

/** The size of a WebP picture in pixels. */
function pixelsOf(file: string): [number, number] {
	const bytes = readFileSync(file);
	const kind = bytes.toString("latin1", 12, 16);
	if (kind === "VP8 ")
		return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
	if (kind === "VP8L") {
		const bits = bytes.readUInt32LE(21);
		return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
	}
	if (kind === "VP8X")
		return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
	throw new Error(`${file} is not a WebP picture`);
}

/** Captures have two pixels for each point, so half of the size shows them sharp. */
export function pictureSize(name: string): string {
	const [width, height] = pixelsOf(join(SITE, "assets", `${name}.webp`));
	const half = Math.round(width / 2);
	return `width="${half}" height="${Math.round(height / 2)}" style="--width: ${half}px"`;
}

/** The header and the footer come from the roadmap page. */
export async function readShell(root: string, current?: string) {
	const html = await Bun.file(join(SITE, "roadmap.html")).text();
	const pick = (tag: string) => {
		const found = html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))?.[0];
		if (!found) throw new Error(`roadmap.html has no <${tag}>`);
		return found
			.replaceAll(' aria-current="page"', "")
			.replace(
				/href="(?!https?:|#)(?:\.\/)?([^"]*)"/g,
				(_, path) =>
					`href="${root}${path}"${tag === "header" && path === current ? ' aria-current="page"' : ""}`,
			);
	};
	return { header: pick("header"), footer: pick("footer") };
}

interface Head {
	title: string;
	description: string;
	/** The address of the page, from the root of the site. */
	path: string;
	/** From the page to the root of the site. */
	root: string;
	script?: string;
}

export function headHtml({ title, description, path, root, script }: Head) {
	const text = escapeHtml(description);
	return `<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} | Anvil</title>
<meta name="description" content="${text}" />
<meta name="theme-color" content="#f5f2ec" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${title} | Anvil" />
<meta property="og:description" content="${text}" />
<meta property="og:url" content="${SITE_URL}/${path}" />
<meta property="og:site_name" content="Anvil" />
<meta property="og:image" content="${SITE_URL}/assets/social-preview.png" />
<meta property="og:image:width" content="1280" />
<meta property="og:image:height" content="640" />
<meta property="og:image:alt" content="Anvil: train open models with Claude Code, Codex, and any coding agent" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="${SITE_URL}/${path}" />
<link rel="icon" href="${root}favicon.ico" sizes="32x32" />
<link rel="icon" href="${root}assets/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="${root}apple-touch-icon.png" />
<link rel="preload" href="${root}assets/fonts/inter.woff2" as="font" type="font/woff2" crossorigin />
<link rel="stylesheet" href="${root}styles.css" />
${script ? `<script src="${root}${script}" defer></script>\n` : ""}${VISITOR_COUNT}
</head>`;
}
