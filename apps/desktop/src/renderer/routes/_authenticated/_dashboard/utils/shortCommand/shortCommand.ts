const MAX_ARGUMENT = 200;

/** The command line without the scripts and data that built-in recipes pass in it. */
export function shortCommand({
	command,
	args,
}: {
	command: string;
	args: readonly string[];
}) {
	let isShortened = false;
	const parts = args.map((argument) => {
		if (argument.length <= MAX_ARGUMENT && !argument.includes("\n"))
			return argument;
		isShortened = true;
		return "…";
	});
	return { text: [command, ...parts].join(" "), isShortened };
}
