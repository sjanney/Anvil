import { type Costs, type RunSpec, spendingProblem } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { LuCloud } from "react-icons/lu";
import { paidRunMaxUsd } from "../../../../utils/paidRun";
import { PaidRunFacts } from "../../../PaidRunFacts";
import { RunCommand } from "../../../RunCommand";

/** A run on a rented GPU that an agent asks for. Nothing starts until a person approves. */
export function PaidRunProposal({
	name,
	projectName,
	placeName,
	usdPerHour,
	maxMinutes,
	command,
	costs,
	isResolving,
	error,
	onApprove,
	onDecline,
}: {
	name: string;
	projectName?: string;
	placeName: string;
	usdPerHour: number | null;
	/** Undefined until the host says how long a run may take. */
	maxMinutes: number | undefined;
	command: Pick<RunSpec, "command" | "args">;
	costs: Costs | undefined;
	isResolving: boolean;
	error: string | null;
	onApprove: () => void;
	onDecline: () => void;
}) {
	const { formatCurrency } = useFormat();
	const maxUsd =
		usdPerHour && maxMinutes ? paidRunMaxUsd(usdPerHour, maxMinutes) : null;
	const problem =
		maxUsd !== null && costs ? spendingProblem(maxUsd, costs) : null;
	const most = formatCurrency(maxUsd ?? 0);
	return (
		<section
			aria-label={name}
			className="min-w-0 rounded-lg border border-border bg-card text-[13px]"
		>
			<header className="flex items-center gap-2 border-border border-b px-3 py-2">
				<LuCloud
					aria-hidden
					className="size-3.5 shrink-0 text-muted-foreground"
				/>
				<h3 className="min-w-0 flex-1 truncate font-medium" title={name}>
					{name}
				</h3>
				<span className="shrink-0 text-muted-foreground text-xs">
					<Trans>Paid run</Trans>
				</span>
			</header>
			<div className="px-3 py-2.5">
				<PaidRunFacts
					projectName={projectName}
					placeName={placeName}
					usdPerHour={usdPerHour}
					maxMinutes={maxMinutes}
					command={<RunCommand {...command} />}
					costs={costs}
					error={error}
				/>
			</div>
			<footer className="flex flex-wrap items-center justify-end gap-2 border-border border-t px-3 py-2">
				<p className="w-full text-muted-foreground text-xs">
					<Trans>Nothing starts until you approve.</Trans>
				</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isResolving}
					onClick={onDecline}
				>
					<Trans>Decline</Trans>
				</Button>
				<Button
					type="button"
					size="sm"
					disabled={isResolving || maxUsd === null || !costs || !!problem}
					onClick={onApprove}
				>
					{maxUsd === null ? (
						<Trans>Approve</Trans>
					) : (
						<Trans>Approve, up to {most}</Trans>
					)}
				</Button>
			</footer>
		</section>
	);
}
