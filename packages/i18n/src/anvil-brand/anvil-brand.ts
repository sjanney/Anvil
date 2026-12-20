import type { Messages } from "@lingui/core";

const UPSTREAM_NAME = /Paradev/g;
const ANVIL_NAME = "Anvil";

type Token = string | Token[] | Record<string, unknown>;

function rebrandToken(token: Token): Token {
	if (typeof token === "string")
		return token.replace(UPSTREAM_NAME, ANVIL_NAME);
	if (Array.isArray(token)) return token.map(rebrandToken);
	if (token && typeof token === "object") {
		return Object.fromEntries(
			Object.entries(token).map(([key, value]) => [
				key,
				rebrandToken(value as Token),
			]),
		);
	}
	return token;
}

/** Upstream catalogs name the product in their text; Anvil swaps the name at load so the catalogs stay mergeable. */
export function rebrandMessages(messages: Messages): Messages {
	const rebranded: Messages = {};
	for (const [id, message] of Object.entries(messages)) {
		rebranded[id] = rebrandToken(message as Token) as Messages[string];
	}
	return rebranded;
}
