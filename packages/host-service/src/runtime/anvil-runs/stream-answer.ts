/** Yields the text that `start` reports while it works, and then what it returns. */
export async function* streamAnswer<Answer>(
	start: (
		onText: (text: string) => void,
		signal: AbortSignal,
	) => Promise<Answer>,
) {
	const reader = new AbortController();
	let text = "";
	let isDone = false;
	let wake = () => {};
	const answer = start((part) => {
		text += part;
		wake();
	}, reader.signal).finally(() => {
		isDone = true;
		wake();
	});
	// The last line reports it. Until then nobody waits for it.
	answer.catch(() => {});
	try {
		while (text || !isDone) {
			if (text) {
				const part = text;
				text = "";
				yield { type: "text" as const, text: part };
			} else
				await new Promise<void>((resolve) => {
					wake = resolve;
				});
		}
		yield { type: "answer" as const, answer: await answer };
	} finally {
		// Nobody reads the rest.
		reader.abort();
	}
}
