import { parseTags, type RunLabels, runLabelsSchema } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { useId, useState } from "react";

export function RunLabelsDialog({
	name,
	tags,
	isSaving,
	onSave,
	onClose,
}: {
	name: string;
	tags: readonly string[];
	isSaving: boolean;
	onSave: (labels: RunLabels) => void;
	onClose: () => void;
}) {
	const { t } = useLingui();
	const id = useId();
	const [newName, setNewName] = useState(name);
	const [tagText, setTagText] = useState(tags.join(", "));
	const labels = runLabelsSchema.safeParse({
		name: newName,
		tags: parseTags(tagText),
	});
	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent className="sm:max-w-md" aria-describedby={undefined}>
				<DialogHeader>
					<DialogTitle>
						<Trans>Name and tags</Trans>
					</DialogTitle>
				</DialogHeader>
				<form
					className="space-y-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (labels.success && !isSaving) onSave(labels.data);
					}}
				>
					<div className="space-y-1.5">
						<Label htmlFor={`${id}-name`}>
							<Trans>Name</Trans>
						</Label>
						<Input
							id={`${id}-name`}
							autoFocus
							maxLength={120}
							value={newName}
							onChange={(event) => setNewName(event.target.value)}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor={`${id}-tags`}>
							<Trans context="training run">Tags</Trans>
						</Label>
						<Input
							id={`${id}-tags`}
							value={tagText}
							aria-invalid={!labels.success && newName.trim() !== ""}
							placeholder={t`Separate tags with commas`}
							onChange={(event) => setTagText(event.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose}>
							<Trans>Cancel</Trans>
						</Button>
						<Button type="submit" disabled={!labels.success || isSaving}>
							<Trans>Save</Trans>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
