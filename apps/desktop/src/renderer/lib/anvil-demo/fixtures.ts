import type { RunStatus } from "@anvil/core";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";

const MINUTE = 60_000;

export const DEMO_PROJECTS = new Map([
	["support", "Inference performance"],
	["stories", "Pretraining experiments"],
	["evals", "Latency and quality"],
]);

interface DemoRunSpec {
	id: string;
	project: string;
	name: string;
	age: number;
	duration: number;
	status: RunStatus;
	metric?: number;
	model?: string;
	gpu?: number;
	baseline?: number;
	args?: string[];
	script?: string;
	dataset?: string;
	log?: string;
	hypothesis?: string;
	conclusion?: string;
	/** The validation loss stops falling while the training loss goes on. */
	overfits?: boolean;
}

const RUNS: DemoRunSpec[] = [
	{
		id: "rank-16",
		project: "support",
		name: "Qwen 4B · LoRA rank 16",
		age: 36,
		duration: 24,
		status: "succeeded",
		model: "Qwen/Qwen3-4B-Instruct-2507",
		metric: 0.64,
		args: ["--rank", "16"],
		hypothesis: "Rank 32 overfits. A smaller adapter can keep its gain.",
		conclusion:
			"It did, it is under the 0.65 target, and it trained 11 minutes faster.",
		baseline: 1.84,
		gpu: 0,
	},
	{
		id: "rank-32",
		project: "support",
		name: "Qwen 4B · LoRA rank 32",
		age: 76,
		duration: 35,
		status: "succeeded",
		model: "Qwen/Qwen3-4B-Instruct-2507",
		metric: 0.66,
		args: ["--rank", "32"],
		overfits: true,
		hypothesis:
			"Rank 8 is above the target. A larger adapter should get closer.",
		conclusion: "Closer, but it starts to overfit near step 440.",
		baseline: 1.83,
		gpu: 0,
	},
	{
		id: "rank-8",
		project: "support",
		name: "Qwen 4B · LoRA rank 8",
		age: 112,
		duration: 19,
		status: "succeeded",
		model: "Qwen/Qwen3-4B-Instruct-2507",
		metric: 0.72,
		args: ["--rank", "8"],
		hypothesis: "Start small, to have a baseline.",
		conclusion: "Fast to train, but worse at account recovery.",
		baseline: 1.86,
		gpu: 0,
	},
	{
		id: "base-eval",
		project: "evals",
		name: "Base model · support eval",
		age: 3 * 60,
		duration: 7,
		status: "succeeded",
		model: "Qwen/Qwen3-4B-Instruct-2507",
		metric: 0.64,
	},
	{
		id: "adapter-eval",
		project: "evals",
		name: "Rank 16 · support eval",
		age: 21,
		duration: 9,
		status: "succeeded",
		model: "Support adapter r16",
		metric: 0.82,
	},
	{
		id: "stories-cpu",
		project: "stories",
		name: "Character bigram · CPU",
		age: 24 * 60,
		duration: 2,
		status: "succeeded",
		metric: 1.91,
		script: "bigram.py",
		baseline: 3.08,
	},
	{
		id: "stories-transformer",
		project: "stories",
		name: "TinyStories · 15M transformer",
		age: 15,
		duration: 60,
		status: "running",
		metric: 2.45,
		baseline: 4.64,
		gpu: 1,
	},
	{
		id: "stories-eval",
		project: "stories",
		name: "TinyStories · held-out prompts",
		age: 5,
		duration: 0,
		status: "queued",
	},
	{
		id: "oom",
		project: "support",
		name: "Qwen 4B · long context",
		age: 2 * 24 * 60,
		duration: 3,
		status: "failed",
		model: "Qwen/Qwen3-4B-Instruct-2507",
		gpu: 0,
	},
	{
		id: "retry",
		project: "support",
		name: "Qwen 4B · memory-safe retry",
		age: 2 * 24 * 60 - 48,
		duration: 21,
		status: "succeeded",
		model: "Qwen/Qwen3-4B-Instruct-2507",
		metric: 0.78,
		baseline: 1.93,
		gpu: 0,
	},
	{
		id: "dataset-check",
		project: "support",
		name: "Support dataset · format check",
		age: 4 * 24 * 60,
		duration: 1,
		status: "succeeded",
	},
	{
		id: "regression",
		project: "stories",
		name: "Linear regression · baseline",
		age: 5 * 24 * 60,
		duration: 1,
		status: "succeeded",
		metric: 0.002,
		script: "linear_regression.py",
		dataset: "Synthetic line",
		baseline: 1.4,
	},
	{
		id: "missing-adapter",
		project: "evals",
		name: "Rank 32 · support eval",
		age: 9,
		duration: 1,
		status: "failed",
		model: "Support adapter r32",
		log: "Loading adapter\nFileNotFoundError: checkpoints/rank-32-final",
	},
];

