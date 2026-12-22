import { Trans } from "@lingui/react/macro";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { HubBrowser } from "../../../HubBrowser";

type Catalog = "models" | "datasets";

export function HubDialog({
	catalog,
	onClose,
	onSelect,
}: {
	catalog: Catalog | null;
	onClose: () => void;
	onSelect: (catalog: Catalog, id: string) => void;
}) {
	return (
		<Dialog
			open={catalog !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-4xl">
				<DialogHeader>
					<DialogTitle>
						{catalog === "datasets" ? (
							<Trans>Pick a dataset</Trans>
						) : (
							<Trans>Pick a model</Trans>
						)}
					</DialogTitle>
					<DialogDescription>Hugging Face</DialogDescription>
				</DialogHeader>
				{catalog && (
					<HubBrowser
						kind={catalog}
						onSelect={(id) => {
							onSelect(catalog, id);
							onClose();
						}}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
