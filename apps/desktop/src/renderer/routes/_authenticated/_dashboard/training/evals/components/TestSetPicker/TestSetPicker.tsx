import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@superset/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { useState } from "react";
import { LuChevronsUpDown } from "react-icons/lu";
import type { TestSetSummary } from "../../../hooks/useTestSets";

/** Chooses a saved test set. Older versions show in a search. */
export function TestSetPicker({
	sets,
	disabled,
	onSelect,
}: {
	/** The newest first. */
	sets: TestSetSummary[];
	disabled?: boolean;
	onSelect: (ref: string) => void;
}) {
	const { t } = useLingui();
	const { formatRelativeTime } = useFormat();
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const newest = new Set<string>();
	const shown = sets.filter(({ name }) => {
		const isOld = newest.has(name);
		newest.add(name);
		return search.trim() !== "" || !isOld;
	});

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button type="button" variant="outline" size="xs" disabled={disabled}>
					<Trans>Saved test sets</Trans>
					<LuChevronsUpDown aria-hidden className="size-3.5" />
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-72 p-0">
				<Command>
					<CommandInput
						placeholder={t`Search all versions`}
						value={search}
						onValueChange={setSearch}
					/>
					<CommandList>
						<CommandEmpty>
							<Trans>No results</Trans>
						</CommandEmpty>
						<CommandGroup>
							{shown.map(({ name, version, count, createdAt }) => (
								<CommandItem
									key={`${name}@${version}`}
									value={`${name}@${version}`}
									onSelect={(ref) => {
										onSelect(ref);
										setOpen(false);
									}}
								>
									<span className="min-w-0">
										<span className="block truncate">{name}</span>
										<span className="block truncate text-muted-foreground text-xs">
											<Trans>Version {version}</Trans> ·{" "}
											<Plural
												value={count}
												one="# example"
												other="# examples"
											/>{" "}
											· {formatRelativeTime(createdAt)}
										</span>
									</span>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
