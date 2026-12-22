import { type ExperimentInput, experimentInputSchema } from "@anvil/core";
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

interface NewExperimentDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	projects: { id: string; name: string }[];
	defaultProjectId?: string;
	isStarting: boolean;
	error: string | null;
	onStart: (projectId: string, input: ExperimentInput) => void;
}

export function NewExperimentDialog({
	open,
	onOpenChange,
	projects,
	defaultProjectId,
	isStarting,
	error,
	onStart,
}: NewExperimentDialogProps) {
	const { t } = useLingui();
	const [chosen, setChosen] = useState<string>();
	const projectId = chosen ?? defaultProjectId ?? projects[0]?.id ?? "";

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!projectId || isStarting) return;
		const form = new FormData(event.currentTarget);
		const target = String(form.get("target") ?? "").trim();
		const input = experimentInputSchema.safeParse({
			goal: form.get("goal"),
			metric: form.get("metric"),
			direction: form.get("direction"),
			target: target === "" ? undefined : Number(target),
			maxRuns: Number(form.get("maxRuns")),
			maxMinutes: Number(form.get("maxHours")) * 60,
		});
		if (input.success) onStart(projectId, input.data);
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
				<form onSubmit={submit} className="flex flex-col gap-5">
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
							name="goal"
							rows={2}
							required
							maxLength={2000}
							placeholder={t`For example: lower the validation loss without a larger model`}
						/>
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
						<div className="space-y-2">
							<Label htmlFor="experiment-metric">
								<Trans>Metric</Trans>
							</Label>
							<Input
								id="experiment-metric"
								name="metric"
								required
								maxLength={100}
								defaultValue="validation_loss"
							/>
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
						<div className="space-y-2">
							<Label htmlFor="experiment-target">
								<Trans>Target (optional)</Trans>
							</Label>
							<Input
								id="experiment-target"
								name="target"
								type="number"
								step="any"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="experiment-runs">
								<Trans>Most runs</Trans>
							</Label>
							<Input
								id="experiment-runs"
								name="maxRuns"
								type="number"
								min={1}
								max={200}
								required
								defaultValue={10}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="experiment-hours">
								<Trans>Most training time (hours)</Trans>
							</Label>
							<Input
								id="experiment-hours"
								name="maxHours"
								type="number"
								min={1}
								max={720}
								required
								defaultValue={2}
							/>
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
