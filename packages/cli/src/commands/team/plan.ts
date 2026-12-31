import type { z } from "zod";
import { checkInput, parseJson, readInput } from "../run/input";

/** Reads JSON from a file, or from stdin for "-". */
export async function readPlan<T extends z.ZodType>(
	path: string,
	schema: T,
): Promise<z.output<T>> {
	return checkInput(schema, parseJson(await readInput(path), "The plan"));
}
