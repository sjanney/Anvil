import { randomBytes } from "node:crypto";
import {
	closeSync,
	existsSync,
	fchmodSync,
	fsyncSync,
	mkdirSync,
	openSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import {
	DATABASE_DIR,
	GENERATED_SECRET_NAMES,
	SECRETS_FILE,
	UNUSED_SERVICE_PLACEHOLDERS,
} from "./constants";

export type LocalSecrets = Record<
	(typeof GENERATED_SECRET_NAMES)[number] | "SECRETS_ENCRYPTION_KEY",
	string
>;

/** The saved secrets. A damaged file is moved aside, never deleted. */
function readSecrets(file: string): Partial<LocalSecrets> {
	if (!existsSync(file)) return {};
	const text = readFileSync(file, "utf8");
	try {
		const stored: unknown = JSON.parse(text);
		if (stored && typeof stored === "object" && !Array.isArray(stored)) {
			return stored;
		}
	} catch {}
	const aside = `${file}.damaged-${Date.now()}`;
	renameSync(file, aside);
	console.warn(`[anvil-local] moved a damaged secrets file to ${aside}`);
	return {};
}

/** Replaces the file in one step, so a crash or a full disk cannot leave half of it. */
function saveSecrets(file: string, secrets: LocalSecrets): void {
	const temporary = `${file}.${process.pid}.tmp`;
	try {
		const handle = openSync(temporary, "w", 0o600);
		try {
			fchmodSync(handle, 0o600);
			writeFileSync(handle, JSON.stringify(secrets, null, "\t"));
			fsyncSync(handle);
		} finally {
			closeSync(handle);
		}
		renameSync(temporary, file);
	} catch (error) {
		rmSync(temporary, { force: true });
		throw error;
	}
}

/** Reads the machine's secrets, generating and saving (mode 0600) any that are missing. */
export function loadOrCreateSecrets(dataDir: string): LocalSecrets {
	mkdirSync(dataDir, { recursive: true, mode: 0o700 });
	const file = path.join(dataDir, SECRETS_FILE);
	const secrets = { ...readSecrets(file) } as LocalSecrets;
	let changed = false;
	for (const name of GENERATED_SECRET_NAMES) {
		if (!secrets[name]) {
			secrets[name] = randomBytes(32).toString("base64url");
			changed = true;
		}
	}
	if (!secrets.SECRETS_ENCRYPTION_KEY) {
		secrets.SECRETS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
		changed = true;
	}
	if (changed) saveSecrets(file, secrets);
	return secrets;
}

export function localApiUrl(port: number): string {
	return `http://127.0.0.1:${port}`;
}

/** The whole environment the API reads, for a local server on `port` keeping its data in `dataDir`. */
export function buildLocalEnv({
	dataDir,
	port,
	desktopOrigins = [],
	appOrigin,
}: {
	dataDir: string;
	port: number;
	desktopOrigins?: string[];
	appOrigin?: string;
}) {
	const secrets = loadOrCreateSecrets(dataDir);
	const apiUrl = localApiUrl(port);
	const unusedDatabaseUrl = "postgres://anvil:anvil@127.0.0.1:9/anvil";
	return {
		...UNUSED_SERVICE_PLACEHOLDERS,
		...secrets,
		ANVIL_LOCAL: "1",
		ANVIL_PGLITE_DIR: path.join(dataDir, DATABASE_DIR),
		DATABASE_URL: unusedDatabaseUrl,
		DATABASE_URL_UNPOOLED: unusedDatabaseUrl,
		NEXT_PUBLIC_API_URL: apiUrl,
		BROWSER_API_URL: apiUrl,
		NEXT_PUBLIC_WEB_URL: apiUrl,
		NEXT_PUBLIC_ADMIN_URL: apiUrl,
		NEXT_PUBLIC_MARKETING_URL: apiUrl,
		NEXT_PUBLIC_DOCS_URL: apiUrl,
		NEXT_PUBLIC_COOKIE_DOMAIN: "localhost",
		MOBILE_WEB_ORIGINS: desktopOrigins.join(","),
		...(appOrigin && { NEXT_PUBLIC_DESKTOP_URL: appOrigin }),
	};
}
