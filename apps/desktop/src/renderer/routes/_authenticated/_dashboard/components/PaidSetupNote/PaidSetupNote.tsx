import { PAID_SETUP_MINUTES } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";

export function PaidSetupNote() {
	const { formatNumber } = useFormat();
	const setup = formatNumber(PAID_SETUP_MINUTES);
	return (
		<p className="text-muted-foreground text-xs">
			<Trans>
				The most it can cost includes {setup} minutes of setup, to start the
				machine and to copy the results back.
			</Trans>
		</p>
	);
}
