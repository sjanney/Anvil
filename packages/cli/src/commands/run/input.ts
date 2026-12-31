import { readFile } from "node:fs/promises";
import { runSpecSchema } from "@anvil/core";
import { CLIError } from "@superset/cli-framework";
import type { z } from "zod";

/** Reads a file, or stdin for "-". */
export function readInput(path: string): Promise<string> {
	return path === "-" ? Bun.stdin.text() : readFile(path, "utf8");
}

export function parseJson(raw: string, name: string): unknown {
	try {
		return JSON.parse(raw);
	} catch {
		throw new CLIError(`${name} is not valid JSON`);
	}
}

/** Checks a value, and names each field that is wrong. */
export function checkInput<T extends z.ZodType>(
	schema: T,
	value: unknown,
): z.output<T> {
	const parsed = schema.safeParse(value);
	if (parsed.success) return parsed.data;
	throw new CLIError(
		parsed.error.issues
			.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
			.join("\n"),
	);
}

export const parseRunSpec = (raw: string) =>
	checkInput(runSpecSchema, parseJson(raw, "The run spec"));
