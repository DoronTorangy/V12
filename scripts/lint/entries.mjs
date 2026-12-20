/**
 * What each package gives, and what it takes, by its entries (X2): the names of the library are each package's
 * `exports`, as written for this repository and as built for whoever installs it (L30); the map editor is a package of
 * its own that imports the client by its entries alone, never the other way round (editor package plan B2, B6, OA5);
 * the library asks whoever bundles it two things, in one place each (L32); and `@v12-engine/client` loads nothing that
 * needs a page when it is imported (L34)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { CLIENT, ENGINE, files, importsOf, outside, read, ROOT, rule, withoutComments } from './shared.mjs'

const packageJson = (folder) => JSON.parse(readFileSync(join(ROOT, folder, 'package.json'), 'utf8'))

/** The editor's packages: what the client may not import, type imports and re-exports too, nor depend on */
export const EDITOR_PACKAGES = ['@v12-engine/editor', 'dockview-core', '@gltf-transform/']

/** Every file of a package that a page or the dev server runs, by its path from the root: tests are not shipped and may reach anywhere */
export const shippedFiles = (pkg) => ['src', 'plugin'].flatMap((folder) => files(`packages/${pkg}/${folder}`))

/** Whether a module's name is one of the packages, or a path inside one */
const ofPackages = (name, packages) => packages.some((pkg) => name === pkg || name.startsWith(pkg.endsWith('/') ? pkg : `${pkg}/`))

/** Whether a relative import of a file (by its path from the root) leaves its package's folder */
const leavesPackage = (file, name) =>
	outside(
		file.split('/').slice(0, 2).join('/'),
		normalize(join(dirname(file), name))
			.split('\\')
			.join('/')
	)

/** Whether an import of a file of the client is of the editor: its packages, or a way out of the client's folder */
export function clientCrosses(file, name) {
	if (name.startsWith('.')) return leavesPackage(file, name)
	// its own name for its source (`#client/…`), and no other package's
	if (name.startsWith('#')) return !name.startsWith('#client/')
	return ofPackages(name, EDITOR_PACKAGES)
}

/** The entries of the client, as its `package.json` exports them: `@v12-engine/client`, `@v12-engine/client/kit`… */
export const clientEntries = () =>
	Object.keys(packageJson('packages/client').exports)
		.filter((entry) => !entry.endsWith('.css'))
		.map((entry) => `@v12-engine/client${entry.slice(1)}`)

/**
 * Whether an import of a file of the editor reaches into the client other than by an entry: a path out of the
 * editor's folder, or a name under `@v12-engine/client` that is no entry of its `package.json`
 */
export function editorCrosses(file, name, entries = clientEntries()) {
	if (name.startsWith('.')) return leavesPackage(file, name)
	if (name.startsWith('#')) return !name.startsWith('#editor/')
	if (name === '@v12-engine/client' || name.startsWith('@v12-engine/client/')) return !entries.includes(name)
	return false
}

/**
 * The tests that still reach into another package's source by its path (E16): the example's, of melee's own content,
 * read through names of the client and the editor that no entry gives yet (C3 empties the internal entry and decides
 * them); the starters' test of a project's config, through the client's plugin as a project's `vite.config` would. The
 * list only shrinks: a file here that no longer reaches is an error too
 */
export const REACHING_TESTS = [
	'apps/example/tests/helpers.ts',
	'apps/example/tests/card.test.ts',
	'apps/example/tests/cardSize.test.ts',
	'apps/example/tests/client-rules.test.ts',
	'apps/example/tests/definitionOf.test.ts',
	'apps/example/tests/gameData.test.ts',
	'apps/example/tests/groundPatch.test.ts',
	'apps/example/tests/ids.test.ts',
	'apps/example/tests/pingsFile.test.ts',
	'apps/example/tests/races.test.ts',
	'apps/example/tests/scenario.test.ts',
	'apps/example/tests/smallerFiles.test.ts',
	'apps/example/tests/tunables.test.ts',
	'packages/create/tests/create.test.ts'
]

