export interface Feature {
	title: string;
	/** One sentence, for the landing page and the roadmap. */
	text: string;
	/** What the releases page adds to `text`. */
	details?: string;
	/** A page in `docs/`, without `.html`. It can have an anchor. */
	guide?: string;
	/** A picture in `assets/`, or lines of a terminal. */
	picture?: { name: string; alt: string; note?: string };
	terminal?: string;
}

export interface Release {
	version: string;
	/** The day it came out, such as 2026-12-29. */
	date: string;
	summary: string;
	/** The big ones, best first. The landing page shows the first three with a picture. */
	features: Feature[];
	more: Feature[];
}

const SAMPLE = "This picture shows sample data.";

/**
 * Newest first. The releases page, the landing page and the roadmap are made from this list.
 * A release with only fixes needs a summary and empty lists.
 */
export const RELEASES: Release[] = [
	{
		version: "2.0.31",
		date: "2026-12-29",
		summary: "Our biggest update so far, with 77 changes.",
		features: [
			{
				title: "A fair test",
				text: "Anvil only calls a setup better if luck can't explain the gap.",
				details:
					"Every setup runs a few times with new seeds, and the more ideas you try, the bigger the gap has to be. When it's over, you get one page to read with your morning coffee. It has every run, and why it was tried.",
				guide: "experiments",
				picture: {
					name: "docs/experiment",
					alt: "An experiment with three setups and three seeds each. Embedding 24 is better than the baseline, and dots show every seed.",
				},
			},
			{
				title: "A better Playground",
				text: "Ask follow-up questions, and watch the models write their answers.",
				details:
					"Put your fine-tune next to the model it came from and just start talking. You can set a system prompt, the temperature and the longest answer. Small models stay loaded, so you're not left waiting for the next answer.",
				guide: "playground-and-evals",
				picture: {
					name: "docs/playground",
					alt: "The Playground. A fine-tuned model and its base model answer the same support ticket.",
				},
			},
			{
				title: "Nine dark themes",
				text: "Nord, Dracula, Tokyo Night and six more. You can try them on first.",
				details:
					"The charts, the terminal and the code editor all change along with the app. Don't see your favorite? Make your own from one small file.",
				guide: "themes",
				picture: {
					name: "docs/themes",
					alt: "The same experiment in four themes: Nord, Tokyo Night, Gruvbox Dark and Rosé Pine.",
				},
			},
			{
				title: "Saved test sets",
				text: "Give your examples a name, and score every model on the same ones.",
				details:
					"Test sets have versions now, so you can still compare last month's scores. Mark answers by number, pattern or phrase, then look at the questions that only one of your two models got right.",
				guide: "playground-and-evals#evals",
				picture: {
					name: "docs/answers",
					alt: "Two evals compared: the fine-tuned model and its base model on the same 16 questions.",
				},
			},
			{
				title: "Protected test sets",
				text: "Anvil won't start a run that has your test rows in its training data.",
				details:
					"It's easy to train on your test by accident, and an agent might do it on purpose. Anvil keeps fingerprints of the rows, warns you about near copies, and counts how often the set was scored.",
				guide: "protected-test-sets",
				terminal: `$ anvil protect check data/mixed.jsonl
data/mixed.jsonl: 2 rows are in a protected test set (set exam, lines 12, 27).
data/mixed.jsonl: 3 rows look like rows of a protected test set (set exam, lines 17, 21, 29).`,
			},
			{
				title: "One-button setup",
				text: "Anvil installs what fine-tuning needs and doesn't touch your own Python.",
				details:
					"It also looks through your data before a run starts, for copies, cut-off rows, keys, card numbers and email addresses. Better to find those before your model learns them.",
				guide: "fine-tuning",
				picture: {
					name: "docs/review",
					alt: "The review step of a new run. The data check says that training can use 600 of 600 rows.",
				},
			},
			{
				title: "Results you can share",
				text: "Export a run, open someone else's, or upload yours to Hugging Face.",
				details:
					"You get a folder with the code, settings, versions and scores. Your data stays out of it, and you see every file before it's written.",
				guide: "share-a-result",
				picture: {
					name: "docs/export",
					alt: "The Export result window. It lists five files in the folder and two files that stay out.",
				},
			},
		],
		more: [
			{
				title: "Audit a loop",
				text: "`anvil audit` runs an agent's kept changes again and tells you which were real.",
				guide: "audit",
			},
			{
				title: "Referee plugin",
				text: "The audit and protected test sets inside Claude Code or Codex, no app needed.",
				guide: "referee-plugin",
			},
			{
				title: "Needs you",
				text: "Everything that's waiting for you, in one list.",
				guide: "managing-runs#needs-you",
			},
			{
				title: "Better charts",
				text: "Zoom in, smooth them out, or draw them by time or by tokens.",
				guide: "your-own-script#charts",
			},
			{
				title: "Names, tags and pins",
				text: "Rename a run, tag it, keep it at the top or put it away.",
				guide: "managing-runs#names-tags-and-pins",
			},
			{
				title: "Lessons",
				text: "Ask your agent what overfitting is, and it trains tiny models to show you.",
				guide: "agents#lessons",
			},
			{
				title: "A branch from any run",
				text: "Get the exact code of an old run back, on a new Git branch.",
				guide: "managing-runs#repeat-and-resume",
			},
			{
				title: "Agents that carry on",
				text: "If Anvil restarts, your agent picks its experiment up again.",
				guide: "experiments#baselines-and-restarts",
			},
		],
	},
	{
		version: "2.0.30",
		date: "2026-12-24",
		summary: "Runs you can repeat, and tools your agent finds by itself.",
		features: [
			{
				title: "Tools in every chat",
				text: "Claude Code and Codex can train, test and compare models right away. There's nothing to set up.",
				details:
					"When an agent starts a run, you see it live as a card in the chat. When it ends, the agent gets a message, so nobody has to sit and wait.",
				guide: "agents",
				picture: {
					name: "agent-chat",
					alt: "A chat with an agent. Its reply holds live cards for an eval and a training run.",
					note: SAMPLE,
				},
			},
			{
				title: "Safe checkpoints",
				text: "Carry on from the newest checkpoint, even if the app quit in the middle of training.",
				details:
					"Anvil keeps a copy of every checkpoint in the folder of its run and marks the one with the best score, so you don't have to remember which it was.",
				guide: "your-own-script#checkpoints",
				picture: {
					name: "docs/checkpoints",
					alt: "The Checkpoints tab with four checkpoints. The one at step 200 is marked as the best.",
				},
			},
			{
				title: "A new start page",
				text: "Just say what you want to train, or start from a template.",
				guide: "index",
				picture: {
					name: "docs/new-chat",
					alt: "The New chat page, with a message box, three templates and the recent runs.",
				},
			},
		],
		more: [
			{
				title: "Repeatable runs",
				text: "On a Mac, the same settings and seed give you the same numbers.",
				guide: "managing-runs#repeat-and-resume",
			},
			{
				title: "Baseten",
				text: "A second place to rent a GPU. So far, we've only tested it with simulated machines.",
				guide: "other-machines#rented-gpus",
			},
		],
	},
	{
		version: "2.0.23",
		date: "2026-12-23",
		summary: "The one that started it: the first version you could download.",
		features: [
			{
				title: "Local training",
				text: "Train on your own computer, watch the loss fall, and compare runs side by side.",
				guide: "compare-runs",
				picture: {
					name: "docs/compare",
					alt: "Two runs compared: their curves in one chart, their results, and the one setting that changed.",
				},
			},
			{
				title: "Agent teams",
				text: "One agent splits up a big job, and each worker gets its own branch.",
				guide: "agent-teams",
				picture: {
					name: "teams",
					alt: "A team with four tasks: one is done, one is in work, one is blocked and one waits.",
					note: SAMPLE,
				},
			},
			{
				title: "Other machines",
				text: "Your own machines over SSH, and rented Runpod GPUs with spending limits. So far, we've only tested this with simulated machines.",
				guide: "other-machines",
				picture: {
					name: "compute",
					alt: "The Compute page: how busy two GPUs are, and which run used which machine.",
					note: SAMPLE,
				},
			},
		],
		more: [
			{
				title: "Fine-tuning and Playground",
				text: "Train an open model on your own examples, then ask it and the original the same thing.",
				guide: "fine-tuning",
			},
			{
				title: "Experiments",
				text: "Set a goal and a budget, and run each idea more than once.",
				guide: "experiments",
			},
			{
				title: "Runs started by agents",
				text: "Your agent can start a run, and it gets a message when it's done.",
				guide: "agents",
			},
		],
	},
];
