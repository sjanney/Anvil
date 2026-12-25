import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { type KeyboardEvent, useState } from "react";

/** Asks for a name. It is not a form, because it sits inside one. */
export function SaveTestSet({
	name: lastName,
	names,
	disabled,
	onSave,
}: {
	/** The set that these examples came from. */
	name: string;
	/** Names that are in use. */
	names: string[];
	disabled?: boolean;
	onSave: (name: string) => void;
}) {
	const { t } = useLingui();
	const [open, setOpen] = useState(false);
	const [name, setName] = useState(lastName);
	const trimmed = name.trim();
	const isValid = trimmed !== "" && !trimmed.includes("@");

	function save() {
		if (!isValid) return;
		onSave(trimmed);
		setOpen(false);
	}
	function saveOnEnter(event: KeyboardEvent) {
		if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
		save();
	}

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				if (next) setName(lastName);
				setOpen(next);
			}}
		>
			<PopoverTrigger asChild>
				<Button type="button" variant="outline" size="sm" disabled={disabled}>
					<Trans>Save as a test set</Trans>
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-72 space-y-2 p-3">
				<Input
					aria-label={t`Name of the test set`}
					placeholder={t`Name of the test set`}
					maxLength={100}
					value={name}
					onChange={(event) => setName(event.target.value)}
					onKeyDown={saveOnEnter}
				/>
				<div className="flex items-center justify-between gap-2">
					<p className="text-muted-foreground text-xs">
						{trimmed.includes("@") ? (
							<Trans>A name cannot have an @.</Trans>
						) : (
							names.includes(trimmed) && (
								<Trans>Changes become a new version.</Trans>
							)
						)}
					</p>
					<Button type="button" size="sm" disabled={!isValid} onClick={save}>
						<Trans>Save</Trans>
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}
