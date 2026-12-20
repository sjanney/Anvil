import { describe, expect, test } from "bun:test";
import { rebrandMessages } from "./anvil-brand";

describe("rebrandMessages", () => {
	test("replaces the upstream name in plain and nested tokens", () => {
		const out = rebrandMessages({
			a: ["Open Paradev"],
			b: ["Update ", ["host"], " to the latest Paradev"],
			c: [
				[
					"n",
					"plural",
					{ one: ["1 Paradev host"], other: ["# Paradev hosts"] },
				],
			],
			d: "Paradev",
		});
		expect(out.a).toEqual(["Open Anvil"]);
		expect(out.b).toEqual(["Update ", ["host"], " to the latest Anvil"]);
		expect(out.c).toEqual([
			["n", "plural", { one: ["1 Anvil host"], other: ["# Anvil hosts"] }],
		]);
		expect(out.d).toBe("Anvil");
	});

	test("leaves lowercase CLI names and domains alone", () => {
		const out = rebrandMessages({ a: ["Run paradev ws list on paradev.com"] });
		expect(out.a).toEqual(["Run paradev ws list on paradev.com"]);
	});
});
