import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { CURATED_DATASETS } from "./constants";

export function CuratedDatasets({
	onPreview,
	onSelect,
	selectLabel,
}: {
	onPreview: (id: string) => void;
	onSelect?: (id: string) => void;
	selectLabel?: ReactNode;
}) {
	const { i18n } = useLingui();
	return (
		<section className="space-y-2">
			<h2 className="font-medium text-[13px]">
				<Trans>Good for a first fine-tune</Trans>
			</h2>
			<ul className="grid gap-2 @min-[620px]:grid-cols-2 @min-[960px]:grid-cols-3">
				{CURATED_DATASETS.map(({ id, purpose }) => (
					<li
						key={id}
						className="flex min-w-0 flex-col justify-between gap-2 rounded-lg border border-border/70 bg-[var(--anvil-surface)] p-3"
					>
						<div className="min-w-0">
							<p className="text-[13px]">{i18n._(purpose)}</p>
							<p className="truncate text-muted-foreground text-xs" title={id}>
								{id}
							</p>
						</div>
						<div className="flex flex-wrap gap-2">
							<Button
								type="button"
								variant="ghost"
								size="xs"
								onClick={() => onPreview(id)}
							>
								<Trans>Preview</Trans>
							</Button>
							{onSelect && (
								<Button
									type="button"
									variant="outline"
									size="xs"
									onClick={() => onSelect(id)}
								>
									{selectLabel ?? <Trans>Select</Trans>}
								</Button>
							)}
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}
