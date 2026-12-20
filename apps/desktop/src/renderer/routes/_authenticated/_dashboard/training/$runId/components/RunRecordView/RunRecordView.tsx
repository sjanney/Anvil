import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { LuBot, LuChevronRight, LuPackage } from "react-icons/lu";
import { RecordLayout } from "renderer/routes/_authenticated/_dashboard/components/RecordLayout";
import { RecordSection } from "renderer/routes/_authenticated/_dashboard/components/RecordSection";
import type { RunRecord } from "../../../types";
import { RunOutput } from "./components/RunOutput";
import { RunRecordSide } from "./components/RunRecordSide";

export interface RunRecordViewProps {
	run: RunRecord;
	projectName: string | null;
	now: number;
	isCanceling: boolean;
	isAskingAgent: boolean;
	onBack: () => void;
	onCancel: () => void;
	onAskAgent: () => void;
}

export function RunRecordView({
	run,
	projectName,
	now,
	isCanceling,
	isAskingAgent,
	onBack,
	onCancel,
	onAskAgent,
}: RunRecordViewProps) {
	const { formatNumber } = useFormat();
	const command = [run.spec.command, ...run.spec.args].join(" ");
	const metrics = Object.entries(run.artifacts.metrics ?? {});
	const canCancel = run.status === "queued" || run.status === "running";

	return (
		<RecordLayout
			header={
				<>
					<button
						type="button"
						onClick={onBack}
						className="text-muted-foreground hover:text-foreground"
					>
						<Trans>Training runs</Trans>
					</button>
					<LuChevronRight className="size-3 text-muted-foreground" />
					<span className="min-w-0 truncate">{run.spec.name}</span>
				</>
			}
			sideActions={
				<>
					<Button
						size="sm"
						variant="ghost"
						onClick={onAskAgent}
						disabled={isAskingAgent}
					>
						<LuBot className="size-3.5" />
						{run.status === "failed" ? (
							<Trans>Ask agent to fix</Trans>
						) : (
							<Trans>Ask agent</Trans>
						)}
					</Button>
					{canCancel && (
						<Button
							size="sm"
							variant="outline"
							onClick={onCancel}
							disabled={isCanceling}
						>
							<Trans>Cancel run</Trans>
						</Button>
					)}
				</>
			}
			side={<RunRecordSide run={run} projectName={projectName} now={now} />}
		>
			<h1 className="m-0 font-semibold text-[22px] leading-snug">
				{run.spec.name}
			</h1>
			<p
				className="mt-1 cursor-text select-text break-all font-mono text-muted-foreground text-xs"
				title={command}
			>
				{command}
			</p>

			<RecordSection title={<Trans>Results</Trans>}>
				{metrics.length > 0 ? (
					<dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
						{metrics.map(([key, value]) => (
							<div
								key={key}
								className="flex min-w-0 flex-col rounded-lg border border-border px-3.5 py-2.5"
							>
								<dt
									className="truncate text-muted-foreground text-xs"
									title={key}
								>
									{key}
								</dt>
								<dd className="mt-0.5 font-medium text-lg tabular-nums leading-tight">
									{formatNumber(value, { maximumSignificantDigits: 4 })}
								</dd>
							</div>
						))}
					</dl>
				) : (
					<p className="text-muted-foreground text-sm">
						<Trans>
							Results show here when the run writes metrics.json to its output
							folder.
						</Trans>
					</p>
				)}
			</RecordSection>

			<RecordSection title={<Trans>Output</Trans>}>
				<RunOutput logTail={run.logTail} logTruncated={run.logTruncated} />
			</RecordSection>

			<RecordSection title={<Trans>Checkpoints</Trans>}>
				{run.artifacts.checkpoints.length > 0 ? (
					<ul className="divide-y divide-border rounded-lg border border-border">
						{run.artifacts.checkpoints.map((name) => (
							<li
								key={name}
								className="flex min-w-0 items-center gap-2.5 px-3.5 py-2 text-sm"
							>
								<LuPackage className="size-3.5 shrink-0 text-muted-foreground" />
								<span className="min-w-0 cursor-text select-text truncate font-mono text-xs">
									{name}
								</span>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-sm">
						<Trans>
							No checkpoints yet. The run saves them in the checkpoints folder
							of its output folder.
						</Trans>
					</p>
				)}
			</RecordSection>
		</RecordLayout>
	);
}
