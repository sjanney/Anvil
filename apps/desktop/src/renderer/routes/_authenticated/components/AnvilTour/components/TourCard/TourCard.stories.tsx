import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent } from "storybook/test";
import { useTourSteps } from "../../hooks/useTourSteps";
import { TourCard } from "./TourCard";

function Tour({
	first = 0,
	onClose,
	onStartFirstRun,
}: {
	first?: number;
	onClose: () => void;
	onStartFirstRun: () => void;
}) {
	const steps = useTourSteps();
	const [step, setStep] = useState(first);
	const shown = steps[step];
	if (!shown) return null;
	return (
		<div className="h-80">
			<TourCard
				title={shown.title}
				text={shown.text}
				step={step}
				count={steps.length}
				onStep={setStep}
				onClose={onClose}
				onStartFirstRun={onStartFirstRun}
			/>
		</div>
	);
}

const meta = {
	component: Tour,
	args: { onClose: fn(), onStartFirstRun: fn() },
} satisfies Meta<typeof Tour>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstStep: Story = {
	play: async ({ canvas, args }) => {
		await expect(canvas.getByText("1 of 8")).toBeVisible();
		await expect(
			canvas.queryByRole("button", { name: "Back" }),
		).not.toBeInTheDocument();
		await userEvent.click(canvas.getByRole("button", { name: "Close tour" }));
		await expect(args.onClose).toHaveBeenCalledOnce();
	},
};

export const LongestStep: Story = { args: { first: 5 } };

export const EveryStepEndsWithARun: Story = {
	play: async ({ canvas, args }) => {
		for (let step = 1; step < 8; step++)
			await userEvent.click(canvas.getByRole("button", { name: "Next" }));
		await expect(
			canvas.getByRole("heading", { name: "Start your first run" }),
		).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Open tiny text model" }),
		);
		await expect(args.onStartFirstRun).toHaveBeenCalledOnce();
	},
};
