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
}: GuidedRunFieldsProps) {
	const { t } = useLingui();
	const custom = recipe === "project-script";
	const previous = draft?.recipe === "project-script" ? draft : null;
	const [model, setModel] = useState(previous?.model ?? "");
	const [dataset, setDataset] = useState(previous?.dataset ?? "");
	const [catalog, setCatalog] = useState<"models" | "datasets" | null>(null);
	const [typedName, setTypedName] = useState<string | null>(
		draft?.name ?? null,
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
				/>
			</div>
			{recipe === "lora" && (
				<FineTuneFields
					value={fineTune}
					onChange={onFineTune}
					downloadedModels={downloadedModels}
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
							defaultValue={previous?.command ?? "python3"}
							maxLength={4096}
							required
						/>
					</div>
					<div className={cn("space-y-2", isRemote && "hidden")}>
						<Label htmlFor="anvil-device">
							<Trans>Device</Trans>
						</Label>
						<Select
							name="device"
							defaultValue={
								previous?.gpuIds.length ? String(previous.gpuIds[0]) : "cpu"
							}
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
							name="args"
							defaultValue={previous?.args.join("\n")}
							placeholder={"train.py\n--epochs=3"}
							rows={3}
							spellCheck={false}
						/>
						<p className="text-muted-foreground text-xs">
							<Trans>Enter one argument per line.</Trans>
						</p>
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
