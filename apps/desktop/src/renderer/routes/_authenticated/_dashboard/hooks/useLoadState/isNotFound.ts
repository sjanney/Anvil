import { TRPCClientError } from "@trpc/client";

export function isNotFound(error: unknown) {
	return error instanceof TRPCClientError && error.data?.code === "NOT_FOUND";
}
