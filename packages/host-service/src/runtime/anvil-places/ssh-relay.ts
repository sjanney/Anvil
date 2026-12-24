import { once } from "node:events";
import {
	type AddressInfo,
	createServer,
	type Server,
	type Socket,
} from "node:net";
import { connect as connectTls } from "node:tls";

const HANDSHAKE_MS = 10_000;
const ACCEPTED = 0;

/** Opens a connection to the SSH proxy. It must check who answers. */
export type Dial = (host: string, port: number) => Socket;

const dialTls: Dial = (host, port) =>
	connectTls({ host, port, servername: host });

export interface RelayTarget {
	/** `host:port` of the proxy. */
	address: string;
	token: string;
}

/**
 * A port of this computer that leads to a machine behind Baseten's SSH proxy.
 * The proxy wants a token before the SSH traffic: its length in 4 bytes, then
 * the token. It answers with one byte. The login key still protects the
 * machine, so another program that finds the port cannot use it.
 */
export class SshRelay {
	target: RelayTarget | null = null;
	private server: Server | undefined;

	constructor(private readonly dial: Dial = dialTls) {}

	async port() {
		if (!this.server) {
			const server = createServer((local) => this.accept(local));
			server.unref();
			this.server = server;
			server.listen(0, "127.0.0.1");
			await once(server, "listening");
		}
		return (this.server.address() as AddressInfo).port;
	}

	close() {
		this.server?.close();
		this.server = undefined;
	}

	private accept(local: Socket) {
		if (!this.target) return void local.destroy();
		const { address, token } = this.target;
		const at = address.lastIndexOf(":");
		const proxy = this.dial(
			address.slice(0, at),
			Number(address.slice(at + 1)),
		);
		const end = () => {
			clearTimeout(timer);
			local.destroy();
			proxy.destroy();
		};
		const timer = setTimeout(end, HANDSHAKE_MS);
		for (const socket of [local, proxy]) {
			socket.unref();
			socket.on("error", end);
			socket.on("close", end);
		}
		const body = Buffer.from(token);
		const length = Buffer.alloc(4);
		length.writeUInt32BE(body.length);
		proxy.write(Buffer.concat([length, body]));
		proxy.once("data", (answer: Buffer) => {
			if (answer[0] !== ACCEPTED) return end();
			clearTimeout(timer);
			if (answer.length > 1) local.write(answer.subarray(1));
			proxy.pipe(local);
			local.pipe(proxy);
		});
	}
}
