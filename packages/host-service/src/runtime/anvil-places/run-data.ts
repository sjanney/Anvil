import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import type { RunPlace, RunProvenance, RunSpec } from "@anvil/core";

/** The path from the checkout, or null when it leads out of it. */
export function pathInCheckout(path: string, cwd: string) {
	const inside = relative(cwd, resolve(cwd, path));
	return inside === ".." || inside.startsWith("../") || isAbsolute(inside)
		? null
		: inside;
}

/** Why Anvil cannot copy a data path to another machine, or null. */
export function dataProblem(path: string, cwd: string, place: RunPlace) {
	const inside = pathInCheckout(path, cwd);
	if (inside === null) {
		// A person's own machine can have its own data at a full path.
		return place.kind === "ssh" && isAbsolute(path) ? null : "outside";
	}
	return existsSync(join(cwd, inside)) ? null : "missing";
}

interface SavedRun {
	id: string;
	spec: RunSpec;
	place: RunPlace | null;
	provenance: RunProvenance | null;
}

/** Throws when a run would train without its data. */
export async function assertDataSaved(
	{ id, spec, place, provenance }: SavedRun,
	cwd: string,
	outputRoot: string,
) {
	for (const path of spec.data ?? []) {
		const problem = place && dataProblem(path, cwd, place);
		if (!problem) continue;
		if (
			problem === "missing" &&
			(await isInSavedCode(pathInCheckout(path, cwd) ?? "", {
				cwd,
				provenance,
				source: join(outputRoot, id, "source"),
			}))
		)
			continue;
		throw new Error(
			problem === "missing"
				? `The data does not exist: ${path}.`
				: `The data is outside the project, so Anvil cannot copy it: ${path}.`,
		);
	}
}

/** The file can be gone from the checkout after the run was queued. */
async function isInSavedCode(
	path: string,
	{
		cwd,
		provenance,
		source,
	}: { cwd: string; provenance: RunProvenance | null; source: string },
) {
	if (provenance?.exact) return existsSync(join(source, path));
	if (!provenance?.snapshot) return false;
	return promisify(execFile)(
		"git",
		["cat-file", "-e", `${provenance.snapshot}:./${path}`],
		{ cwd },
	).then(
		() => true,
		() => false,
	);
}
