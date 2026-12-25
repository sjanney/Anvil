import { expect, test } from "bun:test";
import { loraRankAnswer, loraRankEffect } from "./lora-rank";

// A 3-block Llama with hidden size 64. PEFT 0.22 trains 53,760 values of it at rank 16.
const shape = { parameters: 193_472, width: 3360 };

test("counts the values that PEFT trains", () => {
	expect(loraRankEffect(shape, 16)).toEqual({
		rank: 16,
		trainedValues: 53_760,
		share: 53_760 / 193_472,
		adapterBytes: 215_040,
	});
});

test("an unusual rank joins the usual ones in order", () => {
	const { ranks } = loraRankAnswer("org/model", shape, 24);
	expect(ranks.map(({ rank }) => rank)).toEqual([4, 8, 16, 24, 32, 64]);
});
