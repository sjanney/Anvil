// ANVIL: fork brand. Anvil has no former name, so INTRO_NAME is the plain name.
const NAME: string = "Anvil";
const FORMER_NAME: string = "Anvil";

function introName(name: string, formerName: string): string {
	return name === formerName ? name : `${name} (formerly ${formerName})`;
}

export const BRAND = {
	NAME,
	FORMER_NAME,
	INTRO_NAME: introName(NAME, FORMER_NAME),
} as const;
