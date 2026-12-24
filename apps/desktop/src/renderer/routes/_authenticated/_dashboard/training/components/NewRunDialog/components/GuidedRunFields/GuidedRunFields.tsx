import {
	type GuidedRun,
	suggestRunName,
	type TrainingCompute,
} from "@anvil/core";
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
import { useDraftState } from "../../../../hooks/useDraftState";
import { FieldIssue, type Issue } from "../../../FieldIssue";
import { type FineTuneDraft, FineTuneFields } from "../FineTuneFields";
import { HubDialog } from "../HubDialog";
import { RecipeName } from "../RecipeName";

export type TrainingRecipe = GuidedRun["recipe"] | "tiny-text";

const RECIPES: TrainingRecipe[] = [
	"lora",
	"project-script",
	"tiny-text",
	"linear-regression",
];

interface GuidedRunFieldsProps {
	recipe: TrainingRecipe;
	onRecipe: (recipe: TrainingRecipe) => void;
	fineTune: FineTuneDraft;
	onFineTune: (value: FineTuneDraft) => void;
	downloadedModels: string[];
	compute?: TrainingCompute | null;
	draft: GuidedRun | null;
	/** Another machine picks its own device. */
	isRemote?: boolean;
	draftKey?: string;
	/** What is wrong, by field. */
	issues?: Record<string, Issue>;
}

export function GuidedRunFields({
	recipe,
	onRecipe,
	fineTune,
	onFineTune,
	downloadedModels,
	compute,
	draft,
	isRemote = false,
	draftKey,
	issues = {},
}: GuidedRunFieldsProps) {
	const { t } = useLingui();
	const custom = recipe === "project-script";
	const previous = draft?.recipe === "project-script" ? draft : null;
	const kept = (field: string) => (draftKey ? `${draftKey}.${field}` : null);
	const [model, setModel] = useDraftState(kept("model"), previous?.model ?? "");
	const [dataset, setDataset] = useDraftState(
		kept("dataset"),
		previous?.dataset ?? "",
	);
	const [command, setCommand] = useDraftState(
		kept("command"),
		previous?.command ?? "python3",
	);
	const [args, setArgs] = useDraftState(
		kept("args"),
		previous?.args.join("\n") ?? "",
	);
	const [device, setDevice] = useDraftState(
		kept("device"),
		previous?.gpuIds.length ? String(previous.gpuIds[0]) : "cpu",
	);
	const [catalog, setCatalog] = useState<"models" | "datasets" | null>(null);
	const [typedName, setTypedName] = useDraftState<string | null>(
		kept("name"),
		draft?.name ?? null,
	);
	const invalid = (field: string) => ({
		"aria-invalid": !!issues[field],
		"aria-describedby": issues[field] ? `anvil-${field}-error` : undefined,
	});
	const issue = (field: string) => (
		<FieldIssue issue={issues[field]} id={`anvil-${field}-error`} />
	);
	const suggestedName = {
		lora: suggestRunName(fineTune.model, fineTune.dataset),
		"project-script": suggestRunName(model, dataset),
		"tiny-text": t`Tiny text model`,
		"linear-regression": t`Linear regression`,
	}[recipe].slice(0, 120);

	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<div className="space-y-2">
				<Label htmlFor="anvil-recipe">
					<Trans>Recipe</Trans>
				</Label>
				<Select
					value={recipe}
					onValueChange={(value: TrainingRecipe) => onRecipe(value)}
				>
					<SelectTrigger id="anvil-recipe" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{RECIPES.map((value) => (
							<SelectItem
								key={value}
								value={value}
								disabled={
									value !== "project-script" && compute?.python === null
								}
							>
								<RecipeName recipe={value} />
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="space-y-2">
				<Label htmlFor="anvil-name">
					<Trans>Name</Trans>
				</Label>
				<Input
					id="anvil-name"
					name="name"
					value={typedName ?? suggestedName}
					onChange={(event) => setTypedName(event.target.value)}
					maxLength={120}
					required
					{...invalid("name")}
				/>
				{issue("name")}
			</div>
			{recipe === "lora" && (
				<FineTuneFields
					value={fineTune}
					onChange={onFineTune}
					downloadedModels={downloadedModels}
					issues={issues}
				/>
			)}
			{custom && (
				<>
					<div className="space-y-2">
						<Label htmlFor="anvil-command">
							<Trans>Command</Trans>
						</Label>
						<Input
							id="anvil-command"
							name="command"
							value={command}
							onChange={(event) => setCommand(event.target.value)}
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
						<Select name="device" value={device} onValueChange={setDevice}>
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
							name="args"
							value={args}
							onChange={(event) => setArgs(event.target.value)}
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
								name="model"
								value={model}
								onChange={(event) => setModel(event.target.value)}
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
								name="dataset"
								value={dataset}
								onChange={(event) => setDataset(event.target.value)}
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
							kind === "models" ? setModel(id) : setDataset(id)
						}
					/>
				</>
			)}
			{(recipe === "tiny-text" || recipe === "linear-regression") && (
				<p className="text-muted-foreground text-sm sm:col-span-2">
					{recipe === "tiny-text" ? (
						<Trans>
							Train a character model on sample text using Python 3.
						</Trans>
					) : (
						<Trans>
							Run a small CPU training job on synthetic data using Python 3.
						</Trans>
					)}
				</p>
			)}
		</div>
	);
}
