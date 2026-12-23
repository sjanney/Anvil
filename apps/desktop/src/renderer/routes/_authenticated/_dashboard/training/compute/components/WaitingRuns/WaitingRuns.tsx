import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import { AnvilRunWait } from "../../../../components/AnvilRunWait";
import { DiskLimitButton } from "../../../../components/DiskLimitButton";
import { placeKey } from "../../../../utils/runPlace";
import { TABLE_CELL, TABLE_HEAD } from "../../../constants";
import { useProcessorName } from "../../hooks/useProcessorName";
import type { Processor } from "../../utils/processors";
import type { QueuedRun } from "../../utils/runQueue";

/** The queue: what each run waits for, and how long it took before. */
export function WaitingRuns({
	queue,
	processors,
}: {
	queue: QueuedRun[];
	processors: Processor[];
}) {
	const nameOf = useProcessorName();
	const placeNameOf = ({ run }: QueuedRun) => {
		const place = processors.find(({ id }) => id === placeKey(run.place));
		return place && nameOf(place);
	};
	const hasTimes = queue.some(({ expectedMs }) => expectedMs !== null);
	return (
		<section className="min-w-0">
			<h3 className="text-muted-foreground text-xs">
				<Trans>Waiting</Trans>
			</h3>
			{queue.length === 0 ? (
				<p className="pt-1.5 text-[13px]">
					<Trans>Nothing is waiting.</Trans>
				</p>
			) : (
				<table className="w-full table-fixed text-[13px]">
					<thead>
						<tr>
							<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
								<Trans context="a training run">Run</Trans>
							</th>
							<th scope="col" className={cn(TABLE_HEAD, "pl-4 text-left")}>
								<Trans>Waiting for</Trans>
							</th>
							{hasTimes && (
								<th
									scope="col"
									className={cn(TABLE_HEAD, "w-32 pl-4 text-right")}
								>
									<Trans>Expected time</Trans>
								</th>
							)}
						</tr>
					</thead>
					<tbody>
						{queue.map((queued) => {
							const { run, wait, waitingFor, expectedMs } = queued;
							return (
								<tr key={run.id}>
									<th
										scope="row"
										className={cn(TABLE_CELL, "truncate text-left font-normal")}
									>
										<Link
											to="/training/$runId"
											params={{ runId: run.id }}
											title={run.spec.name}
											className="hover:underline"
										>
											{run.spec.name}
										</Link>
									</th>
									<td
										className={cn(
											TABLE_CELL,
											"break-words py-1.5 pl-4 text-muted-foreground",
										)}
									>
										<AnvilRunWait
											wait={wait}
											waitingFor={waitingFor}
											placeName={placeNameOf(queued)}
											action={<DiskLimitButton />}
										/>
									</td>
									{hasTimes && (
										<td
											className={cn(
												TABLE_CELL,
												"pl-4 text-right tabular-nums",
												expectedMs === null && "text-muted-foreground",
											)}
										>
											{expectedMs === null ? (
												"—"
											) : (
												<Trans>about {formatElapsed(0, expectedMs)}</Trans>
											)}
										</td>
									)}
								</tr>
							);
						})}
					</tbody>
				</table>
			)}
		</section>
	);
}
