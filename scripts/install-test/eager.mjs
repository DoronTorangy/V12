/**
 * What a built page loads at start (A5): each page of a Vite build (`dist/.vite/manifest.json`, `build.manifest` or
 * `vite build --manifest`) and the chunks it imports, statically and on down, not those it imports as it needs them
 * (`import()`). Fails where one of them holds the map editor (`EDITOR_MARK` of the editor's `EditorApp.tsx`), which a
 * game loads only as an editor opens, or the kit's Timeline (`TIMELINE_MARK`, E2E plan AN0), and says how much JavaScript each page loads at start, so that a page grown
 * shows in CI, and fails past a budget (`maxKB`). A project made without the editor (editor package plan B5) has none of it at all: no chunk of the build
 * holds the editor, and none of the editor's packages is installed (`noEditorInstalled`).
 *
 *     node scripts/install-test/eager.mjs <dist> [--editor] [--max-kb <KB>]
 */
import { readdir, readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Said on the editor's element, and so in the code it is built into (`packages/editor/src/ui/EditorApp.tsx`) */
export const EDITOR_MARK = 'v12-editor'

/** Said on the kit's `Timeline` element, and so in the code it is built into: what edits animation, not what plays a game */
export const TIMELINE_MARK = 'data-v12-timeline'

/** The editor's packages: a project without the editor installs none of them (`scripts/lint/entries.mjs` keeps them out of the client) */
export const EDITOR_PACKAGES = [
	'@v12-engine/editor',
	'dockview-core',
	'@gltf-transform/core',
	'@gltf-transform/extensions',
	'@gltf-transform/functions'
]

/**
 * The copies of `name` installed in `project`: its own `node_modules/<name>`, and any nested one
 * (`node_modules/<dependent>/node_modules/<name>`, scoped dependents too), as paths from the project. One is the
 * only right answer for Solid (editor package plan S1, S2): a second copy runs a reactive graph of its own, and the
 * HUD's signals never move a component of the project's. `npm ls solid-js` shows the same tree to a person
 */
export async function installedCopies(project, name) {
	const modules = join(project, 'node_modules')
	const copies = []
	if (existsSync(join(modules, name))) copies.push(name)
	for (const dependent of await readdir(modules).catch(() => [])) {
		if (dependent.startsWith('.')) continue
		const dependents = dependent.startsWith('@')
			? (await readdir(join(modules, dependent)).catch(() => [])).map((inner) => `${dependent}/${inner}`)
			: [dependent]
		for (const each of dependents) if (existsSync(join(modules, each, 'node_modules', name))) copies.push(`${each}/node_modules/${name}`)
	}
	return copies
}

/** Throws where `project` has `name` installed other than exactly once */
export async function oneCopy(project, name) {
	const copies = await installedCopies(project, name)
	if (copies.length !== 1)
		throw new Error(
			`${name} is installed ${copies.length ? `${copies.length} times (${copies.join(', ')})` : 'nowhere'} in the project: there must be one copy`
		)
}

/**
 * Throws where a project made without the editor has one of the editor's packages under its `node_modules`: the
 * client would have brought it in, and every project would pay for the editor
 */
export function noEditorInstalled(project) {
	const found = EDITOR_PACKAGES.filter((name) => existsSync(join(project, 'node_modules', name)))
	if (found.length)
		throw new Error(`a project without the editor installed ${found.join(', ')}: the client must depend on none of the editor's packages`)
}

/**
 * Each page of the build in `dist`, with the bytes of JavaScript it loads at start and the files: throws where one of
 * them holds the editor. `editor`: whether the build has an editor at all, which must then be in a chunk of its own
 * (the mark found nowhere means it was renamed, and the check would pass for nothing); without one, no chunk at all
 * may hold the editor, loaded at start or later. `maxKB`: the budget of each page (RV75), the KB of JavaScript it may
 * load at start: a page past it throws, so that a page grown fails where it was only said
 */
export async function eagerJs(dist, { editor = false, maxKB = Infinity } = {}) {
	const manifest = JSON.parse(await readFile(join(dist, '.vite/manifest.json'), 'utf8'))
	const pages = []
	let marked = false
	let timelined = false
	for (const [key, chunk] of Object.entries(manifest)) {
		if (chunk.file.endsWith('.js') && (await readFile(join(dist, chunk.file), 'utf8')).includes(EDITOR_MARK)) {
			if (!editor) throw new Error(`a build without the editor has a chunk that holds it (${chunk.file}): the project should carry none of its code`)
			marked = true
		}
		if (chunk.file.endsWith('.js') && (await readFile(join(dist, chunk.file), 'utf8')).includes(TIMELINE_MARK)) timelined = true
		if (!chunk.isEntry || !key.endsWith('.html')) continue
		const eager = new Set()
		const walk = (name) => {
			if (eager.has(name) || !manifest[name]) return
			eager.add(name)
			for (const imported of manifest[name].imports ?? []) walk(imported)
		}
		walk(key)
		let bytes = 0
		const sizes = []
		for (const name of eager) {
			const { file } = manifest[name]
			if (!file.endsWith('.js')) continue
			const size = (await stat(join(dist, file))).size
			bytes += size
			sizes.push([size, name])
			if ((await readFile(join(dist, file), 'utf8')).includes(TIMELINE_MARK))
				throw new Error(`${key} loads the kit's Timeline at start, in ${file}: a game's page must not, it loads as an editor opens`)
			if ((await readFile(join(dist, file), 'utf8')).includes(EDITOR_MARK))
				throw new Error(`${key} loads the map editor at start (${file}): it should be loaded as an editor opens`)
		}
		if (bytes / 1024 > maxKB)
			throw new Error(
				`${key} loads ${(bytes / 1024).toFixed(0)} KB of JavaScript at start, in ${eager.size} files: over its budget of ${maxKB} KB (a chunk that could load as it is needed, or the budget raised where the page is meant to grow). Largest: ${sizes
					.sort((a, b) => b[0] - a[0])
					.slice(0, 8)
					.map(([size, name]) => `${name} ${(size / 1024).toFixed(0)} KB`)
					.join(', ')}`
			)
		pages.push({ page: key, bytes, files: eager.size })
	}
	if (editor && !marked) throw new Error(`the build has no chunk that holds the editor ("${EDITOR_MARK}"): the check looks for nothing`)
	if (editor && !timelined) throw new Error(`the build has no chunk that holds the kit's Timeline ("${TIMELINE_MARK}"): the check looks for nothing`)
	return pages
}

/** The pages and what each loads at start, a line each */
export const describeEager = (pages) =>
	pages.map(({ page, bytes, files }) => `${page}: ${(bytes / 1024).toFixed(0)} KB of JavaScript at start, in ${files} files`).join('\n')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const dist = process.argv[2] ?? 'dist'
	const budget = process.argv.indexOf('--max-kb')
	console.log(
		describeEager(
			await eagerJs(dist, { editor: process.argv.includes('--editor'), maxKB: budget >= 0 ? Number(process.argv[budget + 1]) : Infinity })
		)
	)
}
