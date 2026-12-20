import { type RunSpec, runSpecSchema } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { FieldError } from "@superset/ui/field";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Textarea } from "@superset/ui/textarea";
import { type FormEvent, useState } from "react";
import { LuBot } from "react-icons/lu";

export const EXAMPLE_SPEC = JSON.stringify(
	{
		version: 1,
		name: "Linear regression",
		command: "python3",
		args: ["-u", "docs/anvil/starter/linear_regression.py"],
	},
	null,
	2,
);

interface NewRunDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	projects: { id: string; name: string }[];
	isLaunching: boolean;
	launchError: string | null;
	onLaunch: (input: { projectId: string; spec: RunSpec }) => void;
	onAskAgent: () => void;
}

function specProblem(text: string): string | null {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return "json";
	}
	const parsed = runSpecSchema.safeParse(json);
	return parsed.success
		? null
		: parsed.error.issues
				.map((issue) =>
					issue.path.length > 0
						? `${issue.path.join(".")}: ${issue.message}`
						: issue.message,
				)
				.join("\n");
}

export function NewRunDialog({
	open,
	onOpenChange,
	projects,
	isLaunching,
	launchError,
	onLaunch,
	onAskAgent,
}: NewRunDialogProps) {
	const { t } = useLingui();
	const [chosenProjectId, setChosenProjectId] = useState("");
	const [spec, setSpec] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const projectId =
		chosenProjectId || (projects.length === 1 ? (projects[0]?.id ?? "") : "");

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const found = specProblem(spec);
		setProblem(found);
		if (found) return;
		onLaunch({ projectId, spec: runSpecSchema.parse(JSON.parse(spec)) });
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<form onSubmit={submit} className="flex flex-col gap-5">
					<DialogHeader>
						<DialogTitle>
							<Trans>New training run</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								Anvil runs the command from the project folder and queues it for
								the GPU.
							</Trans>
						</DialogDescription>
					</DialogHeader>

					<div className="flex flex-col gap-2">
						<Label htmlFor="anvil-run-project">
							<Trans>Project</Trans>
						</Label>
						<Select value={projectId} onValueChange={setChosenProjectId}>
							<SelectTrigger id="anvil-run-project" className="w-full">
								<SelectValue placeholder={t`Select a project`} />
							</SelectTrigger>
							<SelectContent>
								{projects.map((project) => (
									<SelectItem key={project.id} value={project.id}>
										{project.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="flex flex-col gap-2">
						<div className="flex items-center justify-between gap-2">
							<Label htmlFor="anvil-run-spec">
								<Trans>Run spec</Trans>
							</Label>
							<Button
								type="button"
								variant="ghost"
								size="xs"
								className="-mr-2 text-muted-foreground"
								onClick={() => {
									setSpec(EXAMPLE_SPEC);
									setProblem(null);
								}}
							>
								<Trans>Use example</Trans>
							</Button>
						</div>
						<Textarea
							id="anvil-run-spec"
							value={spec}
							spellCheck={false}
							aria-invalid={problem !== null}
							placeholder={EXAMPLE_SPEC}
							onChange={(event) => {
								setSpec(event.target.value);
								setProblem(null);
							}}
							className="min-h-48 font-mono text-xs leading-5"
						/>
						{problem !== null && (
							<FieldError className="whitespace-pre-wrap text-xs">
								{problem === "json" ? (
									<Trans>The run spec is not valid JSON.</Trans>
								) : (
									problem
								)}
							</FieldError>
						)}
						{launchError !== null && (
							<FieldError className="text-xs">{launchError}</FieldError>
						)}
					</div>

					<DialogFooter className="items-center sm:justify-between">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="text-muted-foreground"
							onClick={onAskAgent}
						>
							<LuBot className="size-3.5" />
							<Trans>Ask the agent instead</Trans>
						</Button>
						<Button
							type="submit"
							size="sm"
							disabled={!projectId || !spec.trim() || isLaunching}
						>
							<Trans>Start run</Trans>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
