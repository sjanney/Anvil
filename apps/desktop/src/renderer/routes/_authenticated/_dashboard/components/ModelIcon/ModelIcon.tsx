import { cn } from "@superset/ui/utils";
import allenAiLogo from "./assets/allenai.png";
import argmaxLogo from "./assets/argmaxinc.png";
import autogluonLogo from "./assets/autogluon.png";
import baaiLogo from "./assets/baai.png";
import comfyLogo from "./assets/comfy-org.png";
import crossEncoderLogo from "./assets/cross-encoder.png";
import deepseekLogo from "./assets/deepseek-ai.png";
import googleLogo from "./assets/google.png";
import huggingFaceLogo from "./assets/hugging-face.png";
import llamaLogo from "./assets/llama.png";
import microsoftLogo from "./assets/microsoft.png";
import mistralLogo from "./assets/mistralai.png";
import openAiCommunityLogo from "./assets/openai-community.png";
import qwenLogo from "./assets/qwen.png";
import sentenceTransformersLogo from "./assets/sentence-transformers.png";

const LOGOS: Record<string, string> = {
	allenai: allenAiLogo,
	argmaxinc: argmaxLogo,
	autogluon: autogluonLogo,
	baai: baaiLogo,
	"comfy-org": comfyLogo,
	"cross-encoder": crossEncoderLogo,
	"deepseek-ai": deepseekLogo,
	huggingfacetb: huggingFaceLogo,
	microsoft: microsoftLogo,
	mistralai: mistralLogo,
	"openai-community": openAiCommunityLogo,
	"sentence-transformers": sentenceTransformersLogo,
	google: googleLogo,
	"google-bert": googleLogo,
	"google-t5": googleLogo,
	"hugging-face": huggingFaceLogo,
	"meta-llama": llamaLogo,
	qwen: qwenLogo,
};

export function ModelIcon({
	id,
	className,
}: {
	id: string;
	className?: string;
}) {
	const [owner, name] = id.split("/", 2);
	const logo = Object.hasOwn(LOGOS, owner.toLowerCase())
		? LOGOS[owner.toLowerCase()]
		: undefined;
	const initials =
		(name ?? owner)
			.split(/[^a-zA-Z0-9]+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0].toUpperCase())
			.join("") || "?";

	return (
		<span
			aria-hidden
			className={cn(
				"grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-[var(--anvil-air)] font-medium text-foreground text-xs",
				className,
			)}
		>
			{logo ? (
				<img src={logo} alt="" className="size-6 object-contain" />
			) : (
				initials
			)}
		</span>
	);
}
