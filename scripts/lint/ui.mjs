/**
 * The interface (X2): Ark UI as it is published, through the kit (S44); a picker over what the data sizes can be
 * searched, and a panel that lists things has the kit's search field (master plan SB1, SB2); and the client says what
 * it has to say through its log, never the console (ship-plan S1); and no control is made by hand with `createElement`
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CLIENT, EDITOR, ENGINE, EXAMPLE, files, importsOf, read, ROOT, rule, STARTERS, withoutComments } from './shared.mjs'

/**
 * The kit's `Select` is found by typing past eight options (`searchable: 'auto'`); over a list the registry or the map
 * sizes (units, items, tiles, sounds, clips, bones, the map's cameras, paths and regions) it says so, so that a game
 * with five units has the same picker as one with fifty
 */
const SIZED_BY_DATA =
	/\b(units?|items?|tiles?|patterns?|clips|bones|models|sounds?|cameras|paths|regions|races|players|types|tables|names|known|ids)\b/

/** The `Select`s of a source over a list the data sizes that do not say `searchable`: the start of their options, each */
export function unsearchedSelects(source) {
	const tags = []
	for (const match of source.matchAll(/<Select\b/g)) {
		const end = source.indexOf('/>', match.index)
		const tag = source.slice(match.index, end)
		if (/\bsearchable\b/.test(tag)) continue
		const options = /options=\{([\s\S]*)/.exec(tag)?.[1] ?? ''
		// (a list written out as a constant is not sized by the data, nor is what is written out in it)
		if (/^\s*[A-Z_]+\b/.test(options)) continue
		const named = options.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, "''")
		if (SIZED_BY_DATA.test(named)) tags.push(options.replace(/\s+/g, ' ').slice(0, 70))
	}
	return tags
}

/**
 * What a module of the interface makes as it is imported, for whoever imports it: a scene, a lobby, overlays
 * (`export const onlineScene = defineOnlineScene()`). One for the page is shared by every app, game and test on it
 * (C8): the function that makes one is what is exported, and its caller holds what it makes. `<line>: <text>`
 */
