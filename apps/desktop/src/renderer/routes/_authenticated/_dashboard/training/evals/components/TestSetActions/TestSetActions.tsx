import { useLingui } from "@lingui/react/macro";
import { alert } from "@superset/ui/atoms/Alert";
import { Button } from "@superset/ui/button";
import { LuTrash2 } from "react-icons/lu";
import { type TestSet, useTestSets } from "../../../hooks/useTestSets";
import type { EvalExample } from "../../../utils/parseExamples";
import { SaveTestSet } from "../SaveTestSet";
import { TestSetPicker } from "../TestSetPicker";

/** Opens, saves and deletes test sets. */
export function TestSetActions({
	openName,
	lastName,
	examples,
	scoring,
	maxTokens,
	onOpen,
	onSaved,
	onDeleted,
}: {
	/** The test set on screen. */
	openName: string | undefined;
	/** The test set that the examples came from, also after an edit. */
	lastName: string;
	examples: EvalExample[];
	scoring: TestSet["scoring"];
	maxTokens: number | undefined;
	onOpen: (set: TestSet) => void;
	onSaved: (saved: { name: string; version: number }) => void;
	onDeleted: () => void;
}) {
	const { t } = useLingui();
	const { sets, open, save, remove } = useTestSets();

	function askToDelete(name: string) {
		alert({
			title: t`Delete ${name}?`,
			description: t`This deletes all versions of the test set. Evals that used it keep their results. You cannot undo this.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => remove.mutate(name, { onSuccess: onDeleted }),
				},
			],
		});
	}

	return (
		<>
			{openName !== undefined && (
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label={t`Delete ${openName}`}
					disabled={remove.isPending}
					onClick={() => askToDelete(openName)}
				>
					<LuTrash2 aria-hidden />
				</Button>
			)}
			{sets.length > 0 && (
				<TestSetPicker
					sets={sets}
					disabled={open.isPending}
					onSelect={(ref) =>
						open.mutate(ref, { onSuccess: (set) => set && onOpen(set) })
					}
				/>
			)}
			{examples.length > 0 && (
				<SaveTestSet
					name={lastName}
					names={sets.map(({ name }) => name)}
					disabled={save.isPending}
					onSave={(name) =>
						save.mutate(
							{ name, scoring, maxTokens, examples },
							{ onSuccess: (saved) => saved && onSaved(saved) },
						)
					}
				/>
			)}
		</>
	);
}
