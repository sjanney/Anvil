import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { matchRoute, scanRoutes } from "./route-table";

const app = mkdtempSync(path.join(tmpdir(), "anvil-routes-"));
for (const dir of [
	"api/trpc/[trpc]",
	"api/auth/[...all]",
	"api/auth/desktop/connect",
	"(marketing)/about",
	"docs/[[...slug]]",
	".well-known/mcp",
]) {
	mkdirSync(path.join(app, dir), { recursive: true });
	writeFileSync(path.join(app, dir, "route.ts"), "");
}
const routes = scanRoutes(app);
afterAll(() => rmSync(app, { recursive: true, force: true }));

const fileOf = (pathname: string) =>
	matchRoute(routes, pathname)?.file.slice(app.length);

describe("route table", () => {
	test("matches params and catch-alls", () => {
		expect(matchRoute(routes, "/api/trpc/user.me,task.list")?.params).toEqual({
			trpc: "user.me,task.list",
		});
		expect(matchRoute(routes, "/api/auth/get-session")?.params).toEqual({
			all: ["get-session"],
		});
	});

	test("prefers a static route over a catch-all", () => {
		expect(fileOf("/api/auth/desktop/connect")).toBe(
			"/api/auth/desktop/connect/route.ts",
		);
	});

	test("drops route groups and allows an empty optional catch-all", () => {
		expect(fileOf("/about")).toBe("/(marketing)/about/route.ts");
		expect(matchRoute(routes, "/docs")?.params).toEqual({});
		expect(fileOf("/.well-known/mcp")).toBe("/.well-known/mcp/route.ts");
	});

	test("returns null for an unknown path", () => {
		expect(matchRoute(routes, "/nope")).toBeNull();
	});
});
