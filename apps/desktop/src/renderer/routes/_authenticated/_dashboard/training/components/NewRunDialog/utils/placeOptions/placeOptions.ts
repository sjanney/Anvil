import {
	type Costs,
	LOCAL_PLACE,
	type Machine,
	type ProviderGpu,
	type ProviderId,
	type ProviderStatus,
	type RunPlace,
	type SpendingProblem,
	spendingProblem,
} from "@anvil/core";
import { paidRunMaxUsd } from "../../../../../utils/paidRun";

export type PlaceProblem =
	| "unreachable"
	| "unusable"
	| "unsupported"
	| "disconnected"
	| "unavailable"
	| "no_price"
	| SpendingProblem;

export interface PlaceOption {
	key: string;
	place: RunPlace;
	machine?: Machine;
	provider?: ProviderId;
	gpu?: ProviderGpu;
	/** Null for a free place. */
	usdPerHour: number | null;
	/** The most that the run can cost there. */
	maxUsd: number | null;
	problem: PlaceProblem | null;
}

const free = {
	usdPerHour: null,
	maxUsd: null,
};

function machineProblem({ lastCheck }: Machine): PlaceProblem | null {
	if (!lastCheck) return null;
	if (!lastCheck.reachable) return "unreachable";
	return lastCheck.problem ? "unusable" : null;
}

/** Every place that a run can go to, with why it cannot when it cannot. */
export function placeOptions({
	machines,
	providers,
	gpus,
	costs,
	maxMinutes,
	gpuCount = 1,
}: {
	machines: readonly Machine[];
	providers: readonly ProviderStatus[];
	gpus: Partial<Record<ProviderId, ProviderGpu[]>>;
	costs: Costs | undefined;
	/** The time limit of a paid run. */
	maxMinutes: number;
	/** How many GPUs a paid run rents. */
	gpuCount?: number;
}): PlaceOption[] {
	const rented = providers.flatMap(
		({ provider, supported, connected }): PlaceOption[] => {
			const offered = supported && connected ? (gpus[provider] ?? []) : [];
			if (offered.length === 0)
				return [
					{
						...free,
						key: provider,
						place: { kind: "provider", provider, gpuType: provider },
						provider,
						problem: !supported
							? "unsupported"
							: !connected
								? "disconnected"
								: "no_price",
					},
				];
			return offered.map((gpu) => {
				const hasPrice = Number.isFinite(gpu.usdPerHour) && gpu.usdPerHour > 0;
				const usdPerHour = gpu.usdPerHour * gpuCount;
				const maxUsd = hasPrice ? paidRunMaxUsd(usdPerHour, maxMinutes) : null;
				return {
					key: `${provider}:${gpu.gpuType}`,
					place: { kind: "provider", provider, gpuType: gpu.gpuType },
					provider,
					gpu,
					usdPerHour: hasPrice ? usdPerHour : null,
					maxUsd,
					// Without the costs, nothing shows that the run fits a limit.
					problem:
						maxUsd === null || !costs
							? "no_price"
							: !gpu.available
								? "unavailable"
								: spendingProblem(maxUsd, costs),
				};
			});
		},
	);
	return [
		{ ...free, key: "local", place: LOCAL_PLACE, problem: null },
		...machines.map(
			(machine): PlaceOption => ({
				...free,
				key: machine.id,
				place: { kind: "ssh", machineId: machine.id },
				machine,
				problem: machineProblem(machine),
			}),
		),
		...rented,
	];
}
