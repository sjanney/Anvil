import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

export async function folderBytes(root: string): Promise<number> {
	const entries = await readdir(root, {
		recursive: true,
		withFileTypes: true,
	}).catch(() => []);
	const sizes = await Promise.all(
		entries
			.filter((entry) => entry.isFile())
			.map(({ parentPath, name }) =>
				stat(join(parentPath, name)).then(
					({ size }) => size,
					() => 0,
				),
			),
	);
	return sizes.reduce((sum, size) => sum + size, 0);
}
