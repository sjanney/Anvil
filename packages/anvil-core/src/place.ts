import { z } from "zod";

export const providerIds = ["runpod", "baseten"] as const;
export type ProviderId = (typeof providerIds)[number];

/** Where a run trains. A run without a place trains on this machine. */
export const runPlaceSchema = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.literal("local") }),
	z.strictObject({ kind: z.literal("ssh"), machineId: z.uuid() }),
	z.strictObject({
		kind: z.literal("provider"),
		provider: z.enum(providerIds),
		gpuType: z.string().trim().min(1).max(200),
	}),
]);
export type RunPlace = z.output<typeof runPlaceSchema>;

export const LOCAL_PLACE: RunPlace = { kind: "local" };

export const isPaidPlace = (place: RunPlace | null | undefined) =>
	place?.kind === "provider";

/** The page of a run at its provider, where a saved model can be deployed. */
export function providerRunUrl(
	place: RunPlace | null | undefined,
	remoteId: string | null | undefined,
) {
	if (place?.kind !== "provider" || place.provider !== "baseten") return null;
	const [, project, job] =
		/^([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(remoteId ?? "") ?? [];
	return job ? `https://app.baseten.co/training/${project}/logs/${job}` : null;
}

/** A `user@host` or a Host alias. A leading dash would become an SSH option. */
export const sshTargetSchema = z
	.string()
	.trim()
	.min(1)
	.max(255)
	.regex(/^[A-Za-z0-9_][A-Za-z0-9_.@:%[\]-]*$/);

export const machineInputSchema = z.strictObject({
	name: z.string().trim().min(1).max(80),
	target: sshTargetSchema,
	/** The Python that has the training packages on that machine. */
	interpreter: z
		.string()
		.trim()
		.min(1)
		.max(2048)
		.refine((value) => !value.includes("\0") && !value.startsWith("-"))
		.default("python3"),
});
export type MachineInput = z.output<typeof machineInputSchema>;

export interface MachineGpu {
	index: number;
	name: string;
	memoryMiB: number | null;
	usedMiB: number | null;
	utilization: number | null;
	temperatureC: number | null;
	powerW: number | null;
	powerLimitW: number | null;
}

export interface MachineCheck {
	checkedAt: number;
	reachable: boolean;
	/** Why the machine cannot be used. Null when it can. */
	problem: string | null;
	platform: string | null;
	python: string | null;
	gpus: MachineGpu[];
	memoryBytes: number | null;
	freeDiskBytes: number | null;
}

export interface Machine {
	id: string;
	name: string;
	target: string;
	interpreter: string;
	createdAt: number;
	lastCheck: MachineCheck | null;
}

export interface ProviderGpu {
	gpuType: string;
	name: string;
	memoryGiB: number;
	usdPerHour: number;
	available: boolean;
}

export interface ProviderStatus {
	provider: ProviderId;
	/** False until this version of Anvil can train there. */
	supported: boolean;
	connected: boolean;
	problem: string | null;
}

export const spendingLimitsSchema = z.strictObject({
	maxUsdPerMonth: z.number().min(0).max(1_000_000),
	maxUsdPerRun: z.number().min(0).max(1_000_000),
});
export type SpendingLimits = z.output<typeof spendingLimitsSchema>;

/** Nobody can spend money before a person sets a limit. */
export const DEFAULT_SPENDING_LIMITS: SpendingLimits = {
	maxUsdPerMonth: 0,
	maxUsdPerRun: 0,
};

export const runStarters = ["user", "agent"] as const;
export type RunStarter = (typeof runStarters)[number];

export interface Charge {
	runId: string;
	runName: string;
	projectId: string;
	provider: ProviderId;
	gpuType: string;
	startedBy: RunStarter;
	startedAt: number;
	/** Null while the machine is on. */
	finishedAt: number | null;
	usdPerHour: number;
	usd: number;
	/** False until the bill of the provider confirms the amount. */
	confirmed: boolean;
}

export interface Costs {
	/** Start of the calendar month, in the time zone of the host. */
	monthStart: number;
	spentUsd: number;
	/** The most that queued and active paid runs can still add. */
	reservedUsd: number;
	limits: SpendingLimits;
	charges: Charge[];
}

/** The most that a run can cost: its price for its whole time limit. */
export const maxRunUsd = (usdPerHour: number, maxMinutes: number) =>
	(usdPerHour * maxMinutes) / 60;

/** A rented machine is also paid while it boots and while results come back. */
export const PAID_SETUP_MINUTES = 20;

/** How long a rented machine can stay on for a run with this time limit. */
export const paidMachineMinutes = (maxMinutes: number) =>
	maxMinutes + PAID_SETUP_MINUTES;

export type SpendingProblem = "no_limit" | "run_limit" | "month_limit";

/** Why a paid run is refused, or null when it fits. */
export function spendingProblem(
	maxUsd: number,
	{ spentUsd, reservedUsd, limits }: Omit<Costs, "monthStart" | "charges">,
): SpendingProblem | null {
	if (limits.maxUsdPerRun <= 0 || limits.maxUsdPerMonth <= 0) return "no_limit";
	if (!Number.isFinite(maxUsd) || maxUsd > limits.maxUsdPerRun)
		return "run_limit";
	return spentUsd + reservedUsd + maxUsd > limits.maxUsdPerMonth
		? "month_limit"
		: null;
}
