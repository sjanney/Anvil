import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import cliConfig from "../../../cli.config";

// ANVIL: lib/anvil-unavailable.test.ts covers what `update` does here.

// Release binaries get SUPERSET_CLI_CHANNEL via build-time define replacement,
// not runtime env — assert that wiring statically so a regression can't slip
// past the runtime-env tests above.
describe("channel build wiring", () => {
	test("cli.config.ts bakes SUPERSET_CLI_CHANNEL, defaulting to standalone", () => {
		expect(cliConfig.define?.["process.env.SUPERSET_CLI_CHANNEL"]).toBe(
			JSON.stringify("standalone"),
		);
	});

	test("desktop bundled-CLI build sets the desktop-bundled channel", () => {
		// Importing the script would run it (and trips the CLI tsconfig rootDir),
		// so assert against its source instead.
		const buildScript = readFileSync(
			new URL(
				"../../../../../apps/desktop/scripts/build-bundled-cli.ts",
				import.meta.url,
			),
			"utf8",
		);
		expect(buildScript).toMatch(
			/SUPERSET_CLI_CHANNEL\s*[:=]\s*"desktop-bundled"/,
		);
	});
});
