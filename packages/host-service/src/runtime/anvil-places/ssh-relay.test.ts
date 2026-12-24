import { afterEach, expect, test } from "bun:test";
import { once } from "node:events";
import { type AddressInfo, connect, createServer, type Socket } from "node:net";
import { SshRelay } from "./ssh-relay";

const cleanups: (() => unknown)[] = [];
afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A proxy that wants the token `secret`, and then repeats what it gets. */
async function proxy() {
	const server = createServer((socket: Socket) => {
		let received = Buffer.alloc(0);
		let isOpen = false;
		socket.on("error", () => {});
		socket.on("data", (chunk: Buffer) => {
			if (isOpen) return void socket.write(chunk);
			received = Buffer.concat([received, chunk]);
			if (received.length < 4) return;
			const length = received.readUInt32BE(0);
			if (received.length < 4 + length) return;
			isOpen = received.subarray(4, 4 + length).toString() === "secret";
			if (!isOpen) return void socket.end(Buffer.from([1]));
			// The greeting of the SSH server can come with the answer.
			socket.write(Buffer.concat([Buffer.from([0]), Buffer.from("SSH-2.0")]));
		});
	});
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	cleanups.push(() => server.close());
	return `127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function open(token: string) {
	const relay = new SshRelay((host, port) => connect(port, host));
	cleanups.push(() => relay.close());
	relay.target = { address: await proxy(), token };
	const socket = connect(await relay.port(), "127.0.0.1");
	cleanups.push(() => socket.destroy());
	socket.on("error", () => {});
	return socket;
}

test("sends the token first and then passes the traffic on", async () => {
	const socket = await open("secret");
	expect(String((await once(socket, "data"))[0])).toBe("SSH-2.0");
	socket.write("hello");
	expect(String((await once(socket, "data"))[0])).toBe("hello");
});

test("closes the connection when the proxy refuses the token", async () => {
	const socket = await open("wrong");
	const received: unknown[] = [];
	socket.on("data", (chunk) => received.push(chunk));
	await once(socket, "close");
	expect(received).toEqual([]);
});
