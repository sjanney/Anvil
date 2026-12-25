import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTrainerState } from "./state-files";

test("parses a Trainer state again only when its file changed", async () => {
	const folder = mkdtempSync(join(tmpdir(), "anvil-state-"));
	try {
		const file = join(folder, "trainer_state.json");
		const write = (loss: number, seconds: number) => {
			writeFileSync(
				file,
				JSON.stringify({
					global_step: 2,
					log_history: [
						{ step: 1, eval_loss: 9 },
						{ step: 2, eval_loss: loss, note: "text" },
					],
				}),
			);
			utimesSync(file, seconds, seconds);
		};
		const first = { step: 2, logged: [{ step: 2, eval_loss: 0.5 }] };
		write(0.5, 1000);
		expect(await readTrainerState(file)).toEqual(first);
		// The same size and time, so only a second parse could show the new value.
		write(0.4, 1000);
		expect(await readTrainerState(file)).toEqual(first);
		write(0.4, 2000);
		expect(await readTrainerState(file)).toEqual({
			step: 2,
			logged: [{ step: 2, eval_loss: 0.4 }],
		});
		rmSync(file);
		expect(await readTrainerState(file)).toBeNull();
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
