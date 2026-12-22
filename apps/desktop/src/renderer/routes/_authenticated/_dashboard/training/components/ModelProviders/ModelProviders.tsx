import { cn } from "@superset/ui/utils";
import { ModelIcon } from "../../../components/ModelIcon";
import { MODEL_PROVIDERS } from "./constants";

export function ModelProviders({
	selected,
	onSelect,
}: {
	/** Omit it where a click opens another page instead of filtering this one. */
	selected?: string | null;
	onSelect: (author: string) => void;
}) {
	return (
		<ul className="grid min-w-0 grid-cols-2 gap-2 @min-[620px]:grid-cols-4">
			{MODEL_PROVIDERS.map(({ author, name, family }) => (
				<li key={author} className="min-w-0">
					<button
						type="button"
						aria-pressed={
							selected === undefined ? undefined : selected === author
						}
						onClick={() => onSelect(author)}
						className={cn(
							"flex w-full min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
							selected === author &&
								"border-[var(--anvil-ink-blue)] bg-[var(--anvil-selected)] hover:bg-[var(--anvil-selected)]",
						)}
					>
						<ModelIcon id={author} />
						<span className="min-w-0">
							<span className="block truncate font-medium text-sm">{name}</span>
							<span className="block truncate text-muted-foreground text-xs">
								{family}
							</span>
						</span>
					</button>
				</li>
			))}
		</ul>
	);
}
