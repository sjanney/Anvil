import { readFile } from "node:fs/promises";
import { CLIError } from "@superset/cli-framework";
import type { z } from "zod";

/** Reads JSON from a file, or from stdin for "-". */
export async function readPlan<T extends z.ZodType>(
	path: string,
	schema: T,
): Promise<z.output<T>> {
	const raw =
		path === "-" ? await Bun.stdin.text() : await readFile(path, "utf8");
	let plan: unknown;
	try {
		plan = JSON.parse(raw);
	} catch {
		throw new CLIError("The plan is not valid JSON");
	}
	const parsed = schema.safeParse(plan);
	if (!parsed.success)
		throw new CLIError(
			parsed.error.issues
				.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
				.join("\n"),
		);
	return parsed.data;
}
