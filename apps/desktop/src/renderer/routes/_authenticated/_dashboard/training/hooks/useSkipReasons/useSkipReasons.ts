import { useLingui } from "@lingui/react/macro";

/** Why the recipe leaves a row out. */
export function useSkipReasons(): Record<string, string> {
	const { t } = useLingui();
	return {
		too_long: t`No answer inside the length limit`,
		empty_content: t`Empty content`,
		broken_turns: t`Broken conversation`,
		no_answer: t`No assistant answer`,
		no_columns: t`No column that the recipe can read`,
		template_error: t`Refused by the chat template`,
	};
}
