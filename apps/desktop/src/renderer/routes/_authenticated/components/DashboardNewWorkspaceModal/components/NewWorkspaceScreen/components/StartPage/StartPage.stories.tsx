import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { useTrainingTemplates } from "renderer/routes/_authenticated/_dashboard/hooks/useTrainingTemplates";
import { expect } from "storybook/test";
import { TemplateRows } from "../StartLists/components/TemplateRows";
import { StartPage } from "./StartPage";

/** The page with a plain text field in place of the real composer. */
function StartPageExample({ notice }: { notice?: string }) {
	const templates = useTrainingTemplates();
	const field = useRef<HTMLTextAreaElement>(null);
	const [draft, setDraft] = useState("");
	const [preview, setPreview] = useState<string | null>(null);
	return (
		<div className="flex h-screen bg-background">
			<StartPage
				isPromptEmpty={draft === ""}
				onFocusComposer={() => field.current?.focus()}
				notice={
					notice && (
						<p className="-mb-4 rounded-t-2xl border border-border border-b-0 px-3.5 pt-1.5 pb-5.5 text-muted-foreground text-xs">
							{notice}
						</p>
					)
				}
				composer={
					<textarea
						ref={field}
						aria-label="Prompt"
						className="block h-26 w-full resize-none rounded-2xl bg-card px-4 py-3.5 text-sm outline-none ring-1 ring-border"
						placeholder={preview ?? "Describe a model, a dataset or a behavior"}
						value={draft}
						onChange={({ target }) => setDraft(target.value)}
					/>
				}
				context={<span className="px-2 text-xs">No project</span>}
				contextEnd={<span className="px-2 text-xs">This device</span>}
			>
				<TemplateRows
					isWide
					picked={draft}
					templates={templates}
					onPick={(prompt) => {
						setDraft(prompt);
						field.current?.focus();
					}}
					onPreview={setPreview}
				/>
			</StartPage>
		</div>
	);
}

const meta = { component: StartPageExample } satisfies Meta<
	typeof StartPageExample
>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Keyboard: Story = {
	play: async ({ canvas, userEvent }) => {
		const field = canvas.getByRole("textbox", { name: "Prompt" });
		const first = canvas.getByRole("button", { name: "Fine-tune with LoRA" });
		await userEvent.click(field);
		await userEvent.keyboard("{ArrowDown}");
		await expect(first).toHaveFocus();
		await expect(field).toHaveAttribute(
			"placeholder",
			expect.stringContaining("LoRA"),
		);
		await userEvent.keyboard("{ArrowUp}");
		await expect(field).toHaveFocus();
		await userEvent.click(first);
		await expect(field).toHaveDisplayValue(/^Help me fine-tune/);
		await expect(first).toHaveAttribute("aria-pressed", "true");
	},
};

export const WithNotice: Story = {
	args: { notice: "Claude Code needs you to sign in before it can start." },
};
