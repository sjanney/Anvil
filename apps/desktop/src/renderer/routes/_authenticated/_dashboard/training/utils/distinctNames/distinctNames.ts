const SEPARATOR = " · ";

/** Names without the parts that all of them start with, so the part that differs stays visible. */
export function distinctNames(names: readonly string[]): string[] {
	const parts = names.map((name) => name.split(SEPARATOR));
	const shortest = Math.min(...parts.map(({ length }) => length));
	if (new Set(names).size < 2) return [...names];
	let shared = 0;
	while (
		shared < shortest - 1 &&
		parts.every((entry) => entry[shared] === parts[0]?.[shared])
	)
		shared += 1;
	return parts.map((entry) => entry.slice(shared).join(SEPARATOR));
}
