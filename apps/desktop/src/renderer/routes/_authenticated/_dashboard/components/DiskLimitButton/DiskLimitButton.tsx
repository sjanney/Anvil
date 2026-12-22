import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { type FormEvent, useId, useState } from "react";
import { useTrainingLimits } from "../../hooks/useTrainingLimits";

/** Changes the free disk space that new runs wait for. */
export function DiskLimitButton() {
	const id = useId();
	const [open, setOpen] = useState(false);
	const { limits, save } = useTrainingLimits();

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		event.stopPropagation();
		const value = new FormData(event.currentTarget).get("disk");
		save.mutate(
			{ minFreeDiskGiB: Number(value) },
			{ onSuccess: () => setOpen(false) },
		);
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					size="xs"
					variant="outline"
					onClick={(event) => event.stopPropagation()}
				>
					<Trans>Change limit</Trans>
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				className="w-72"
				onClick={(event) => event.stopPropagation()}
			>
				<form onSubmit={submit} className="space-y-3">
					<div className="space-y-1.5">
						<Label htmlFor={id}>
							<Trans>Free disk space to keep (GiB)</Trans>
						</Label>
						<Input
							id={id}
							name="disk"
							type="number"
							min={0}
							max={100_000}
							step="any"
							required
							key={limits?.minFreeDiskGiB}
							defaultValue={limits?.minFreeDiskGiB}
						/>
						<p className="text-muted-foreground text-xs">
							<Trans>
								Runs wait until this much space is free, so a checkpoint cannot
								fill your disk.
							</Trans>
						</p>
					</div>
					{save.error && (
						<p role="alert" className="text-destructive text-xs">
							{errorMessage(save.error)}
						</p>
					)}
					<Button type="submit" size="sm" disabled={!limits || save.isPending}>
						<Trans>Save</Trans>
					</Button>
				</form>
			</PopoverContent>
		</Popover>
	);
}
