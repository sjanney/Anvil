import { resolve } from "node:path";
import { boolean, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { callingAgent, localRunClient, startedMessage } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description:
		"Show a result that another person exported, and what it needs to run here",
	args: [positional("folder").required().desc("Folder with result.json")],
	options: {
		dataDir: string().desc(
			"Anvil local data directory used by the desktop launcher",
		),
		project: string().desc("Project name, path, or ID on this host"),
		start: boolean().desc(
			"Run it. Only a person can do this, after they read the code",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const folder = resolve(args.folder as string);
		const client = localRunClient(options.dataDir);
		const { projectId } = await resolveRunTarget(client, options.project);
		const input = { folder, projectId };
		const { digest, files, ...result } =
			await client.anvilRuns.openResult.query(input);
		if (options.start) {
			const run = await client.anvilRuns.rerunResult.mutate({
				...input,
				digest,
				...callingAgent(),
			});
			return { data: run, message: startedMessage(run) };
		}
		const packages = result.packages?.filter(({ was }) => was !== null) ?? [];
		const lines = [
			["Name", result.name],
			["Shared scores", JSON.stringify(result.metrics)],
			["Command", JSON.stringify([result.command, ...result.args])],
			["Code", files.map(({ path }) => path).join(", ") || "none"],
			["Missing here", result.missing.join(", ")],
			["Different data", result.changedData.join(", ")],
			[
				"Different packages",
				packages
					.map(({ name, was, now }) => `${name} ${was} -> ${now ?? "none"}`)
					.join(", "),
			],
			["Not used", result.ignored.join(", ")],
		];
		return {
			data: {
				...result,
				files: files.map(({ path, bytes }) => ({ path, bytes })),
			},
			message: [
				...lines.flatMap(([name, value]) =>
					value ? [`${name}: ${value}`] : [],
				),
				...(result.hasRemovedKey
					? ["The command had a key, which Anvil took out."]
					: []),
				"Nothing runs until you read the code and add --start.",
			].join("\n"),
		};
	},
});
