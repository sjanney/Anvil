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
		summary: "The biggest update so far, with 77 changes.",
		features: [
			{
				title: "A fair test",
				text: "Experiments only call a setup better when luck can't explain the gap.",
				details:
					"Anvil repeats each setup with new seeds and asks for a larger gap when you try more ideas. You also get a report of the whole experiment: one page to read in the morning, with every run and the reason it was tried.",
				guide: "experiments",
				picture: {
					name: "docs/experiment",
					alt: "An experiment with three setups and three seeds each. Embedding 24 is better than the baseline, and dots show every seed.",
				},
			},
			{
				title: "A better Playground",
				text: "Ask follow-up questions, and read the answers while the models write them.",
				details:
					"Put your fine-tune next to the model it came from. Set a system prompt, the temperature and the longest answer. A small model stays loaded, so the next answer starts sooner.",
				guide: "playground-and-evals",
				picture: {
					name: "docs/playground",
					alt: "The Playground. A fine-tuned model and its base model answer the same support ticket.",
				},
			},
			{
				title: "Nine dark themes",
				text: "Nord, Dracula, Tokyo Night and six more. Try one on before you pick it.",
				details:
					"The charts, the terminal and the code editor change with the app. You can also make your own from one small file.",
				guide: "themes",
				picture: {
					name: "docs/themes",
					alt: "The same experiment in four themes: Nord, Tokyo Night, Gruvbox Dark and Rosé Pine.",
				},
			},
			{
				title: "Test sets that keep their word",
				text: "Save your examples under a name, and score every model on the same ones.",
				details:
					"A saved test set has versions, so old scores stay comparable. Count an answer as right by its number, a pattern or a phrase, then see which questions only one of two models got right.",
				guide: "playground-and-evals#evals",
				picture: {
					name: "docs/answers",
					alt: "Two evals compared: the fine-tuned model and its base model on the same 16 questions.",
				},
			},
			{
				title: "Protected test sets",
				text: "A run is refused if its training data holds a row of your test set.",
				details:
					"Anvil saves fingerprints of the rows, warns about near copies, and counts how often the set was scored.",
				guide: "protected-test-sets",
				terminal: `$ anvil protect check data/mixed.jsonl
data/mixed.jsonl: 2 rows are in a protected test set (set exam, lines 12, 27).
data/mixed.jsonl: 3 rows look like rows of a protected test set (set exam, lines 17, 21, 29).`,
			},
			{
				title: "One-button setup",
				text: "Anvil installs what fine-tuning needs, and leaves your own Python alone.",
				details:
					"Before a run starts, it also checks your data for copies, cut-off rows, keys, card numbers and email addresses.",
				guide: "fine-tuning",
				picture: {
					name: "docs/review",
					alt: "The review step of a new run. The data check says that training can use 600 of 600 rows.",
				},
			},
			{
				title: "Results you can share",
				text: "Export a run, open one from somebody else, or upload it to Hugging Face.",
				details:
					"The folder has the code, settings, versions and scores. Your data stays out, and you see every file first.",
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
				text: "`anvil audit` runs an agent's kept changes again and says which hold up.",
				guide: "audit",
			},
			{
				title: "Referee plugin",
				text: "The audit and protected test sets in Claude Code or Codex, without the app.",
				guide: "referee-plugin",
			},
			{
				title: "Needs you",
				text: "Everything that waits for a person, in one list.",
				guide: "managing-runs#needs-you",
			},
			{
				title: "Better charts",
				text: "Zoom, smooth, or draw them by time or by tokens.",
				guide: "your-own-script#charts",
			},
			{
				title: "Names, tags and pins",
				text: "Rename a run, tag it, keep it on top or archive it.",
				guide: "managing-runs#names-tags-and-pins",
			},
			{
				title: "Lessons",
				text: "Ask an agent to teach you overfitting, and it trains tiny models to show you.",
				guide: "agents#lessons",
			},
			{
				title: "A branch from any run",
				text: "Get the exact code of a run back on a new Git branch.",
				guide: "managing-runs#repeat-and-resume",
			},
			{
				title: "Work that goes on",
				text: "An agent continues its experiment after Anvil restarts.",
				guide: "experiments#baselines-and-restarts",
			},
		],
	},
	{
		version: "2.0.30",
		date: "2026-12-24",
		summary: "Results that repeat, and tools that agents find on their own.",
		features: [
			{
				title: "Tools in every chat",
				text: "Claude Code and Codex can train, test and compare models with nothing to set up.",
				details:
					"The runs that an agent starts are live cards in the chat, and it gets a message when one ends.",
				guide: "agents",
				picture: {
					name: "agent-chat",
					alt: "A chat with an agent. Its reply holds live cards for an eval and a training run.",
					note: SAMPLE,
				},
			},
			{
				title: "Safe checkpoints",
				text: "Resume from the newest checkpoint, even if the app quit during training.",
				details:
					"Anvil copies each checkpoint into the folder of its run, and marks the one with the best score.",
				guide: "your-own-script#checkpoints",
				picture: {
					name: "docs/checkpoints",
					alt: "The Checkpoints tab with four checkpoints. The one at step 200 is marked as the best.",
				},
			},
			{
				title: "A new start page",
				text: "Say what you want to train, or start from a template.",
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
				text: "The same settings and seed give the same numbers on a Mac.",
				guide: "managing-runs#repeat-and-resume",
			},
			{
				title: "Baseten",
				text: "A second place to rent a GPU. Tested with simulated machines only.",
				guide: "other-machines#rented-gpus",
			},
		],
	},
	{
		version: "2.0.23",
		date: "2026-12-23",
		summary: "The first version you could download.",
		features: [
			{
				title: "Local training",
				text: "Start runs on your own computer, follow the loss live, and compare runs side by side.",
				guide: "compare-runs",
				picture: {
					name: "docs/compare",
					alt: "Two runs compared: their curves in one chart, their results, and the one setting that changed.",
				},
			},
			{
				title: "Agent teams",
				text: "One agent splits up a job, and each worker gets its own branch.",
				guide: "agent-teams",
				picture: {
					name: "teams",
					alt: "A team with four tasks: one is done, one is in work, one is blocked and one waits.",
					note: SAMPLE,
				},
			},
			{
				title: "Other machines",
				text: "SSH machines and rented Runpod GPUs, with spending limits. Tested with simulated machines only.",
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
				text: "Train an open model on your own examples, then ask it and the original the same question.",
				guide: "fine-tuning",
			},
			{
				title: "Experiments",
				text: "Set a goal and a budget, and repeat each setup with new seeds.",
				guide: "experiments",
			},
			{
				title: "Runs started by agents",
				text: "An agent starts a run and gets a message when it ends.",
				guide: "agents",
			},
		],
	},
];
