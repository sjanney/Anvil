import { expect, test } from "bun:test";
import { startupProblem } from "./startup-problem";

const place = { port: 4791, dataDir: "/data" };

test("says what to do about a busy port and a second copy", () => {
	const problem = (code: string) =>
		startupProblem(Object.assign(new Error("no"), { code }), place);
	expect(problem("EADDRINUSE")).toContain("ANVIL_LOCAL_PORT=4792");
	expect(problem("ELOCKED")).toContain("Another copy of Anvil");
	expect(startupProblem(new Error("no"), place)).toBeNull();
});
