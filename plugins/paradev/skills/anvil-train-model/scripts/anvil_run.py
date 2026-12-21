"""Connects a training script to Anvil. Standard library only: copy it next to the script.

    run = AnvilRun()
    seed = run.seed                       # ANVIL_SEED, or the default
    if run.resume_from: ...               # load this checkpoint first
    for step in range(start, steps + 1):
        ...
        run.log(step, loss=loss, validation_loss=validation_loss)
        if step % 200 == 0 or run.should_stop:
            run.save(f"step-{step:07d}.pt", lambda path: torch.save(state, path))
        if run.should_stop:
            break
    if not run.should_stop:
        run.finish(validation_loss=best)
"""

import json
import os
import random
import shutil
import signal
from pathlib import Path


class AnvilRun:
    def __init__(self, default_seed=0, directory="anvil-run"):
        self.directory = Path(os.environ.get("ANVIL_RUN_DIR") or directory)
        self.checkpoints = self.directory / "checkpoints"
        self.checkpoints.mkdir(parents=True, exist_ok=True)
        self.project = Path(os.environ.get("ANVIL_PROJECT_DIR") or ".")
        self.seed = int(os.environ.get("ANVIL_SEED") or default_seed)
        self.resume_from = (
            Path(os.environ["ANVIL_RESUME_FROM"])
            if os.environ.get("ANVIL_RESUME_FROM")
            else None
        )
        self.should_stop = False
        random.seed(self.seed)
        # Anvil waits 30 seconds after SIGTERM, then it kills the process.
        signal.signal(signal.SIGTERM, self._stop)

    def _stop(self, *_):
        self.should_stop = True

    def log(self, step, **metrics):
        row = {"step": step, **{name: float(value) for name, value in metrics.items()}}
        with (self.directory / "metrics.jsonl").open("a") as history:
            history.write(json.dumps(row) + "\n")

    def save(self, name, write, keep=3):
        """Writes a checkpoint in one step, so a stop never leaves half a file."""
        final = self.checkpoints / name
        partial = self.checkpoints / f".{name}.partial"
        _remove(partial)
        write(partial)
        _remove(final)
        partial.rename(final)
        saved = [entry for entry in self.checkpoints.iterdir() if entry.name[0] != "."]
        saved.sort(key=lambda entry: entry.stat().st_mtime_ns)
        for old in saved[:-keep] if keep else []:
            if old != final:
                _remove(old)

    def finish(self, **metrics):
        """Saves the final numbers. Experiments compare runs with these."""
        partial = self.directory / ".metrics.json.partial"
        values = {name: float(value) for name, value in metrics.items()}
        partial.write_text(json.dumps(values, allow_nan=False))
        partial.rename(self.directory / "metrics.json")


def _remove(path):
    if path.is_dir():
        shutil.rmtree(path)
    else:
        path.unlink(missing_ok=True)
