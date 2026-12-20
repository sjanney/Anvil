import { readFile } from "node:fs/promises";
import {
	saveOrganizationIds,
	saveToken,
} from "lib/trpc/routers/auth/utils/auth-functions";
import { z } from "zod";

const sessionSchema = z.object({
	token: z.string().min(1),
	expiresAt: z.iso.datetime(),
	organizationId: z.uuid(),
});

export async function installAnvilLocalSession(file: string): Promise<void> {
	const { token, expiresAt, organizationId } = sessionSchema.parse(
		JSON.parse(await readFile(file, "utf8")),
	);
	await saveToken({ token, expiresAt });
	await saveOrganizationIds({
		token,
		organizationIds: [organizationId],
		expectedRevision: 0,
	});
}
