export type DatasetIssue = "duplicate" | "empty" | "validation" | "unreadable";

export type DatasetFilter = DatasetIssue | "long" | "all";

export interface DatasetQuery {
	filter: DatasetFilter;
	search: string;
	maxTokens: number;
	page: number;
}

export interface DatasetPage {
	total: number;
	matched: number;
	counts: Record<DatasetIssue, number>;
	lengths: [tokens: number, count: number][];
	rows: {
		index: number;
		tokens: number;
		issues: DatasetIssue[];
		turns: { role: string; content: string }[];
	}[];
}
