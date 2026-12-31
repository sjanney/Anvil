import type { RunSpec } from "@anvil/core";
import { evaluationPayload } from "./local-model";

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const reads = (pattern: RegExp) => (spec: Pick<RunSpec, "args">) =>
	pattern.test([...spec.args, evaluationPayload(spec)].join("\n"));

/** Tells if a command names a path. `step-1` does not match `step-10`. */
export const mentionsPath = (path: string) =>
	reads(new RegExp(`${literal(path)}(?![\\w.-])`));

/** Tells if a command names a model. `org/model` does not match `org/model-large`. */
export const mentionsModel = (model: string) =>
	reads(new RegExp(`(?<![\\w./-])${literal(model)}(?![\\w./-])`));
