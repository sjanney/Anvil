import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** An `ssh` that runs the command here, with its own HOME and no environment. */
export function fakeMachine() {
	const root = mkdtempSync(join(tmpdir(), "anvil-machine-"));
	const home = join(root, "home");
	const down = join(root, "down");
	const saved = join(root, "saved");
	mkdirSync(home);
	mkdirSync(saved);
	const command = join(root, "ssh");
	writeFileSync(
		command,
		`#!/bin/sh
while [ "$1" != "--" ]; do shift; done
shift 2
if [ -e '${down}' ]; then echo "ssh: connect to host box: Connection refused" >&2; exit 255; fi
exec env -i PATH="$PATH" HOME='${home}' BT_CHECKPOINT_DIR='${saved}' sh -c "$1"
`,
	);
	chmodSync(command, 0o755);
	return {
		home,
		/** Stands in for the folder that Baseten saves. */
		saved,
		command,
		disconnect: () => writeFileSync(down, ""),
		reconnect: () => rm(down, { force: true }),
		isDown: () => existsSync(down),
		remove: () => rm(root, { recursive: true, force: true }),
	};
}

export async function gitProject(files: Record<string, string>) {
	const root = mkdtempSync(join(tmpdir(), "anvil-project-"));
	for (const [name, content] of Object.entries(files))
		writeFileSync(join(root, name), content);
	const git = (...args: string[]) =>
		Bun.spawn(["git", ...args], {
			cwd: root,
			env: {
				...process.env,
				GIT_AUTHOR_NAME: "t",
				GIT_AUTHOR_EMAIL: "t@t",
				GIT_COMMITTER_NAME: "t",
				GIT_COMMITTER_EMAIL: "t@t",
			},
		}).exited;
	await git("init", "-q");
	await git("add", "-A");
	await git("commit", "-qm", "start");
	return root;
}

export async function waitFor(condition: () => unknown, ms = 4500) {
	const deadline = Date.now() + ms;
	while (!condition()) {
		if (Date.now() > deadline) throw new Error("The condition never held.");
		await Bun.sleep(20);
	}
}
