import { randomUUID } from "node:crypto";
import { isPaidPlace, type RunSpec } from "@anvil/core";
import { and, desc, eq, getTableColumns, type SQL } from "drizzle-orm";
import { anvilRunProposals } from "../../db";
import { remotePlace } from "../anvil-places/places";
import { assertExperimentAccepts } from "./experiments";
import type { RunTarget } from "./project-folders";
import type { RunChecks } from "./run-checks";
import type { RunCode } from "./run-code";
import type { RunContext } from "./run-context";
import type { RunLinks, RunOptions } from "./run-launcher";
import type { RunNotices } from "./run-notices";
import { TrainingError } from "./training-error";

const { notify: _notify, ...proposalColumns } =
	getTableColumns(anvilRunProposals);

const pending = (condition: SQL) =>
	and(condition, eq(anvilRunProposals.status, "pending"));

/** The runs that wait for the approval of a person. */
export class RunProposals {
	constructor(
		private readonly context: RunContext,
		private readonly options: {
			checks: RunChecks;
			code: RunCode;
			notices: RunNotices;
			/** Starts the approved run now, if there is room. */
			onQueued: () => void;
		},
	) {}

	list() {
		return this.context.db
			.select(proposalColumns)
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.status, "pending"))
			.orderBy(desc(anvilRunProposals.createdAt))
			.limit(100)
			.all();
	}

	find(id: string) {
		return this.context.db
			.select(proposalColumns)
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.id, id))
			.get();
	}

	add(
		{ projectId, workspaceId }: RunTarget,
		spec: RunSpec,
		{
			notify,
			experimentId,
			hypothesis,
			place,
			usdPerHour,
			configuration,
		}: Omit<RunLinks, "parentRunId"> &
			Pick<RunOptions, "configuration" | "usdPerHour"> = {},
	) {
		const { db } = this.context;
		if (experimentId) assertExperimentAccepts(db, experimentId, projectId);
		return db
			.insert(anvilRunProposals)
			.values({
				id: randomUUID(),
				projectId,
				workspaceId,
				spec,
				notify,
				experimentId,
				hypothesis,
				place: remotePlace(place),
				usdPerHour,
				configuration,
				status: "pending",
				createdAt: Date.now(),
			})
			.returning(proposalColumns)
			.get();
	}

	decline(id: string) {
		const declined = this.context.db
			.update(anvilRunProposals)
			.set({ status: "declined" })
			.where(pending(eq(anvilRunProposals.id, id)))
			.returning()
			.get();
		if (declined?.notify)
			this.options.notices.send(declined.notify, {
				id,
				name: declined.spec.name,
				status: "declined",
			});
		return this.find(id);
	}

	/** The project goes away, so its agents need no message. */
	declineProject(projectId: string) {
		this.context.db
			.update(anvilRunProposals)
			.set({ status: "declined" })
			.where(pending(eq(anvilRunProposals.projectId, projectId)))
			.run();
	}

	async approve(id: string, editedSpec?: RunSpec) {
		const proposal = this.find(id);
		if (!proposal || proposal.status !== "pending") return proposal;
		const { db, store } = this.context;
		const { checks, code, notices } = this.options;
		const target = {
			projectId: proposal.projectId,
			workspaceId: proposal.workspaceId ?? undefined,
		};
		checks.accepts(proposal.projectId, proposal.experimentId ?? undefined);
		const spec = editedSpec ?? proposal.spec;
		const place = proposal.place ?? undefined;
		await checks.canRun(spec, {
			place,
			// The person who approves is the one who spends.
			startedBy: "user",
			configuration: proposal.configuration ?? undefined,
		});
		const notice = await checks.protectedData(target, spec);
		const proposed = await checks.price(proposal.spec, { place });
		if (
			proposed.usdPerHour !== undefined &&
			proposed.usdPerHour > (proposal.usdPerHour ?? 0) + 1e-9
		)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The price rose from $${proposal.usdPerHour} to $${proposed.usdPerHour} per hour after this run was proposed. Decline it and ask for a new proposal.`,
			);
		const priced = editedSpec ? await checks.price(spec, { place }) : proposed;
		const provenance = await code.save(target, spec, id);
		checks.codeCanMove(place, provenance);
		const approved = db.transaction((transaction) => {
			const updated = transaction
				.update(anvilRunProposals)
				.set({ status: "approved", spec: priced.spec })
				.where(pending(eq(anvilRunProposals.id, id)))
				.returning()
				.get();
			if (!updated) return undefined;
			const { projectId, experimentId } = updated;
			if (experimentId) assertExperimentAccepts(db, experimentId, projectId);
			if (isPaidPlace(place))
				checks.affordable(updated.spec, priced.usdPerHour);
			store.queue(
				{
					id,
					projectId,
					spec: updated.spec,
					provenance,
					notify: updated.notify,
					experimentId,
					hypothesis: updated.hypothesis,
					place: updated.place,
					usdPerHour: priced.usdPerHour,
					configuration: updated.configuration,
					startedBy: "agent",
					...(notice && { logTail: notice }),
				},
				transaction,
			);
			return updated;
		});
		if (approved) this.options.onQueued();
		if (
			approved?.notify &&
			editedSpec &&
			JSON.stringify(editedSpec) !== JSON.stringify(proposal.spec)
		)
			notices.send(approved.notify, {
				id,
				name: approved.spec.name,
				status: "edited",
			});
		return this.find(id);
	}
}
