import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const PACKAGE = join(import.meta.dir, "..");
const SOURCES = [join(PACKAGE, "src"), join(PACKAGE, "../anvil-core/src")];

/** A hash of the code that goes into the plugin's server, to tell when it is out of date. */
export function sourceHash() {
	const hash = createHash("sha256");
	const files = SOURCES.flatMap((folder) =>
		readdirSync(folder, { recursive: true, encoding: "utf8" })
			.filter((name) => name.endsWith(".ts") && !name.includes(".test."))
			.map((name) => join(folder, name)),
	).sort();
	for (const file of files)
		hash.update(relative(PACKAGE, file)).update(readFileSync(file));
	const { dependencies } = JSON.parse(
		readFileSync(join(PACKAGE, "package.json"), "utf8"),
	);
	hash.update(JSON.stringify(dependencies));
	return hash.digest("hex").slice(0, 16);
}
