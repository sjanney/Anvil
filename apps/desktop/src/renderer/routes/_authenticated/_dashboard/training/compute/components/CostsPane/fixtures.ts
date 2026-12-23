import type { Charge, Costs } from "@anvil/core";

const MINUTE = 60_000;
export const NOW = new Date(2026, 11, 22, 16).getTime();

const charge = (
	day: number,
	runName: string,
	minutes: number,
	usdPerHour: number,
	fields: Partial<Charge> = {},
): Charge => {
	const startedAt = new Date(2026, 11, day, 10).getTime();
	return {
		runId: `${day}-${runName}`,
		runName,
		projectId: "support",
		provider: "runpod",
		gpuType:
			usdPerHour > 1 ? "NVIDIA A100 80GB PCIe" : "NVIDIA GeForce RTX 4090",
		startedBy: "user",
		startedAt,
		finishedAt: startedAt + minutes * MINUTE,
		usdPerHour,
		usd: (usdPerHour * minutes) / 60,
		confirmed: true,
		...fields,
	};
};

export const CHARGES: Charge[] = [
	charge(3, "Contract tagger · 2 epochs", 52, 0.69, { projectId: "legal" }),
	charge(7, "Support tickets · rank 8", 81, 0.69, { startedBy: "agent" }),
	charge(10, "Contract tagger · more data", 64, 1.89, { projectId: "legal" }),
	charge(14, "Support tickets · learning rate 1e-4", 108, 0.69, {
		startedBy: "agent",
	}),
	charge(17, "Contract tagger · rank 32", 45, 1.89, {
		startedBy: "agent",
		projectId: "legal",
	}),
	charge(19, "Support tickets · rank 16, draft", 43, 0.69),
	charge(22, "Support tickets · rank 16", 14, 0.69, {
		startedBy: "agent",
		finishedAt: null,
		confirmed: false,
	}),
];

export const COSTS: Costs = {
	monthStart: new Date(2026, 11, 1).getTime(),
	spentUsd: CHARGES.reduce((sum, { usd }) => sum + usd, 0),
	reservedUsd: 1.22,
	limits: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
	charges: CHARGES,
};
