/**
 * New code from the editor (E2E plan CG2): a stub of a unit type, an ability, an order, a system, a mission or an editor
 * panel, written from the templates of `scaffold/` (what the How-do-I pages show) into a folder the project lists
 * (`editorFiles({ scaffold: ['src/game'] })`). None is listed by default: without a list nothing is written.
 *
 * What is asked is a kind, an id and a name, never text: the only code that reaches the disk is a template's, the id
 * limited to a word and the name written as a string, in a folder equal to one on the list, and never over a file.
 */
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ProjectLayout } from './projectLayout.ts'
import { relative } from './projectFacts.ts'

/** The kinds of stub there are, each with the file its template makes */
const SCAFFOLD_FILES: Record<ScaffoldKind, string> = {
	unit: '.ts',
	ability: '.ts',
	order: '.ts',
	system: '.ts',
	mission: '.ts',
	panel: '.tsx'
}

/**
 * What a stub is of (`editor.code.newWithCode`)
 *
 * @beta
 */
export type ScaffoldKind = 'unit' | 'ability' | 'order' | 'system' | 'mission' | 'panel'

/**
 * The kinds of stub
 *
 * @internal
 */
export const SCAFFOLD_KINDS = Object.keys(SCAFFOLD_FILES) as ScaffoldKind[]
/** An id a stub can be of: a word of letters and digits, with - _ and . between (a `.` is a `-` in the file's name) */
const ID = /^[a-z0-9]+(?:[-_.][a-z0-9]+)*$/i
/** Names Windows keeps for itself, whatever the extension */
const RESERVED_FILE = /^(con|prn|aux|nul|com\d|lpt\d)$/i

const inside = (folder: string, file: string) => file === folder || file.startsWith(folder + sep)

/**
 * The folders of the list for a game that are in the project's code, each from the root with `/` between
 *
 * @internal
 */
export function scaffoldFolders(layout: ProjectLayout, game: string): string[] {
	const code = resolve(layout.code)
	return (layout.scaffold?.(game) ?? []).filter((folder) => inside(code, resolve(folder))).map((folder) => relative(layout.root, folder))
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1)
/** A name in code can not begin with a digit */
const named = (name: string) => (/^\d/.test(name) ? `_${name}` : name)

/**
 * A template with an id and a name in it: `{{id}}`, `{{const}}` (`my-unit`: `myUnit`, what follows it in a template
 * keeping it from being a reserved word) and `{{Type}}` (`MyUnit`) of the id, `{{name}}` as a string of code, `{{comment}}`
 * as words of a comment. One pass, so that a name that says `{{id}}` is only words
 *
 * @internal
 */
export function fillStub(template: string, id: string, name: string): string {
	const words = id.split(/[-_.]/)
	const said: Record<string, string> = {
		id,
		const: named(words.map((word, index) => (index ? capital(word) : word)).join('')),
		Type: named(words.map(capital).join('')),
		name: JSON.stringify(name),
		comment: name.replace(/\s+/g, ' ').replace(/\*\//g, '* /')
	}
	return template.replace(/\{\{(\w+)\}\}/g, (whole, key: string) => said[key] ?? whole)
}

/**
 * The template of a kind, filled. Beside this file, from the source or from `dist/plugin`
 *
 * @internal
 */
export async function stubText(kind: ScaffoldKind, id: string, name: string): Promise<string> {
	const template = new URL(`./scaffold/${kind}${SCAFFOLD_FILES[kind]}.tpl`, import.meta.url)
	return fillStub(await readFile(fileURLToPath(template), 'utf8'), id, name)
}

/** Whether a path is there as anything at all: a file, a folder, a link that leads nowhere */
const present = (path: string) =>
	lstat(path).then(
		() => true,
		() => false
	)

/** The deepest folder of a path that is there, as the disk has it */
async function realUpTo(folder: string): Promise<string> {
	for (let at = folder; ; at = dirname(at)) {
		const real = await realpath(at).catch(() => undefined)
		if (real) return real
		if (dirname(at) === at) return at
	}
}

/**
 * Writes the stub that `body` asks for (`{ kind, id, name?, folder? }`): where it is and the line to open it at, or why
 * not, `{ error, status }`
 *
 * @internal
 */
export async function writeStub(
	layout: ProjectLayout,
	game: string,
	body: string
): Promise<{ file: string; line: number; kind: ScaffoldKind } | { error: string; status: number }> {
	let asked: { kind?: unknown; id?: unknown; name?: unknown; folder?: unknown } | null
	try {
		asked = JSON.parse(body) as typeof asked
	} catch {
		return { error: 'What a stub is of is sent as JSON: { kind, id, name?, folder? }', status: 400 }
	}
	const { kind, id, name, folder } = asked ?? {}
	if (typeof kind !== 'string' || !Object.hasOwn(SCAFFOLD_FILES, kind)) return { error: `A stub is of ${SCAFFOLD_KINDS.join(', ')}`, status: 400 }
	const of = kind as ScaffoldKind
	if (typeof id !== 'string' || !ID.test(id)) return { error: 'An id for code is a word: letters and digits, with - _ and . between', status: 400 }
	if (name !== undefined && typeof name !== 'string') return { error: 'A name is words', status: 400 }
	const folders = scaffoldFolders(layout, game)
	if (!folders.length)
		return {
			error: `The project lists no folder for code from the editor, under its ${relative(layout.root, layout.code)}: editorFiles({ scaffold: ['src/game'] })`,
			status: 403
		}
	const where = folder === undefined ? folders[0] : folder
	// one of the list as it is written there: no path is ever made of what is asked
	if (typeof where !== 'string' || !folders.includes(where))
		return { error: `"${String(where)}" is not a folder the project lists for code: ${folders.join(', ')}`, status: 403 }
	const stem = id.replaceAll('.', '-')
	if (RESERVED_FILE.test(stem)) return { error: `"${id}" is not a name a file can have on every system`, status: 400 }
	const place = join(layout.root, where)
	// as the disk has it: a link in the way does not lead out of the project's code
	if (!inside(await realUpTo(layout.code), await realUpTo(place))) return { error: `${where} leads out of the project's code`, status: 403 }
	// never over a file, nor beside the same name with the other extension (`./x` would be one or the other)
	for (const taken of [`${stem}.ts`, `${stem}.tsx`])
		if (await present(join(place, taken))) return { error: `${where}/${taken} is there already: nothing was written`, status: 409 }
	const file = join(place, stem + SCAFFOLD_FILES[of])
	const text = await stubText(of, id, name?.trim() || id)
	await mkdir(place, { recursive: true })
	try {
		// `wx`: not even over a file made since the look above, nor through a link
		await writeFile(file, text, { flag: 'wx' })
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'EEXIST')
			return { error: `${relative(layout.root, file)} is there already: nothing was written`, status: 409 }
		throw error
	}
	return { file: relative(layout.root, file), line: text.slice(0, text.indexOf('export ')).split('\n').length, kind: of }
}
