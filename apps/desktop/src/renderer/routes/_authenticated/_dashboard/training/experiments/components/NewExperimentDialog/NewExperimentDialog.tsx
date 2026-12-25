import { type ExperimentStart, experimentStartSchema } from "@anvil/core";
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
import { Input } from "@superset/ui/input";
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
import { FieldIssue, type Issue } from "../../../components/FieldIssue";

interface NewExperimentDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	projects: { id: string; name: string }[];
	defaultProjectId?: string;
	/** Names of the saved test sets, which can score the runs. */
	testSets?: readonly string[];
	isStarting: boolean;
	error: string | null;
	onStart: (projectId: string, input: ExperimentStart) => void;
}

/** No name of a test set has an @. */
const REPORTED = "@";

export function NewExperimentDialog({
	open,
	onOpenChange,
	projects,
	defaultProjectId,
	testSets = [],
	isStarting,
	error,
	onStart,
}: NewExperimentDialogProps) {
	const { t } = useLingui();
	const [chosen, setChosen] = useState<string>();
	const [judge, setJudge] = useState(REPORTED);
	const testSet = testSets.includes(judge) ? judge : undefined;
	const [issues, setIssues] = useState<Record<string, Issue>>({});
	const projectId = chosen ?? defaultProjectId ?? projects[0]?.id ?? "";

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!projectId || isStarting) return;
		const form = new FormData(event.currentTarget);
		const target = String(form.get("target") ?? "").trim();
		const input = experimentStartSchema.safeParse({
			goal: form.get("goal"),
			...(testSet
				? { testSet }
				: { metric: form.get("metric"), direction: form.get("direction") }),
			target: target === "" ? undefined : Number(target),
			maxRuns: Number(form.get("maxRuns")),
			maxMinutes: Number(form.get("maxHours")) * 60,
		});
		// The form asks for hours, and the schema counts minutes.
		const found = (input.error?.issues ?? []).map((issue): Issue => {
			if (issue.path[0] !== "maxMinutes") return issue;
			if (issue.code === "too_small") return { ...issue, minimum: 1 };
			if (issue.code === "too_big") return { ...issue, maximum: 720 };
			return issue;
		});
		setIssues(
			Object.fromEntries(
				found.toReversed().map((issue) => [String(issue.path[0]), issue]),
			),
		);
		if (input.success) onStart(projectId, input.data);
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) setIssues({});
				onOpenChange(next);
			}}
		>
			<DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
				<form onSubmit={submit} noValidate className="flex flex-col gap-5">
					<DialogHeader>
						<DialogTitle>
							<Trans>New experiment</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								Give an agent a goal and a budget. It tries changes, repeats the
								good ones with other seeds, and stops when the budget is used.
							</Trans>
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="experiment-goal">
							<Trans>Goal</Trans>
						</Label>
						<Textarea
							id="experiment-goal"
							aria-invalid={!!issues.goal}
							name="goal"
							rows={2}
							required
							maxLength={2000}
							placeholder={t`For example: lower the validation loss without a larger model`}
						/>
						<FieldIssue issue={issues.goal} />
					</div>
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="experiment-project">
								<Trans>Project</Trans>
							</Label>
							<Select value={projectId} onValueChange={setChosen}>
								<SelectTrigger id="experiment-project" className="w-full">
									<SelectValue placeholder={t`Select a project`} />
								</SelectTrigger>
								<SelectContent>
									{projects.map(({ id, name }) => (
										<SelectItem key={id} value={id}>
											{name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						{testSets.length > 0 && (
							<div className="space-y-2">
								<Label htmlFor="experiment-judge">
									<Trans>Score runs with</Trans>
								</Label>
								<Select value={testSet ?? REPORTED} onValueChange={setJudge}>
									<SelectTrigger id="experiment-judge" className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value={REPORTED}>
											<Trans>A number that they report</Trans>
										</SelectItem>
										{testSets.map((name) => (
											<SelectItem key={name} value={name}>
												{t`Test set: ${name}`}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						)}
						{!testSet && (
							<>
								<div className="space-y-2">
									<Label htmlFor="experiment-metric">
										<Trans>Metric</Trans>
									</Label>
									<Input
										id="experiment-metric"
										aria-invalid={!!issues.metric}
										name="metric"
										required
										maxLength={100}
										defaultValue="validation_loss"
									/>
									<FieldIssue issue={issues.metric} />
								</div>
								<div className="space-y-2">
									<Label htmlFor="experiment-direction">
										<Trans>Better is</Trans>
									</Label>
									<Select name="direction" defaultValue="min">
										<SelectTrigger id="experiment-direction" className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="min">
												<Trans>Lower</Trans>
											</SelectItem>
											<SelectItem value="max">
												<Trans>Higher</Trans>
											</SelectItem>
										</SelectContent>
									</Select>
								</div>
							</>
						)}
						<div className="space-y-2">
							<Label htmlFor="experiment-target">
								<Trans>Target (optional)</Trans>
							</Label>
							<Input
								id="experiment-target"
								aria-invalid={!!issues.target}
								name="target"
								type="number"
								step="any"
							/>
							<FieldIssue issue={issues.target} />
						</div>
						<div className="space-y-2">
							<Label htmlFor="experiment-runs">
								<Trans>Most runs</Trans>
							</Label>
							<Input
								id="experiment-runs"
								aria-invalid={!!issues.maxRuns}
								name="maxRuns"
								type="number"
								min={1}
								max={200}
								required
								defaultValue={10}
							/>
							<FieldIssue issue={issues.maxRuns} />
						</div>
						<div className="space-y-2">
							<Label htmlFor="experiment-hours">
								<Trans>Most training time (hours)</Trans>
							</Label>
							<Input
								id="experiment-hours"
								aria-invalid={!!issues.maxMinutes}
								name="maxHours"
								type="number"
								min={1}
								max={720}
								required
								defaultValue={2}
							/>
							<FieldIssue issue={issues.maxMinutes} />
						</div>
					</div>
					{error && (
						<p role="alert" className="text-destructive text-sm">
							{error}
						</p>
					)}
					<DialogFooter>
						<Button type="submit" size="sm" disabled={!projectId || isStarting}>
							<LuBot aria-hidden className="size-3.5" />
							<Trans>Start with an agent</Trans>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
