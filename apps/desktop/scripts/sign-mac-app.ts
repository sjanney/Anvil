import { type SignOptions, signAsync } from "@electron/osx-sign";

/**
 * electron-builder only finds certificates that macOS trusts, and Anvil's own
 * certificate is not one. Without ANVIL_SIGNING_IDENTITY the app is ad-hoc signed.
 */
export async function signMacApp(options: SignOptions): Promise<void> {
	const identity = process.env.ANVIL_SIGNING_IDENTITY;
	await signAsync(
		identity
			? {
					...options,
					identity,
					identityValidation: false,
					keychain: process.env.ANVIL_SIGNING_KEYCHAIN,
				}
			: options,
	);
}
