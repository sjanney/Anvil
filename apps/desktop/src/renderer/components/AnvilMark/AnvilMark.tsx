export function AnvilMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="2 0 60 60"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={className}
			aria-hidden="true"
		>
			<path
				d="M5 24H59V32.5C49.5 32.5 43.5 36 43.5 41.5C43.5 45.5 46.5 48 52 48.5V56H18V48.5C23.5 48 26.5 45.5 26.5 41.5C26.5 39.5 25.8 38 24.2 37C14.5 36 7.5 31.5 5 24Z"
				fill="currentColor"
			/>
			<rect
				x="30.5"
				y="5"
				width="14"
				height="14"
				rx="1.5"
				transform="rotate(45 37.5 12)"
				fill="#f26b2b"
			/>
		</svg>
	);
}
