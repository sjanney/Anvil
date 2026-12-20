import json
import os
from pathlib import Path

output = Path(os.environ["ANVIL_RUN_DIR"])
training = [x / 10 for x in range(-10, 11, 2)]
validation = [x / 10 for x in range(-9, 10, 2)]
weight = bias = 0.0
completed_epochs = 0
if checkpoint := os.environ.get("ANVIL_RESUME_CHECKPOINT"):
    state = json.loads(Path(checkpoint).read_text())
    weight, bias = state["weight"], state["bias"]
    completed_epochs = state.get("epoch", 0)
    print(f"resuming from epoch {completed_epochs}")

for epoch in range(completed_epochs + 1, completed_epochs + 41):
    errors = [weight * x + bias - (2 * x + 1) for x in training]
    weight -= 0.4 * sum(x * e for x, e in zip(training, errors)) / len(training)
    bias -= 0.4 * sum(errors) / len(training)
    if epoch % 10 == 0:
        loss = sum(e * e for e in errors) / len(errors)
        print(f"epoch {epoch}: loss={loss:.8f}")

checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
(checkpoints / "linear.json").write_text(json.dumps({"weight": weight, "bias": bias, "epoch": epoch}))
validation_loss = sum((weight * x + bias - (2 * x + 1)) ** 2 for x in validation)
(output / "metrics.json").write_text(json.dumps({"validation_loss": validation_loss / len(validation)}))
