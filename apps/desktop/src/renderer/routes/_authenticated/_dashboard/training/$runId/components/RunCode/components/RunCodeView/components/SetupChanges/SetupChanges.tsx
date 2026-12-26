import { Trans, useLingui } from "@lingui/react/macro";
import { LuArrowRight } from "react-icons/lu";
import type { SetupChange } from "../../../../utils/setupChanges";

export function SetupChanges({ changes }: { changes: SetupChange[] }) {
	const { t } = useLingui();
	const labels: Record<SetupChange["kind"], string> = {
		command: t`Command`,
		seed: t`Seed`,
		model: t`Model`,
		dataset: t`Dataset`,
		data: t`Data`,
		python: t`Python`,
		package: t`Package`,
	};
	return (
		<dl className="grid max-h-48 grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3.5 py-2.5 text-[13px]">
			{changes.map(({ kind, name, before, after }) => (
				<div key={`${kind}:${name ?? ""}`} className="contents">
					<dt className="max-w-52 truncate text-muted-foreground" title={name}>
						{name ?? labels[kind]}
					</dt>
					<dd className="flex min-w-0 flex-wrap items-center gap-x-2 font-mono text-xs leading-5">
						<span className="min-w-0 break-words text-muted-foreground">
							{before ?? <Trans context="value of a setting">none</Trans>}
						</span>
						<LuArrowRight
							role="img"
							aria-label={t({ message: "to", context: "changed from A to B" })}
							className="size-3 shrink-0 text-muted-foreground"
						/>
						<span className="min-w-0 break-words">
							{after ?? <Trans context="value of a setting">none</Trans>}
						</span>
					</dd>
				</div>
			))}
		</dl>
	);
}
