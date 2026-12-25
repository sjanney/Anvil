const NEW_MS = 24 * 60 * 60 * 1000;

/** The first launch creates the account, so an old one means an update of Anvil. */
export function isNewAccount(
	onboardedAt: Date | string | null | undefined,
	now: number,
) {
	if (!onboardedAt) return false;
	return now - new Date(onboardedAt).getTime() < NEW_MS;
}
