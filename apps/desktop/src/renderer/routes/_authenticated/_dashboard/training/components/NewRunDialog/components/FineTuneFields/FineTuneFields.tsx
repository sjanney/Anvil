import type { GuidedRun } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { useState } from "react";
import { AnvilDisclosure } from "../../../../../components/AnvilDisclosure";
import { FieldIssue, type Issue } from "../../../FieldIssue";
import { type Term, TermHint } from "../../../TermHint";
import { HubDialog } from "../HubDialog";

type NumberField =
	| "steps"
	| "examples"
	| "rank"
	| "learningRate"
	| "batchSize"
	| "accumulate"
	| "maxLength";

export type FineTuneDraft = Pick<
	Extract<GuidedRun, { recipe: "lora" }>,
	"model" | "dataset" | NumberField
>;

export const FINE_TUNE_DEFAULTS: FineTuneDraft = {
	model: "",
	dataset: "",
	steps: 200,
	examples: 1000,
	rank: 16,
	learningRate: 0.0002,
	batchSize: 4,
	accumulate: 1,
	maxLength: 512,
};

export function FineTuneFields({
	value,
	onChange,
	downloadedModels,
	issues = {},
}: {
	issues?: Record<string, Issue>;
	value: FineTuneDraft;
	onChange: (value: FineTuneDraft) => void;
	downloadedModels: string[];
}) {
	const { t } = useLingui();
	const [catalog, setCatalog] = useState<"models" | "datasets" | null>(null);
	const numbers: {
		key: NumberField;
		label: string;
		term?: Term;
		min: number;
		max: number;
		step: number | "any";
	}[] = [
		{
			key: "steps",
			term: "steps",
			label: t`Training steps`,
			min: 1,
			max: 100_000,
			step: 1,
		},
		{
			key: "examples",
			label: t`Most examples to use`,
			min: 4,
			max: 1_000_000,
			step: 1,
		},
		{
			key: "rank",
			term: "rank",
			label: t`Adapter size (rank)`,
			min: 1,
			max: 256,
			step: 1,
		},
		{
			key: "learningRate",
			term: "learningRate",
			label: t`Learning rate`,
			min: 0,
			max: 1,
			step: "any",
		},
		{
			key: "batchSize",
			term: "batchSize",
			label: t`Batch size`,
			min: 1,
			max: 1024,
			step: 1,
		},
		{
			key: "accumulate",
			term: "accumulate",
			label: t`Batches in each step`,
			min: 1,
			max: 1024,
			step: 1,
		},
		{
			key: "maxLength",
			term: "maxLength",
			label: t`Longest row (tokens)`,
			min: 16,
			max: 131_072,
			step: 1,
		},
	];

	const invalid = (field: string) => ({
		"aria-invalid": !!issues[field],
		"aria-describedby": issues[field] ? `fine-tune-${field}-error` : undefined,
	});
	const issue = (field: string) => (
		<FieldIssue issue={issues[field]} id={`fine-tune-${field}-error`} />
	);

	return (
		<>
			<div className="min-w-0 space-y-2">
				<Label htmlFor="fine-tune-model">
					<Trans>Base model</Trans>
				</Label>
				<div className="flex gap-2">
					<Input
						id="fine-tune-model"
						{...invalid("model")}
						list="fine-tune-downloaded-models"
						value={value.model}
						onChange={(event) =>
							onChange({ ...value, model: event.target.value })
						}
						placeholder={t`For example Qwen/Qwen3-0.6B`}
						maxLength={512}
						required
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
				<datalist id="fine-tune-downloaded-models">
					{downloadedModels.map((id) => (
						<option key={id} value={id} />
					))}
				</datalist>
				{issue("model")}
			</div>
			<div className="min-w-0 space-y-2">
				<Label htmlFor="fine-tune-dataset">
					<Trans>Dataset</Trans>
				</Label>
				<div className="flex gap-2">
					<Input
						id="fine-tune-dataset"
						{...invalid("dataset")}
						value={value.dataset}
						onChange={(event) =>
							onChange({ ...value, dataset: event.target.value })
						}
						placeholder={t`For example data/train.jsonl`}
						maxLength={512}
						required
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
					Use a JSONL, CSV or Parquet file in the project, or a dataset on
					Hugging Face. Each row needs a prompt and an answer, a list of
					messages, or text. Anvil keeps a part of the rows to measure the
					validation loss.
				</Trans>
			</p>
			<AnvilDisclosure
				label={<Trans>Training settings</Trans>}
				defaultOpen={numbers.some(({ key }) => issues[key])}
				className="text-sm sm:col-span-2"
			>
				<div className="grid gap-4 pt-3 sm:grid-cols-2">
					{numbers.map(({ key, label, term, min, max, step }) => (
						<div key={key} className="space-y-2">
							<div className="flex items-center gap-1.5">
								<Label htmlFor={`fine-tune-${key}`}>{label}</Label>
								{term && <TermHint term={term} />}
							</div>
							<Input
								id={`fine-tune-${key}`}
								type="number"
								min={min}
								max={max}
								step={step}
								required
								value={Number.isNaN(value[key]) ? "" : value[key]}
								onChange={(event) =>
									onChange({ ...value, [key]: event.target.valueAsNumber })
								}
								{...invalid(key)}
							/>
							{issue(key)}
						</div>
					))}
				</div>
			</AnvilDisclosure>
			<HubDialog
				catalog={catalog}
				onClose={() => setCatalog(null)}
				onSelect={(kind, id) =>
					onChange({ ...value, [kind === "models" ? "model" : "dataset"]: id })
				}
			/>
		</>
	);
}
