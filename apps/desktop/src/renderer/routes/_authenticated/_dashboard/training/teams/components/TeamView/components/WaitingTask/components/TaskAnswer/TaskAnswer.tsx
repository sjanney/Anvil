import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { useState } from "react";

const MAX_LENGTH = 4000;

/** The worker continues in its own session with this message. */
export function TaskAnswer({
	onSend,
}: {
	onSend: (message: string) => Promise<unknown>;
}) {
	const { t } = useLingui();
	const [message, setMessage] = useState("");
	const [isSending, setSending] = useState(false);
	const canSend = message.trim() !== "" && !isSending;
	const send = async () => {
		if (!canSend) return;
		setSending(true);
		try {
			await onSend(message.trim());
			setMessage("");
		} catch {
			// The error is on screen, and the text stays for another try.
		} finally {
			setSending(false);
		}
	};
	return (
		<form
			className="flex max-w-prose items-end gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			<Textarea
				rows={1}
				maxLength={MAX_LENGTH}
				value={message}
				aria-label={t`Message for the worker`}
				placeholder={t`Answer the worker, and it continues`}
				className="min-h-8 flex-1 py-1.5 text-[13px]"
				onChange={(event) => setMessage(event.target.value)}
				onKeyDown={(event) => {
					if (
						event.key !== "Enter" ||
						event.shiftKey ||
						event.nativeEvent.isComposing
					)
						return;
					event.preventDefault();
					void send();
				}}
			/>
			<Button type="submit" size="sm" disabled={!canSend}>
				<Trans>Send</Trans>
			</Button>
		</form>
	);
}
