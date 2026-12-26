import type {
	RunConfiguration,
	RunMetricSample,
	RunProvenance,
	RunSpec,
} from "@anvil/core";
import { shareableArgs } from "./share-safe";

const MAX_SHOWN_ARGUMENT = 120;
const MAX_COLUMNS = 6;

export interface ResultRun {
	name: string;
	seed: number | null;
	metrics: Record<string, number> | null;
}

export interface ResultRecord {
	id: string;
	spec: RunSpec;
	status: string;
	configuration: RunConfiguration | null;
	provenance: RunProvenance | null;
	hypothesis: string | null;
	conclusion: string | null;
	startedAt: number | null;
	finishedAt: number | null;
	metrics: Record<string, number> | null;
	samples: RunMetricSample[];
	/** Rows and exact versions, which only the built-in recipe reports. */
	dataReport: {
		used: number;
		held_out: number;
		skipped: Record<string, number>;
		model?: { id: string; revision: string | null };
		dataset?: { id: string; revision: string | null };
	} | null;
	/** Other runs with the same setup or in the same experiment. */
	others: ResultRun[];
	hasCode: boolean;
	/** Files that the command names and that are not in the folder. */
	missing: string[];
}

export function resultJson(record: ResultRecord) {
	const { spec, provenance, configuration, dataReport } = record;
	return {
		version: 1,
		id: record.id,
		name: spec.name,
		status: record.status,
		recipe: configuration?.recipe,
		command: spec.command,
		args: shareableArgs(spec.args),
		seed: spec.seed ?? null,
		gpus: spec.gpuCount ?? spec.gpuIds.length,
		missing: record.missing,
		model: dataReport?.model ?? configuration?.model ?? null,
		dataset: dataReport?.dataset ?? configuration?.dataset ?? null,
		rows: dataReport && {
			training: dataReport.used,
			heldOut: dataReport.held_out,
			skipped: dataReport.skipped,
		},
		data: provenance?.data ?? [],
		commit: provenance?.commit ?? null,
		environment: provenance?.environment ?? null,
		startedAt: record.startedAt,
		finishedAt: record.finishedAt,
		metrics: record.metrics,
		others: record.others,
	};
}

export function requirements(record: ResultRecord) {
	return Object.entries(record.provenance?.environment?.packages ?? {})
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, version]) => `${name}==${version}\n`)
		.join("");
}

/** A page about the result that says only what Anvil recorded, and what it did not. */
export function resultCard(record: ResultRecord) {
	const { spec, provenance, configuration, dataReport, metrics } = record;
	const version = (item?: { id: string; revision: string | null }) =>
		item && `${item.id}${item.revision ? ` at ${item.revision}` : ""}`;
	const facts = [
		["Base model", version(dataReport?.model) ?? configuration?.model],
		["Dataset", version(dataReport?.dataset) ?? configuration?.dataset],
		["Training rows", dataReport?.used],
		["Held-out rows", dataReport?.held_out],
		["Seed", spec.seed],
		["Commit", provenance?.commit],
		["Python", provenance?.environment?.python],
		["System", provenance?.environment?.platform],
	].flatMap(([name, value]) =>
		value === undefined || value === null ? [] : [`- ${name}: ${value}`],
	);
	return `${[
		`# ${spec.name}`,
		record.status === "succeeded"
			? null
			: `This run did not finish normally. Its status is "${record.status}".`,
		record.hypothesis && `**Why:** ${record.hypothesis}`,
		record.conclusion && `**What it showed:** ${record.conclusion}`,
		"## Results",
		resultTable(record),
		facts.length > 0 ? "## How it was made" : null,
		facts.join("\n"),
		"## Run it again",
		"In Anvil, use **Open result** in the menu of the runs list, or `anvil run open <folder>`. Without Anvil:",
		rerunSteps(record),
		"## What is not known",
		unknowns(record, metrics)
			.map((text) => `- ${text}`)
			.join("\n"),
		`Made by Anvil from its record of the run ${record.id}.`,
	]
		.filter(Boolean)
		.join("\n\n")}\n`;
}

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s+/g, " ");

function resultTable({ spec, metrics, others }: ResultRecord) {
	const names = Object.keys(metrics ?? {}).slice(0, MAX_COLUMNS);
	if (names.length === 0) return "Anvil has no results for this run.";
	const rows = [
		{ name: `${spec.name} (this run)`, seed: spec.seed ?? null, metrics },
		...others,
	].map(({ name, seed, metrics }) => [
		name,
		seed === null ? "" : String(seed),
		...names.map((key) => String(metrics?.[key] ?? "")),
	]);
	const head = ["Run", "Seed", ...names];
	return [head, head.map(() => "---"), ...rows]
		.map((cells) => `| ${cells.map(cell).join(" | ")} |`)
		.join("\n");
}

function rerunSteps(record: ResultRecord) {
	const args = shareableArgs(record.spec.args);
	const isLong = args.some(
		(argument) =>
			argument.length > MAX_SHOWN_ARGUMENT || argument.includes("\n"),
	);
	const quoted = [record.spec.command, ...args].map((part) =>
		/^[\w@%+=:,./~-]+$/.test(part)
			? part
			: `'${part.replaceAll("'", `'\\''`)}'`,
	);
	const seed =
		record.spec.seed === undefined ? "" : `ANVIL_SEED=${record.spec.seed} `;
	return [
		"Read the code and the command first. They run on your computer.",
		requirements(record) &&
			"`requirements.txt` has the version of every package that the run could use.",
		record.missing.length > 0 &&
			`The command needs files that are not in this folder. Ask for them, or use your own: ${record.missing.map((path) => `\`${path}\``).join(", ")}.`,
		isLong
			? "The command is long, so it is only in `result.json`, under `command` and `args`."
			: `\`\`\`bash\n${record.hasCode ? "cd code\n" : ""}${seed}${quoted.join(" ")}\n\`\`\``,
	]
		.filter(Boolean)
		.join("\n\n");
}

function unknowns(
	{
		spec,
		provenance,
		configuration,
		dataReport,
		others,
		hasCode,
	}: ResultRecord,
	metrics: ResultRecord["metrics"],
) {
	const repeats = others.filter(
		({ seed, name }) => seed !== (spec.seed ?? null) && name === spec.name,
	);
	return [
		"The licenses of the base model and of the data. Check them before you use the model.",
		"If the model is safe or fair for the people who will use it.",
		"If test rows were also in the training data. Anvil did not check this.",
		!hasCode && "The code. Anvil has no saved copy of it.",
		provenance?.changedSinceLaunch &&
			"Which change happened between the launch and the start of the run. The code changed in that time.",
		!provenance?.environment && "The package versions.",
		(provenance?.data?.some(({ kind }) => kind !== "content") ||
			(!provenance?.data?.length && !dataReport?.dataset?.revision)) &&
			"The exact content of the training data.",
		!dataReport?.model?.revision &&
			configuration?.model &&
			"The exact version of the base model.",
		spec.seed === undefined && "The seed.",
		metrics &&
			repeats.length === 0 &&
			"If another seed gives the same result. No other seed of this run is recorded.",
	].filter((text): text is string => !!text);
}
