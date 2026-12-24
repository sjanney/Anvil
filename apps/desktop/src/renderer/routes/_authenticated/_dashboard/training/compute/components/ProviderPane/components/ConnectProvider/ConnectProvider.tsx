import type { ProviderId } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { type FormEvent, useId, useState } from "react";
import { PROVIDER_NAMES } from "../../../../../../utils/providerNames";

const KEY_PAGES: Record<ProviderId, string> = {
	runpod: "https://console.runpod.io/user/credentials",
	baseten: "https://app.baseten.co/settings/api_keys",
};

/**
 * Takes an API key. The key stays out of React state and the query cache:
 * the field is emptied as soon as the key is read.
 */
export function ConnectProvider({
	provider,
	onConnect,
}: {
	provider: ProviderId;
	onConnect: (apiKey: string) => Promise<unknown>;
}) {
	const id = useId();
	const name = PROVIDER_NAMES[provider];
	const [isPending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const field = event.currentTarget.elements.namedItem(
			"apiKey",
		) as HTMLInputElement;
		const apiKey = field.value.trim();
		field.value = "";
		if (!apiKey) return;
		setPending(true);
		setError(null);
		try {
			await onConnect(apiKey);
		} catch (cause) {
			setError(errorMessage(cause).replaceAll(apiKey, "…"));
		} finally {
			setPending(false);
		}
	}

	return (
		<form onSubmit={submit} className="max-w-md space-y-1.5">
			<Label htmlFor={id} className="font-normal text-[13px]">
				<Trans>API key</Trans>
			</Label>
			<div className="flex gap-2">
				<Input
					id={id}
					name="apiKey"
					type="password"
					autoComplete="off"
					spellCheck={false}
					maxLength={4096}
					required
					className="h-8 text-[13px] md:text-[13px]"
				/>
				<Button type="submit" size="sm" disabled={isPending}>
					{isPending ? (
						<Trans>Connecting…</Trans>
					) : (
						<Trans context="a cloud provider of GPUs">Connect</Trans>
					)}
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">
				<Trans>
					Anvil keeps the key in the system keychain and does not show it again.
				</Trans>
			</p>
			<p className="text-muted-foreground text-xs">
				<a
					href={KEY_PAGES[provider]}
					target="_blank"
					rel="noreferrer"
					className="text-link hover:underline"
				>
					<Trans>Create an API key on {name}</Trans>
				</a>
			</p>
			{provider === "baseten" && (
				<p className="text-muted-foreground text-xs">
					<Trans>
						Baseten must turn on Training Jobs and SSH access for your
						organization first. Ask support@baseten.co.
					</Trans>
				</p>
			)}
			{error && (
				<p role="alert" className="text-[13px] text-destructive">
					{error}
				</p>
			)}
		</form>
	);
}
