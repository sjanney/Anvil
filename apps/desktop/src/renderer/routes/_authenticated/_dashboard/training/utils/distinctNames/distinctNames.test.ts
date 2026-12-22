import { expect, test } from "bun:test";
import { distinctNames } from "./distinctNames";

test("drops the parts that every name shares", () => {
	expect(
		distinctNames(["Qwen 4B · LoRA rank 16", "Qwen 4B · LoRA rank 8"]),
	).toEqual(["LoRA rank 16", "LoRA rank 8"]);
});

test("keeps a name whole when nothing tells the runs apart", () => {
	expect(distinctNames(["Qwen 4B · seed", "Qwen 4B · seed"])).toEqual([
		"Qwen 4B · seed",
		"Qwen 4B · seed",
	]);
	expect(distinctNames(["Qwen 4B", "Qwen 4B · rank 8"])).toEqual([
		"Qwen 4B",
		"Qwen 4B · rank 8",
	]);
	expect(distinctNames([])).toEqual([]);
});
