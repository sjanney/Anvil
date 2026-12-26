import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	expect,
	fireEvent,
	spyOn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
import { RunProgressChart } from "./RunProgressChart";

const baseline = {
	name: "Baseline",
	samples: [
		{ step: 1, values: { loss: 1.4, learning_rate: 0.01 } },
		{ step: 2, values: { loss: 1.1, learning_rate: 0.008 } },
		{ step: 3, values: { loss: 0.8, learning_rate: 0.006 } },
	],
};

const meta = {
	component: RunProgressChart,
	args: { series: [baseline] },
} satisfies Meta<typeof RunProgressChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Finished: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("heading", { name: "Progress" }),
		).toBeVisible();
	},
};
export const Live: Story = { args: { live: true } };
export const Compact: Story = { args: { compact: true, live: true } };
export const Compare: Story = {
	args: {
		series: [
			baseline,
			{
				name: "Candidate",
				samples: [
					{ step: 1, values: { loss: 1.2 } },
					{ step: 2, values: { loss: 0.8 } },
					{ step: 3, values: { loss: 0.5 } },
				],
			},
		],
	},
};

export const SmoothOnALogScale: Story = {
	args: {
		series: [
			{
				name: "Noisy",
				samples: Array.from({ length: 200 }, (_, at) => ({
					step: at + 1,
					values: {
						loss: 4 * Math.exp(-at / 40) + 0.05 + 0.04 * Math.sin(at * 2.4),
					},
				})),
			},
		],
	},
	play: async ({ canvas, canvasElement }) => {
		const curves = () =>
			canvasElement.querySelectorAll(".recharts-line-curve").length;
		await canvas.findByRole("button", { name: "Smooth" });
		await expect(curves()).toBe(1);
		await userEvent.click(canvas.getByRole("button", { name: "Smooth" }));
		await expect(curves()).toBe(2);
		await userEvent.click(canvas.getByRole("button", { name: "Log scale" }));
		await expect(
			canvas.getByRole("button", { name: "Log scale" }),
		).toHaveAttribute("aria-pressed", "true");
	},
};

const timed = (name: string, secondsPerStep: number) => ({
	name,
	samples: Array.from({ length: 40 }, (_, at) => ({
		step: at * 10,
		seconds: 60 + at * 10 * secondsPerStep,
		values: { loss: 3 * Math.exp(-at / 12) },
	})),
});

export const ByTime: Story = {
	args: { series: [timed("Fast", 2), timed("Slow", 5)] },
	play: async ({ canvas, canvasElement }) => {
		const lastTick = () =>
			[
				...canvasElement.querySelectorAll(
					".recharts-xAxis .recharts-cartesian-axis-tick-value",
				),
			].at(-1)?.textContent;
		await waitFor(() => expect(lastTick()).toBe("390"));
		await userEvent.click(canvas.getByRole("button", { name: "By time" }));
		await waitFor(() => expect(lastTick()).toMatch(/min$/));
	},
};

const counted = (name: string, tokensPerStep: number) => ({
	name,
	samples: timed(name, 2).samples.map(({ step, values }) => ({
		step,
		values: { ...values, trained_tokens: step * tokensPerStep },
	})),
});

export const ByTokens: Story = {
	args: { series: [counted("Short rows", 400), counted("Long rows", 1600)] },
	play: async ({ canvas, canvasElement }) => {
		const lastTick = () =>
			[
				...canvasElement.querySelectorAll(
					".recharts-xAxis .recharts-cartesian-axis-tick-value",
				),
			].at(-1)?.textContent;
		await waitFor(() => expect(lastTick()).toBe("390"));
		await userEvent.click(canvas.getByRole("button", { name: "By tokens" }));
		await waitFor(() => expect(lastTick()).toBe("624K"));
	},
};

export const InASmallWindow: Story = {
	args: { series: [counted("Short rows", 400), counted("Long rows", 1600)] },
	play: async ({ canvas }) => {
		const title = canvas.getByRole("heading", { name: "Progress" });
		const frame = title.closest("section") as HTMLElement;
		// The controls fit beside a part of the title at some of these widths.
		for (let width = 300; width <= 520; width += 20) {
			frame.style.width = `${width}px`;
			await expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
		}
	},
};

