import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { electronTrpc } from "renderer/lib/electron-trpc";

/** Asks for the folder of a shared result, then shows what is in it. */
export function useOpenResult() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const select = electronTrpc.window.selectDirectory.useMutation({
		onSuccess: ({ path }) => {
			if (path) void navigate({ to: "/training", search: { result: path } });
		},
		onError: (error) => toast.error(errorMessage(error)),
	});
	return () => select.mutate({ title: t`Open a result that Anvil exported` });
}
