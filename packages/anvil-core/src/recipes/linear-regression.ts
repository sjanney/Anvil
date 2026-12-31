import { z } from "zod";
import { runSpecSchema, SMALL_RUN_DISK_GIB } from "../run-spec";
import { defineRecipe } from "./recipe";

const script = `
import json
import os
from pathlib import Path

output = Path(os.environ["ANVIL_RUN_DIR"])
training = [x / 10 for x in range(-10, 11, 2)]
validation = [x / 10 for x in range(-9, 10, 2)]
weight = bias = 0.0

with (output / "metrics.jsonl").open("w") as history:
    for step in range(1, 41):
        errors = [weight * x + bias - (2 * x + 1) for x in training]
        weight -= 0.4 * sum(x * e for x, e in zip(training, errors)) / len(training)
        bias -= 0.4 * sum(errors) / len(training)
        loss = sum(e * e for e in errors) / len(errors)
        history.write(json.dumps({"step": step, "loss": loss}) + "\\n")
        history.flush()
        if step % 10 == 0:
            print(f"step {step}: loss={loss:.8f}")

checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
(checkpoints / "linear.json").write_text(json.dumps({"weight": weight, "bias": bias}))
loss = sum((weight * x + bias - (2 * x + 1)) ** 2 for x in validation)
(output / "metrics.json").write_text(json.dumps({"validation_loss": loss / len(validation)}))
`.trim();

export const linearRegression = defineRecipe({
	schema: z.object({
		recipe: z.literal("linear-regression"),
		name: runSpecSchema.shape.name,
	}),
	needs: "python",
	spec: ({ name }, interpreter) =>
		runSpecSchema.parse({
			version: 1,
			name,
			command: interpreter,
			args: ["-u", "-c", script],
			limits: { minFreeDiskGiB: SMALL_RUN_DISK_GIB },
		}),
});