// The code changed after the run that had no memory left.
const FIRST_CODE = ["oom", "dataset-check"];
const DEMO_SNAPSHOTS = { first: "a".repeat(40), current: "b".repeat(40) };

export const DEMO_CODE_PATCH = `diff --git a/train.py b/train.py
index 3f1c2aa..9d04be1 100644
--- a/train.py
+++ b/train.py
@@ -18,9 +18,11 @@ def load_model(name: str):
     model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16)
-    model.config.use_cache = True
+    model.config.use_cache = False
+    model.gradient_checkpointing_enable()
     return model
 
 
-MAX_LENGTH = 8192
-BATCH_SIZE = 8
+MAX_LENGTH = 2048
+BATCH_SIZE = 2
+GRADIENT_ACCUMULATION = 4
 LEARNING_RATE = 2e-4
 
`;

export const DEMO_EXPERIMENT_ID = "00000000-0000-4000-a000-000000000001";
const RANK_RUNS = ["rank-8", "rank-16", "rank-32"];

export function makeDemoRuns(now: number): RunRecord[] {
	return RUNS.map<RunRecord>(
		({
			id,
			project,
			name,
			age,
			duration,
			status,
			model,
			metric,
			gpu,
			baseline,
			args = [],
			script = project === "evals" ? "evaluate.py" : "train.py",
			dataset = project === "stories"
				? "roneneldan/TinyStories"
				: "anvil-examples/support-qa",
			log,
			hypothesis,
			conclusion,
			overfits = false,
		}) => {
			const createdAt = now - age * MINUTE;
			const startedAt = status === "queued" ? null : createdAt + 10_000;
			const finishedAt =
				startedAt === null || status === "running"
					? null
					: startedAt + duration * MINUTE;
			const checkpoint =
				project === "stories" && id === "stories-cpu"
					? "bigram.json"
					: "checkpoint-final";
			const checkpoints =
				status === "succeeded" && baseline !== undefined ? [checkpoint] : [];
			const metricName =
				project === "evals" ? "exact_match" : "validation_loss";
			const samples =
				metric === undefined || baseline === undefined
					? []
					: Array.from(
							{ length: status === "running" ? 14 : 25 },
							(_, index) => {
								const fraction = index / (status === "running" ? 13 : 24);
								const improvement = (1 - fraction) ** 2.4;
								const value = metric + (baseline - metric) * improvement;
								const round = (loss: number) => Math.round(loss * 1000) / 1000;
								const isCheck = status !== "running" && index % 3 === 0;
								const dip = overfits
									? 0.03 * Math.exp(-(((fraction - 0.85) / 0.1) ** 2))
									: 0;
								return {
									step: (index + 1) * 20,
									values: {
										loss: round(value - (overfits ? 0.12 : 0.03) * fraction),
										...(isCheck && { validation_loss: round(value - dip) }),
									},
								};
							},
						);
			return {
				id: demoRunId(id),
				projectId: project,
				spec: {
					version: 1,
					name,
					command: "python3",
					args: [script, ...args],
					gpuIds: gpu === undefined ? [] : [gpu],
				},
				status,
				createdAt,
				startedAt,
				finishedAt,
				exitCode: status === "failed" ? 1 : status === "succeeded" ? 0 : null,
				configuration: {
					recipe: project === "evals" ? "evaluation" : "project-script",
					model,
					dataset,
				},
				logTail:
					log ??
					(status === "failed"
						? "Loaded model and tokenized 2,400 examples\nCUDA out of memory while allocating 2.00 GiB"
						: status === "running"
							? "Dataset split committed\nStep 280: loss=2.450\nCheckpoint saved at step 260"
							: status === "succeeded"
								? "Validation finished\nRun artifacts saved"
								: ""),
				logTruncated: false,
				provenance: {
					workspaceId: null,
					commit: null,
					dirty: false,
					snapshot: FIRST_CODE.includes(id)
						? DEMO_SNAPSHOTS.first
						: DEMO_SNAPSHOTS.current,
				},
				hypothesis: hypothesis ?? null,
				conclusion: conclusion ?? null,
				experimentId: RANK_RUNS.includes(id) ? DEMO_EXPERIMENT_ID : null,
				progress: {
					samples,
					checkpoints: checkpoints.map((name) => ({
						name,
						sizeBytes: 132_000_000,
						updatedAt: finishedAt ?? now,
						format: project === "support" ? "adapter" : null,
						baseModel: project === "support" ? (model ?? null) : null,
					})),
				},
				artifacts: {
					path: `/demo/runs/${id}`,
					metrics:
						metric === undefined || status !== "succeeded"
							? null
							: id === "rank-16"
								? {
										[metricName]: metric,
										p95_latency_ms: 182,
										tokens_per_second: 104,
										peak_vram_gib: 10.6,
									}
								: { [metricName]: metric },
					checkpoints,
				},
			};
		},
	).toSorted((a, b) => b.createdAt - a.createdAt);
}

