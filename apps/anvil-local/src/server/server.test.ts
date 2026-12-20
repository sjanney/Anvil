import { describe, expect, test } from "bun:test";
import type { RouteEntry } from "../route-table";
import { createFetchHandler, SECRET_HEADER, SESSION_PATH } from "./server";

const routes: RouteEntry[] = [
	{
		file: "items",
		segments: [
			{ kind: "static", value: "items" },
			{ kind: "param", name: "id" },
		],
	},
];
const handler = createFetchHandler({
	port: 4791,
	routes,
	allowedOrigins: ["http://localhost:3025"],
	sessionSecret: "secret-value",
	createSession: async () => ({
		token: "t",
		expiresAt: "2030-01-01T00:00:00.000Z",
	}),
	loadRoute: async () => ({
		GET: async (
			_req: Request,
			ctx: { params: Promise<Record<string, string>> },
		) => Response.json(await ctx.params),
	}),
});
const url = (path: string) => `http://127.0.0.1:4791${path}`;

describe("local server", () => {
	test("calls the route handler with its params and adds CORS for the desktop", async () => {
		const response = await handler(
			new Request(url("/items/42"), {
				headers: { origin: "http://localhost:3025" },
			}),
		);
		expect(await response.json()).toEqual({ id: "42" });
		expect(response.headers.get("access-control-allow-origin")).toBe(
			"http://localhost:3025",
		);
	});

	test("rejects requests from another origin", async () => {
		const response = await handler(
			new Request(url("/items/1"), {
				headers: { origin: "https://evil.example" },
			}),
		);
		expect(response.status).toBe(403);
	});

	test("rejects a non-loopback Host header", async () => {
		const response = await handler(
			new Request(url("/items/1"), { headers: { host: "anvil.invalid" } }),
		);
		expect(response.status).toBe(403);
	});

	test("hands out a session only with the machine secret", async () => {
		const denied = await handler(
			new Request(url(SESSION_PATH), { method: "POST" }),
		);
		expect(denied.status).toBe(401);
		const wrong = await handler(
			new Request(url(SESSION_PATH), {
				method: "POST",
				headers: { [SECRET_HEADER]: "nope" },
			}),
		);
		expect(wrong.status).toBe(401);
		const granted = await handler(
			new Request(url(SESSION_PATH), {
				method: "POST",
				headers: { [SECRET_HEADER]: "secret-value" },
			}),
		);
		expect(await granted.json()).toEqual({
			token: "t",
			expiresAt: "2030-01-01T00:00:00.000Z",
		});
	});

	test("answers 405 for a method the route does not export", async () => {
		const response = await handler(
			new Request(url("/items/1"), { method: "DELETE" }),
		);
		expect(response.status).toBe(405);
	});
});
