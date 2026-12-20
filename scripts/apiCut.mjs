/**
 * The public API's cut (FE1): which of the names the API reports list (`packages/<package>/api/*.api.md`, `npm run api`)
 * a game could do without, proposed `@internal`. A name is used when a game's code or its teaching names it:
 *
 * - the apps (`apps/`, but `apps/my-game` and `apps/demo`, the user's own): the example, the gallery, the test game, the desktop app
 * - the starters and the files a made project starts from (`packages/create`), and the install test's checks
 * - the docs' code (`docs/`: its code blocks and the names in backticks, not the generated reference `docs/api` nor
 *   `docs/plans`)
 * - another package's source (the client's of the engine, the editor's of both): what it names it reaches across
 *   packages, so it stays in the published types
 *
 * What none of them names is proposed, but what a kept name's declaration (its block in the report) names stays too:
 * a public signature with an internal type in it is a type its user cannot write (and an `@internal` name a kept one
 * of its package names is said, as the published types lose it). A namespace goes with its members. The list is a
 * proposal, read by hand: what a game writes its own of (a unit, a view, a hook, a pack, the testing entries' helpers)
 * stays.
 *
 * It also checks that what `@v12-engine/engine/ai` gives is not on `@v12-engine/engine` too (E13), but for the types the
 * main entry's own need (`AI_ON_MAIN`); a name on both fails the run.
 *
 *     node scripts/apiCut.mjs                    the proposal of every package, and the check
 *     node scripts/apiCut.mjs --package editor   of one package
 *     node scripts/apiCut.mjs --json             as JSON ({ package: { entry: [names] } }), for a script to read
 *     node scripts/apiCut.mjs --why <name>       where a name is used, or why it is kept
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const PACKAGES = ['engine', 'client', 'editor']
/** What the main entry gives of the computer player's, for its own types: every other name of `./ai` is that entry's alone */
const AI_ON_MAIN = new Set(['Computers', 'ComputerPlayer', 'ComputerSystem', 'BrainDef', 'AbilityAiView', 'AiHints', 'AiRole'])
/**
 * What nothing names yet but stays `@beta`, by the hand review of the cut (FE1, FE2): what a game writes its own with.
 * Its rules' code (a hook, an ability, a system, an order: the unit's state asked, an item, a hero, a transport, an
 * effect played), the packs it turns on by id, a computer player's modules and what they read, a server of its own,
 * the data it writes (a cinematic's clips, a map's clouds, a plate), what its HUD and its panels are drawn with (the
 * kit's pieces and their props, the HUD's parts and glyphs, the screens a scene of its own reuses), the stores it
 * passes, and the testing entries' helpers. What it never writes is cut: the wire, the save and file formats, the
 * engine's own systems and hooks, the commands the client sends, the tunings, the renderer's insides. And what the
 * published types name where no report sees it (read without skipping, `scripts/types.mjs`): the memories of the
 * computer player's areas (`AreaMemories`, widened by each area's module), a seat's save, the debug tools' ask, the
 * GPU's pass times, the cinematics' reading time, the Inspector's parts, the graphics presets.
 *
 * The editor's (FE2): what a game's panel is made of stays (the panel how-to, `editorParts`, `editorRows`, what the
 * docs list for a game's panel, and a tool of its own that puts things down, `PlacedTool`); the editor's own panels'
 * models, hosts, components and file plumbing are cut
 */
