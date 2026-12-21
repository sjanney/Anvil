import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { CANONICAL_URLS } from "@superset/shared/constants";

export interface SamplePrompt {
	id: string;
	/** Short row label shown in the UI. */
	label: MessageDescriptor;
	/** Full instruction inserted into the composer on click. */
	prompt: string;
}

/**
 * Every prompt we can show. Order here carries no meaning — the tier lists
 * below decide what appears and in what order.
 */
const SAMPLE_PROMPTS: Record<string, SamplePrompt> = {
	// ANVIL: training prompts; the Paradev coding prompts below are unused.
	"check-training-setup": {
		id: "check-training-setup",
		label: msg({
			message: "Check this machine for training",
		}),
		prompt:
			"Check whether this machine is ready to train models: Python version, PyTorch, CUDA or Apple MPS, GPU model and free memory, and free disk space. Report what is missing and how to fix it. Then prepare a tiny smoke run with `anvil run propose` and report its result after I approve it.",
	},
	"explain-training-code": {
		id: "explain-training-code",
		label: msg({
			message: "Explain how training works in this repository",
		}),
		prompt:
			"Explain how training works in this repository: the entry points, where the data comes from, the model and its configuration, where checkpoints and metrics go, and how to start a run. Keep it practical and point me to the files to read first.",
	},
	"fine-tune-lora": {
		id: "fine-tune-lora",
		label: msg({
			message: "Fine-tune a small model with LoRA",
		}),
		prompt:
			"Help me fine-tune a small open model with LoRA in this repository. Ask me for the base model and my dataset, check my GPU memory, write the training script, and choose settings that fit. Write metrics.json and checkpoints to $ANVIL_RUN_DIR. Propose it with `anvil run propose`. Once approved, follow it with `anvil run get` and `anvil run logs`, and tell me how it goes.",
	},
	"debug-last-run": {
		id: "debug-last-run",
		label: msg({
			message: "Find out why my last run failed",
		}),
		prompt:
			"Find my most recent failed training run with `anvil run list`, read its output with `anvil run logs`, and find the cause. Explain it, propose a fix, and relaunch the run only after I agree.",
	},
	"sweep-learning-rate": {
		id: "sweep-learning-rate",
		label: msg({
			message: "Try a few learning rates and compare",
		}),
		prompt:
			"Take the training script in this repository and run a small learning-rate sweep: three to five values, short runs, proposed with `anvil run propose`. Wait for approval before running them. Compare the final metrics, tell me which value is best and why, and suggest the next experiment.",
	},
	"set-up-project": {
		id: "set-up-project",
		label: msg({
			message: "Set up this project for Paradev",
		}),
		prompt: `Set up this repository to work well with Paradev workspaces. Read ${CANONICAL_URLS.DOCS}/setup-teardown-scripts and create a .paradev/config.json (if .superset/ already has a config.json or config.toml and .paradev/ has neither, edit that config and keep its scripts in .superset/ instead) with: setup commands that install dependencies and copy untracked files (like .env) from "$SUPERSET_ROOT_PATH" into new workspaces, teardown commands that stop anything setup starts, and a run command that launches the dev server. If parallel workspaces would collide on dev-server ports, make the scripts pick a free port per workspace (see ${CANONICAL_URLS.DOCS}/ports). When you're done, summarize what you configured and how to use it.`,
	},
	"explain-repo": {
		id: "explain-repo",
		label: msg({
			message: "Explain to me how this repository works",
		}),
		prompt:
			"Explain how this repository works: the overall architecture, the main entry points, how to run it locally, and what I should read first to get productive. Keep it practical and concrete.",
	},
	"fix-small-bug": {
		id: "fix-small-bug",
		label: msg({
			message: "Find and fix a small bug",
		}),
		prompt:
			"Find a small, low-risk bug or papercut in this codebase and fix it. Keep the change minimal, explain what the bug was, and describe how you verified the fix.",
	},
	"add-missing-tests": {
		id: "add-missing-tests",
		label: msg({
			message: "Add tests where they're missing",
		}),
		prompt:
			"Look at recently changed or complex code in this repository that lacks test coverage. Pick the highest-risk gap, write focused tests for it following the project's existing test conventions, and make sure they pass. Explain what you covered and why it mattered most.",
	},
	"improve-agent-docs": {
		id: "improve-agent-docs",
		label: msg({
			message: "Improve the agent instructions",
		}),
		prompt:
			"Review this repository's agent instruction files (AGENTS.md, CLAUDE.md, or similar). Compare them against how the codebase actually works today: commands, structure, conventions. Fix anything stale, and add the few things a coding agent most often needs and can't easily discover. Create the file if none exists. Keep it concise.",
	},
	"clean-up-todos": {
		id: "clean-up-todos",
		label: msg({
			message: "Knock out some TODOs",
		}),
		prompt:
			"Search this codebase for TODO and FIXME comments. Triage them: resolve the ones that are quick and low-risk, delete the ones that are obsolete, and list the ones that need a real project. Keep each fix minimal and explain what you did.",
	},
	"explain-superset": {
		id: "explain-superset",
		label: msg({
			message: "Get more out of Paradev",
		}),
		prompt: `Read ${CANONICAL_URLS.DOCS} and figure out how I should be using Paradev for this specific repository. Cover how to run several workspaces in parallel without them colliding, what belongs in the repository's Paradev config (.paradev/, or .superset/ in older setups), and which agent settings suit this codebase. Be concrete about this repo rather than generic, and end with the two or three changes worth making first.`,
	},
};

/**
 * Which prompts an audience sees, in order.
 *
 * `first-run` is orientation for someone who has not shipped anything yet.
 * `returning` swaps the orientation prompts for real work once they have a
 * workspace behind them — repeating "find a small bug" at someone who just
 * watched an agent do exactly that wastes the slot.
 *
 * Both lists run longer than the three the screen shows: the setup prompt
 * drops out once the project is configured, which shifts everything up one.
 */
export const SAMPLE_PROMPT_TIERS = {
	"first-run": [
		"check-training-setup",
		"explain-training-code",
		"fine-tune-lora",
	],
	returning: ["fine-tune-lora", "debug-last-run", "sweep-learning-rate"],
} satisfies Record<string, string[]>;

export type SamplePromptTier = keyof typeof SAMPLE_PROMPT_TIERS;

/**
 * The first `count` prompts of the tier's list, in order.
 *
 * `needsSetup` is the project's `shouldShowSetupCard` verdict: pitching setup
 * at a project that already has setup/teardown/run commands reads as noise, so
 * it is dropped rather than demoted.
 */
export function selectSamplePrompts(
	tier: SamplePromptTier,
	needsSetup: boolean,
	count: number,
): SamplePrompt[] {
	return SAMPLE_PROMPT_TIERS[tier]
		.filter((id) => id !== "set-up-project" || needsSetup)
		.slice(0, count)
		.map((id) => SAMPLE_PROMPTS[id] as SamplePrompt);
}

/**
 * Composer ghost text: one is picked per screen-open so the empty state
 * suggests a concrete next action instead of a static question.
 */
export const PROMPT_PLACEHOLDERS: MessageDescriptor[] = [
	msg({
		message: "What do you want to train?",
	}),
	msg({
		message: "Fine-tune a small model on my data…",
	}),
	msg({
		message: "Find out why my last run failed…",
	}),
	msg({
		message: "Compare my last two runs…",
	}),
	msg({
		message: "Add an evaluation for my model…",
	}),
];
