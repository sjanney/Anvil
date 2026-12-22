import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { ModelIcon } from "../../../../components/ModelIcon";
import { MODEL_PROVIDERS } from "../../../components/ModelProviders";

/** One button for each well-known provider. A second click clears it. */
export function ProviderFilter({
	selected,
	onToggle,
}: {
	selected: string | null;
	onToggle: (author: string) => void;
}) {
	const { t } = useLingui();
	return (
		<fieldset
			aria-label={t`Provider`}
			className="flex h-11 min-w-0 shrink-0 items-center gap-1 overflow-x-auto border-border border-b px-2.5 hide-scrollbar"
		>
			{MODEL_PROVIDERS.map(({ author, name, family }) => (
				<button
					key={author}
					type="button"
					aria-pressed={selected === author}
					aria-label={`${name}, ${family}`}
					title={`${name}, ${family}`}
					onClick={() => onToggle(author)}
					className={cn(
						"grid size-8 shrink-0 place-items-center rounded-md outline-none hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
						selected === author &&
							"bg-fill-selected ring-1 ring-[var(--anvil-ink-blue)] ring-inset hover:bg-fill-selected",
					)}
				>
					<ModelIcon id={author} className="size-5 rounded [&>img]:size-4" />
				</button>
			))}
		</fieldset>
	);
}
