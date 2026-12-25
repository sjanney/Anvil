interface PromptRun {
	id: string;
	spec: { name: string };
}

const describe = ({ id, spec }: PromptRun) =>
	`Anvil training run ${id} ("${spec.name}")`;
const read = ({ id }: PromptRun) =>
	`Read it with \`anvil run get ${id}\` and \`anvil run logs ${id}\`.`;

export const fixRunPrompt = (run: PromptRun) =>
	`${describe(run)} failed. ${read(run)} Find the cause, fix it in the code or the run spec, and launch it again with \`anvil run launch\`. Tell me what you changed.`;

export const reviewRunPrompt = (run: PromptRun) =>
	`Look at ${describe(run)}. ${read(run)} Tell me how it is going and what you would change for the next run.`;

export const nextRunPrompt = (run: PromptRun) =>
	`${describe(run)} is finished. ${read(run)} Compare it with earlier runs in the same project, then suggest the one change most likely to improve the result. Explain it in a few sentences before you launch anything.`;

export const compareRunsPrompt = (runs: readonly PromptRun[]) =>
	`Compare these Anvil training runs: ${runs
		.map(({ id, spec }) => `${id} ("${spec.name}")`)
		.join(
			", ",
		)}. Read each with \`anvil run get <id>\` and \`anvil run logs <id>\`. Tell me which one is better and why, and what to try next.`;

/** The chat adds the chosen model to the prompt itself. */
export const BASE_MODEL_PROMPT =
	"Help me fine-tune the base model I chose. Ask what I want it to do and which data to use, check that this machine can train it, then run a short training with validation metrics and a checkpoint. Report the results.";

export const runExperimentPrompt = ({
	id,
	goal,
	testSet,
}: {
	id: string;
	goal: string;
	testSet?: string | null;
}) =>
	`Work on Anvil experiment ${id}. Goal: ${goal}\nUse the bundled Anvil experiment skill. Read the goal, metric and budget with \`anvil run experiment get ${id}\`. Start with a baseline, change one thing at a time, and repeat promising setups with 2 or more seeds. Launch each run with \`--experiment ${id}\` and write down what you expect.${testSet ? ` After each run, score its best checkpoint with \`anvil run evaluate --test-set '${testSet}' --checkpoint-run <run id> --checkpoint <name> --name <name>\`. The score then belongs to that run.` : ""} When the goal is met or the budget is used, finish the experiment with a conclusion and tell me what worked.`;

/** A question typed next to a run, with what the agent needs to look it up. */
export const aboutRunsPrompt = (
	runs: readonly PromptRun[],
	question: string,
) =>
	runs.length === 0
		? question
		: `${question}\n\nThis is about ${runs.map(describe).join(" and ")}. ${runs.map(read).join(" ")}`;

export const aboutExperimentPrompt = (
	{ id, goal }: { id: string; goal: string },
	question: string,
) =>
	`${question}\n\nThis is about Anvil experiment ${id} ("${goal}"). Read it with \`anvil run experiment get ${id}\`.`;

/** Two seeds can prove only a large gain. */
const USEFUL_SEEDS = 3;

export const repeatSeedsPrompt = ({
	id,
	goal,
	results,
}: {
	id: string;
	goal: string;
	results: { seedsNeeded?: number | null };
}) =>
	`Anvil experiment ${id} ("${goal}") needs more seeds before its result is proven. Read it with \`anvil run experiment get ${id}\`. Repeat the best setup and the baseline with \`anvil run again <run id> --seed <n> --experiment ${id}\` until each has ${Math.max(USEFUL_SEEDS, results.seedsNeeded ?? 0)} seeds, and stay inside the budget. Then tell me if the result holds.`;

export const prepareDatasetPrompt = (dataset: string) =>
	`Prepare the Hugging Face dataset ${dataset} for fine-tuning in Anvil. Look at its splits and columns, ask me what the model should learn, then write a JSONL file in this project with \`prompt\` and \`completion\` columns, or with \`messages\` for conversations. Show me a few rows before you start a run.`;

export const trainDatasetPrompt = (dataset: string) =>
	`Help me fine-tune a model on the dataset ${dataset} in Anvil. Look at its rows, ask what I want the model to do, choose a base model that this machine can train, then run a short training with validation metrics and a checkpoint. Report the results.`;
