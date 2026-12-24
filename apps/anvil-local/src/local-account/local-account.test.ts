import { expect, test } from "bun:test";
import { signInLocalAccount } from "./local-account";

function fakeAuth(savedPassword: string, code = "INVALID_EMAIL_OR_PASSWORD") {
	const saved = { password: savedPassword, keysEnded: false };
	return {
		saved,
		api: {
			signInEmail: async ({ body }: { body: { password: string } }) => {
				if (body.password !== saved.password) {
					throw Object.assign(new Error("refused"), { body: { code } });
				}
				return { token: "token" };
			},
		},
		$context: Promise.resolve({
			adapter: {
				updateMany: async () => {
					saved.keysEnded = true;
				},
			},
			internalAdapter: {
				updatePassword: async (_userId: string, hash: string) => {
					saved.password = hash;
				},
			},
			password: { hash: async (password: string) => password },
		}),
	};
}

test("signs in and changes nothing while the secrets match", async () => {
	const auth = fakeAuth("same");
	expect(await signInLocalAccount(auth, "user", "same")).toBe("token");
	expect(auth.saved).toEqual({ password: "same", keysEnded: false });
});

test("repairs the account after the secrets were replaced", async () => {
	const auth = fakeAuth("old");
	expect(await signInLocalAccount(auth, "user", "new")).toBe("token");
	expect(auth.saved).toEqual({ password: "new", keysEnded: true });
});

test("leaves the account alone when the sign-in fails for another reason", async () => {
	const auth = fakeAuth("old", "FAILED_TO_CREATE_SESSION");
	await expect(signInLocalAccount(auth, "user", "new")).rejects.toThrow(
		"refused",
	);
	expect(auth.saved).toEqual({ password: "old", keysEnded: false });
});