export function madeAtImport(source) {
	return source
		.split('\n')
		.map((line, i) => [i + 1, line])
		.filter(([, line]) => /^export const \w+(\s*:[^=]+)?\s*=\s*(create|define)[A-Z]\w*\(/.test(line))
		.map(([number, line]) => `${number}: ${line.trim()}`)
}

/** Where a file of `LISTED` is: the editor's (`editor/…`) in its package's `ui`, the rest in the client's */
const listedFile = (file) => (file.startsWith('editor/') ? `${EDITOR}/ui/${file.slice('editor/'.length)}` : `${CLIENT}/ui/${file}`)

/** The panels and dialogs that list things, from the UI folders: each is searched by a field of the kit's */
const LISTED = [
	'editor/DrawerPanels.tsx',
	'editor/MapPanel.tsx',
	'editor/Dialogs.tsx',
	'editor/ModelViewTabs.tsx',
	'editor/ModelSplit.tsx',
	'editor/FxBar.tsx',
	'editor/UnitHudPanel.tsx',
	'editor/FloatsPanel.tsx',
	'editor/Outliner.tsx',
	'editor/Content.tsx',
	'editor/AssetsToolbar.tsx',
	'editor/PlacePanel.tsx',
	'editor/DataPanel.tsx',
	'editor/TerrainPanel.tsx',
	'debug/LogConsole.tsx',
	'hud/Keys.tsx'
]

/** The UI folders' components */
const components = () => [...files(`${CLIENT}/ui`), ...files(`${EDITOR}/ui`)].filter((file) => file.endsWith('.tsx'))

/**
 * The lines of a module of the interface that draw a native control in JSX (`<button`, `<input`, `<select`,
 * `<textarea`, `<details`, `<label`): what the kit's components are for (U7)
 */
export function nativeControls(source) {
	return source
		.split('\n')
		.map((line, index) => [index + 1, line])
		.filter(([, line]) => /<(button|input|select|textarea|details|label)(?=[\s>/])/.test(line) && !/^\s*(\/\/|\*)/.test(line))
		.map(([number]) => number)
}

/**
 * The lines of a source that make a native control by hand (`createElement('button')`, `'input'`, `'select'`,
 * `'textarea'`): what the kit's components are for, as much as in JSX (U7)
 */
export function createdControls(source) {
	return source
		.split('\n')
		.map((line, index) => [index + 1, line])
		.filter(([, line]) => /\bcreateElement\(\s*['"`](button|input|select|textarea)['"`]/.test(line) && !/^\s*(\/\/|\*)/.test(line))
		.map(([number]) => number)
}

/** Where code outside the kit makes a native control by hand, and how many, each with why: the list only shrinks */
export const MADE_BY_HAND = {
	'packages/create/starters/campaign/src/waves-panel.ts': {
		count: 1,
		why: 'the campaign starter’s list of waves, in the editor’s panel in plain DOM, with the kit’s classes'
	},
	'packages/create/starters/examples/src/examples/dialogs/looks.ts': {
		count: 1,
		why: 'the examples starter’s choice menu of a game’s own (ChoiceLook.mount): a menu in plain DOM is what it shows'
	},
	'packages/create/starters/examples/src/examples/gui/ownInterface.ts': {
		count: 1,
		why: 'the examples starter’s interface of a game’s own, in place of the HUD: its own buttons in plain HTML are what it shows'
	},
	'packages/create/starters/examples/src/examples/gui/radial.ts': {
		count: 1,
		why: 'the examples starter’s radial command menu pinned to the world: a plain-DOM menu of a game’s own is what it shows'
	}
}

/**
 * The words a component of the interface writes out in English (campaign plan LO1): JSX text with a word in it, and an
 * attribute the player reads (`title`, `label`, `tip`, `aria-label`, `placeholder`, `data-tip`, `alt`) given as a
 * string. What the player reads is a key of the client's table (`messages.en.json`), said in their language
 * (`useWords().text('ui.leave')`). `<line>: <words>`, each
 */
export function writtenWords(source) {
	const code = withoutComments(source).replace(/`(?:[^`\\]|\\.)*`/g, (quoted) => quoted.replace(/[^\n]/g, ' '))
	const lineOf = (index) => code.slice(0, index).split('\n').length
	const found = []
	// what is between a tag's end and the next tag, with a word in it and no code (an arrow's `=>` is not a tag's end)
	// (nor a type's `>` before another's `<`: `Record<string, Accessor<number>>`, a name right before its `<`)
	for (const match of code.matchAll(/(?<![=\-])>([^<>{}]*)<(.)/g)) {
		const text = match[1]
		if (!/\p{L}{2,}/u.test(text) || /&&|\|\||=|;|\?\.|\breturn\b/.test(text) || (/\w$/.test(text) && match[2] !== '/')) continue
		// a key of the keyboard is called as the keyboard has it (`<Kbd>Alt</Kbd>`)
		if (code.slice(match.index - 4, match.index) === '<Kbd') continue
		found.push(`${lineOf(match.index + 1 + text.search(/\S/))}: ${text.trim().replace(/\s+/g, ' ')}`)
	}
	for (const match of code.matchAll(/\s(title|label|tip|aria-label|placeholder|data-tip|alt)=(['"])([^'"]*)\2/g))
		if (/\p{L}{2,}/u.test(match[3])) found.push(`${lineOf(match.index + 1)}: ${match[1]}=${match[3]}`)
	return found
}

/**
 * Where the client's interface still writes out its words in English, and how many, each with why: the list only
 * shrinks. The kit's own (its components know no client) and the debug tools (the developer's, not the player's) are
 * not the player's to read in their language
 */
export const WORDS_LEFT = {
	'packages/client/src/ui/hud/Score.tsx': { count: 3, why: 'the score’s window of the debug panel (`ScoreWindow`), the developer’s' }
}

/** The source of the packages, the example and the starters (not their tests) that a lint over what ships reads */
const shipped = () =>
	[
		...files(CLIENT),
		...files(EDITOR),
		...files(EXAMPLE),
		...files(STARTERS).filter((file) => file.includes('/src/') || file.includes('/layers/'))
	].filter((file) => !file.startsWith(`${CLIENT}/ui/kit/`))

/**
 * Where a program writes to the console, as it runs on the command line: the map command, and the servers of the
 * starters and the example, which say where they listen. Everything else says what it has to through its log
 */
const COMMAND_LINE = [`${CLIENT}/cli/`, `${EDITOR}/cli/`, 'apps/example/src/examples/server/']
/** A starter's server, a program of its own: `layers/<option>/server.ts`, in the template and in a starter */
const SERVER_FILE = /^packages\/create\/(starters\/[^/]+\/)?layers\/[^/]+\/server\.ts$/

export const rules = [
	rule('Ark UI is used as it is published: by its name and the names of its parts, nothing from inside it, and unpatched (S44)', () => {
		const problems = []
		for (const file of [...files(CLIENT), ...files(EXAMPLE)])
			for (const spec of importsOf(read(file))) {
				// `@ark-ui/solid`, or one component of it (`@ark-ui/solid/dialog`): not its files, nor what it is made of
				if ((spec.startsWith('@ark-ui/') && !/^@ark-ui\/solid(\/[a-z-]+)?$/.test(spec)) || /^@zag-js\//.test(spec))
					problems.push(`${file} imports ${spec}`)
			}
		// the kit alone stands on it: the HUD and the editor use the kit
		for (const file of files(`${CLIENT}/client`))
			for (const spec of importsOf(read(file))) if (/^@ark-ui\//.test(spec)) problems.push(`${file} imports ${spec}`)
		if (existsSync(join(ROOT, 'patches'))) problems.push('a patches folder')
		if (/patch-package/.test(Object.values(JSON.parse(read('package.json')).scripts).join(' '))) problems.push('package.json runs patch-package')
		return problems
	}),

	rule(
		'every control of the interface is the kit’s, Ark underneath: no native button, input, select, textarea, details or label outside the kit, and no Ark past it (U7)',
		() =>
			[...files(`${CLIENT}/ui`), ...files(`${CLIENT}/app`), ...files(`${EDITOR}`)]
				.filter((file) => /\.tsx?$/.test(file) && !file.startsWith(`${CLIENT}/ui/kit/`))
				.flatMap((file) => {
					const source = read(file)
					return [
						...nativeControls(source).map(
							(line) => `${file}:${line} draws a native control: the kit's (Button, TextField, TextArea, Label, pickFiles, Collapsible…)`
						),
						...importsOf(source)
							.filter((spec) => spec.startsWith('@ark-ui/'))
							.map((spec) => `${file} imports ${spec}: through the kit`)
					]
				})
	),

	rule('no control is made by hand either: no createElement of a button, input, select or textarea outside the kit, but what is listed (U7)', () => {
		const problems = []
		const seen = new Set()
		for (const file of shipped()) {
			const lines = createdControls(read(file))
			if (!lines.length) continue
			seen.add(file)
			if (lines.length !== MADE_BY_HAND[file]?.count)
				problems.push(
					`${file}:${lines.join(',')} makes a native control by hand: the kit's (Button, TextField, pickFiles…), or MADE_BY_HAND with why`
				)
		}
		for (const file of Object.keys(MADE_BY_HAND)) if (!seen.has(file)) problems.push(`${file} makes none any more: take it off MADE_BY_HAND`)
		return problems
	}),

	rule('a picker over what the registry or the map sizes can be searched: its Select says `searchable` (master plan SB1)', () =>
		components().flatMap((file) => unsearchedSelects(read(file)).map((tag) => `${file}: ${tag}`))
	),

	rule('a panel that lists things has a search field of the kit’s, and nothing makes a search field of its own (master plan SB2)', () => [
		...LISTED.filter((file) => !/SearchField|SearchSelect|\.filter\(|<ListPanel\b|<\w+\.Field\b/.test(read(listedFile(file)))).map(
			(file) => `${listedFile(file)} lists things with no search field`
		),
		...components()
			.filter((file) => !file.includes('/kit/') && /<(TextField|input)\b[^>]*type=['"{]search/.test(read(file)))
			.map((file) => `${file} makes a search field of its own`)
	]),

	rule(
		'what the player reads is in their language: no English written out in the client’s interface, but what is listed, its words keys of the client’s table (campaign plan LO1)',
		() => {
			const problems = []
			const seen = new Set()
			for (const file of [...files(`${CLIENT}/ui`), ...files(`${CLIENT}/app`)]) {
				if (!file.endsWith('.tsx') || file.startsWith(`${CLIENT}/ui/kit/`) || file.startsWith(`${CLIENT}/ui/debug/`)) continue
				const words = writtenWords(read(file))
				if (!words.length) continue
				seen.add(file)
				if (words.length !== WORDS_LEFT[file]?.count)
					problems.push(
						`${file} writes out ${words.length} words in English (${words.slice(0, 3).join(' · ')}…): keys of the client's table (useWords().text), or WORDS_LEFT with why`
					)
			}
			for (const file of Object.keys(WORDS_LEFT)) if (!seen.has(file)) problems.push(`${file} writes out none any more: take it off WORDS_LEFT`)
			return problems
		}
	),

	rule('nothing of the interface is made as its module is imported: its callers make it (C8)', () =>
		[...files(`${CLIENT}/ui`), ...files(`${CLIENT}/app`)].flatMap((file) => madeAtImport(read(file)).map((line) => `${file}:${line}`))
	),

	rule(
		'nothing that ships writes to the console: the engine, the client, the editor, the example and the starters say what they have to through their log (ship-plan S1)',
		() =>
			[...files(ENGINE), ...shipped(), ...files('packages/create/layers'), ...files('packages/create/base')]
				// what runs on the command line says what it did there
				.filter(
					(file) =>
						!COMMAND_LINE.some((place) => file.startsWith(place)) &&
						!SERVER_FILE.test(file) &&
						/\bconsole\.(log|info|warn|error|debug)\(/.test(withoutComments(read(file)))
				)
				.map((file) => `${file} writes to the console`)
	)
]
