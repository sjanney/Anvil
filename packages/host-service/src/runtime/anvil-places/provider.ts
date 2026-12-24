import type { RemoteMachine } from "./remote-run";

export interface Rental {
	runId: string;
	gpuType: string;
	gpuCount: number;
	/** What the person accepted. The provider must not charge more. */
	usdPerHour: number;
	/** The machine must stop by itself after this time. */
	maxMinutes: number;
	/** The provider's ID, when the machine was made earlier. */
	remoteId: string | null;
	outputDir: string;
	/** Called as soon as the machine exists, before anything else can fail. */
	onRented: (remoteId: string) => void;
	/** The machine left the queue of the provider, so it starts to cost money. */
	onQueueLeft: () => void;
}

/** A service that rents machines for one run each. */
export interface CloudProvider {
	/** The price now, for all GPUs of the machine. */
	usdPerHour(gpuType: string, gpuCount: number): Promise<number>;
	machine(rental: Rental): RemoteMachine;
}
