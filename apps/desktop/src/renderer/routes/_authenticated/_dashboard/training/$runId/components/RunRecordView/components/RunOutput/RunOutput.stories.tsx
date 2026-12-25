import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RunOutput } from "./RunOutput";

const lines = (from: number, to: number) =>
	Array.from(
		{ length: to - from },
		(_, index) => `step ${from + index}  loss 0.412`,
	).join("\n");

/** A log that a button makes longer, as a poll of an active run does. */
function GrowingLog({
	rotates = false,
	errorLine,
}: {
	rotates?: boolean;
	errorLine?: string;
}) {
	const [end, setEnd] = useState(120);
	return (
		<div className="flex h-[420px] flex-col gap-2">
			<button type="button" onClick={() => setEnd(end + 20)}>
				More output
			</button>
			<div className="min-h-0 flex-1">
				<RunOutput
					fill
					logTail={lines(rotates ? end - 120 : 0, end)}
					logTruncated={rotates}
					errorLine={errorLine}
				/>
			</div>
		</div>
	);
}

const meta = {
	component: GrowingLog,
} satisfies Meta<typeof GrowingLog>;
export default meta;

type Story = StoryObj<typeof meta>;

const logOf = (canvasElement: HTMLElement) => {
	const log = canvasElement.querySelector("pre");
	if (!log) throw new Error("No log.");
	return log;
};
const fromEnd = (log: HTMLElement) =>
	log.scrollHeight - log.scrollTop - log.clientHeight;

export const FollowsTheEnd: Story = {
	play: async ({ canvas, canvasElement }) => {
		const log = logOf(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "More output" }));
		await waitFor(() => expect(log).toHaveTextContent("step 139"));
		await expect(fromEnd(log)).toBeLessThan(2);
		await expect(
			canvas.queryByRole("button", { name: "Jump to latest" }),
		).not.toBeInTheDocument();
	},
};

export const StaysWhereYouRead: Story = {
	play: async ({ canvas, canvasElement }) => {
		const log = logOf(canvasElement);
		log.scrollTop = 0;
		const jump = await canvas.findByRole("button", { name: "Jump to latest" });
		await userEvent.click(canvas.getByRole("button", { name: "More output" }));
		await waitFor(() => expect(log).toHaveTextContent("step 139"));
		await expect(log.scrollTop).toBe(0);
		await userEvent.click(jump);
		await waitFor(() => expect(fromEnd(log)).toBeLessThan(2));
	},
};

export const KeepsTheTextWhenOldLinesAreDropped: Story = {
	args: { rotates: true },
	play: async ({ canvas, canvasElement }) => {
		const log = logOf(canvasElement);
		log.scrollTop = 0;
		await canvas.findByRole("button", { name: "Jump to latest" });
		await userEvent.click(canvas.getByRole("button", { name: "More output" }));
		await expect(within(log).getByText(/^step 0 /)).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Jump to latest" }),
		);
		await waitFor(() => expect(log).toHaveTextContent("step 139"));
		await expect(log).not.toHaveTextContent("step 0 ");
	},
};

export const FindsText: Story = {
	args: { errorLine: "step 7  loss 0.412" },
	play: async ({ canvas, canvasElement }) => {
		const log = logOf(canvasElement);
		const search = canvas.getByRole("searchbox");
		await userEvent.type(search, "STEP 11");
		await expect(canvas.getByRole("status")).toHaveTextContent("1 of 11");
		const current = () => log.querySelector("mark[aria-current]");
		await expect(current()?.nextSibling).toHaveTextContent("loss 0.412");
		await userEvent.type(search, "{Shift>}{Enter}{/Shift}");
		await expect(canvas.getByRole("status")).toHaveTextContent("11 of 11");

		await userEvent.click(canvas.getByRole("button", { name: "Show error" }));
		await expect(current()).toHaveTextContent("step 7 loss 0.412");
		await waitFor(() => expect(log.scrollTop).toBeLessThan(200));

		await userEvent.clear(search);
		await userEvent.type(search, "nothing like this");
		await expect(canvas.getByRole("status")).toHaveTextContent("No matches");
	},
};
