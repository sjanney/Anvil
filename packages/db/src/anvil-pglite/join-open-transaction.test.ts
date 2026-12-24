import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { joinOpenTransaction } from "./anvil-pglite";

const insert = (name: string) => `INSERT INTO items VALUES ('${name}')`;

describe("joinOpenTransaction", () => {
	let client: PGlite;
	const names = async () => {
		const { rows } = await client.query<{ name: string }>(
			"SELECT name FROM items ORDER BY name",
		);
		return rows.map((row) => row.name);
	};

	beforeAll(async () => {
		client = joinOpenTransaction(new PGlite());
		await client.exec("CREATE TABLE items (name text PRIMARY KEY)");
	});
	beforeEach(() => client.exec("DELETE FROM items"));
	afterAll(() => client.close());

	test("a query through the outer client joins the transaction", async () => {
		await client.transaction(async (tx) => {
			await tx.query(insert("a"));
			expect(await names()).toEqual(["a"]);
		});
		expect(await names()).toEqual(["a"]);
	});

	test("an error rolls back the joined queries too", async () => {
		const failed = client.transaction(async () => {
			await client.query(insert("a"));
			throw new Error("stop");
		});
		await expect(failed).rejects.toThrow("stop");
		expect(await names()).toEqual([]);
	});

	test("a nested transaction rolls back alone", async () => {
		await client.transaction(async () => {
			await client.query(insert("a"));
			const nested = client.transaction(async () => {
				await client.transaction(() => client.query(insert("b")));
				await client.query(insert("a"));
			});
			await expect(nested).rejects.toThrow("duplicate key");
			await client.query(insert("c"));
		});
		expect(await names()).toEqual(["a", "c"]);
	});

	test("nested transactions that start together keep their own rollback", async () => {
		await client.transaction(async () => {
			await Promise.allSettled([
				client.transaction(async () => {
					await client.query(insert("a"));
					throw new Error("stop");
				}),
				client.transaction(() => client.query(insert("b"))),
			]);
		});
		expect(await names()).toEqual(["b"]);
	});

	test("work that outlives its transaction uses the database again", async () => {
		const ended = Promise.withResolvers<void>();
		let late: Promise<unknown> = Promise.resolve();
		const failed = client.transaction(async () => {
			late = ended.promise.then(async () => {
				await client.query(insert("a"));
				await client.transaction(() => client.query(insert("b")));
			});
			throw new Error("stop");
		});
		await expect(failed).rejects.toThrow("stop");
		ended.resolve();
		await late;
		expect(await names()).toEqual(["a", "b"]);
	});

	test("an unrelated query waits and does not join", async () => {
		const started = Promise.withResolvers<void>();
		const finish = Promise.withResolvers<void>();
		const failed = client.transaction(async (tx) => {
			await tx.query(insert("a"));
			started.resolve();
			await finish.promise;
			throw new Error("stop");
		});
		await started.promise;
		const order: string[] = [];
		const unrelated = client.query(insert("b")).then(() => order.push("query"));
		const settled = failed.catch(() => order.push("transaction"));
		finish.resolve();
		await Promise.all([unrelated, settled]);
		expect(order).toEqual(["transaction", "query"]);
		expect(await names()).toEqual(["b"]);
	});

	test("drizzle joins it as the API does", async () => {
		const db = drizzle({ client });
		await db.transaction(async (tx) => {
			await tx.execute(insert("a"));
			const { rows } = await db.execute("SELECT name FROM items");
			expect(rows).toEqual([{ name: "a" }]);
		});
	});
});
