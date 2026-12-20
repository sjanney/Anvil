import json
import os
from pathlib import Path

output = Path(os.environ["ANVIL_RUN_DIR"])
training = [x / 10 for x in range(-10, 11, 2)]
validation = [x / 10 for x in range(-9, 10, 2)]
weight = bias = 0.0

for epoch in range(1, 41):
    errors = [weight * x + bias - (2 * x + 1) for x in training]
    weight -= 0.4 * sum(x * e for x, e in zip(training, errors)) / len(training)
    bias -= 0.4 * sum(errors) / len(training)
    if epoch % 10 == 0:
        loss = sum(e * e for e in errors) / len(errors)
        print(f"epoch {epoch}: loss={loss:.8f}")

checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
(checkpoints / "linear.json").write_text(json.dumps({"weight": weight, "bias": bias}))
validation_loss = sum((weight * x + bias - (2 * x + 1)) ** 2 for x in validation)
(output / "metrics.json").write_text(json.dumps({"validation_loss": validation_loss / len(validation)}))
