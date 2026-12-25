import { createServer } from "node:net";

const HIGHEST_PORT = 65_535;

/** `localhost` is IPv4 or IPv6, and another dev server can use only one of them. */
const HOSTS = ["127.0.0.1", "::1"];

function isBusy(port: number, host: string) {
	return new Promise<boolean>((resolve) => {
		const server = createServer();
		// A computer without IPv6 has another error, and its port is free.
		server.once("error", (error: NodeJS.ErrnoException) =>
			resolve(error.code === "EADDRINUSE"),
		);
		server.listen({ port, host, exclusive: true }, () =>
			server.close(() => resolve(false)),
		);
	});
}

/** The first port that no program uses, from `first` on. */
export async function freePort(first: number, attempts = 50) {
	const end = Math.min(first + attempts, HIGHEST_PORT + 1);
	for (let port = first; port < end; port++) {
		let busy = false;
		for (const host of HOSTS) busy ||= await isBusy(port, host);
		if (!busy) return port;
	}
	throw new Error(`Ports ${first} to ${end - 1} are all in use.`);
}
