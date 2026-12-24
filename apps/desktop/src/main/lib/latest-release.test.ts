import { describe, expect, test } from "bun:test";
import { findNewerRelease } from "./latest-release";

const answer = (body: unknown, status = 200) =>
	findNewerRelease("2.0.22", async () => Response.json(body, { status }));
const release = (tag_name: string, extra = {}) => ({
	tag_name,
	draft: false,
	prerelease: false,
	...extra,
});

describe("findNewerRelease", () => {
	test("finds a newer release, comparing numbers and not text", async () => {
		expect(await answer(release("desktop-v2.0.23"))).toBe("2.0.23");
		expect(await answer(release("desktop-v2.0.100"))).toBe("2.0.100");
	});

	test("ignores the same and older versions", async () => {
		expect(await answer(release("desktop-v2.0.22"))).toBeNull();
		expect(await answer(release("desktop-v2.0.9"))).toBeNull();
	});

	test("ignores releases that are not a published desktop version", async () => {
		expect(await answer(release("cli-v3.0.0"))).toBeNull();
		expect(await answer(release("desktop-v3.0.0/../../evil"))).toBeNull();
		expect(
			await answer(release("desktop-v3.0.0", { prerelease: true })),
		).toBeNull();
	});

	test("reports no update before the first release, and fails on an error", async () => {
		expect(await answer({ message: "Not Found" }, 404)).toBeNull();
		expect(answer({}, 403)).rejects.toThrow("403");
	});
});
