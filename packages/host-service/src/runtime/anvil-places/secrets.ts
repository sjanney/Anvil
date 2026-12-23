import { spawn } from "node:child_process";

const SERVICE = "anvil";
/** Nothing in it that the macOS `security` prompt reads as more than one word. */
export const SECRET_PATTERN = /^[A-Za-z0-9_.-]+$/;
const MAC_NOT_FOUND = 44;

/** Where provider keys live. There is no file in place of it. */
export interface SecretStore {
	get(name: string): Promise<string | null>;
	set(name: string, value: string): Promise<void>;
	delete(name: string): Promise<void>;
}

export type KeychainCommand = (
	command: string,
	args: string[],
	input?: string,
) => Promise<{ code: number; stdout: string; stderr: string }>;

const run: KeychainCommand = (command, args, input) =>
	new Promise((resolve) => {
		const child = spawn(command, args, { timeout: 30_000 });
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk;
		});
		child.on("error", (error) =>
			resolve({ code: 127, stdout, stderr: error.message }),
		);
		child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
		child.stdin.on("error", () => {});
		child.stdin.end(input);
	});

const unavailable = () =>
	new Error(
		"Anvil keeps provider keys only in the system keychain, and it cannot use it now. On Linux, install secret-tool and unlock a keyring.",
	);

/**
 * The macOS keychain or the Linux Secret Service. A key goes in through stdin,
 * because other processes can read the arguments of a command.
 */
export function systemSecrets({
	command = run,
	platform = process.platform,
}: {
	command?: KeychainCommand;
	platform?: NodeJS.Platform;
} = {}): SecretStore {
	const isMac = platform === "darwin";
	if (!isMac && platform !== "linux") {
		const refuse = async () => {
			throw unavailable();
		};
		return { get: refuse, set: refuse, delete: refuse };
	}
	const entry = (name: string) =>
		isMac ? ["-s", SERVICE, "-a", name] : ["service", SERVICE, "account", name];
	const get = async (name: string) => {
		const result = await (isMac
			? command("security", ["find-generic-password", ...entry(name), "-w"])
			: command("secret-tool", ["lookup", ...entry(name)]));
		if (result.code === 0) return result.stdout.trim() || null;
		if (
			isMac
				? result.code === MAC_NOT_FOUND
				: result.code === 1 && !result.stderr.trim()
		)
			return null;
		throw unavailable();
	};
	return {
		get,
		async set(name, value) {
			if (!SECRET_PATTERN.test(value))
				throw new Error("The key has characters that a key cannot have.");
			await (isMac
				? command(
						"security",
						["-i"],
						`add-generic-password -U -s ${SERVICE} -a ${name} -w "${value}"\n`,
					)
				: command(
						"secret-tool",
						["store", `--label=Anvil ${name} key`, ...entry(name)],
						value,
					));
			// `security -i` reports success even when its command failed.
			if ((await get(name)) !== value) throw unavailable();
		},
		async delete(name) {
			await (isMac
				? command("security", ["delete-generic-password", ...entry(name)])
				: command("secret-tool", ["clear", ...entry(name)]));
			if ((await get(name)) !== null) throw unavailable();
		},
	};
}