export function demoRunId(key: string) {
	return `00000000-0000-4000-8000-${String(RUNS.findIndex(({ id }) => id === key) + 1).padStart(12, "0")}`;
}

export const DEMO_WORKSPACE_ID = "00000000-0000-4000-9000-000000000001";
export const DEMO_WORKSPACE_NAME = "Inference performance review";

export const DEMO_MODELS = [
	{
		id: "Qwen/Qwen3-4B-Instruct-2507",
		task: "text-generation",
		downloads: 1_310_000,
		likes: 1250,
		gated: false,
		parameters: 4_022_468_096,
		license: "apache-2.0",
	},
	{
		id: "meta-llama/Llama-3.2-1B-Instruct",
		task: "text-generation",
		downloads: 1_020_000,
		likes: 920,
		gated: true,
		parameters: 1_235_814_400,
		license: "llama3.2",
	},
	{
		id: "google/gemma-3-4b-it",
		task: "image-text-to-text",
		downloads: 805_000,
		likes: 851,
		gated: true,
		parameters: 4_300_079_472,
		license: "gemma",
	},
	{
		id: "mistralai/Mistral-7B-Instruct-v0.3",
		task: "text-generation",
		downloads: 512_000,
		likes: 605,
		gated: false,
		parameters: 7_248_023_552,
		license: "apache-2.0",
	},
	{
		id: "Qwen/Qwen3-0.6B",
		task: "text-generation",
		downloads: 1_180_000,
		likes: 980,
		gated: false,
		parameters: 751_632_384,
		license: "apache-2.0",
	},
	{
		id: "Qwen/Qwen3-14B",
		task: "text-generation",
		downloads: 640_000,
		likes: 410,
		gated: false,
		parameters: 14_768_307_200,
		license: "apache-2.0",
	},
	{
		id: "microsoft/Phi-4-mini-instruct",
		task: "text-generation",
		downloads: 301_000,
		likes: 690,
		gated: false,
		parameters: 3_836_021_760,
		license: "mit",
	},
	{
		id: "HuggingFaceTB/SmolLM2-135M-Instruct",
		task: "text-generation",
		downloads: 1_129_000,
		likes: 320,
		gated: false,
		parameters: 134_515_008,
		license: "apache-2.0",
	},
	{
		id: "allenai/OLMo-2-0425-1B-Instruct",
		task: "text-generation",
		downloads: 209_000,
		likes: 76,
		gated: false,
		parameters: 1_484_916_736,
		license: "apache-2.0",
	},
	{
		id: "deepseek-ai/DeepSeek-R1",
		task: "text-generation",
		downloads: 2_283_000,
		likes: 12900,
		gated: false,
		parameters: 684_489_845_504,
		license: "mit",
	},
	{
		id: "sentence-transformers/all-MiniLM-L6-v2",
		task: "feature-extraction",
		downloads: 9_400_000,
		likes: 845,
		gated: false,
		parameters: 22_713_728,
		license: "apache-2.0",
	},
];

