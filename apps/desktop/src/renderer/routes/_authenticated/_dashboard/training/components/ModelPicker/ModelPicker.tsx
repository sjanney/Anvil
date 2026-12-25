import { Trans, useLingui } from "@lingui/react/macro";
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
import { LuCheck, LuChevronsUpDown, LuPackage } from "react-icons/lu";
import { ModelIcon } from "../../../components/ModelIcon";
import type { TestModel } from "../../hooks/useTestModels";

interface ModelPickerProps {
	id: string;
	models: TestModel[];
	value: TestModel | undefined;
	/** When set, the picker offers "None". */
	onClear?: () => void;
	onSelect: (model: TestModel) => void;
}

export function ModelPicker({
	id,
	models,
	value,
	onClear,
	onSelect,
}: ModelPickerProps) {
	const { t } = useLingui();
	const { formatRelativeTime } = useFormat();
	const [open, setOpen] = useState(false);
	const icon = (model: TestModel) =>
		model.kind === "checkpoint" ? (
			<LuPackage
				aria-hidden
				className="size-4 shrink-0 text-[var(--anvil-ink-blue)]"
			/>
		) : (
			<ModelIcon id={model.name} className="size-4 shrink-0" />
		);
	const groups = [
		{
			key: "checkpoint",
			heading: t`Your checkpoints`,
			entries: models.filter(({ kind }) => kind === "checkpoint"),
		},
		{
			key: "model",
			heading: t`Downloaded models`,
			entries: models.filter(({ kind }) => kind === "model"),
		},
	].filter(({ entries }) => entries.length > 0);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					id={id}
					type="button"
					variant="outline"
					size="sm"
					role="combobox"
					aria-expanded={open}
					className="min-w-0 flex-1 justify-start gap-2 bg-background font-normal text-[13px]"
				>
					{value ? (
						<>
							{icon(value)}
							<span className="min-w-0 truncate">{value.name}</span>
							{value.checkpoint && (
								<span className="shrink-0 text-muted-foreground text-xs">
									{value.checkpoint}
								</span>
							)}
						</>
					) : (
						<span className="text-muted-foreground">
							{onClear ? <Trans>None</Trans> : <Trans>Choose a model</Trans>}
						</span>
					)}
					<LuChevronsUpDown
						aria-hidden
						className="ml-auto size-3.5 shrink-0 text-muted-foreground"
					/>
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				className="w-(--radix-popover-trigger-width) min-w-72 p-0"
			>
				<Command>
					<CommandInput placeholder={t`Search`} />
					<CommandList>
						<CommandEmpty>
							<Trans>No results</Trans>
						</CommandEmpty>
						{onClear && (
							<CommandGroup>
								<CommandItem
									value="none"
									onSelect={() => {
										onClear();
										setOpen(false);
									}}
								>
									<Trans>None</Trans>
								</CommandItem>
							</CommandGroup>
						)}
						{groups.map(({ key, heading, entries }) => (
							<CommandGroup key={key} heading={heading}>
								{entries.map((model) => (
									<CommandItem
										key={model.key}
										value={`${model.name} ${model.checkpoint ?? ""} ${model.key}`}
										onSelect={() => {
											onSelect(model);
											setOpen(false);
										}}
									>
										{icon(model)}
										<span className="min-w-0 flex-1">
											<span className="block truncate">{model.name}</span>
											{model.checkpoint && (
												<span className="block truncate text-muted-foreground text-xs">
													{[
														model.checkpoint,
														model.best && t`Best`,
														model.kept && t`Kept`,
														model.updatedAt &&
															formatRelativeTime(model.updatedAt),
													]
														.filter(Boolean)
														.join(" · ")}
												</span>
											)}
										</span>
										{model.key === value?.key && (
											<LuCheck aria-hidden className="size-4 shrink-0" />
										)}
									</CommandItem>
								))}
							</CommandGroup>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
