import { readFile } from "node:fs/promises";
import {
	saveOrganizationIds,
	saveToken,
} from "lib/trpc/routers/auth/utils/auth-functions";
import { z } from "zod";

export const anvilLocalSessionSchema = z.object({
	token: z.string().min(1),
	expiresAt: z.iso.datetime(),
	organizationId: z.uuid(),
});

export type AnvilLocalSession = z.infer<typeof anvilLocalSessionSchema>;

export async function installAnvilLocalSessionFile(
	file: string,
): Promise<void> {
	await installAnvilLocalSession(
		anvilLocalSessionSchema.parse(JSON.parse(await readFile(file, "utf8"))),
	);
}

export async function installAnvilLocalSession({
	token,
	expiresAt,
	organizationId,
}: AnvilLocalSession): Promise<void> {
	await saveToken({ token, expiresAt });
	await saveOrganizationIds({
		token,
		organizationIds: [organizationId],
		expectedRevision: 0,
	});
}
