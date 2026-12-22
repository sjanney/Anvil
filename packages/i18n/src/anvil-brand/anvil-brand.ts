import type { Messages } from "@lingui/core";

const UPSTREAM_NAME = /Paradev/g;
const ANVIL_NAME = "Anvil";

/** Words that change before a name that starts with a vowel. */
const VOWEL_FORMS: Record<string, [RegExp, string]> = {
	en: [/\b([Aa]) (?=Paradev)/g, "$1n "],
	fr: [/\b([Dd]|[Qq]u)e (?=Paradev)/g, "$1’"],
};

type Token = string | Token[] | Record<string, unknown>;

function rebrandToken(token: Token, locale: string): Token {
	if (typeof token === "string") {
		const form = VOWEL_FORMS[locale];
		return (form ? token.replace(...form) : token).replace(
			UPSTREAM_NAME,
			ANVIL_NAME,
		);
	}
	if (Array.isArray(token))
		return token.map((part) => rebrandToken(part, locale));
	if (token && typeof token === "object") {
		return Object.fromEntries(
			Object.entries(token).map(([key, value]) => [
				key,
				rebrandToken(value as Token, locale),
			]),
		);
	}
	return token;
}

/** Upstream catalogs name the product in their text; Anvil swaps the name at load so the catalogs stay mergeable. */
export function rebrandMessages(messages: Messages, locale: string): Messages {
	const rebranded: Messages = {};
	for (const [id, message] of Object.entries(messages)) {
		rebranded[id] = rebrandToken(message as Token, locale) as Messages[string];
	}
	return rebranded;
}
