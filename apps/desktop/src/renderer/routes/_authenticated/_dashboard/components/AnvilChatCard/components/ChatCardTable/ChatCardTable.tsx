export function ChatCardTable({
	head,
	rows,
}: {
	head: readonly string[];
	rows: readonly (readonly string[])[];
}) {
	return (
		<table className="w-full text-xs tabular-nums">
			<thead className="text-muted-foreground">
				<tr>
					{head.map((label, index) => (
						<th
							// biome-ignore lint/suspicious/noArrayIndexKey: two runs can have one name
							key={index}
							scope="col"
							className="px-2 py-1 text-right font-normal first:pl-0 first:text-left"
						>
							{label}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr key={row[0]} className="border-border border-t">
						{row.map((value, index) => (
							<td
								// biome-ignore lint/suspicious/noArrayIndexKey: cells follow the columns
								key={index}
								className="px-2 py-1 text-right first:pl-0 first:text-left"
							>
								{value}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}