/** The tests of every package and app, by their paths from the root */
const testFiles = () =>
	['packages', 'apps'].flatMap((top) =>
		readdirSync(join(ROOT, top), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => files(`${top}/${entry.name}/tests`))
	)

/** Whether a relative import lands in a package or an app (the repository's own scripts are no package) */
const intoPackage = (file, name) =>
	/^(packages|apps)\//.test(
		normalize(join(dirname(file), name))
			.split('\\')
			.join('/')
	)

/** Where each test reaches out of its own package by a path: another package is imported by its name */
export function testsReaching(tests = testFiles()) {
	return tests.flatMap((file) =>
		importsOf(read(file))
			.filter((name) => name.startsWith('.') && leavesPackage(file, name) && intoPackage(file, name))
			.map((name) => ({ file, name }))
	)
}

/** The library: the client and the engine */
const library = () => [...files(CLIENT), ...files(ENGINE)]
/** Source without its comments: what is said about a thing is not the thing */
const code = (file) =>
	read(file)
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/^\s*\/\/.*$/gm, '')

/** What a source brings in when it is imported: its imports and re-exports of values, not of types alone, nor `import()` */
export function staticImports(source) {
	const out = []
	const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
	for (const match of text.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
		const [, , typeOnly, names, spec] = match
		if (typeOnly) continue
		// `import { type A, type B }` is types alone too
		const braces = /\{([^}]*)\}/.exec(names)
		if (braces && !/^\s*\*/.test(names) && braces[1].split(',').every((name) => !name.trim() || name.trim().startsWith('type '))) {
			if (!names.replace(braces[0], '').replace(',', '').trim()) continue
		}
		out.push(spec)
	}
	for (const match of text.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) out.push(match[1])
	return out
}

/** The file of the client an import by a path leads to, by its path from the root */
function resolveClient(from, spec) {
	// by the package's own name for its source (`#client/…`, its package.json's `imports`), or relative
	const base = (spec.startsWith('#client/') ? join(CLIENT, spec.slice('#client/'.length)) : normalize(join(dirname(from), spec)))
		.split('\\')
		.join('/')
	return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
		(file) => existsSync(join(ROOT, file)) && /\.(tsx?|css)$/.test(file)
	)
}

/** Every file of the client that importing an entry of it (by its path from the root) loads */
export function loadedBy(entry) {
	const seen = new Set()
	const walk = (file) => {
		if (seen.has(file)) return
		seen.add(file)
		if (!/\.tsx?$/.test(file)) return
		for (const spec of staticImports(read(file))) {
			if (!spec.startsWith('.') && !spec.startsWith('#client/')) continue
			const target = resolveClient(file, spec)
			if (target) walk(target)
		}
	}
	walk(entry)
	return [...seen]
}

/** What the library may ask of the bundler, in these places alone: where the app is served from, and whether it is being developed */
const ASKS_BUNDLER = [`${CLIENT}/client/assets.ts`, `${CLIENT}/client/dev.ts`]
/** Where the library finds the file of its worker threads next to its own, which is Node's and no bundler's (S43, S37) */
const NODE = [`${ENGINE}/simulate.ts`, `${ENGINE}/server/navigation.ts`]

/** What the page shows its browser tests (`window.__v12`, X9), by the names they had as console globals */
const SHOWN = ['editor', 'game', 'modelStage', 'splitStage', 'fxStage', 'hudStage', 'hudPreview', 'floatsStage', 'floatsPreview']

/**
 * Where a browser spec reaches the page through a console global (`window.editor`, set in development for whoever
 * types in the console), not through what the page shows its tests (`window.__v12.editor`, typed by the packages'
 * `testing` entries): the line of each
 */
