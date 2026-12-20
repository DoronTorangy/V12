/**
 * The game's code, shown to the editor (EDF6): the files of a game's folder, with the definitions found in them, and
 * one file read. Read only: the editor shows code and opens it in the code editor, it does not write it.
 *
 * What is asked is a path from the game's folder. It is refused if it is absolute, has a `..` or a backslash, or comes
 * out of the folder once the disk has resolved it (a symlink to a file or folder elsewhere), and what is not code or
 * data of the game, or is too big, is not read at all.
 */
import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { isAbsolute, join, sep } from 'node:path'

/** A thing a file defines: by an `id: 'x'` or by a `define*(…)` call */
export interface CodeDefinition {
	name: string
	kind: 'id' | 'define'
	/** From 1 */
	line: number
}

/** A file of a game's folder, from it with `/` between the parts */
export interface CodeFile {
	path: string
	size: number
	definitions: CodeDefinition[]
}

/** What is shown: code and the game's data, no pictures or models */
const SHOWN = /\.(tsx?|jsx?|mjs|cjs|json|jsonc|md|txt|css|csv)$/i
/** Where code is searched for definitions */
const CODE = /\.(tsx?|jsx?|mjs|cjs)$/i
/** The biggest file read: a bigger one is data, not something to read in a panel */
export const CODE_LIMIT = 512 * 1024
const SKIPPED = new Set(['node_modules', '.git', 'dist'])

const ID = /\bid:\s*['"`]([^'"`\n]+)['"`]/g
// `export const footman = defineUnit(`, or `defineUnit('footman', …`
const DEFINE_NAMED = /\b(?:const|let|var)\s+(\w+)\s*(?::[^=\n]+)?=\s*(define\w+)\s*[(<]/g
const DEFINE_CALL = /\b(define\w+)\s*(?:<[^>\n]*>)?\(\s*(?:['"`]([^'"`\n]+)['"`])?/g

/** The definitions in a file's text: `id: 'x'` and `define*` calls, in the order they are written */
export function definitionsIn(text: string): CodeDefinition[] {
	const out: CodeDefinition[] = []
	const seen = new Set<string>()
	const lineAt = (index: number) => text.slice(0, index).split('\n').length
	const add = (name: string, kind: CodeDefinition['kind'], index: number) => {
		const line = lineAt(index)
		const key = `${kind}:${name}:${line}`
		if (seen.has(key)) return
		seen.add(key)
		out.push({ name, kind, line })
	}
	for (const match of text.matchAll(ID)) add(match[1], 'id', match.index)
	const named = new Set<number>()
	for (const match of text.matchAll(DEFINE_NAMED)) {
		add(match[1], 'define', match.index)
		named.add(lineAt(match.index))
	}
	for (const match of text.matchAll(DEFINE_CALL)) {
		if (named.has(lineAt(match.index))) continue
		// a bare `defineX(` with no name is no one's: its function is what it is called by
		add(match[2] ?? match[1], 'define', match.index)
	}
	return out.sort((a, b) => a.line - b.line)
}

/**
 * Why a path is not a file of the folder, said before the disk is asked: empty, absolute, a drive, a backslash, a NUL,
 * or a `..` or `.` part
 */
export function refusedPath(path: string): string | undefined {
	if (!path) return 'Which file? Its path from the game’s folder'
	if (path.includes('\0') || path.includes('\\') || isAbsolute(path) || /^[a-z]:/i.test(path) || path.startsWith('/'))
		return `"${path}" is not a path from the game’s folder`
	if (path.split('/').some((part) => part === '..' || part === '.' || part === '')) return `"${path}" goes out of the game’s folder, or is not plain`
	return undefined
}

const inside = (folder: string, file: string) => file === folder || file.startsWith(folder + sep)

/**
 * Every file of the game's folder that is shown, and the definitions in the code ones, by path. A link that leads out
 * of the folder is not followed, and not listed
 */
export async function listCode(folder: string): Promise<CodeFile[]> {
	let real: string
	try {
		real = await realpath(folder)
	} catch {
		return []
	}
	const out: CodeFile[] = []
	async function walk(dir: string, under: string): Promise<void> {
		for (const entry of await readdir(dir, { withFileTypes: true })) {
			if (SKIPPED.has(entry.name) || entry.name.startsWith('.')) continue
			const file = join(dir, entry.name)
			const path = under ? `${under}/${entry.name}` : entry.name
			// a link is followed only where it stays in the folder
			let target = file
			if (entry.isSymbolicLink()) {
				try {
					target = await realpath(file)
				} catch {
					continue
				}
				if (!inside(real, target)) continue
			}
			const info = await lstat(target)
			if (info.isDirectory()) await walk(target === file ? file : target, path)
			else if (info.isFile() && SHOWN.test(entry.name) && info.size <= CODE_LIMIT) {
				const definitions = CODE.test(entry.name) ? definitionsIn(await readFile(target, 'utf8')) : []
				out.push({ path, size: info.size, definitions })
			}
		}
	}
	await walk(real, '')
	return out.sort((a, b) => a.path.localeCompare(b.path))
}

/** A file of the game's folder read, or why not: `{ error, status }` */
export async function readCode(folder: string, path: string): Promise<{ path: string; text: string; definitions: CodeDefinition[] } | { error: string; status: number }> {
	const wrong = refusedPath(path)
	if (wrong) return { error: wrong, status: 400 }
	let real: string
	let file: string
	try {
		real = await realpath(folder)
	} catch {
		return { error: 'The game’s folder is not there', status: 404 }
	}
	try {
		// as the disk has it: a link out of the folder resolves to where it leads
		file = await realpath(join(real, ...path.split('/')))
	} catch {
		return { error: `There is no file "${path}" in the game’s folder`, status: 404 }
	}
	if (!inside(real, file)) return { error: `"${path}" is not in the game’s folder`, status: 400 }
	if (!SHOWN.test(file) && !SHOWN.test(path)) return { error: `"${path}" is not code or data the editor shows`, status: 400 }
	if (path.split('/').some((part) => SKIPPED.has(part))) return { error: `"${path}" is not shown`, status: 400 }
	const info = await lstat(file)
	if (!info.isFile()) return { error: `"${path}" is no file`, status: 400 }
	if (info.size > CODE_LIMIT) return { error: `"${path}" is too big to show (${info.size} bytes; the most is ${CODE_LIMIT})`, status: 413 }
	const text = await readFile(file, 'utf8')
	return { path, text, definitions: CODE.test(path) ? definitionsIn(text) : [] }
}
