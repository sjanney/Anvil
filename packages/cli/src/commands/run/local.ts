import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { resolveAppHomeDir } from "@superset/agent-setup/paths";
import { CLIError, string } from "@superset/cli-framework";
import { readPublicEnv } from "@superset/shared/public-env";
import { isProcessAlive, readManifest } from "../../lib/host/manifest";
import { resolveLocalHostTarget } from "../../lib/host-target/resolveHostTarget";
import { shellQuote } from "../../lib/shell-quote";
import { SshSession } from "../../lib/ssh-host-setup/ssh-session";

export const runOptions = {
	ssh: string().desc("SSH destination or Host alias with Anvil running"),
	dataDir: string().desc(
		"Anvil local data directory used by the desktop launcher",
	),
};

export function localRunClient(dataDir?: string) {
	const localHome = join(
		resolve(
			dataDir ??
				process.env.ANVIL_LOCAL_DATA_DIR ??
				join(homedir(), ".anvil", "local"),
		),
		"desktop",
	);
	const homes = dataDir
		? [localHome]
		: [...new Set([localHome, resolveAppHomeDir()])];
	const organizationId = readPublicEnv("ORGANIZATION_ID")?.trim();
	for (const home of homes) {
		const root = join(home, "host");
		if (!existsSync(root)) continue;
		const active = readdirSync(root, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.filter((id) => {
				const manifest = readManifest(id, home);
				return manifest !== null && isProcessAlive(manifest.pid);
			});
		const selected =
			organizationId && active.includes(organizationId)
				? organizationId
				: active.length === 1
					? active[0]
					: undefined;
		if (selected)
			return resolveLocalHostTarget(selected, undefined, home).client;
		if (active.length > 1) {
			throw new CLIError(
				"Multiple local hosts are running",
				"Set SUPERSET_ORGANIZATION_ID to the organization to use",
			);
		}
	}
	throw new CLIError(
		"Anvil's local host is not running",
		"Start Anvil with bun run dev:anvil",
	);
}

export async function runOverSsh(
	target: string,
	args: string[],
	dataDir?: string,
	stdin?: string,
): Promise<{ data: unknown }> {
	const session = await SshSession.open(target);
	try {
		const endOfFlags = args.indexOf("--");
		const offset = endOfFlags < 0 ? args.length : endOfFlags;
		const command = [
			"run",
			...args.slice(0, offset),
			"--json",
			...(dataDir ? [`--data-dir=${dataDir}`] : []),
			...args.slice(offset),
		]
			.map(shellQuote)
			.join(" ");
		const result = await session.run(`anvil ${command}`, stdin);
		if (result.exitCode !== 0) {
			throw new CLIError(
				`Anvil run command failed on ${target}`,
				result.stderr.trim() || result.stdout.trim(),
			);
		}
		try {
			return { data: JSON.parse(result.stdout) };
		} catch {
			throw new CLIError(`Anvil did not return a JSON result on ${target}`);
		}
	} finally {
		await session.close();
	}
}
