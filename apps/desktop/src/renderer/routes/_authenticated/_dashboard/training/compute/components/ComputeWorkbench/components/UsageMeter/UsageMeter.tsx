/** How busy a processor is, small enough for a row of the list. */
export function UsageMeter({ share, label }: { share: number; label: string }) {
	return (
		<span className="flex items-center gap-2">
			<span
				aria-hidden
				className="h-[3px] w-10 overflow-hidden rounded-full bg-muted-foreground/20"
			>
				<span
					className="block h-full rounded-full bg-foreground/60"
					style={{ width: `${Math.min(1, share) * 100}%` }}
				/>
			</span>
			<span className="min-w-8 text-right">{label}</span>
		</span>
	);
}
