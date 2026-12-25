import { Trans, useLingui } from "@lingui/react/macro";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { Textarea } from "@superset/ui/textarea";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";

const DEFAULT_MAX_TOKENS = 256;

/** The options as the user typed them. */
export interface PlaygroundOptionsText {
	system: string;
	temperature: string;
	maxTokens: string;
}

export const NO_PLAYGROUND_OPTIONS: PlaygroundOptionsText = {
	system: "",
	temperature: "",
	maxTokens: "",
};

/** The options for the host. An empty field takes the default. */
export function playgroundOptionsInput(text: PlaygroundOptionsText) {
	return {
		system: text.system.trim() || undefined,
		temperature: Number(text.temperature) || undefined,
		maxTokens: Number(text.maxTokens) || DEFAULT_MAX_TOKENS,
	};
}

export function PlaygroundOptions({
	value,
	onChange,
}: {
	value: PlaygroundOptionsText;
	onChange: (next: PlaygroundOptionsText) => void;
}) {
	const { t } = useLingui();
	return (
		<AnvilDisclosure
			label={<Trans>Options</Trans>}
			className="mb-2 text-[13px]"
			triggerClassName="text-muted-foreground"
		>
			<div className="grid gap-3 px-px pt-2 pb-1 @min-[520px]:grid-cols-2">
				<div className="space-y-2 @min-[520px]:col-span-2">
					<Label htmlFor="playground-system">
						<Trans>System prompt</Trans>
					</Label>
					<Textarea
						id="playground-system"
						value={value.system}
						onChange={(event) =>
							onChange({ ...value, system: event.target.value })
						}
						className="min-h-0 resize-y bg-background"
						maxLength={4096}
						rows={2}
						placeholder={t`Instructions that the models get before each prompt`}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="playground-temperature">
						<Trans context="how random the answers of a model are">
							Temperature
						</Trans>
					</Label>
					<Input
						id="playground-temperature"
						type="number"
						min={0}
						max={2}
						step={0.1}
						value={value.temperature}
						onChange={(event) =>
							onChange({ ...value, temperature: event.target.value })
						}
						placeholder={t`0: the same answer each time`}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="playground-max-tokens">
						<Trans>Longest answer, in tokens</Trans>
					</Label>
					<Input
						id="playground-max-tokens"
						type="number"
						min={1}
						max={1024}
						value={value.maxTokens}
						onChange={(event) =>
							onChange({ ...value, maxTokens: event.target.value })
						}
						placeholder={String(DEFAULT_MAX_TOKENS)}
					/>
				</div>
			</div>
		</AnvilDisclosure>
	);
}
