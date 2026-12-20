import { readdirSync, statSync } from "node:fs";
import path from "node:path";

type Segment =
	| { kind: "static"; value: string }
	| { kind: "param"; name: string }
	| { kind: "catchAll"; name: string; optional: boolean };

export interface RouteEntry {
	file: string;
	segments: Segment[];
}

export interface RouteMatch {
	file: string;
	params: Record<string, string | string[]>;
}

function parseSegment(folder: string): Segment | null {
	if (folder.startsWith("(") && folder.endsWith(")")) return null;
	const optional = folder.match(/^\[\[\.\.\.(.+)\]\]$/);
	if (optional?.[1])
		return { kind: "catchAll", name: optional[1], optional: true };
	const catchAll = folder.match(/^\[\.\.\.(.+)\]$/);
	if (catchAll?.[1])
		return { kind: "catchAll", name: catchAll[1], optional: false };
	const param = folder.match(/^\[(.+)\]$/);
	if (param?.[1]) return { kind: "param", name: param[1] };
	return { kind: "static", value: folder };
}

/** Every `route.ts` under a Next app directory, as URL segments. */
export function scanRoutes(appDir: string): RouteEntry[] {
	const routes: RouteEntry[] = [];
	const walk = (dir: string, segments: Segment[]) => {
		for (const name of readdirSync(dir)) {
			const full = path.join(dir, name);
			if (statSync(full).isDirectory()) {
				const segment = parseSegment(name);
				walk(full, segment ? [...segments, segment] : segments);
			} else if (name === "route.ts") {
				routes.push({ file: full, segments });
			}
		}
	};
	walk(appDir, []);
	return routes.sort((a, b) => rank(b) - rank(a));
}

/** Static segments win over params, and params over catch-alls, as in Next. */
function rank(route: RouteEntry): number {
	let score = 0;
	for (const segment of route.segments) {
		score =
			score * 4 +
			(segment.kind === "static" ? 3 : segment.kind === "param" ? 2 : 1);
	}
	return score * 64 + route.segments.length;
}

export function matchRoute(
	routes: RouteEntry[],
	pathname: string,
): RouteMatch | null {
	const parts = pathname
		.split("/")
		.filter(Boolean)
		.map((part) => decodeURIComponent(part));
	for (const route of routes) {
		const params = matchSegments(route.segments, parts);
		if (params) return { file: route.file, params };
	}
	return null;
}

function matchSegments(
	segments: Segment[],
	parts: string[],
): Record<string, string | string[]> | null {
	const params: Record<string, string | string[]> = {};
	for (let i = 0; i < segments.length; i++) {
		const segment = segments[i] as Segment;
		if (segment.kind === "catchAll") {
			const rest = parts.slice(i);
			if (rest.length === 0 && !segment.optional) return null;
			if (rest.length > 0) params[segment.name] = rest;
			return params;
		}
		const part = parts[i];
		if (part === undefined) return null;
		if (segment.kind === "static" && segment.value !== part) return null;
		if (segment.kind === "param") params[segment.name] = part;
	}
	return segments.length === parts.length ? params : null;
}
