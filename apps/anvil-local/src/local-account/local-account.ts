import { userInfo } from "node:os";
import type { auth as Auth } from "@superset/auth/server";
import type { db as Db } from "@superset/db/client";
import { accounts, members, users } from "@superset/db/schema/auth";
import { and, eq } from "drizzle-orm";

export const LOCAL_EMAIL = "you@anvil.local";
export const LOCAL_ORGANIZATION_NAME = "Local";
const SESSION_DAYS = 30;

interface Deps {
	auth: typeof Auth;
	db: typeof Db;
	password: string;
}

/** The parts of the auth server that a sign-in uses. */
interface LocalSignIn {
	api: {
		signInEmail(input: {
			body: { email: string; password: string };
		}): Promise<{ token?: string | null } | null | undefined>;
	};
	$context: Promise<{
		adapter: {
			updateMany(input: {
				model: string;
				where: [];
				update: { expiresAt: Date };
			}): Promise<unknown>;
		};
		internalAdapter: {
			updatePassword(userId: string, hash: string): Promise<unknown>;
		};
		password: { hash(password: string): Promise<string> };
	}>;
}

export interface LocalSession {
	token: string;
	expiresAt: string;
	userId: string;
	organizationId: string;
}

function localUserName(): string {
	try {
		return userInfo().username || "You";
	} catch {
		return "You";
	}
}

/**
 * The one person and organization of a local install, created on first use.
 * The user row is written directly: better-auth's internal createUser runs
 * the user-created hook twice, and sign-up stays closed as in production.
 * The organization goes through createOrganization, so its own hooks run.
 */
export async function ensureLocalAccount({
	auth,
	db,
	password,
}: Deps): Promise<{ userId: string; organizationId: string }> {
	const context = await auth.$context;
	let user = await db.query.users.findFirst({
		where: eq(users.email, LOCAL_EMAIL),
	});
	if (!user) {
		[user] = await db
			.insert(users)
			.values({
				email: LOCAL_EMAIL,
				name: localUserName(),
				emailVerified: true,
			})
			.returning();
	}
	if (!user) throw new Error("The local account was not created");

	const credential = await db.query.accounts.findFirst({
		where: and(
			eq(accounts.userId, user.id),
			eq(accounts.providerId, "credential"),
		),
	});
	if (!credential) {
		await context.internalAdapter.linkAccount({
			userId: user.id,
			providerId: "credential",
			accountId: user.id,
			password: await context.password.hash(password),
		});
	}

	let membership = await db.query.members.findFirst({
		where: eq(members.userId, user.id),
	});
	if (!membership) {
		await auth.api.createOrganization({
			body: {
				name: LOCAL_ORGANIZATION_NAME,
				slug: `local-${user.id.slice(0, 8)}`,
				userId: user.id,
			},
		});
		membership = await db.query.members.findFirst({
			where: eq(members.userId, user.id),
		});
	}
	if (!membership) throw new Error("The local account has no organization");

	if (
		!user.onboardedAt ||
		user.lastActiveOrganizationId !== membership.organizationId
	) {
		await db
			.update(users)
			.set({
				onboardedAt: user.onboardedAt ?? new Date(),
				lastActiveOrganizationId: membership.organizationId,
			})
			.where(eq(users.id, user.id));
	}
	return { userId: user.id, organizationId: membership.organizationId };
}

function isWrongPassword(error: unknown): boolean {
	const { body } = error as { body?: { code?: string } };
	return body?.code === "INVALID_EMAIL_OR_PASSWORD";
}

/**
 * Signs in to the local account. New secrets no longer match an account made
 * with the old ones, so the account then takes over the new password. The old
 * signing keys cannot be read any more, and an ended key is replaced on use.
 */
export async function signInLocalAccount(
	auth: LocalSignIn,
	userId: string,
	password: string,
): Promise<string> {
	const signIn = () =>
		auth.api.signInEmail({ body: { email: LOCAL_EMAIL, password } });
	const result = await signIn().catch(async (error) => {
		if (!isWrongPassword(error)) throw error;
		const context = await auth.$context;
		await context.adapter.updateMany({
			model: "jwks",
			where: [],
			update: { expiresAt: new Date() },
		});
		await context.internalAdapter.updatePassword(
			userId,
			await context.password.hash(password),
		);
		return signIn();
	});
	if (!result?.token) throw new Error("The local sign-in returned no token");
	return result.token;
}

/** A fresh bearer session for the local account, the token the desktop stores after a sign-in. */
export async function createLocalSession(deps: Deps): Promise<LocalSession> {
	const { userId, organizationId } = await ensureLocalAccount(deps);
	const token = await signInLocalAccount(deps.auth, userId, deps.password);
	const expiresAt = new Date(
		Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
	).toISOString();
	return { token, expiresAt, userId, organizationId };
}
