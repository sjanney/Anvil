import { router } from "../../index";
import { checkpointProcedures } from "./procedures/checkpoints";
import { codeProcedures } from "./procedures/code";
import { evaluationProcedures } from "./procedures/evaluation";
import { experimentProcedures } from "./procedures/experiments";
import { hubProcedures } from "./procedures/hub";
import { launchProcedures } from "./procedures/launch";
import { machineProcedures } from "./procedures/machine";
import { playgroundProcedures } from "./procedures/playground";
import { recordProcedures } from "./procedures/records";
import { resultProcedures } from "./procedures/results";

/** A new procedure goes in the file of its feature. */
export const anvilRunsRouter = router({
	...hubProcedures,
	...launchProcedures,
	...evaluationProcedures,
	...playgroundProcedures,
	...recordProcedures,
	...checkpointProcedures,
	...codeProcedures,
	...resultProcedures,
	...machineProcedures,
	...experimentProcedures,
});
