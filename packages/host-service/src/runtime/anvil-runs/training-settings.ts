import { DEFAULT_TRAINING_LIMITS, type TrainingLimits } from "@anvil/core";
import { eq } from "drizzle-orm";
import { type HostDb, hostSettings } from "../../db";

/** The training settings of this host. */
export class TrainingSettings {
	constructor(private readonly db: HostDb) {}

	private read() {
		return this.db
			.select({
				limits: hostSettings.trainingLimits,
				python: hostSettings.trainingPython,
			})
			.from(hostSettings)
			.where(eq(hostSettings.id, 1))
			.get();
	}

	private save(
		values: Partial<
			Pick<
				typeof hostSettings.$inferInsert,
				"trainingLimits" | "trainingPython"
			>
		>,
	) {
		this.db
			.insert(hostSettings)
			.values({ id: 1, ...values })
			.onConflictDoUpdate({ target: hostSettings.id, set: values })
			.run();
	}

	limits(): TrainingLimits {
		return { ...DEFAULT_TRAINING_LIMITS, ...this.read()?.limits };
	}

	setLimits(changes: Partial<TrainingLimits>) {
		this.save({ trainingLimits: { ...this.limits(), ...changes } });
	}

	/** The Python that the user chose. */
	pythonPath() {
		return this.read()?.python ?? null;
	}

	/** The Python that runs Anvil's own scripts. */
	python() {
		return this.pythonPath() ?? "python3";
	}

	setPythonPath(interpreter: string | null) {
		this.save({ trainingPython: interpreter });
	}
}
