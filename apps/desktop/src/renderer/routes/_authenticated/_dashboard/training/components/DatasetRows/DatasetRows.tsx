import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@superset/ui/table";

export function DatasetRows({
	columns,
	rows,
}: {
	columns: readonly string[];
	rows: readonly (readonly string[])[];
}) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					{columns.map((column) => (
						<TableHead
							key={column}
							className="h-7 font-normal first:pl-0 last:pr-0 text-muted-foreground text-xs"
						>
							{column}
						</TableHead>
					))}
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((row) => (
					<TableRow key={row.join("\n")}>
						{columns.map((column, index) => (
							<TableCell
								key={column}
								className="min-w-40 max-w-80 whitespace-normal align-top text-xs first:pl-0 last:pr-0"
							>
								<span className="line-clamp-5 select-text whitespace-pre-wrap break-words">
									{row[index]}
								</span>
							</TableCell>
						))}
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