export function consoleReaches(source) {
	const names = SHOWN.join('|')
	const reach = new RegExp(
		`\\bwindow\\.(${names})\\b|\\(window as [^)]*\\)\\.(${names})\\b|const \\{[^}]*\\b(${names})\\b[^}]*\\} = window\\b(?!\\.)`
	)
	return withoutComments(source)
		.split('\n')
		.flatMap((line, at) => (reach.test(line) ? [`${at + 1}: ${line.trim()}`] : []))
}

/**
 * Whether an import of a package's file (by its path from the root) is of the package's own main barrel, `src/index`:
 * by a path (`../index`) or by the package's name for its source (`#engine/index`). A file imports the module a name
 * is made in, so that an entry's graph is its own and a rename in the barrel breaks nobody inside (E13)
 */
export function importsBarrel(file, name) {
	const [, pkg] = file.split('/')
	if (name.startsWith('#')) return name === `#${pkg}/index` || name === `#${pkg}`
	if (!name.startsWith('.')) return false
	const target = normalize(join(dirname(file), name))
		.split('\\')
		.join('/')
	return target === `packages/${pkg}/src/index` || target === `packages/${pkg}/src`
}

/**
 * Names two packages give for two things, from before the rule that forbids it (X15): each left as it is (most a
 * component of the client's named as the engine's type, a part of the editor's as the client's), none more
 */
export const NAMES_TWICE = new Set([
	'Dialog',
	'EventLog',
	'Frame',
	'FxModel',
	'ModelFacts',
	'ModelMaterials',
	'Objectives',
	'Score',
	'SelectionPanel',
	'Widget',
	'sizeOf',
	'trianglesOf'
])

/**
 * Names the renderer (`@v12-engine/render`, published from 2026-11-22) gives that another package gives for another
 * thing, from before it was a package of its own: the HUD's and the kit's words, the engine's and the editor's (the
 * client's `Renderer`, its `'webgpu' | 'webgl'`, went with Babylon, 2026-11-22). Each its own package's, not one thing
 * in two places; renamed on one side when one is touched; none more
 */
export const RENDERER_TWICE = new Set([
	'Binding',
	'CaptureOptions',
	'FrameStats',
	'LayerName',
	'OutlineLook',
	'Picture',
	'PLAIN_PICTURE',
	'ScreenTransition',
	'ViewOptions'
])

/** The names each package's entries give, by their API reports (`packages/<package>/api/*.api.md`): what is declared there */
export function namesGiven() {
	const given = new Map()
	for (const pkg of readdirSync(join(ROOT, 'packages'))) {
		const dir = join(ROOT, 'packages', pkg, 'api')
		if (!existsSync(dir)) continue
		for (const report of readdirSync(dir).filter((name) => name.endsWith('.api.md')))
			for (const [, name] of readFileSync(join(dir, report), 'utf8').matchAll(
				/^export (?:declare )?(?:interface|type|class|function|const|enum|namespace) (\w+)/gm
			)) {
				if (!given.has(name)) given.set(name, new Set())
				given.get(name).add(pkg)
			}
	}
	return given
}

