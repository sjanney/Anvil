import { timingSafeEqual } from "node:crypto";
import {
	ORGANIZATION_HEADER,
	TELEMETRY_HEADER,
} from "@superset/shared/constants";
import { matchRoute, type RouteEntry } from "../route-table";

export const SESSION_PATH = "/anvil/local/session";
export const HEALTH_PATH = "/anvil/local/health";
export const SECRET_HEADER = "x-anvil-local-secret";

type RouteHandler = (
	request: Request,
	context: { params: Promise<Record<string, string | string[]>> },
) => Response | Promise<Response>;

export interface LocalServerOptions {
	port: number;
	routes: RouteEntry[];
	allowedOrigins: string[];
	sessionSecret: string;
	createSession: () => Promise<{ token: string; expiresAt: string }>;
	loadRoute?: (file: string) => Promise<Record<string, unknown>>;
}

function corsHeaders(origin: string | null): Headers {
	const headers = new Headers();
	headers.set("Vary", "Origin");
	if (origin) {
		headers.set("Access-Control-Allow-Origin", origin);
		headers.set("Access-Control-Allow-Credentials", "true");
	}
	headers.set(
		"Access-Control-Allow-Methods",
		"GET, POST, PUT, PATCH, DELETE, OPTIONS",
	);
	headers.set(
		"Access-Control-Allow-Headers",
		`Content-Type, Authorization, x-trpc-source, trpc-accept, x-superset-client, ${ORGANIZATION_HEADER}, ${TELEMETRY_HEADER}`,
	);
	headers.set("Access-Control-Expose-Headers", "ETag");
	return headers;
}

function withHeaders(response: Response, extra: Headers): Response {
	const headers = new Headers(response.headers);
	extra.forEach((value, key) => {
		if (key === "vary" && headers.has(key)) {
			headers.append(key, value);
		} else {
			headers.set(key, value);
		}
	});
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

function secretMatches(given: string | null, expected: string): boolean {
	if (!given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** Builds the fetch handler: CORS, the local session endpoint, then the API's own route handlers. */
export function createFetchHandler(options: LocalServerOptions) {
	const loadRoute =
		options.loadRoute ??
		((file: string) => import(file) as Promise<Record<string, unknown>>);
	return async (request: Request): Promise<Response> => {
		const url = new URL(request.url);
		const expectedHost = new URL(`http://127.0.0.1:${options.port}`).host;
		const host = request.headers.get("host") ?? url.host;
		const origin = request.headers.get("origin");
		if (
			(options.port !== 0 && host !== expectedHost) ||
			(origin && !options.allowedOrigins.includes(origin))
		) {
			return new Response(null, { status: 403 });
		}

		const cors = corsHeaders(origin);
		if (request.method === "OPTIONS")
			return new Response(null, { status: 204, headers: cors });
		const { pathname } = url;

		if (pathname === HEALTH_PATH) return Response.json({ ok: true });
		if (pathname === SESSION_PATH) {
			if (request.method !== "POST") return new Response(null, { status: 405 });
			if (
				!secretMatches(
					request.headers.get(SECRET_HEADER),
					options.sessionSecret,
				)
			) {
				return new Response(null, { status: 401 });
			}
			return Response.json(await options.createSession(), {
				headers: { "Cache-Control": "no-store" },
			});
		}

		try {
			const match = matchRoute(options.routes, pathname);
			if (!match)
				return withHeaders(new Response("Not found", { status: 404 }), cors);
			const route = await loadRoute(match.file);
			const handler = (route[request.method] ??
				(request.method === "HEAD" ? route.GET : undefined)) as
				| RouteHandler
				| undefined;
			if (!handler)
				return withHeaders(new Response(null, { status: 405 }), cors);
			const response = await handler(request, {
				params: Promise.resolve(match.params),
			});
			return withHeaders(response, cors);
		} catch (error) {
			console.error(
				`[anvil-local] ${request.method} ${pathname} failed:`,
				error,
			);
			return withHeaders(new Response("Internal error", { status: 500 }), cors);
		}
	};
}

export function startLocalServer(options: LocalServerOptions) {
	return Bun.serve({
		hostname: "127.0.0.1",
		port: options.port,
		idleTimeout: 255,
		fetch: createFetchHandler(options),
	});
}
