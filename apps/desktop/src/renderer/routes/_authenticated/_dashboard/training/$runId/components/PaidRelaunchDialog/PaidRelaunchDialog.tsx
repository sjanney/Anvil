import { type Costs, spendingProblem } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { PaidRunFacts } from "renderer/routes/_authenticated/_dashboard/components/PaidRunFacts";
import { paidRunMaxUsd } from "renderer/routes/_authenticated/_dashboard/utils/paidRun";

export interface PaidRelaunchDialogProps {
	runName: string;
	placeName: string;
	usdPerHour: number | null;
	maxMinutes: number | undefined;
	costs: Costs | undefined;
	isLoading: boolean;
	onStart: () => void;
	onClose: () => void;
}

/** Asks before "Run again" or "Resume" rents a GPU. */
export function PaidRelaunchDialog({
	runName,
	placeName,
	usdPerHour,
	maxMinutes,
	costs,
	isLoading,
	onStart,
	onClose,
}: PaidRelaunchDialogProps) {
	const { formatCurrency } = useFormat();
	const maxUsd =
		usdPerHour && maxMinutes ? paidRunMaxUsd(usdPerHour, maxMinutes) : null;
	const fits = maxUsd !== null && !!costs && !spendingProblem(maxUsd, costs);
	const cost = formatCurrency(maxUsd ?? 0);
	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						<Trans>Start a paid run?</Trans>
					</DialogTitle>
					<DialogDescription className="break-words">
						{runName}
					</DialogDescription>
				</DialogHeader>
				<PaidRunFacts
					placeName={placeName}
					usdPerHour={usdPerHour}
					maxMinutes={maxMinutes}
					costs={costs}
					isLoading={isLoading}
				/>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						<Trans>Cancel</Trans>
					</Button>
					<Button type="button" disabled={!fits} onClick={onStart}>
						{maxUsd === null ? (
							<Trans>Start run</Trans>
						) : (
							<Trans>Start, up to {cost}</Trans>
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
