import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { LuX } from "react-icons/lu";

interface TourCardProps {
	title: string;
	text: string;
	/** Counts from 0. */
	step: number;
	count: number;
	onStep: (step: number) => void;
	onClose: () => void;
	onStartFirstRun: () => void;
}

/** Sits in a corner, so the page that it talks about stays usable. */
export function TourCard({
	title,
	text,
	step,
	count,
	onStep,
	onClose,
	onStartFirstRun,
}: TourCardProps) {
	const { t } = useLingui();
	const current = step + 1;
	return (
		<section
			aria-label={t`Tour of Anvil`}
			// Below dialogs, which use 50.
			className="fixed right-4 bottom-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg"
		>
			<div aria-live="polite" className="space-y-1.5 pr-7">
				<h2 className="font-medium text-sm">{title}</h2>
				<p className="cursor-text select-text text-muted-foreground text-sm">
					{text}
				</p>
			</div>
			<Button
				type="button"
				size="icon-sm"
				variant="ghost"
				aria-label={t`Close tour`}
				title={t`Close tour`}
				onClick={onClose}
				className="absolute top-2 right-2 text-muted-foreground"
			>
				<LuX aria-hidden />
			</Button>
			<div className="mt-4 flex flex-wrap items-center gap-2">
				<span className="mr-auto text-muted-foreground text-xs tabular-nums">
					<Trans>
						{current} of {count}
					</Trans>
				</span>
				{step > 0 && (
					<Button
						type="button"
						size="sm"
						variant="ghost"
						onClick={() => onStep(step - 1)}
					>
						<Trans>Back</Trans>
					</Button>
				)}
				{current < count ? (
					<Button type="button" size="sm" onClick={() => onStep(step + 1)}>
						<Trans>Next</Trans>
					</Button>
				) : (
					<Button type="button" size="sm" onClick={onStartFirstRun}>
						<Trans>Open tiny text model</Trans>
					</Button>
				)}
			</div>
		</section>
	);
}
