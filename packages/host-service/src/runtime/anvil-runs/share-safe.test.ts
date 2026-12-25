import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { leftOutReason, shareableArgs, shareableText } from "./share-safe";

// Made up, and put together here so that no scanner takes them for real keys.
const KEY = `hf_${"a1B2".repeat(9)}`;
const reason = (path: string, text = "x = 1") =>
	leftOutReason(path, Buffer.from(text));

test("only code without keys can leave the computer", () => {
	expect(reason("train.py")).toBeNull();
	expect(reason("configs/lora.yaml", "rank: 16")).toBeNull();
	expect(reason("rows.jsonl")).toBe("not-code");
	expect(reason("explore.ipynb")).toBe("not-code");
	expect(reason("train.py", `login("${KEY}")`)).toBe("maybe-secret");
	expect(reason("train.py", `API_KEY = "${"ab12".repeat(6)}"`)).toBe(
		"maybe-secret",
	);
	expect(reason("secrets.yaml")).toBe("maybe-secret");
	expect(reason("train.py", "x".repeat(2 * 1024 * 1024))).toBe("large");
});

test("code that only talks about tokens stays in", () => {
	expect(
		reason("tokenizer.py", 'pad_token = "<|reserved_special_token_0|>"'),
	).toBeNull();
	expect(
		reason("train.py", 'token = os.environ["HUGGING_FACE_HUB_TOKEN"]'),
	).toBeNull();
});

test("a command loses its keys and the folders of this computer", () => {
	expect(
		shareableArgs(["train.py", "--hf-token", "abc", "--api-key=def", "--lr=1"]),
	).toEqual([
		"train.py",
		"--hf-token",
		"[removed]",
		"--api-key=[removed]",
		"--lr=1",
	]);
	expect(
		shareableText(`${homedir()}/bot/data.csv ${homedir()}/other ${KEY}`, [
			`${homedir()}/bot`,
		]),
	).toBe("data.csv ~/other [removed]");
});