export const rules = [
	rule("a name one package gives is no other package's: a game that imports both reads one thing by it (X15)", () =>
		[...namesGiven()]
			.filter(
				([name, packages]) =>
					packages.size > 1 && !NAMES_TWICE.has(name) && !(RENDERER_TWICE.has(name) && packages.size === 2 && packages.has('render'))
			)
			.map(([name, packages]) => `${name}: given by ${[...packages].join(' and ')}`)
	),

	rule('the names of the library are what each package gives under its own name, as written here and as built for whoever installs it', () => {
		const problems = []
		for (const folder of ['packages/engine', 'packages/client', 'packages/editor']) {
			for (const [path, ways] of Object.entries(packageJson(folder).exports)) {
				const at = `${folder}/package.json ${path}`
				if (Object.keys(ways)[0] !== '@v12-engine/source') problems.push(`${at}: the first way is not @v12-engine/source`)
				if (!/^\.\/(src|plugin)\//.test(ways['@v12-engine/source'] ?? '')) problems.push(`${at}: @v12-engine/source is not in src or plugin`)
				if (!/^\.\/dist\//.test(ways.default ?? '')) problems.push(`${at}: default is not in dist`)
				// a stylesheet, or a file of data (the engine's pack schema), has no types of its own
				if (!/\.(css|json)$/.test(path) && !/^\.\/dist\/.*\.d\.ts$/.test(ways.types ?? '')) problems.push(`${at}: types are not a .d.ts in dist`)
			}
		}
		return problems
	}),

	rule(
		'the client and the map editor keep their boundary: the client names nothing of the editor, the editor imports the client by its entries alone',
		() => {
			const crossings = []
			const client = packageJson('packages/client')
			for (const kind of ['dependencies', 'devDependencies', 'peerDependencies'])
				for (const name of Object.keys(client[kind] ?? {}))
					if (ofPackages(name, EDITOR_PACKAGES)) crossings.push(`packages/client/package.json: ${kind} has ${name}`)
			for (const file of shippedFiles('client'))
				for (const name of importsOf(read(file))) if (clientCrosses(file, name)) crossings.push(`${file}: ${name}`)
			const entries = clientEntries()
			for (const file of shippedFiles('editor'))
				for (const name of importsOf(read(file))) if (editorCrosses(file, name, entries)) crossings.push(`${file}: ${name}`)
			return crossings
		}
	),

	rule("a package's files import the modules a name is made in, never the package's own barrel (`../index`, `#engine/index`)", () =>
		['engine', 'client', 'editor'].flatMap((pkg) =>
			shippedFiles(pkg)
				.filter((file) => file !== `packages/${pkg}/src/index.ts`)
				.flatMap((file) =>
					importsOf(read(file))
						.filter((name) => importsBarrel(file, name))
						.map((name) => `${file}: ${name}`)
				)
		)
	),

	rule('the library asks the bundler in two places only: where the app is served from, and whether it is being developed', () => {
		const files = library()
		const asking = files.filter((file) => !NODE.includes(file) && /import\.meta(?!\.dirname)/.test(code(file)))
		return [
			...asking.filter((file) => !ASKS_BUNDLER.includes(file)).map((file) => `${file} asks the bundler (import.meta)`),
			...NODE.filter((file) => /import\.meta(?!\.url)/.test(code(file))).map((file) => `${file} asks for more than its own address`),
			// and there, in a way that is nothing where the bundler says nothing
			...asking.filter((file) => /import\.meta\.env/.test(code(file))).map((file) => `${file} reads import.meta.env`)
		]
	}),

	rule('the library imports nothing by an address only one bundler makes', () =>
		library()
			.filter((file) => /from '[^']*\?(url|raw|inline|worker)'|import\('[^']*\?(url|raw|inline|worker)'\)|import\.meta\.glob/.test(code(file)))
			.map((file) => `${file} imports by a bundler's address`)
	),

	rule("a package's tests are in the package, and reach another package by its name, never by a path into its source", () => {
		const reaching = testsReaching()
		const files = new Set(reaching.map((each) => each.file))
		return [
			...reaching.filter(({ file }) => !REACHING_TESTS.includes(file)).map(({ file, name }) => `${file}: ${name}`),
			...REACHING_TESTS.filter((file) => !files.has(file)).map((file) => `${file} reaches no other package any more: take it off REACHING_TESTS`)
		]
	}),

	rule("the browser specs reach the page through what it shows its tests (`window.__v12`, typed), never through the console's globals (X9)", () =>
		files('apps/example/browser').flatMap((file) => consoleReaches(read(file)).map((line) => `${file}:${line}`))
	),

	rule('`@v12-engine/client` loads the client and `launch` when it is imported, and no component of the HUD: it is read where there is no page', () =>
		loadedBy(`${CLIENT}/api/client.ts`)
			.filter((file) => /\.(tsx|css)$/.test(file))
			.map((file) => `@v12-engine/client loads ${file}`)
	)
]
