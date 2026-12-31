import { Trans } from "@lingui/react/macro";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { FieldIssue } from "../../../FieldIssue";
import { recipeForms, type TrainingRecipe } from "../../recipes";
import type { RecipeFieldsProps } from "../../recipes/recipeForm";

interface GuidedRunFieldsProps extends RecipeFieldsProps<object> {
	recipe: TrainingRecipe;
	onRecipe: (recipe: TrainingRecipe) => void;
	name: string;
	onName: (name: string) => void;
}

/** The recipe and the name, then the form of that recipe. */
export function GuidedRunFields({
	recipe,
	onRecipe,
	name,
	onName,
	...fields
}: GuidedRunFieldsProps) {
	const { compute, issues } = fields;
	const { Fields } = recipeForms[recipe];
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
						{Object.entries(recipeForms).map(([value, form]) => (
							<SelectItem
								key={value}
								value={value}
								disabled={form.needsPython && compute?.python === null}
							>
								{form.name}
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
					value={name}
					onChange={(event) => onName(event.target.value)}
					maxLength={120}
					required
					aria-invalid={!!issues.name}
					aria-describedby={issues.name ? "anvil-name-error" : undefined}
				/>
				<FieldIssue issue={issues.name} id="anvil-name-error" />
			</div>
			<Fields {...fields} />
		</div>
	);
}
