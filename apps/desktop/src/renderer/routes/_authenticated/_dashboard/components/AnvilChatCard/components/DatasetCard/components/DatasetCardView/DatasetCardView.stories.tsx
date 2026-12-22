import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { DatasetPage, DatasetQuery } from "../../types";
import { DatasetCardView } from "./DatasetCardView";

const row = (
	index: number,
	question: string,
	answer: string,
	tokens: number,
	issues: DatasetPage["rows"][number]["issues"] = [],
) => ({
	index,
	tokens,
	issues,
	turns: [
		{ role: "user", content: question },
		{ role: "assistant", content: answer },
	],
});

const PAGE: DatasetPage = {
	total: 640,
	matched: 8,
	counts: { duplicate: 4, empty: 3, validation: 2, unreadable: 0 },
	lengths: Array.from({ length: 30 }, (_, index) => [
		20 + index * 33,
		Math.round(90 * Math.exp(-(((index - 5) / 5) ** 2)) + 1),
	]),
	rows: [
		row(
			11,
			"Can I get a refund after a month?",
			"No. Refunds are only available for 30 days.",
			18,
			["validation"],
		),
		row(
			40,
			"Refund for seats we never used",
			"Yes, if you ask within 14 days.",
			15,
		),
		row(
			41,
			"Can I get a refund on an annual plan?",
			"Only in the first 14 days.",
			16,
			["duplicate"],
		),
		row(
			207,
			"Explain every refund rule",
			"Refunds depend on the plan, the country and the date.",
			742,
		),
		row(318, "There is a charge I want back", "", 8, ["empty"]),
		row(
			402,
			"Who approves a refund?",
			"The billing team reads each request.",
			14,
		),
	],
};

function Controlled({
	query: initial,
	...props
}: Omit<ComponentProps<typeof DatasetCardView>, "onQueryChange">) {
	const [query, setQuery] = useState<DatasetQuery>(initial);
	return <DatasetCardView {...props} query={query} onQueryChange={setQuery} />;
}

const onQuote = fn();

const meta = {
	component: Controlled,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		title: "Support training data",
		chrome: { source: '{ "card": "dataset" }', onQuote },
		file: "data/support_train.jsonl",
		page: PAGE,
		query: { filter: "all", search: "refund", maxTokens: 512, page: 0 },
	},
} satisfies Meta<typeof Controlled>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Examples: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: /Explain every refund rule/ }),
		);
		await expect(canvas.getByText(/The last 230 are cut off/)).toBeVisible();
		await userEvent.click(
			canvas.getByRole("checkbox", { name: /after a month/ }),
		);
		await userEvent.click(
			canvas.getByRole("button", { name: "Ask about 1 selected" }),
		);
		await expect(onQuote.mock.lastCall?.[0]).toContain("- 12: user: Can I");
	},
};

export const Lengths: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("radio", { name: "Length" }));
		const slider = canvas.getByRole("slider");
		slider.focus();
		await userEvent.keyboard("{ArrowLeft}");
		await expect(canvas.getByText(/are longer than 448 tokens/)).toBeVisible();
	},
};
