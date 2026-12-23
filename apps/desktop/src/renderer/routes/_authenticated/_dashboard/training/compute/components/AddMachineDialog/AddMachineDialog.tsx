import {
	type MachineCheck,
	type MachineInput,
	machineInputSchema,
} from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { MachineCheckResult } from "./components/MachineCheckResult";

const FIELD = "h-8 text-[13px] md:text-[13px]";

const connectionKey = ({ target, interpreter }: Omit<MachineInput, "name">) =>
	JSON.stringify([target, interpreter]);

/** Connects to a machine over SSH and adds it after a check that passed. */
export function AddMachineDialog({
	open,
	onOpenChange,
	onCheck,
	onAdd,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onCheck: (input: Omit<MachineInput, "name">) => Promise<MachineCheck>;
	onAdd: (input: MachineInput) => Promise<unknown>;
}) {
	const { t } = useLingui();
	const id = useId();
	const [name, setName] = useState("");
	const [target, setTarget] = useState("");
	const [interpreter, setInterpreter] = useState("python3");
	const check = useMutation({ mutationFn: onCheck });
	const add = useMutation({ mutationFn: onAdd });
	const parsed = machineInputSchema.safeParse({
		name: name.trim() || target.trim().split("@").at(-1),
		target: target.trim(),
		interpreter: interpreter.trim() || "python3",
	});
	const isTargetWrong =
		target.trim() !== "" &&
		!!parsed.error?.issues.some(({ path }) => path[0] === "target");
	// A result counts only for the address and the Python that it checked.
	const isCurrent =
		parsed.success &&
		!!check.variables &&
		connectionKey(check.variables) === connectionKey(parsed.data);
	const result = isCurrent ? check.data : undefined;
	const canAdd = !!result?.reachable && result.problem === null;
	const shownTarget = parsed.success ? parsed.data.target : "user@host";
	const error = add.error ?? (isCurrent ? check.error : null);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!parsed.success || check.isPending || add.isPending) return;
		if (canAdd) {
			add.mutate(parsed.data, { onSuccess: () => onOpenChange(false) });
			return;
		}
		const { name: _, ...connection } = parsed.data;
		check.mutate(connection);
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
				<form onSubmit={submit} className="flex flex-col gap-4">
					<DialogHeader>
						<DialogTitle>
							<Trans>Add machine</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								Anvil connects with SSH, using your own keys and SSH settings.
							</Trans>
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5">
						<Label htmlFor={`${id}-target`}>
							<Trans>SSH target</Trans>
						</Label>
						<Input
							id={`${id}-target`}
							value={target}
							onChange={(event) => setTarget(event.target.value)}
							placeholder="user@host"
							spellCheck={false}
							autoCapitalize="none"
							autoCorrect="off"
							aria-invalid={isTargetWrong}
							maxLength={255}
							required
							className={FIELD}
						/>
						{isTargetWrong ? (
							<p role="alert" className="text-destructive text-xs">
								<Trans>
									Use user@host or a Host name from your SSH settings, without
									spaces or options.
								</Trans>
							</p>
						) : (
							<p className="text-muted-foreground text-xs">
								<Trans>
									If this computer never connected to it, first run{" "}
									<code className="select-text font-mono">
										ssh {shownTarget}
									</code>{" "}
									once in a terminal and accept its host key.
								</Trans>
							</p>
						)}
					</div>
					<div className="space-y-1.5">
						<Label htmlFor={`${id}-name`}>
							<Trans>Name</Trans>
						</Label>
						<Input
							id={`${id}-name`}
							value={name}
							onChange={(event) => setName(event.target.value)}
							placeholder={parsed.success ? parsed.data.name : t`Optional`}
							maxLength={80}
							className={FIELD}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor={`${id}-python`}>
							<Trans>Python on that machine</Trans>
						</Label>
						<Input
							id={`${id}-python`}
							value={interpreter}
							onChange={(event) => setInterpreter(event.target.value)}
							spellCheck={false}
							autoCapitalize="none"
							autoCorrect="off"
							maxLength={2048}
							className={FIELD}
						/>
						<p className="text-muted-foreground text-xs">
							<Trans>The Python that has your training packages there.</Trans>
						</p>
					</div>
					{result && <MachineCheckResult check={result} />}
					{error && (
						<p role="alert" className="text-[13px] text-destructive">
							{errorMessage(error)}
						</p>
					)}
					<DialogFooter>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => onOpenChange(false)}
						>
							<Trans>Cancel</Trans>
						</Button>
						<Button
							type="submit"
							size="sm"
							disabled={!parsed.success || check.isPending || add.isPending}
						>
							{check.isPending ? (
								<Trans>Checking…</Trans>
							) : canAdd ? (
								<Trans>Add machine</Trans>
							) : (
								<Trans>Check</Trans>
							)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
