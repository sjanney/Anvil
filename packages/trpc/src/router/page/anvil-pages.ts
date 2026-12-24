import { TRPCError } from "@trpc/server";

export function assertPagesAvailable(
	env: Record<string, string | undefined> = process.env,
): void {
	if (env.ANVIL_LOCAL !== "1") return;
	throw new TRPCError({
		code: "PRECONDITION_FAILED",
		message:
			"Pages are not available in Anvil: it runs on this machine and has no place to publish to. Keep the HTML file in the workspace and give its path, or use your own way to share it, such as a Claude artifact.",
	});
}
