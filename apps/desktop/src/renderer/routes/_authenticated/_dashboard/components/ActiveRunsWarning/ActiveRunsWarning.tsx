import { Plural } from "@lingui/react/macro";

/** Says which training runs a delete cancels. Shows nothing without one. */
export function ActiveRunsWarning({ names }: { names: string[] }) {
	const [name] = names;
	if (!name) return null;
	return (
		<div className="px-4 pb-2">
			<div className="rounded-md border border-yellow-200 bg-yellow-50 px-2.5 py-1.5 text-xs text-yellow-700 dark:border-yellow-500/20 dark:bg-yellow-500/10 dark:text-yellow-400">
				<Plural
					value={names.length}
					one={`This cancels the training run "${name}". Its saved checkpoints stay. To let it finish, delete later.`}
					other="This cancels # training runs. Their saved checkpoints stay. To let them finish, delete later."
				/>
			</div>
		</div>
	);
}
