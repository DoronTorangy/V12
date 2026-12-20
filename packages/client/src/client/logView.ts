import type { LogEntry, LogLevel } from '@v12-engine/engine'

/*
 * What a console shows of the log (S24): the last entries kept (`LogRing`), lines said again and again folded into one
 * with a count, filtered by level, by the part that said them and by words; an error's stack read as places in the
 * code, to open. Plain functions: the editor's Console and the game's debug tools draw them.
 */

/**
 * A line of a console: an entry, and how many times it was said in a row
 *
 * @beta
 */
export interface LogRow {
	/** The entry the row stands for: the last of those folded into it */
	entry: LogEntry
	/** How many times in a row the entry was said */
	count: number
	/** The place of its first entry among those it was made from: a key that stays while more come */
	at: number
}

const same = (a: LogEntry, b: LogEntry) =>
	a.level === b.level && a.category === b.category && a.message === b.message && JSON.stringify(a.fields) === JSON.stringify(b.fields)

/**
 * The entries, those said again right after themselves folded into one, with a count: the last of them stands for all
 *
 * @beta
 */
export function foldRepeats(entries: readonly LogEntry[]): LogRow[] {
	const rows: LogRow[] = []
	for (let index = 0; index < entries.length; index++) {
		const entry = entries[index]
		const last = rows.at(-1)
		if (last && same(last.entry, entry)) {
			last.count++
			last.entry = entry
		} else rows.push({ entry, count: 1, at: index })
	}
	return rows
}

/**
 * What a console shows: the levels that are on, one part or all, and words found in a line's message, part or fields
 *
 * @beta
 */
export interface LogFilter {
	/** The levels shown: an entry of another level is left out */
	levels: ReadonlySet<LogLevel>
	/** The part that said it: every part when left out */
	category?: string
	/** Where it was said: in a game, by its id (`LogEntry.game`), or `null` for the page's own (the editor, the client); every source when left out */
	source?: string | null
	/** The words to find in the message, category or fields, all of them, in any case; every row when left out */
	words?: string
}

/**
 * Keeps the rows that pass the filter, in their order
 *
 * @beta
 */
export function filterLog(rows: readonly LogRow[], filter: LogFilter): LogRow[] {
	const words = (filter.words ?? '').toLowerCase().split(/\s+/).filter(Boolean)
	return rows.filter(({ entry }) => {
		if (!filter.levels.has(entry.level)) return false
		if (filter.category !== undefined && entry.category !== filter.category) return false
		if (filter.source !== undefined && (entry.game ?? null) !== filter.source) return false
		if (!words.length) return true
		const text = `${entry.message} ${entry.category} ${entry.fields ? JSON.stringify(entry.fields) : ''}`.toLowerCase()
		return words.every((word) => text.includes(word))
	})
}

/**
 * How many entries of each level there are, for the buttons that show or hide each
 *
 * @internal
 */
export function countLevels(entries: readonly LogEntry[]): Record<LogLevel, number> {
	const counts: Record<LogLevel, number> = { debug: 0, info: 0, warn: 0, error: 0 }
	for (const entry of entries) counts[entry.level]++
	return counts
}

/**
 * The parts that said something, in the order they first did
 *
 * @internal
 */
export const categoriesOf = (entries: readonly LogEntry[]): string[] => [...new Set(entries.map((entry) => entry.category))]

/**
 * Where something was said, in the order it first was: the games by their ids (`LogEntry.game`), and `null` for the
 * page's own (the editor, the client)
 *
 * @beta
 */
export const sourcesOf = (entries: readonly LogEntry[]): (string | null)[] => [...new Set(entries.map((entry) => entry.game ?? null))]

/**
 * A line of a stack, and where in the project's code it is when it is there: a file and a line to open
 *
 * @beta
 */
export interface StackFrame {
	/** The line's text as the stack has it */
	text: string
	/** The file the line is in, where it is the project's */
	file?: string
	/** The line number in the file */
	line?: number
	/** The column in the line */
	column?: number
}

/**
 * The file of the project a script's address is, as the dev server serves it: `/src/games/td/rules.ts` from where the
 * page is served, or a file outside it by its whole path (`/@fs/...`). Nothing for what is not the project's: the
 * dependencies Vite bundled, the browser's own
 *
 * @internal
 */
export function codeFile(address: string): string | undefined {
	let path = address
	try {
		path = new URL(address).pathname
	} catch {
		// a path already
	}
	path = decodeURIComponent(path.split('?')[0])
	if (path.includes('/node_modules/') || path.startsWith('/@vite/') || path.startsWith('/@id/')) return undefined
	if (path.startsWith('/@fs/')) return path.slice('/@fs'.length)
	if (!/\.(m?[jt]sx?)$/.test(path)) return undefined
	return path.replace(/^\//, '')
}

/**
 * An error's stack as places in the code: Chrome's `at fn (address:line:column)` and Firefox's and Safari's `fn@address:line:column`
 *
 * @beta
 */
export function stackFrames(stack: string): StackFrame[] {
	return stack
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((text): StackFrame => {
			const found = /(?:\(|@|at )((?:https?|file):\/\/[^\s)]+|\/[^\s)]+):(\d+):(\d+)\)?$/.exec(text)
			const file = found && codeFile(found[1])
			return file ? { text, file, line: Number(found[2]), column: Number(found[3]) } : { text }
		})
}
