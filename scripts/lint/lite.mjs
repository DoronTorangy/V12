/**
 * No page loads Babylon (it moved to the renderer of our own, `packages/render`). In a dev
 * server a module fetches everything it imports as it is loaded, so what a page fetches before anything is asked is
 * each entry's static graph: no entry of the packages (each name of their `exports`), and no app's page, reaches a
 * module of Babylon's but Lite's. `babylon.mjs` holds that none is imported at all; this says the way to one, where
 * one comes back through a package
 */
import { babylonReached, resolveImport } from './graph.mjs'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { read, ROOT, rule } from './shared.mjs'

/** The source of each name of a package's `exports` (`@v12-engine/source`), by its path from the root: its entries */
function entriesOf(folder) {
	const json = JSON.parse(readFileSync(join(ROOT, folder, 'package.json'), 'utf8'))
	return Object.values(json.exports ?? {})
		.map((way) => (typeof way === 'string' ? way : way?.['@v12-engine/source']))
		.filter((source) => typeof source === 'string' && /\.tsx?$/.test(source))
		.map((source) => join(folder, source).split('\\').join('/'))
}

/**
 * What the pages load: every entry of the packages (the engine, the client, the editor, the renderer), each app's page
 * and editor (`src/main.ts`, `src/editor.ts`), and what the editor's scene fetches as it opens (its component, its
 * stage; a pane the Animation panel fetches as it is shown)
 */
export const LITE_ENTRIES = [
	...['packages/engine', 'packages/client', 'packages/editor', 'packages/render'].flatMap(entriesOf),
	...readdirSync(join(ROOT, 'apps')).flatMap((app) => ['main.ts', 'editor.ts'].map((file) => `apps/${app}/src/${file}`)).filter((file) => existsSync(join(ROOT, file))),
	'packages/editor/src/ui/EditorApp.tsx',
	'packages/editor/src/ui/AnimationFilesPane.tsx'
]

/** Each way from an entry to an import of Babylon's: `<entry>: <file> → … → <file that imports it> imports <module>` */
export function liteReaches(entries = LITE_ENTRIES, reached = babylonReached) {
	return entries.flatMap((entry) => {
		const found = reached(entry)
		// one line a file that imports Babylon, by the shortest way to it
		const byFile = new Map()
		for (const each of found) if (!byFile.has(each.by)) byFile.set(each.by, each)
		return [...byFile.values()].map(({ name, way }) => `${entry}: ${way.join(' → ')} imports ${name}`)
	})
}

/** Where the editor's dev server plugin has a module that defines extensions import `hotExtensions` from (`HOT_ACCEPT`) */
export function hotAcceptFrom(source = read('packages/editor/plugin/editorFiles.ts')) {
	const spec = /HOT_ACCEPT =\s*"import \{[^}]*\} from '([^']+)'/.exec(source)?.[1]
	return spec && resolveImport('packages/editor/plugin/editorFiles.ts', spec)?.file
}

export const rules = [
	rule(
		"no page loads Babylon: what the packages' entries and the apps' pages load as they are loaded reaches no module of Babylon's but Lite's",
		() => liteReaches()
	),

	rule(
		"the editor's dev server plugin has a module of extensions (the editor's own among them) import what takes its new versions from an entry that loads no Babylon",
		() => {
			const from = hotAcceptFrom()
			if (!from) return ['packages/editor/plugin/editorFiles.ts: HOT_ACCEPT imports from no entry of the packages']
			return liteReaches([from]).map((way) => `HOT_ACCEPT: ${way}`)
		}
	)
]
