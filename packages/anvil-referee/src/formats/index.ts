import { autoresearchFormat } from "./autoresearch";
import { piAutoresearchFormat } from "./pi-autoresearch";
import { LogError, type LogFormat, type LoopLog } from "./types";

export * from "./types";

/** To read another format, add it here. */
export const LOG_FORMATS: readonly LogFormat[] = [
	autoresearchFormat,
	piAutoresearchFormat,
];

export function readLoopLog(
	text: string,
	fileName: string,
	formatName?: string,
): LoopLog {
	const format = formatName
		? LOG_FORMATS.find(({ name }) => name === formatName)
		: LOG_FORMATS.find(({ detect }) => detect(text, fileName));
	if (!format)
		throw new LogError(
			formatName
				? `Unknown format "${formatName}". Known: ${LOG_FORMATS.map(({ name }) => name).join(", ")}.`
				: `Anvil cannot read this log. It reads ${LOG_FORMATS.map(({ name }) => name).join(" and ")} logs.`,
		);
	return format.parse(text);
}
