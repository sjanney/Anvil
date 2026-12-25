import { expect, test } from "bun:test";
import { streamAnswer } from "./stream-answer";

test("gives the text while it comes, then the answer", async () => {
	const work = Promise.withResolvers<string>();
	let write = (_: string) => {};
	const parts = streamAnswer((onText) => {
		write = onText;
		return work.promise;
	});
	const first = parts.next();
	write("Hel");
	expect((await first).value).toEqual({ type: "text", text: "Hel" });
	write("lo ");
	write("you");
	work.resolve("Hello you");
	expect(await Array.fromAsync(parts)).toEqual([
		{ type: "text", text: "lo you" },
		{ type: "answer", answer: "Hello you" },
	]);
});

test("fails as the work fails", async () => {
	const parts = streamAnswer(async (onText) => {
		onText("Hel");
		throw new Error("No memory left");
	});
	expect((await parts.next()).value).toEqual({ type: "text", text: "Hel" });
	expect(parts.next()).rejects.toThrow("No memory left");
});

test("a reader that leaves stops the work", async () => {
	let isStopped = false;
	const parts = streamAnswer((onText, signal) => {
		signal.addEventListener("abort", () => {
			isStopped = true;
		});
		onText("Hel");
		return new Promise(() => {});
	});
	for await (const _ of parts) break;
	expect(isStopped).toBe(true);
});
