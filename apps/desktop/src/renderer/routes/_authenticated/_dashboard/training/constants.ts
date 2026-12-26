export const TRAINING_AGENT_PROMPT =
	"Use the bundled Anvil training skill to help me plan a run. Ask what I want to train and what data I want to use. Check the data, choose settings that fit my hardware, and do a short smoke run. Then tell me the settings, start the full run, and tell me how it goes.";

/** One color for each run in a comparison, in the order of the selection. */
export const RUN_COLORS = [
	"var(--link)",
	"var(--chart-2)",
	"var(--chart-3)",
	// The last two are pale in light themes. Text color in the mix gives them contrast.
	"color-mix(in oklab, var(--chart-4) 62%, var(--foreground))",
	"color-mix(in oklab, var(--chart-5) 62%, var(--foreground))",
];
/** The line pattern of each run, so color is not the only sign. */
export const RUN_DASHES = [undefined, "7 3", "2 3", "10 3 2 3", "4 2"];

/** The frame of a part of a page. The fill is solid, so a fixed table cell can repeat it. */
export const PANE_SURFACE =
	"rounded-lg border border-border/70 bg-[var(--anvil-surface)]";

/** A line between the rows of a flush list. It starts and ends with the text, not with the hover fill. */
export const ROW_RULE =
	"relative after:pointer-events-none after:absolute after:inset-x-3 after:top-0 after:h-px after:bg-border first:after:hidden";

/** The row of the open page in a list. The row itself must be `relative`. */
export const OPEN_ROW =
	"bg-fill-selected before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-highlight hover:bg-fill-selected";

/** A group of small choices in the title row of a section. */
export const CHOICE_GROUP =
	"flex h-6 w-fit shrink-0 items-center gap-0 rounded-md border border-border p-px";
export const CHOICE =
	"h-5 min-w-0 flex-none rounded-[5px] border-0 px-2 font-normal text-muted-foreground text-xs first:rounded-[5px] last:rounded-[5px] hover:text-foreground data-[state=on]:bg-fill-selected data-[state=on]:text-foreground";

/** A tab in the header of a pane. */
export const PANE_TAB =
	"relative h-9 flex-none rounded-md border-0 px-2.5 font-normal text-[13px] text-muted-foreground after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-highlight after:opacity-0 hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:after:opacity-100 dark:data-[state=active]:bg-transparent";

/** The head of a plain table in a pane. */
export const TABLE_HEAD = "h-7 font-normal text-muted-foreground text-xs";
export const TABLE_CELL = "h-8 border-border border-t";
