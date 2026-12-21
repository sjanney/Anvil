import { describe, expect, test } from "bun:test";
import { rebrandMessages } from "./anvil-brand";

describe("rebrandMessages", () => {
	test("replaces the upstream name in plain and nested tokens", () => {
		const out = rebrandMessages(
			{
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
			},
			"en",
		);
		expect(out.a).toEqual(["Open Anvil"]);
		expect(out.b).toEqual(["Update ", ["host"], " to the latest Anvil"]);
		expect(out.c).toEqual([
			["n", "plural", { one: ["1 Anvil host"], other: ["# Anvil hosts"] }],
		]);
		expect(out.d).toBe("Anvil");
	});

	test("leaves lowercase CLI names and domains alone", () => {
		const out = rebrandMessages(
			{ a: ["Run paradev ws list on paradev.com"] },
			"en",
		);
		expect(out.a).toEqual(["Run paradev ws list on paradev.com"]);
	});

	test("fits the words before the name, in the locale that needs it", () => {
		expect(rebrandMessages({ a: ["Join a Paradev page"] }, "en").a).toEqual([
			"Join an Anvil page",
		]);
		expect(rebrandMessages({ a: ["Compte de Paradev"] }, "fr").a).toEqual([
			"Compte d’Anvil",
		]);
		expect(rebrandMessages({ a: ["Volver a Paradev"] }, "es").a).toEqual([
			"Volver a Anvil",
		]);
	});
});
