import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { LuArrowUpRight } from "react-icons/lu";
import { ModelIcon } from "../../../components/ModelIcon";

const RESOURCES = [
	{ name: "Hugging Face", owner: "hugging-face", query: "" },
	{ name: "Llama", owner: "meta-llama", query: "meta-llama/" },
	{ name: "Qwen", owner: "qwen", query: "Qwen/" },
	{ name: "Gemma", owner: "google", query: "google/gemma" },
];

export function ModelResources() {
	return (
		<section className="space-y-3">
			<h2 className="font-medium text-xl tracking-tight">
				<Trans>Model providers</Trans>
			</h2>
			<ul className="grid grid-cols-2 gap-2">
				{RESOURCES.map(({ name, owner, query }) => (
					<li key={owner} className="min-w-0">
						<Button
							asChild
							variant="outline"
							className="h-full min-h-12 w-full justify-start gap-3 whitespace-normal rounded-xl bg-card p-3 text-left"
						>
							<Link to="/training/models" search={{ q: query || undefined }}>
								<ModelIcon id={owner} />
								<span className="min-w-0 flex-1 break-words">{name}</span>
								<LuArrowUpRight
									aria-hidden
									className="size-3.5 shrink-0 text-muted-foreground"
								/>
							</Link>
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}
