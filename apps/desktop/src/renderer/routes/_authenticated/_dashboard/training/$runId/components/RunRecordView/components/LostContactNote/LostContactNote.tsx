import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { LuCircleAlert } from "react-icons/lu";

/** A remote run that does not answer has not failed. */
export function LostContactNote({
	since,
	placeName,
}: {
	since: number;
	placeName: string | null;
}) {
	const { formatDateTime } = useFormat();
	const time = formatDateTime(since, {
		dateStyle: "medium",
		timeStyle: "short",
	});
	return (
		<output className="flex gap-2 rounded-md border border-amber-500/40 px-3 py-2.5 text-[13px]">
			<LuCircleAlert
				aria-hidden
				className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
			/>
			<span className="min-w-0 space-y-0.5">
				<span className="block font-medium">
					{placeName ? (
						<Trans>
							Lost contact with {placeName} since {time}, it may still be
							training.
						</Trans>
					) : (
						<Trans>Lost contact since {time}, it may still be training.</Trans>
					)}
				</span>
				<span className="block text-muted-foreground">
					<Trans>The metrics and output end there until it answers.</Trans>
				</span>
			</span>
		</output>
	);
}
