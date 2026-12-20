/*
 * CSV as the editor writes and reads it (RFC 4180): a field quoted where it has a comma, a quote, a new line or a space
 * at either end, a quote in it written twice. What the cinematics' lines to translate and the Languages panel's table
 * go out and come back in.
 */

/** A field of a CSV row: quoted where it has a comma, a quote, a new line or a space at either end */
const csvField = (value: string) => (/[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/**
 * Rows as CSV: a line each, its fields quoted where they need it, a new line at the end
 *
 * @beta
 */
export function writeCsv(rows: readonly (readonly string[])[]): string {
	return rows.map((row) => row.map(csvField).join(',')).join('\n') + '\n'
}

/**
 * The rows of CSV text (RFC 4180: quoted fields with commas, quotes and new lines in them), empty rows left out, a
 * byte order mark at the start too
 *
 * @beta
 */
export function readCsv(text: string): string[][] {
	const rows: string[][] = []
	let row: string[] = []
	let field = ''
	let quoted = false
	const body = text.replace(/^﻿/, '')
	for (let i = 0; i < body.length; i++) {
		const c = body[i]
		if (quoted) {
			if (c === '"' && body[i + 1] === '"') {
				field += '"'
				i++
			} else if (c === '"') quoted = false
			else field += c
		} else if (c === '"') quoted = true
		else if (c === ',') {
			row.push(field)
			field = ''
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && body[i + 1] === '\n') i++
			row.push(field)
			rows.push(row)
			row = []
			field = ''
		} else field += c
	}
	if (field || row.length) {
		row.push(field)
		rows.push(row)
	}
	return rows.filter((each) => each.some((cell) => cell.trim()))
}
