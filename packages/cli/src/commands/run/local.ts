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

/** Options for a command that starts a run. */
export const runLinkOptions = {
	experiment: string().desc(
		"Experiment ID that this run belongs to, or 'none' for a smoke run",
	),
	hypothesis: string().desc("What you expect this run to show"),
};

/** What to print after a start: the host says if the agent hears about the end. */
export function startedMessage(
	run: { id: string; status: string; notifyReason?: string } | undefined,
) {
	return run
		? [`${run.id} (${run.status})`, run.notifyReason].filter(Boolean).join("\n")
		: undefined;
}

/** The host wakes the agent in this terminal when the run ends. */
export function runLinks(options: {
	experiment?: string;
	hypothesis?: string;
}) {
	return {
		experimentId: options.experiment,
		hypothesis: options.hypothesis,
		...callingAgent(),
	};
}

/** The host does not report an action to the agent that asked for it. */
export function callingAgent() {
	return { terminalId: readPublicEnv("TERMINAL_ID") };
}

export const machineOption = {
	machine: string().desc(
		"ID of your own machine to train on, from 'run places'",
	),
};

export function machinePlace(machine: string | undefined) {
	return machine ? { kind: "ssh" as const, machineId: machine } : undefined;
}

/** What a run can train on, with what paid places cost now. */
export async function readPlaces(client: ReturnType<typeof localRunClient>) {
	const { anvilPlaces } = client;
	const [machines, providers, costs] = await Promise.all([
		anvilPlaces.machines.query(),
		anvilPlaces.providers.query(),
		anvilPlaces.costs.query(),
	]);
	const gpus = await Promise.all(
		providers
			.filter(({ connected }) => connected)
			.map(async ({ provider }) => ({
				provider,
				gpus: await anvilPlaces.providerGpus
					.query({ provider })
					.catch((error: Error) => error.message),
			})),
	);
	return {
		machines,
		providers,
		paidGpus: gpus,
		spending: {
			limits: costs.limits,
			spentUsd: costs.spentUsd,
			reservedUsd: costs.reservedUsd,
		},
	};
}

export function toFlags(
	options: Record<string, string | number | boolean | undefined>,
) {
	return Object.entries(options).flatMap(([name, value]) =>
		value === undefined || value === false
			? []
			: [value === true ? `--${name}` : `--${name}=${value}`],
	);
}

/**
 * The Anvil that a command talks to. A terminal of Anvil names its own copy, and
 * a command there never falls back to another copy that happens to run.
 */
export function findLocalHost(
	dataDir?: string,
	env: Record<string, string | undefined> = process.env,
) {
	const ownDataDir = dataDir ?? env.ANVIL_LOCAL_DATA_DIR?.trim();
	const localHome = join(
		resolve(ownDataDir || join(homedir(), ".anvil", "local")),
		"desktop",
	);
	const homes = ownDataDir
		? [localHome]
		: [...new Set([localHome, resolveAppHomeDir()])];
	const organizationId = readPublicEnv("ORGANIZATION_ID", env)?.trim();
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
		if (selected) return { organizationId: selected, home };
		if (active.length > 1) {
			throw new CLIError(
				"Multiple local hosts are running",
				"Set SUPERSET_ORGANIZATION_ID to the organization to use",
			);
		}
	}
	throw new CLIError(
		"Anvil's local host is not running",
		ownDataDir
			? `Start the Anvil that keeps its data in ${resolve(ownDataDir)}`
			: "Open Anvil, or start it with bun run dev:anvil",
	);
}

export function localRunClient(dataDir?: string) {
	const { organizationId, home } = findLocalHost(dataDir);
	return resolveLocalHostTarget(organizationId, undefined, home).client;
}

export async function runOverSsh(
	target: string,
	args: string[],
	dataDir?: string,
	stdin?: string,
): Promise<{ data: unknown }> {
	const session = await SshSession.open(target);
	try {
		const command = [
			"run",
			...args,
			"--json",
			...(dataDir ? [`--data-dir=${dataDir}`] : []),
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