export const NoLogScaleForZero: Story = {
	args: {
		series: [
			{
				name: "Accuracy",
				samples: [0, 0.4, 0.7].map((accuracy, step) => ({
					step,
					values: { accuracy },
				})),
			},
		],
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: "Progress" });
		await expect(
			canvas.queryByRole("button", { name: "Log scale" }),
		).not.toBeInTheDocument();
	},
};

export const SavesAPicture: Story = {
	args: { series: [{ ...baseline, name: "Baseline <1>" }] },
	play: async ({ canvas, canvasElement }) => {
		await waitFor(() =>
			expect(
				canvasElement.querySelector("path.recharts-line-curve"),
			).toBeInTheDocument(),
		);
		const createUrl = spyOn(URL, "createObjectURL");
		const click = spyOn(HTMLAnchorElement.prototype, "click");
		click.mockImplementation(() => {});
		await userEvent.click(
			canvas.getByRole("button", { name: "Save chart as picture" }),
		);
		await waitFor(() => expect(click).toHaveBeenCalledOnce(), {
			timeout: 4000,
		});
		const blob = createUrl.mock.calls[0]?.[0] as Blob;
		click.mockRestore();
		createUrl.mockRestore();
		await expect(blob.type).toBe("image/png");
		const { width, height } = await createImageBitmap(blob);
		await expect(width).toBeGreaterThan(height);
	},
};

export const ZoomsIntoADraggedRange: Story = {
	args: SmoothOnALogScale.args,
	play: async ({ canvas, canvasElement }) => {
		const chart = await waitFor(() => {
			const found = canvasElement.querySelector(".recharts-wrapper");
			if (!found) throw new Error("No chart yet.");
			return found;
		});
		const ticks = () =>
			[
				...canvasElement.querySelectorAll(
					".recharts-xAxis .recharts-cartesian-axis-tick-value",
				),
			].map((tick) => Number(tick.textContent));
		await waitFor(() => expect(ticks().at(-1)).toBe(200));
		const { left, top, width, height } = chart.getBoundingClientRect();
		const at = (share: number) => ({
			clientX: left + width * share,
			clientY: top + height / 2,
		});
		fireEvent.mouseDown(chart, at(0.4));
		fireEvent.mouseMove(chart, at(0.6));
		await waitFor(() =>
			expect(
				canvasElement.querySelector(".recharts-reference-area"),
			).toBeInTheDocument(),
		);
		// The mouse is released outside the chart.
		fireEvent.mouseUp(window);
		const reset = await canvas.findByRole("button", { name: "Reset zoom" });
		await expect(ticks()[0]).toBeGreaterThan(50);
		await expect(ticks().at(-1)).toBeLessThan(150);
		await userEvent.click(reset);
		await expect(ticks().at(-1)).toBe(200);
		await expect(reset).not.toBeInTheDocument();
	},
};

/** Contrast with white, as the browser paints the color. */
function contrastOnWhite(color: string) {
	const context = document.createElement("canvas").getContext("2d");
	if (!context) throw new Error("No canvas.");
	context.fillStyle = color;
	context.fillRect(0, 0, 1, 1);
	const [red = 0, green = 0, blue = 0] = [
		...context.getImageData(0, 0, 1, 1).data.slice(0, 3),
	].map((byte) => {
		const channel = byte / 255;
		return channel <= 0.04045
			? channel / 12.92
			: ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 1.05 / (0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05);
}

export const FiveRunsInTheLightTheme: Story = {
	globals: { theme: "light" },
	args: {
		series: [1, 2, 3, 4, 5].map((run) => ({
			name: `Seed ${run}`,
			samples: baseline.samples.map(({ step, values }) => ({
				step,
				values: { loss: values.loss + run / 10 },
			})),
		})),
	},
	play: async ({ canvasElement }) => {
		const lines = [...canvasElement.querySelectorAll("li line")];
		await expect(lines).toHaveLength(5);
		for (const line of lines)
			await expect(
				contrastOnWhite(getComputedStyle(line).stroke),
			).toBeGreaterThanOrEqual(3);
		await expect(
			new Set(lines.map((line) => getComputedStyle(line).strokeDasharray)).size,
		).toBe(5);
	},
};
