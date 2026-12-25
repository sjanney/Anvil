import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseThemeConfigFile } from "./import";

const ROOT = join(import.meta.dir, "../../../..");
const GUIDE = join(ROOT, "docs/anvil/themes.md");

test("the example and the themes of the guide can be imported", () => {
	const guide = readFileSync(GUIDE, "utf8");
	const example = guide.match(/```json\n([\s\S]*?)```/)?.[1] ?? "";
	const folder = guide.match(/\]\(\.\.\/\.\.\/(\S+\/themes)\)/)?.[1] ?? "";
	const files = readdirSync(join(ROOT, folder)).filter((name) =>
		name.endsWith(".json"),
	);
	expect(guide).toContain(`${files.length} ready-made themes`);

	const contents = files.map((name) =>
		readFileSync(join(ROOT, folder, name), "utf8"),
	);
	for (const content of [example, ...contents])
		expect(parseThemeConfigFile(content)).toMatchObject({
			ok: true,
			issues: [],
		});
});
