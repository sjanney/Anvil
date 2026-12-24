import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { LuCheck } from "react-icons/lu";
import type { TrainingTemplate } from "renderer/routes/_authenticated/_dashboard/hooks/useTrainingTemplates";
import { GlideRows, START_ROW_CLASS } from "../GlideRows";

export function TemplateRows({
	templates,
	picked,
	isWide,
	onPick,
	onPreview,
}: {
	templates: readonly TrainingTemplate[];
	/** The prompt in the composer. Its template gets a check. */
	picked: string;
	isWide: boolean;
	onPick: (prompt: string) => void;
	onPreview: (prompt: string | null) => void;
}) {
	return (
		<section className="min-w-0">
			<h2 className="mb-1 px-2.5 font-medium text-muted-foreground text-xs">
				<Trans>Start from a template</Trans>
			</h2>
			<GlideRows
				className={cn(isWide && "grid gap-x-7 @min-[34rem]:grid-cols-2")}
				onLeave={() => onPreview(null)}
			>
				{templates.map(({ title, description, icon: Icon, prompt }) => (
					<li key={title} className="min-w-0">
						<button
							type="button"
							data-start-row
							aria-pressed={prompt === picked}
							title={description}
							className={START_ROW_CLASS}
							onClick={() => onPick(prompt)}
							onFocus={() => onPreview(prompt)}
							onPointerEnter={() => onPreview(prompt)}
						>
							<Icon
								aria-hidden
								className="size-[15px] shrink-0 text-muted-foreground"
							/>
							<span className="min-w-0 flex-1 truncate">{title}</span>
							<LuCheck
								aria-hidden
								className={cn(
									"size-3.5 shrink-0 transition-opacity duration-150",
									prompt !== picked && "opacity-0",
								)}
							/>
						</button>
					</li>
				))}
			</GlideRows>
		</section>
	);
}
