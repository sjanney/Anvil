import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import type { ReactNode } from "react";
import { useTaskStatusLabel } from "../../../../../../../../hooks/useTaskStatusLabel";
import type { TeamTask } from "../../../../../../../../types";

export function TaskDetails({
	task,
	tasks,
	onOpenRun,
}: {
	task: TeamTask;
	/** All tasks of the team. */
	tasks: TeamTask[];
	onOpenRun: (id: string) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const statusLabel = useTaskStatusLabel()(task);
	const { report } = task;
	const details: { key: string; label: ReactNode; value: ReactNode }[] = [
		{ key: "status", label: <Trans>Status</Trans>, value: statusLabel },
		{ key: "result", label: <Trans>Result</Trans>, value: report?.summary },
		{ key: "reason", label: <Trans>Reason</Trans>, value: task.reason },
		{ key: "checks", label: <Trans>Checks</Trans>, value: report?.checks },
		{
			key: "files",
			label: <Trans>Files</Trans>,
			value: report?.files.length ? (
				<span className="break-all font-mono text-xs">
					{report.files.join("\n")}
				</span>
			) : null,
		},
		{
			key: "runs",
			label: <Trans context="training section">Runs</Trans>,
			value: report?.runIds.length ? (
				<span className="flex flex-wrap gap-x-3">
					{report.runIds.map((id, index) => (
						<button
							key={id}
							type="button"
							className="text-link hover:underline"
							onClick={() => onOpenRun(id)}
						>
							{t`Run ${formatNumber(index + 1)}`}
						</button>
					))}
				</span>
			) : null,
		},
		{
			key: "branch",
			label: <Trans>Branch</Trans>,
			value: task.branch && (
				<span className="break-all font-mono text-xs">{task.branch}</span>
			),
		},
		{
			key: "after",
			label: <Trans context="team task that must be done first">After</Trans>,
			value: tasks
				.filter(({ key }) => task.dependsOn.includes(key))
				.map(({ title }) => title)
				.join(", "),
		},
		{
			key: "instructions",
			label: <Trans>Instructions</Trans>,
			value: task.instructions,
		},
	];
	return (
		<dl className="grid min-h-0 flex-1 select-text auto-rows-min grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 overflow-y-auto px-3.5 py-3 text-[13px]">
			{details
				.filter(({ value }) => value)
				.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="min-w-0 whitespace-pre-wrap break-words">{value}</dd>
					</div>
				))}
		</dl>
	);
}
