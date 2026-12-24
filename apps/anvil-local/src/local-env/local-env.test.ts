import { afterEach, describe, expect, test } from "bun:test";
import {
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildLocalEnv, loadOrCreateSecrets } from "./local-env";

let dir: string | undefined;
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

describe("local env", () => {
	test("generates secrets once and keeps them private", () => {
		dir = mkdtempSync(path.join(tmpdir(), "anvil-local-"));
		const first = loadOrCreateSecrets(dir);
		expect(first.BETTER_AUTH_SECRET.length).toBeGreaterThan(30);
		expect(loadOrCreateSecrets(dir)).toEqual(first);
		expect(statSync(path.join(dir, "secrets.json")).mode & 0o777).toBe(0o600);
	});

	test("replaces a damaged file and keeps it beside the new one", () => {
		dir = mkdtempSync(path.join(tmpdir(), "anvil-local-"));
		const file = path.join(dir, "secrets.json");
		writeFileSync(file, '{"BETTER_AUTH_SECRET": "ab', { mode: 0o600 });
		const secrets = loadOrCreateSecrets(dir);
		expect(secrets.BETTER_AUTH_SECRET.length).toBeGreaterThan(30);
		expect(loadOrCreateSecrets(dir)).toEqual(secrets);

		const files = readdirSync(dir).sort();
		expect(files).toEqual([
			"secrets.json",
			expect.stringMatching(/^secrets\.json\.damaged-\d+$/),
		]);
		const aside = path.join(dir, files[1] as string);
		expect(readFileSync(aside, "utf8")).toBe('{"BETTER_AUTH_SECRET": "ab');
		for (const kept of [file, aside]) {
			expect(statSync(kept).mode & 0o777).toBe(0o600);
		}
	});

	test("points every service URL at the local server and the database at PGlite", () => {
		dir = mkdtempSync(path.join(tmpdir(), "anvil-local-"));
		const env = buildLocalEnv({ dataDir: dir, port: 4791 });
		expect(env.NEXT_PUBLIC_API_URL).toBe("http://127.0.0.1:4791");
		expect(env.ANVIL_PGLITE_DIR).toBe(path.join(dir, "db"));
		expect(env.STRIPE_SECRET_KEY).toBe("anvil-local-unused");
	});
});
