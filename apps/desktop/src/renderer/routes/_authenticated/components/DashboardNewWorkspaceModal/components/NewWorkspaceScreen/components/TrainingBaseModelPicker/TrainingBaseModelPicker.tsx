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
import { LuBoxes, LuX } from "react-icons/lu";
import { ModelIcon } from "renderer/routes/_authenticated/_dashboard/components/ModelIcon";
import { HubBrowser } from "renderer/routes/_authenticated/_dashboard/training/components/HubBrowser";
import { FormPickerTrigger } from "renderer/routes/_authenticated/components/FormPickerTrigger";
import { PickerChevron } from "../../../DashboardNewWorkspaceForm/components/PickerChevron";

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
		<div className="flex min-w-0 items-center">
			<FormPickerTrigger title={model} onClick={() => setOpen(true)}>
				{model ? (
					<ModelIcon
						id={model}
						className="size-4 rounded-[4px] text-[8px] [&_img]:size-3"
					/>
				) : (
					<LuBoxes aria-hidden className="size-3.5 shrink-0" />
				)}
				<span className="max-w-48 truncate">
					{model ? model.split("/").at(-1) : <Trans>Base model</Trans>}
				</span>
				<PickerChevron />
			</FormPickerTrigger>
			{model && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-6 shrink-0 rounded-md text-muted-foreground"
					aria-label={t`Clear`}
					onClick={() => onChange(undefined)}
				>
					<LuX aria-hidden className="size-3" />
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
