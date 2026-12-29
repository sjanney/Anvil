import { join } from "node:path";

/** One file of JavaScript that runs on Node, without its first `#!` line. */
export async function bundle(entry: string) {
	const built = await Bun.build({
		entrypoints: [join(import.meta.dir, "..", entry)],
		target: "node",
		format: "esm",
		minify: true,
	});
	const code = (await built.outputs[0]?.text()) ?? "";
	return code.replace(/^#!.*\n/, "");
}
