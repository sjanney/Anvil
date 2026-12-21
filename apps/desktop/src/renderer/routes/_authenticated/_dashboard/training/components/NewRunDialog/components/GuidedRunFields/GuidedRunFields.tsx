import type { GuidedRun, TrainingCompute } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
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
import { useState } from "react";
import { HubBrowser } from "../../../HubBrowser";

export type TrainingRecipe = GuidedRun["recipe"] | "tiny-text";

interface GuidedRunFieldsProps {
	recipe: TrainingRecipe;
	onRecipe: (recipe: TrainingRecipe) => void;
	compute?: TrainingCompute | null;
	draft: GuidedRun | null;
}

export function GuidedRunFields({
	recipe,
	onRecipe,
	compute,
	draft,
}: GuidedRunFieldsProps) {
	const custom = recipe === "project-script";
	const previous = draft?.recipe === "project-script" ? draft : null;
	const [model, setModel] = useState(previous?.model ?? "");
	const [dataset, setDataset] = useState(previous?.dataset ?? "");
	const [catalog, setCatalog] = useState<"models" | "datasets" | null>(null);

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
						<SelectItem value="linear-regression">
							<Trans>Linear regression</Trans>
						</SelectItem>
						<SelectItem value="tiny-text" disabled={compute?.python === null}>
							<Trans>Tiny text model</Trans>
						</SelectItem>
						<SelectItem value="project-script">
							<Trans>Project script</Trans>
						</SelectItem>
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
					key={recipe}
					defaultValue={
						draft?.recipe === recipe ||
						(recipe === "tiny-text" && draft?.recipe === "project-script")
							? draft.name
							: ""
					}
					maxLength={120}
					required
				/>
			</div>
			{custom && (
				<>
					<div className="space-y-2">
						<Label htmlFor="anvil-model">
							<Trans>Model</Trans>
						</Label>
						<Input
							id="anvil-model"
							name="model"
							value={model}
							onChange={(event) => setModel(event.target.value)}
							maxLength={512}
						/>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setCatalog("models")}
						>
							<Trans>Browse</Trans>
						</Button>
					</div>
					<div className="space-y-2">
						<Label htmlFor="anvil-dataset">
							<Trans>Dataset</Trans>
						</Label>
						<Input
							id="anvil-dataset"
							name="dataset"
							value={dataset}
							onChange={(event) => setDataset(event.target.value)}
							maxLength={512}
						/>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setCatalog("datasets")}
						>
							<Trans>Browse</Trans>
						</Button>
					</div>
					<div className="space-y-2 sm:col-span-2">
						<p className="text-muted-foreground text-xs">
							<Trans>
								Model and dataset are optional and passed to your script as
								environment variables.
							</Trans>
						</p>
					</div>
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
					<div className="space-y-2">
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
									<Trans>CPU</Trans>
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
							rows={3}
							spellCheck={false}
						/>
						<p className="text-muted-foreground text-xs">
							<Trans>Enter one argument per line.</Trans>
						</p>
					</div>
				</>
			)}
			<Dialog
				open={catalog !== null}
				onOpenChange={(open) => {
					if (!open) setCatalog(null);
				}}
			>
				<DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-4xl">
					<DialogHeader>
						<DialogTitle>
							{catalog === "datasets" ? (
								<Trans>Dataset</Trans>
							) : (
								<Trans>Pick a model</Trans>
							)}
						</DialogTitle>
						<DialogDescription>Hugging Face</DialogDescription>
					</DialogHeader>
					{catalog && (
						<HubBrowser
							kind={catalog}
							onSelect={(id) => {
								if (catalog === "models") setModel(id);
								else setDataset(id);
								setCatalog(null);
							}}
						/>
					)}
				</DialogContent>
			</Dialog>
			{!custom && (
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
