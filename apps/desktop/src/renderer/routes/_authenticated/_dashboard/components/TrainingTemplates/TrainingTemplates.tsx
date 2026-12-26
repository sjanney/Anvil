import { Trans } from "@lingui/react/macro";
import { useTrainingTemplates } from "../../hooks/useTrainingTemplates";

export function TrainingTemplates({
	onSelect,
}: {
	onSelect: (prompt: string) => void;
}) {
	const templates = useTrainingTemplates();
	return (
		<section className="@container min-w-0 space-y-2.5">
			<h2 className="font-medium text-[13px]">
				<Trans>Start from a template</Trans>
			</h2>
			<ul className="grid grid-cols-1 gap-2 @min-[460px]:grid-cols-2">
				{templates.map(({ title, description, icon: Icon, prompt }) => (
					<li key={title} className="min-w-0">
						<button
							type="button"
							className="flex h-full w-full min-w-0 items-start gap-3 rounded-lg border border-border bg-[var(--anvil-surface)] px-3 py-2.5 text-left hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
							onClick={() => onSelect(prompt)}
						>
							<Icon
								aria-hidden
								className="mt-0.5 size-4 shrink-0 text-muted-foreground"
							/>
							<span className="min-w-0">
								<span className="block font-medium text-[13px]">{title}</span>
								<span className="block text-muted-foreground text-xs">
									{description}
								</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