const setup = (id: string, mean: number) => ({
	runIds: [demoRunId(id)],
	seeds: 1,
	mean,
	best: mean,
	worst: mean,
});

export function makeDemoExperiment(runs: RunRecord[], now: number) {
	const members = runs.filter(
		({ experimentId }) => experimentId === DEMO_EXPERIMENT_ID,
	);
	return {
		id: DEMO_EXPERIMENT_ID,
		projectId: "support",
		workspaceId: null,
		goal: "Find the smallest adapter that keeps the support answers right",
		metric: "validation_loss",
		direction: "min" as const,
		target: 0.65,
		maxRuns: 10,
		maxMinutes: 240,
		status: "active" as const,
		conclusion: null,
		createdAt: now - 2 * 60 * MINUTE,
		finishedAt: null,
		budget: { runsLeft: 7, msLeft: 162 * MINUTE, active: true },
		results: {
			best: setup("rank-16", 0.64),
			baseline: setup("rank-8", 0.72),
			verdict: "unproven" as const,
			targetMet: false,
			candidates: [
				setup("rank-16", 0.64),
				setup("rank-32", 0.66),
				setup("rank-8", 0.72),
			],
		},
		runs: members.map((run) => ({
			id: run.id,
			name: run.spec.name,
			seed: 0,
			status: run.status,
			value: run.artifacts.metrics?.validation_loss ?? null,
			hypothesis: run.hypothesis ?? null,
			conclusion: run.conclusion ?? null,
		})),
	};
}

export const DEMO_ANSWERS = [
	{
		prompt: "A customer cannot sign in after changing their phone.",
		expected: "team: login",
		answer: "team: login",
		correct: true,
	},
	{
		prompt: "The invoice for December is there two times.",
		expected: "team: billing",
		answer: "team: billing",
		correct: true,
	},
	{
		prompt: "I sent the parcel back but the refund did not arrive.",
		expected: "team: returns",
		answer: "team: billing",
		correct: false,
	},
];

/** The same tickets, answered by the model before training. */
export const DEMO_BASE_ANSWERS = DEMO_ANSWERS.map((answer, index) => ({
	...answer,
	...[
		{ answer: "team: billing", correct: false },
		{ answer: "team: billing", correct: true },
		{ answer: "team: returns", correct: true },
	][index],
}));

const demoExample = (
	index: number,
	question: string,
	answer: string,
	issues: ("duplicate" | "empty" | "validation" | "unreadable")[] = [],
) => ({
	index,
	issues,
	tokens: Math.ceil((question.length + answer.length) / 4),
	turns: [
		{ role: "user", content: question },
		{ role: "assistant", content: answer },
	],
});

