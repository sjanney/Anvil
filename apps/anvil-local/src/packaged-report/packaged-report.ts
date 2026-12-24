import { writeSync } from "node:fs";
import type { LocalSession } from "../local-account";

export type BackendReport =
	| { type: "ready"; session: LocalSession }
	| { type: "failed"; reason: "in-use" | "port-busy" | "error" };

const REPORT_FD = 3;

export function reportToApp(report: BackendReport): void {
	writeSync(REPORT_FD, `${JSON.stringify(report)}\n`);
}
