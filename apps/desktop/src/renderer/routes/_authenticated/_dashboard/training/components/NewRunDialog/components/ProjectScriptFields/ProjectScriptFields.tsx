import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Textarea } from "@superset/ui/textarea";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { FieldIssue } from "../../../FieldIssue";
import type { RecipeFieldsProps } from "../../recipes/recipeForm";
import { HubDialog } from "../HubDialog";

export interface ScriptDraft {
	command: string;
	/** One argument on each line. */
	args: string;
	model: string;
	dataset: string;
	/** The ID of a GPU, or `cpu`. */
	device: string;
}

export const SCRIPT_DEFAULTS: ScriptDraft = {
	command: "python3",
	args: "",
	model: "",
	dataset: "",
	device: "cpu",
};

export function ProjectScriptFields({
	value,
	onChange,
	compute,
	isRemote,
	issues,
}: RecipeFieldsProps<ScriptDraft>) {
	const { t } = useLingui();
	const [catalog, setCatalog] = useState<"models" | "datasets" | null>(null);
	const change = (patch: Partial<ScriptDraft>) =>
		onChange({ ...value, ...patch });
	const invalid = (field: string) => ({
		"aria-invalid": !!issues[field],
		"aria-describedby": issues[field] ? `anvil-${field}-error` : undefined,
	});
	const issue = (field: string) => (
		<FieldIssue issue={issues[field]} id={`anvil-${field}-error`} />
	);

	return (
		<>
			<div className="space-y-2">
				<Label htmlFor="anvil-command">
					<Trans>Command</Trans>
				</Label>
				<Input
					id="anvil-command"
					value={value.command}
					onChange={(event) => change({ command: event.target.value })}
					maxLength={4096}
					required
					{...invalid("command")}
				/>
				{issue("command")}
			</div>
			<div className={cn("space-y-2", isRemote && "hidden")}>
				<Label htmlFor="anvil-device">
					<Trans>Device</Trans>
				</Label>
				<Select
					value={value.device}
					onValueChange={(device) => change({ device })}
				>
					<SelectTrigger id="anvil-device" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="cpu">
							{compute?.appleGpu?.name ?? <Trans>CPU</Trans>}
						</SelectItem>
						{compute?.gpus
							.filter(({ id }) => id <= 255)
							.map((gpu) => (
								<SelectItem key={gpu.id} value={String(gpu.id)}>
									{gpu.name} · {gpu.id}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor="anvil-args">
					<Trans>Arguments</Trans>
				</Label>
				<Textarea
					id="anvil-args"
					value={value.args}
					onChange={(event) => change({ args: event.target.value })}
					{...invalid("args")}
					placeholder={"train.py\n--epochs=3"}
					rows={3}
					spellCheck={false}
				/>
				<p className="text-muted-foreground text-xs">
					<Trans>Enter one argument per line.</Trans>
				</p>
				{issue("args")}
			</div>
			<div className="space-y-2">
				<Label htmlFor="anvil-model">
					<Trans>Model</Trans>
				</Label>
				<div className="flex gap-2">
					<Input
						id="anvil-model"
						value={value.model}
						onChange={(event) => change({ model: event.target.value })}
						placeholder={t`Optional`}
						maxLength={512}
						{...invalid("model")}
					/>
					<Button
						type="button"
						variant="outline"
						aria-label={t`Browse models`}
						onClick={() => setCatalog("models")}
					>
						<Trans>Browse</Trans>
					</Button>
				</div>
				{issue("model")}
			</div>
			<div className="space-y-2">
				<Label htmlFor="anvil-dataset">
					<Trans>Dataset</Trans>
				</Label>
				<div className="flex gap-2">
					<Input
						id="anvil-dataset"
						value={value.dataset}
						onChange={(event) => change({ dataset: event.target.value })}
						placeholder={t`Optional`}
						maxLength={512}
						{...invalid("dataset")}
					/>
					<Button
						type="button"
						variant="outline"
						aria-label={t`Browse datasets`}
						onClick={() => setCatalog("datasets")}
					>
						<Trans>Browse</Trans>
					</Button>
				</div>
				{issue("dataset")}
			</div>
			<p className="text-muted-foreground text-xs sm:col-span-2">
				<Trans>
					Your script gets the model and dataset as ANVIL_MODEL and
					ANVIL_DATASET.
				</Trans>
			</p>
			<HubDialog
				catalog={catalog}
				onClose={() => setCatalog(null)}
				onSelect={(kind, id) =>
					change({ [kind === "models" ? "model" : "dataset"]: id })
				}
			/>
		</>
	);
}
