import { Plural, Trans } from "@lingui/react/macro";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	EnterEnabledAlertDialogContent,
} from "@superset/ui/alert-dialog";
import { Button } from "@superset/ui/button";
import { useState } from "react";

/** Asks what to do with training runs before their workspaces are archived. */
export function ArchiveActiveRunsDialog({
	names,
	onCancel,
	onStop,
	onKeepTraining,
}: {
	/** Null closes the dialog. */
	names: string[] | null;
	onCancel: () => void;
	onStop: () => void;
	onKeepTraining: () => void;
}) {
	// The dialog fades out after `names` clears, so keep the last ones.
	const [shown, setShown] = useState(names ?? []);
	if (names !== null && names !== shown) setShown(names);

	return (
		<AlertDialog
			open={names !== null}
			onOpenChange={(open) => {
				if (!open) onCancel();
			}}
		>
			<EnterEnabledAlertDialogContent className="max-w-[440px] gap-0 p-0">
				<AlertDialogHeader className="px-4 pt-4 pb-2">
					<AlertDialogTitle className="font-medium">
						<Plural
							value={shown.length}
							one="Archive with # unfinished training run?"
							other="Archive with # unfinished training runs?"
						/>
					</AlertDialogTitle>
					<AlertDialogDescription>
						<Trans>
							If training goes on, the files stay until it ends. If you stop it,
							the saved checkpoints stay.
						</Trans>
					</AlertDialogDescription>
				</AlertDialogHeader>
				<ul className="mx-4 mb-2 max-h-36 space-y-1 overflow-y-auto rounded-md bg-muted/60 px-2.5 py-2 text-xs">
					{shown.map((name, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: two runs can share a name, and the list does not change
						<li key={index} className="truncate">
							{name}
						</li>
					))}
				</ul>
				<AlertDialogFooter className="flex-row flex-wrap justify-end gap-2 px-4 pt-2 pb-4">
					<Button
						variant="ghost"
						size="sm"
						className="h-7 px-3 text-xs"
						onClick={onCancel}
					>
						<Trans>Cancel</Trans>
					</Button>
					<Button
						variant="outline"
						size="sm"
						className="h-7 px-3 text-xs"
						onClick={onStop}
					>
						<Trans>Stop training and archive</Trans>
					</Button>
					<AlertDialogAction
						size="sm"
						className="h-7 px-3 text-xs"
						onClick={onKeepTraining}
					>
						<Trans>Archive and keep training</Trans>
					</AlertDialogAction>
				</AlertDialogFooter>
			</EnterEnabledAlertDialogContent>
		</AlertDialog>
	);
}
