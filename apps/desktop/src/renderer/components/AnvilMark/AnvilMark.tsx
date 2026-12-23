export function AnvilMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="2 5 60 60"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={className}
			aria-hidden="true"
		>
			<path
				d="M4 16H60V28H41V44H50V54H14V44H23V28C12 28 5.5 24 4 16Z"
				fill="currentColor"
			/>
		</svg>
	);
}
