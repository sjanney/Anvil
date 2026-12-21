import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { useState } from "react";
import { LuBoxes, LuChevronDown, LuX } from "react-icons/lu";
import { HubBrowser } from "renderer/routes/_authenticated/_dashboard/training/components/HubBrowser";

export function TrainingBaseModelPicker({
	model,
	onChange,
}: {
	model?: string;
	onChange: (model?: string) => void;
}) {
	const { t } = useLingui();
	const [open, setOpen] = useState(false);
	return (
		<div className="flex min-w-0 items-center gap-1">
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="min-w-0 rounded-full"
				onClick={() => setOpen(true)}
			>
				<LuBoxes aria-hidden />
				<span className="truncate">{model ?? <Trans>Base model</Trans>}</span>
				<LuChevronDown aria-hidden />
			</Button>
			{model && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-7 shrink-0 rounded-full"
					aria-label={t`Clear`}
					onClick={() => onChange(undefined)}
				>
					<LuX aria-hidden />
				</Button>
			)}
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-4xl">
					<DialogHeader>
						<DialogTitle>
							<Trans>Base model</Trans>
						</DialogTitle>
						<DialogDescription>{"Hugging Face"}</DialogDescription>
					</DialogHeader>
					{open && (
						<HubBrowser
							kind="models"
							onSelect={(id) => {
								onChange(id);
								setOpen(false);
							}}
						/>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}