const DEMO_EXAMPLES = [
	demoExample(0, "Where is my refund for the returned shoes?", "team: billing"),
	demoExample(
		1,
		"I returned a jacket. When do I get my refund?",
		"team: billing",
		["validation"],
	),
	demoExample(2, "The parcel I sent back is lost.", "team: returns"),
	demoExample(3, "I cannot sign in on my new phone.", "team: login", [
		"duplicate",
	]),
	demoExample(4, "I cannot sign in on my new phone.", "team: login", [
		"duplicate",
	]),
	demoExample(5, "The code for my account does not arrive.", "", ["empty"]),
	demoExample(
		6,
		"Please send the invoice for November again.",
		"team: billing",
	),
	demoExample(7, "The label for my return does not print.", "team: returns"),
];

export const DEMO_DATASET = {
	total: DEMO_EXAMPLES.length,
	counts: { duplicate: 2, empty: 1, validation: 1, unreadable: 0 },
	lengths: [...new Set(DEMO_EXAMPLES.map(({ tokens }) => tokens))]
		.sort((a, b) => a - b)
		.map((tokens) => [
			tokens,
			DEMO_EXAMPLES.filter((example) => example.tokens === tokens).length,
		]),
	rows: DEMO_EXAMPLES,
};

const demoCard = (card: Record<string, unknown>) =>
	`\n\n\`\`\`anvil-card\n${JSON.stringify(card, null, 2)}\n\`\`\``;

export const DEMO_TURNS = [
	{
		prompt:
			"We're targeting p95 under 200 ms and peak VRAM under 12 GiB for our support assistant. Establish a reproducible baseline and show me where the bottleneck is.",
		reply:
			"I warmed both GPUs, pinned the seed and decoding settings, and held back 300 support tickets by intent. On the original Qwen 4B baseline, **p95 was 267 ms** at concurrency 8 and peak VRAM reached **11.8 GiB**. The long prompts are dominated by prefill. I'll compare adapter ranks at a fixed context limit and track response quality alongside latency.",
		runs: ["base-eval"],
	},
	{
		prompt:
			"Use the same test prompts, concurrency, and token budget across ranks 8, 16, and 32. I want the smallest configuration that meets the target.",
		reply:
			"**Rank 16** is the best fit so far. It finished in 24 minutes with 0.64 validation loss. The serve-throughput benchmark measured **104 tokens/s** and **182 ms p95** at **10.6 GiB**. Rank 8 trained faster but regressed on account recovery. Rank 32 added 11 minutes of training and gave no measurable quality gain." +
			demoCard({
				card: "compare",
				title: "Ranks 8, 16 and 32",
				runs: ["rank-16", "rank-32", "rank-8"].map(demoRunId),
				from_step: 240,
			}),
		runs: ["rank-16", "rank-8", "rank-32"],
	},
	{
		prompt:
			"What happened on the long-context run? Is the memory limit hiding another bug?",
		reply:
			"The long-context run hit **CUDA out of memory** at the first training step while allocating activations. The dataset and seed matched the baseline. Reducing the microbatch from 4 to 1 and increasing gradient accumulation kept the effective batch size fixed. The retry finished with 0.78 validation loss.",
		runs: ["oom", "retry"],
	},
	{
		prompt:
			"Run the held-out answer check against the adapter, and keep the from-scratch experiment separate.",
		reply:
			"Exact match improved from **64% to 82%** on the same 100 reference answers. Returns fell by two examples, so those should stay in the manual review set. On the second GPU, the from-scratch TinyStories run is at **step 280** and its loss is trending down. The held-out prompt check is queued." +
			demoCard({
				card: "answers",
				title: "Answers that changed",
				run: demoRunId("adapter-eval"),
				against: demoRunId("base-eval"),
				show: "worse",
				dataset: "data/support_train.jsonl",
			}),
		runs: ["adapter-eval", "stories-transformer", "stories-eval"],
	},
	{
		prompt:
			"Summarize the release recommendation with the three numbers I should put in the review.",
		reply:
			"I recommend the **Qwen 4B rank-16 adapter** for the next canary. The review numbers are **182 ms p95 latency**, **104 tokens/s**, and **82% exact match**. Keep the baseline available for rollback and rerun at concurrency 16 before raising the production traffic cap.",
		runs: ["rank-16", "adapter-eval"],
	},
];
