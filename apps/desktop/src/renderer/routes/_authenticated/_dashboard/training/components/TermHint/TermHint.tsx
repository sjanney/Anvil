import { Trans, useLingui } from "@lingui/react/macro";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { LuCircleHelp } from "react-icons/lu";
import { useTrainingExplanationsStore } from "renderer/stores/training-explanations";

export type Term =
	| "steps"
	| "learningRate"
	| "rank"
	| "seed"
	| "validationLoss"
	| "overfitting";

/** A question mark that explains one training word in plain language. */
export function TermHint({
	term,
	className,
}: {
	term: Term;
	className?: string;
}) {
	const { t } = useLingui();
	const shown = useTrainingExplanationsStore((state) => state.shown);
	if (!shown) return null;
	const terms: Record<Term, { name: string; text: ReactNode }> = {
		steps: {
			name: t`Training steps`,
			text: (
				<Trans>
					How many times the model is adjusted. Each step uses a few rows. More
					steps take longer, and with too many the model can start to memorize
					the rows.
				</Trans>
			),
		},
		learningRate: {
			name: t`Learning rate`,
			text: (
				<Trans>
					How much the model changes at each step. If it is too high, the loss
					jumps or grows. If it is too low, the model learns very slowly.
				</Trans>
			),
		},
		rank: {
			name: t`Adapter size (rank)`,
			text: (
				<Trans>
					How much the adapter can learn. A larger one can learn more, but it
					uses more memory and memorizes a small dataset more easily.
				</Trans>
			),
		},
		seed: {
			name: t`Seed`,
			text: (
				<Trans>
					The number that decides what is random in a run, such as the order of
					the rows. If other seeds give a similar result, it is less likely to
					be luck.
				</Trans>
			),
		},
		validationLoss: {
			name: t`Validation loss`,
			text: (
				<Trans>
					How wrong the model is on rows that it did not train on. Lower is
					better. It tells you more about new data than the training loss does.
				</Trans>
			),
		},
		overfitting: {
			name: t`Overfitting`,
			text: (
				<Trans>
					The model memorizes its training rows and gets worse on new ones. You
					can try an earlier checkpoint, fewer steps, or more varied data.
				</Trans>
			),
		},
	};
	const { name, text } = terms[term];
	return (
		<Popover>
			<PopoverTrigger
				type="button"
				aria-label={t`What does “${name}” mean?`}
				className={cn(
					"inline-flex rounded-sm align-text-bottom text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
					className,
				)}
			>
				<LuCircleHelp aria-hidden className="size-3.5" />
			</PopoverTrigger>
			<PopoverContent align="start" className="space-y-1 p-3 text-[13px]">
				<p className="font-medium">{name}</p>
				<p className="text-muted-foreground">{text}</p>
			</PopoverContent>
		</Popover>
	);
}
