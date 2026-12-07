// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

// CSV for exports that people open in a spreadsheet. Cells are quoted when
// they need it, and a text cell starting with = + - @ (or a tab or carriage
// return) gets a leading apostrophe, so a reviewer's comment is never run as a
// formula. Dates are ISO strings; null and undefined are empty cells.
export type CsvValue = string | number | boolean | Date | null | undefined;

function cell(value: CsvValue): string {
	if (value === null || value === undefined) return '';
	if (value instanceof Date) return value.toISOString();
	if (typeof value !== 'string') return String(value);
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv<T extends object>(columns: (keyof T & string)[], rows: T[]): string {
	const lines = [columns.map(cell).join(',')];
	for (const row of rows) {
		lines.push(columns.map((column) => cell(row[column] as CsvValue)).join(','));
	}
	return `${lines.join('\r\n')}\r\n`;
}