const KEPT = {
	engine: `createBrain defineModule lanesPlay meleeArmy meleeHeroes meleeProduction meleeSurrender DEFAULT_PROFILE DEFEND HELP
		SCOUT EconomyBase Raid WordData
		AnyEffect anyEffect attackReaches canBoard canRepair cooldownOf dispelBuffs dropOnGround edgeDistance expose findItem
		freeSlot hourOf isCommand isRooted isSilenced isSpell isSpellImmune isStunned OrderFact orderSays playFx
		PlayerRelation refreshVitals roomIn setWallGate shootsUphill spendCharge takeCorpses takeItem techOf unlockRefusal
		upgradeLevel Upkeep upkeepOf validTarget wallGateChanged wallJoined WallShape worthless penetratingMitigation
		applyHeroRecord heroFromRecord heroRecord readHeroRecord levelNeeded makeHero maxLevelOf reviveHero setHeroLevel
		ATTRIBUTE_KEYS ATTRIBUTES DESTRUCTIBLES FRIENDLY_FIRE MANA_BURN MOBA_STATS PORTALS RUNES TOMES ModError
		memoryNavigationCache SocketServer SocketServerOptions startSocketServer firstDifference worldState
		ComputerSeat DefenceMemory EconomyMemory MicroMemory MissionPartMemory ScoutingMemory TeamPlayMemory WavesMemory DebugAsk`,
	client: `AudioClip CameraClip CameraItem ControlClip DialogClip EnvKey EnvValue FxClip HookClip TimeClip UiClip UnitsClip
		MapClouds PlayerPing ClickEmpty ClickEmptyContext Skipped byAmount capturesIn engineWords formatScore
		hasViewPack keyName showBinding stoneTheme TokenName browserCampaigns browserSaves browserSettings
		CampaignMissionArgs FindGameScreen RandomMapScreen SettingsScreen StoredSettings
		Glyph glyphOf healthTone toneColor keyCap HudModelAccess HudWidgetsAccess useHudWidgets IdleWorkers MessageLog
		MinimapButtons Perf ScoreWindow
		CheckboxProps NumberFieldProps PopoverProps SelectProps SliderProps TabsProps ToggleProps TooltipProps DialogButtons
		drawPiece Mounted fakeKit fakeStage fixtureView TestHudClient testHudClient PassTimes readingTime`,
	editor: 'PlacedTool PlacedSpec InspectorSection graphicsPreset'
}
const kept = Object.fromEntries(Object.entries(KEPT).map(([name, list]) => [name, new Set(list.split(/\s+/).filter(Boolean))]))
const CODE = /\.(ts|tsx|mts|cts|js|mjs|jsx|vue)$/
const SKIPPED = new Set(['node_modules', 'dist', 'target', '.turbo', 'cache', 'temp', '.git', 'test-results', 'playwright-report'])

const argument = (flag) => {
	const at = process.argv.indexOf(flag)
	return at >= 0 ? process.argv[at + 1] : undefined
}
const only = argument('--package')
const why = argument('--why')
const json = process.argv.includes('--json')

/** Every file under a folder, but the built, installed and generated ones */
function filesOf(folder, skip = () => false) {
	const found = []
	const walk = (dir) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name)
			if (SKIPPED.has(name) || skip(path)) continue
			if (statSync(path).isDirectory()) walk(path)
			else found.push(path)
		}
	}
	if (existsSync(folder)) walk(folder)
	return found
}

