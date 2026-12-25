import { expect, test } from "bun:test";
import { createServer } from "node:net";
import { freePort } from "./free-port";

test("skips a port that another program uses", async () => {
	const other = createServer();
	const busy = await new Promise<number>((resolve) => {
		other.listen(0, "127.0.0.1", () => {
			const address = other.address();
			resolve(typeof address === "object" && address ? address.port : 0);
		});
	});
	try {
		expect(await freePort(busy)).toBeGreaterThan(busy);
		expect(freePort(busy, 1)).rejects.toThrow("in use");
	} finally {
		other.close();
	}
});
