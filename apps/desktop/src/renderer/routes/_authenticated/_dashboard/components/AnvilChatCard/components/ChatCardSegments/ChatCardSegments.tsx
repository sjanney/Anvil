import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import type { ReactNode } from "react";

export function ChatCardSegments<Value extends string>({
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: readonly { value: Value; label: ReactNode }[];
	value: Value;
	onChange: (value: Value) => void;
}) {
	return (
		<ToggleGroup
			type="single"
			aria-label={label}
			className="flex-wrap rounded-lg bg-muted p-0.5"
			value={value}
			onValueChange={(next) => {
				const chosen = options.find((option) => option.value === next);
				if (chosen) onChange(chosen.value);
			}}
		>
			{options.map((option) => (
				<ToggleGroupItem
					key={option.value}
					value={option.value}
					className="h-6 min-w-0 max-w-48 flex-none rounded-md! px-2.5 font-normal text-muted-foreground text-xs data-[state=on]:bg-foreground/15 data-[state=on]:text-foreground"
				>
					<span className="truncate">{option.label}</span>
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}