/** The identifiers of a file: all of a code file's; a Markdown file's in its code blocks and backticks */
function wordsOf(path) {
	const text = readFileSync(path, 'utf8')
	const words = new Set()
	const add = (code) => {
		for (const word of code.match(/[A-Za-z_$][\w$]*/g) ?? []) words.add(word)
	}
	if (CODE.test(path)) add(text)
	else if (path.endsWith('.md')) {
		for (const block of text.match(/```[\s\S]*?```/g) ?? []) add(block)
		for (const inline of text.replace(/```[\s\S]*?```/g, '').match(/`[^`\n]+`/g) ?? []) add(inline)
	}
	return words
}

/** The places a name is looked for in, each with the words its files name: a place a package's own is not looked in */
function placesOf() {
	const places = []
	const add = (name, files, own) => {
		const byFile = files.filter((path) => CODE.test(path) || path.endsWith('.md')).map((path) => [relative(root, path), wordsOf(path)])
		places.push({ name, own, byFile })
	}
	const apps = join(root, 'apps')
	for (const app of readdirSync(apps)) {
		if (app === 'my-game' || app === 'demo' || !statSync(join(apps, app)).isDirectory()) continue
		add(
			`apps/${app}`,
			// (the app made to hand out, `npm run package`, is not the app's code)
			filesOf(join(apps, app), (path) => path === join(apps, app, 'out'))
		)
	}
	add(
		'packages/create',
		filesOf(join(root, 'packages/create'), (path) => path.endsWith('tests'))
	)
	add('install-test checks', filesOf(join(root, 'scripts/install-test/checks')))
	add(
		'docs',
		filesOf(join(root, 'docs'), (path) => ['api', 'plans', 'public', 'screenshots'].some((folder) => path === join(root, 'docs', folder)))
	)
	for (const name of PACKAGES) add(`packages/${name}/src`, filesOf(join(root, 'packages', name, 'src')), name)
	return places
}

/** What an entry is called in its report's file: `index` for the package itself */
const entryOf = (file) => (file === 'index' ? '.' : `./${file}`)

/**
 * A report's top-level declarations: the name, its release tag, whether the entry exports it, and the text of its
 * block (overloads joined). A re-export of another package's name (`export { X }` of the editor's) is that package's
 */
function readReport(path) {
	const text = readFileSync(path, 'utf8')
	const code = text.slice(text.indexOf('```ts') + 5, text.lastIndexOf('```'))
	const declarations = new Map()
	const reexported = new Set()
	const exports = []
	let tag
	let current
	for (const line of code.split('\n')) {
		const tagged = line.match(/^\/\/ @(beta|public|alpha|internal)\b/)
		if (tagged) {
			tag = tagged[1]
			continue
		}
		const again = line.match(/^export \{ (?:(\w+) as )?(\w+) \}/)
		if (again) {
			exports.push({ local: again[1] ?? again[2], as: again[2] })
			current = undefined
			continue
		}
		const start = line.match(/^(export )?(?:declare )?(?:abstract )?(?:function|class|interface|type|const|let|enum|namespace) (\w+)/)
		if (start) {
			const [, exported, name] = start
			const known = declarations.get(name)
			current = known ?? { name, tag, exported: !!exported, block: '' }
			if (exported) current.exported = true
			if (!known) declarations.set(name, current)
			tag = undefined
		}
		if (current && !line.startsWith('import ')) current.block += `${line}\n`
	}
	// `export { X }` of a declaration of this report exports it (a namespace, or one renamed: `Range_2 as Range`); of none,
	// it is another package's name given again (the editor's of the client's)
	for (const { local, as } of exports) {
		const declaration = declarations.get(local)
		if (!declaration) reexported.add(as)
		else {
			declaration.exported = true
			declaration.as = as
		}
	}
	// a namespace's members go with it (`export { a, b }` inside `declare namespace x {`): kept where it is, cut with it
	for (const declaration of declarations.values()) {
		const members = declaration.block.match(/^declare namespace \w+ \{\s*export \{([^}]*)\}/)
		if (!members) continue
		// given by its entry, though the report may not say so (the client's `export * as groundTextures`)
		declaration.exported = true
		for (const member of members[1].split(/[\s,]+/).filter(Boolean))
			if (declarations.get(member)) declarations.get(member).namespace = declaration.name
	}
	return { declarations, reexported }
}

const reports = []
for (const name of PACKAGES) {
	const folder = join(root, 'packages', name, 'api')
	for (const file of readdirSync(folder).filter((file) => file.endsWith('.api.md')))
		reports.push({ package: name, entry: entryOf(file.replace('.api.md', '')), ...readReport(join(folder, file)) })
}

const places = placesOf()
/** Where a name is named outside its own package: the files */
function usesOf(name, own) {
	const found = []
	for (const place of places) {
		if (place.own === own) continue
		for (const [file, words] of place.byFile) if (words.has(name)) found.push(file)
	}
	return found
}

// every declaration of the reports, once a package: its entries, its tag, and whether anything outside names it. One the
// entries do not export (a type a signature names, which API Extractor lists beside it) is never proposed, but what
// its declaration names stays where it is kept
const names = new Map()
for (const report of reports) {
	for (const declaration of report.declarations.values()) {
		// one name may be two declarations of one package (the computer player's `Purse`, the main entry's): told by their text
		const key = `${report.package}:${declaration.name}:${declaration.block}`
		const known = names.get(key) ?? {
			package: report.package,
			name: declaration.name,
			tag: declaration.tag,
			as: declaration.as,
			namespace: declaration.namespace,
			exported: false,
			entries: [],
			blocks: [declaration.block]
		}
		if (declaration.exported) {
			known.exported = true
			known.entries.push(report.entry)
		}
		names.set(key, known)
	}
}
for (const entry of names.values()) {
	// a report renames the second of two declarations of one name (`ColorRow_2`): the code names it by its own
	entry.source = entry.as ?? entry.name.replace(/_\d+$/, '')
	entry.uses = entry.tag === 'internal' || !entry.exported ? [] : usesOf(entry.source, entry.package)
	// what the review keeps (`KEPT`) is kept as what is used is: and what its declaration names with it
	entry.byHand = entry.exported && entry.tag !== 'internal' && !entry.uses.length && kept[entry.package].has(entry.source)
	entry.kept = entry.tag !== 'internal' && (entry.uses.length > 0 || entry.byHand)
}

/** The names a declaration's block gives in code: not in its doc comments or strings, nor its members of `@internal` */
const namedIn = (block) =>
	block
		.replace(/^[ \t]+\/\/ @internal\b.*\n.*\n/gm, '')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/\/\/.*$/gm, '')
		.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '')
		.match(/[A-Za-z_$][\w$]*/g) ?? []

// what a kept declaration names stays too, till nothing more is kept
const proposed = () => [...names.values()].filter((entry) => entry.exported && entry.tag !== 'internal' && !entry.kept)
let named = new Map()
for (let changed = true; changed;) {
	changed = false
	named = new Map()
	for (const entry of names.values()) {
		if (!entry.kept) continue
		for (const block of entry.blocks)
			for (const word of namedIn(block)) {
				if (word === entry.name) continue
				const by = named.get(word) ?? []
				if (!by.includes(entry)) by.push(entry)
				named.set(word, by)
			}
	}
	for (const entry of names.values()) {
		if (entry.kept || entry.tag === 'internal' || !named.has(entry.name)) continue
		entry.kept = true
		entry.keptBy = named.get(entry.name)[0].name
		changed = true
	}
}

// E13: what the computer player's entry gives is not on the main one, but the main entry's own types
const both = [...names.values()].filter(
	(entry) =>
		entry.package === 'engine' && entry.exported && entry.entries.includes('./ai') && entry.entries.includes('.') && !AI_ON_MAIN.has(entry.name)
)

if (why) {
	for (const entry of [...names.values()].filter((entry) => entry.name === why)) {
		const where = entry.uses.length
			? `used in ${entry.uses.slice(0, 8).join(', ')}${entry.uses.length > 8 ? ` and ${entry.uses.length - 8} more` : ''}`
			: 'used nowhere outside'
		console.log(
			`${entry.package} ${entry.entries.join(' ')} ${entry.name} (@${entry.tag}): ${where}${entry.keptBy ? `; kept by ${entry.keptBy}, whose declaration names it` : ''}`
		)
	}
	process.exit(0)
}

const cut = {}
for (const entry of proposed()) {
	if (only && entry.package !== only) continue
	const entries = (cut[entry.package] ??= {})
	;(entries[entry.entries.join(' ')] ??= []).push(entry.blocks[0].startsWith('declare namespace') ? `${entry.source} (namespace)` : entry.source)
}
if (json) console.log(JSON.stringify(cut, null, '\t'))
else {
	for (const name of PACKAGES) {
		if (only && name !== only) continue
		const all = [...names.values()].filter((entry) => entry.package === name && entry.exported)
		const entries = cut[name] ?? {}
		const count = Object.values(entries).flat().length
		const internal = all.filter((entry) => entry.tag === 'internal').length
		const byHand = all.filter((entry) => entry.byHand).length
		console.log(
			`\n@v12-engine/${name}: ${count} of ${all.length} names proposed @internal (${internal} are already; ${byHand} named nowhere kept by the review)`
		)
		for (const [entry, list] of Object.entries(entries)) console.log(`  ${entry}: ${list.sort().join(', ')}`)
	}
}
// an `@internal` name a kept declaration of its package names: gone from the published types, where its user still
// reads it (a run fails on one). But for one the client's `./internal` alone names, whose types are published whole
// (what the packages use of each other)
const UNTRIMMED = './internal'
const reachedBy = (entry) => (named.get(entry.name) ?? []).filter((by) => by.package === entry.package && by.entries.some((at) => at !== UNTRIMMED))
const reached = [...names.values()].filter((entry) => entry.tag === 'internal' && reachedBy(entry).length && (!only || entry.package === only))
if (reached.length) {
	console.error(
		`\n@internal, but named by a kept declaration (made @beta, or the member naming it @internal too): ${reached.map((entry) => `${entry.package} ${entry.name} (by ${reachedBy(entry)[0].name})`).join(', ')}`
	)
	process.exitCode = 1
}
if (both.length) {
	console.error(
		`\nOn both @v12-engine/engine and @v12-engine/engine/ai (E13: the main entry gives only ${[...AI_ON_MAIN].join(', ')}): ${both.map((entry) => entry.name).join(', ')}`
	)
	process.exitCode = 1
}
