import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { runSpecSchema } from "@anvil/core";
import { z } from "zod";
import { hubRepoId } from "./hugging-face";
import type { TinyTextCheckpoint } from "./tiny-text-checkpoint";

const execute = promisify(execFile);

export const playgroundInput = z.object({
	model: hubRepoId,
	checkpointRunId: z.uuid().optional(),
	prompt: z.string().trim().min(1).max(4096),
	maxTokens: z.number().int().min(1).max(256).default(96),
});

export const evaluationInput = z.object({
	model: hubRepoId,
	checkpointRunId: z.uuid().optional(),
	name: runSpecSchema.shape.name,
	examples: z
		.array(
			z.object({
				prompt: z.string().trim().min(1).max(1024),
				expected: z.string().trim().min(1).max(1024),
			}),
		)
		.min(1)
		.max(16),
});

const loadModel = `
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

tokenizer = AutoTokenizer.from_pretrained(request["model"], local_files_only=True, trust_remote_code=False)
model = AutoModelForCausalLM.from_pretrained(request["model"], local_files_only=True, trust_remote_code=False, use_safetensors=True)
model.eval()

def complete(prompt, max_tokens):
    inputs = tokenizer(prompt, return_tensors="pt", truncation=True, max_length=512)
    with torch.inference_mode():
        output = model.generate(**inputs, max_new_tokens=max_tokens, do_sample=False, pad_token_id=tokenizer.eos_token_id)
    return tokenizer.decode(output[0][inputs.input_ids.shape[1]:], skip_special_tokens=True)
`.trim();

const loadTinyTextModel = `
alphabet = request["checkpoint"]["alphabet"]
weights = request["checkpoint"]["weights"]
tokens = {character: index for index, character in enumerate(alphabet)}
next_tokens = [max(range(len(row)), key=row.__getitem__) for row in weights]

def complete(prompt, max_tokens):
    last = tokens.get(prompt[-1], tokens.get(" ", 0)) if prompt else tokens.get(" ", 0)
    result = []
    for _ in range(max_tokens):
        last = next_tokens[last]
        result.append(alphabet[last])
    return "".join(result)
`.trim();

function playgroundScript(checkpoint?: TinyTextCheckpoint) {
	return `
import json
import sys
request = json.loads(sys.argv[1])
${checkpoint ? loadTinyTextModel : loadModel}
print(json.dumps({"text": complete(request["prompt"], request["maxTokens"])}))
`.trim();
}

function evaluationScript(checkpoint?: TinyTextCheckpoint) {
	return `
import base64
import json
import sys
request = json.loads(base64.b64decode("".join(sys.argv[1:])))
${checkpoint ? loadTinyTextModel : loadModel}
import os
from pathlib import Path

directory = Path(os.environ["ANVIL_RUN_DIR"])
matched = 0
with (directory / "metrics.jsonl").open("w") as history:
    for step, example in enumerate(request["examples"], start=1):
        length = min(64, len(example["expected"])) if "checkpoint" in request else 64
        answer = complete(example["prompt"], length).strip()
        matched += int(answer == example["expected"].strip())
        history.write(json.dumps({"step": step, "exact_match": matched / step}) + "\\n")
        history.flush()
        print(f"Evaluated {step} / {len(request['examples'])}")
(directory / "metrics.json").write_text(json.dumps({"exact_match": matched / len(request["examples"]), "examples": len(request["examples"])}))
`.trim();
}

export function evaluationSpec(
	input: z.output<typeof evaluationInput>,
	interpreter = "python3",
	checkpoint?: TinyTextCheckpoint,
) {
	const payload = Buffer.from(
		JSON.stringify({
			model: input.model,
			examples: input.examples,
			checkpoint,
		}),
	).toString("base64");
	const chunkedPayload = [];
	for (let offset = 0; offset < payload.length; offset += 4096) {
		chunkedPayload.push(payload.slice(offset, offset + 4096));
	}
	return runSpecSchema.parse({
		version: 1,
		name: input.name,
		command: interpreter,
		args: ["-u", "-c", evaluationScript(checkpoint), ...chunkedPayload],
	});
}

export class LocalPlayground {
	private active = false;

	async generate(
		input: z.output<typeof playgroundInput>,
		signal?: AbortSignal,
		interpreter = "python3",
		checkpoint?: TinyTextCheckpoint,
	) {
		if (this.active) return null;
		this.active = true;
		try {
			const { stdout } = await execute(
				interpreter,
				[
					"-c",
					playgroundScript(checkpoint),
					JSON.stringify({ ...input, checkpoint }),
				],
				{
					signal,
					timeout: 90_000,
					maxBuffer: 64 * 1024,
					env: {
						...process.env,
						HF_HUB_OFFLINE: "1",
						TRANSFORMERS_OFFLINE: "1",
					},
				},
			);
			return z.object({ text: z.string() }).parse(JSON.parse(stdout.trim()));
		} finally {
			this.active = false;
		}
	}
}
