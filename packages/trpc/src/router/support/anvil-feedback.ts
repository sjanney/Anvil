import { TRPCError } from "@trpc/server";

/** Without this, a report goes to Paradev's mail service with a key that does not work. */
export function assertFeedbackAvailable(
	env: Record<string, string | undefined> = process.env,
): void {
	if (env.ANVIL_LOCAL !== "1") return;
	throw new TRPCError({
		code: "PRECONDITION_FAILED",
		message:
			"Anvil cannot send feedback from here. Open an issue at https://github.com/sjanney/Anvil/issues. For a security problem, follow SECURITY.md there.",
	});
}
