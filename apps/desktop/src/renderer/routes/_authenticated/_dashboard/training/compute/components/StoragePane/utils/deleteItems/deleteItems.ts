export interface StoredItem {
	kind: "model" | "run";
	id: string;
}

/**
 * Deletes one item after the other. Anvil refuses what something still needs,
 * and that must not stop the rest.
 */
export async function deleteItems(
	items: readonly StoredItem[],
	remove: (item: StoredItem) => Promise<unknown>,
) {
	const problems: unknown[] = [];
	for (const item of items)
		try {
			await remove(item);
		} catch (error) {
			problems.push(error);
		}
	return problems;
}
