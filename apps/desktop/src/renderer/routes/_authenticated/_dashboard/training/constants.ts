export const TRAINING_AGENT_PROMPT =
	"Use the bundled Anvil training skill to help me plan a run. Ask what I want to train and what data I want to use. Check the data, choose settings that fit my hardware, and do a short smoke run. Then tell me the settings, start the full run, and tell me how it goes.";

/** One color for each run in a comparison, in the order of the selection. */
export const RUN_COLORS = [
	"var(--link)",
	"var(--chart-2)",
	"var(--chart-3)",
	"var(--chart-4)",
	"var(--chart-5)",
];

/** A tab in the header of a pane. */
export const PANE_TAB =
	"h-7 flex-none rounded-md border-0 px-2.5 font-normal text-[13px] text-muted-foreground hover:bg-fill-hover data-[state=active]:bg-fill-selected data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:bg-fill-selected";

/** The head of a plain table in a pane. */
export const TABLE_HEAD = "h-7 font-normal text-muted-foreground text-xs";
export const TABLE_CELL = "h-8 border-border border-t";
