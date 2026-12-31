import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { TABLE_CELL, TABLE_HEAD } from "../../constants";

export interface MeasuredColumn<Row> {
	key: string;
	label: ReactNode;
	/** Null when this row has no value. */
	read: (row: Row) => ReactNode;
	className?: string;
}

/** A table of numbers. A column shows only when a row has a value for it. */
export function MeasuredTable<Row>({
	rows,
	columns,
	nameLabel,
	nameClassName,
	keyOf,
	renderName,
}: {
	rows: readonly Row[];
	columns: readonly MeasuredColumn<Row>[];
	nameLabel: ReactNode;
	nameClassName?: string;
	keyOf: (row: Row) => string | number;
	renderName: (row: Row, index: number) => ReactNode;
}) {
	const shown = columns.filter(({ read }) =>
		rows.some((row) => read(row) !== null),
	);
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-[13px]">
				<thead>
					<tr>
						<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
							{nameLabel}
						</th>
						{shown.map(({ key, label }) => (
							<th
								key={key}
								scope="col"
								className={cn(TABLE_HEAD, "whitespace-nowrap pl-4 text-right")}
							>
								{label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row, index) => (
						<tr key={keyOf(row)}>
							<th
								scope="row"
								className={cn(
									TABLE_CELL,
									"text-left font-normal",
									nameClassName,
								)}
							>
								{renderName(row, index)}
							</th>
							{shown.map(({ key, read, className }) => (
								<td
									key={key}
									className={cn(
										TABLE_CELL,
										"whitespace-nowrap pl-4 text-right tabular-nums",
										className,
									)}
								>
									{read(row) ?? (
										<span className="text-muted-foreground">—</span>
									)}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
