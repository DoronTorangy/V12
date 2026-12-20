/**
 * Who may import whom, over the whole repository (X2, from the example's architecture test). The layers, from the bottom:
 *
 * - engine:  the simulation (`packages/engine`). Imports nothing of the others, and nothing that draws. Its server
 *            (`packages/engine/src/server`) is part of it, and runs in Node.
 * - client:  draws a game and takes input (`packages/client/src/client`). Uses the engine by its name only.
 * - app:     the rest of the client package: the HUD and the kit (`packages/client/src/ui`), an app of scenes
 *            (`packages/client/src/app`), and what the package gives by name (`packages/client/src/api`). It may reach into the client.
 * - editor:  the map editor, a package of its own (`packages/editor`). The client and the engine by their names only.
 * - game:    the rules of a game of the example (`apps/example/src/games/<name>`), and a starter's (`rules.ts` and the
 *            folder of its game). The engine by its name only. Runs wherever the simulation runs, a server included, so
 *            it draws nothing either.
 * - view:    how a game looks and sounds (`games/<name>/view`), and the game put together from the two
 *            (`games/<name>/game.ts`). The engine and the client by their names, and the rules of its own game.
 * - example: the example app around its games: its scenes, its pages, its server (`apps/example/src`).
 *
 * Inside a package, files import each other by path. Between packages, only by the packages' names (`@v12-engine/engine`,
 * `@v12-engine/client` and what each gives under its name): what is not given there is nobody else's business.
 */
import { existsSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import {
	byPath,
	CLIENT,
	EDITOR,
	ENGINE,
	EXAMPLE,
	files,
	gamesRules,
	importsOf,
	outside,
	read,
	ROOT,
	rule,
	STARTERS,
	targetOf,
	withoutComments
} from './shared.mjs'

/** The layer of a file, by its path from the root; none for what is in no layer */
export function layerOf(file) {
	if (file.startsWith(`${ENGINE}/`)) return 'engine'
	// the client's own parts and its views on the renderer, one layer: what the HUD, the editor and the app reach into
	if (file.startsWith(`${CLIENT}/client/`) || file.startsWith(`${CLIENT}/lite/`)) return 'client'
	if (file.startsWith(`${CLIENT}/`)) return 'app'
	if (file.startsWith(`${EDITOR}/`)) return 'editor'
	const game = new RegExp(`^${EXAMPLE}/games/([^/]+)/(view/|game\\.ts$)?`).exec(file)
	if (game) return game[2] ? `view:${game[1]}` : `game:${game[1]}`
	if (file.startsWith(`${EXAMPLE}/`)) return 'example'
	return null
}

/** Whether a file of one layer may import a file of another by its path */
export function mayReach(from, to) {
	if (from === to) return true
	// a game's looks know its own rules (the ids of its units, the timing of its abilities)
	if (from.startsWith('view:') && to === `game:${from.slice(5)}`) return true
	// the HUD, the editor and the app of scenes are the client's own, and reach into it
	if (from === 'app') return to === 'client'
	// the example puts its games together with their looks
	if (from === 'example') return to.startsWith('game:') || to.startsWith('view:')
	return false
}

/** Which of the library's names a layer may import */
export function mayUse(from, name) {
	// a package does not import itself by its name: inside it, files go by path
	if (name.startsWith('@v12-engine/engine')) {
		if (from === 'engine') return false
		// a server is not for the rules of a game, nor for what is on a screen
		if (name === '@v12-engine/engine/server') return from === 'example'
		return true
	}
	if (name.startsWith('@v12-engine/client')) return from === 'example' || from === 'editor' || from.startsWith('view:')
	// the map editor is the example's to put on a page: nothing of the library, nor a game's looks, knows of it
	if (name.startsWith('@v12-engine/editor')) return from === 'example'
	return true
}

/** Packages that draw or need a page: not for anything that has to run on a server */
const DRAWS = /^(@babylonjs|solid-js|@solid-primitives|@ark-ui|@tailwindcss)/

/** What a file imports that its layer may not: a line each */
export function checkImports(file, source = read(file), from = layerOf(file)) {
	if (!from) return []
	const problems = []
	for (const spec of importsOf(source)) {
		if (byPath(spec)) {
			// what is not source has no layer: a stylesheet, a map file
			if (!/(\.tsx?)?$/.test(spec) || /\.(css|json)$/.test(spec)) continue
			const target = targetOf(file, spec)
			const to = layerOf(target.endsWith('.ts') || target.endsWith('.tsx') ? target : `${target}/`)
			if (to && !mayReach(from, to)) problems.push(`${file} (${from}) imports ${spec} (${to})`)
		} else if (spec.startsWith('@v12-engine/')) {
			if (!mayUse(from, spec)) problems.push(`${file} (${from}) uses ${spec}`)
		} else if ((from === 'engine' || from.startsWith('game:')) && DRAWS.test(spec)) {
			problems.push(`${file} (${from}) imports ${spec}, which needs a screen`)
		}
	}
	return problems
}

const SOURCES = [ENGINE, CLIENT, EDITOR, EXAMPLE]

/** What reads every file of a list for a pattern it may not have: `<file> <says>` for each that has it */
const none = (list, pattern, says) => list.filter((file) => pattern.test(read(file))).map((file) => `${file} ${says}`)

/** The starters' rules: the game layer of a project made with `npm create @v12-engine` */
const startersRules = () => gamesRules().filter((file) => file.startsWith(`${STARTERS}/`))

/*
 * The editor's own panels on the API (editor-panels G1): each is written with what a game's panel can use, so that what
 * the API lacks shows, and is added to it. A panel, and the files that are its own parts (imported by it alone), may
 * import what `@v12-engine/editor` gives (`packages/editor/src/index.ts`, by name, from the module it is
 * given from), the kit, Solid, Babylon and the engine; and its own parts. Nothing else of the library.
 */

/** The editor's own panels, each with the files that are its own parts */
export const PANELS = Object.fromEntries(
	Object.entries({
		hierarchy: ['Outliner.tsx', 'OutlinerRows.tsx', 'Played.tsx', 'PlayedGrass.tsx'],
		// `DecalFields.tsx` (the decals' palette words and the Inspector's decal) is a part of Place and of the Inspector both
		place: ['PlacePanel.tsx', 'Thumb.tsx', 'DecalFields.tsx'],
		drawers: ['DrawerPanels.tsx', 'FoliageMetrics.tsx'],
		cinematic: ['CinematicPanel.tsx'],
		// `ModelSplit.tsx` (the Split dialog) is a part of Content and of the Inspector both
		content: ['Content.tsx', 'ModelSplit.tsx'],
		assets: [
			'AssetsPanel.tsx',
			'AssetsToolbar.tsx',
			'AssetsTree.tsx',
			'AssetsGrid.tsx',
			'AssetDetails.tsx',
			'AssetsMany.tsx',
			'AssetsImportBar.tsx',
			'Sound.tsx',
			'ModelSplit.tsx'
		],
		terrain: [
			'TerrainPanel.tsx',
			'BrushPanel.tsx',
			'IconTile.tsx',
			'CellLayerLook.tsx',
			'TerrainRulesFold.tsx',
			'FoliageStyles.tsx',
			'FoliageGameplay.tsx',
			// the Grass and bushes fold's groups, a file each
			...[
				'lookRows',
				'Presets',
				'Preview',
				'DrawnAs',
				'Shape',
				'Size',
				'Rotation',
				'Colour',
				'Placing',
				'Wind',
				'Walked',
				'Light',
				'Distance',
				'Ruined',
				'Fire',
				'SoundLeaves'
			].map((part) => `foliage/${part}.tsx`)
		],
		markers: ['MarkersPanel.tsx', 'MarkerPanels.tsx', 'Measures.tsx', 'LightFields.tsx'],
		select: ['SelectPanel.tsx'],
		map: ['MapPanel.tsx', 'SizePanel.tsx', 'Chances.tsx', 'ComputerSetup.tsx', 'AiFields.tsx'],
		look: [
			'LookPanel.tsx',
			'LookRows.tsx',
			'AreaList.tsx',
			'SkyAndMist.tsx',
			'WeatherSection.tsx',
			'CloudLayerSection.tsx',
			'PresetSection.tsx',
			'QualitySection.tsx',
			'PingsSection.tsx',
			'PingFields.tsx',
			'WaterfallsSection.tsx',
			'GroundEditor.tsx',
			'GroundLayers.tsx',
			'CliffShapeEditor.tsx'
		],
		data: ['DataPanel.tsx', 'TechTree.tsx', 'techLayout.ts', 'RaceAi.tsx', 'AiFields.tsx', 'DataLists.tsx', 'ItemTree.tsx'],
		objectives: ['ObjectivesPanel.tsx'],
		// `PortraitPreview.tsx` (a portrait drawn as the game does, a line's speaker talking) is a part of Rules and of the Inspector both
		rules: ['RulesPanel.tsx', 'RuleCondition.tsx', 'RuleActions.tsx', 'PortraitPreview.tsx'],
		sounds: ['SoundsPanel.tsx'],
		campaign: ['CampaignPanel.tsx'],
		languages: ['LanguagesPanel.tsx'],
		statistics: ['StatisticsPanel.tsx'],
		fx: [
			'FxPanel.tsx',
			'FxBar.tsx',
			'FxStage.tsx',
			'FxDetails.tsx',
			'FxTimeline.tsx',
			'FxKnobs.tsx',
			'FxParts.tsx',
			'FxCurves.tsx',
			'FxOver.tsx',
			'MapEffectPanels.tsx'
		],
		unitHud: ['UnitHudPanel.tsx', 'UnitHudKnobs.tsx', 'UnitHudPlates.tsx', 'UnitHudFields.tsx', 'UnitHudWidgetFields.tsx'],
		floats: ['FloatsPanel.tsx', 'FloatsStage.tsx', 'FloatsRows.tsx', 'FloatsLook.tsx', 'FloatsLife.tsx', 'FloatsMotions.tsx'],
		inspector: [
			'Inspector.tsx',
			'MapOrders.tsx',
			'SelectionPanel.tsx',
			'SelectionObject.tsx',
			'SelectionActions.tsx',
			'ModelView.tsx',
			'ModelViewTabs.tsx',
			'ModelViewFacts.tsx',
			'ModelDetail.tsx',
			'LookTabs.tsx',
			'LookAssetTabs.tsx',
			'AttackTab.tsx',
			'PortraitTab.tsx',
			'PortraitPreview.tsx',
			'detailLevels.ts',
			'ModelSplit.tsx',
			'DecalFields.tsx'
		]
	}).map(([panel, own]) => [panel, own.map((file) => `${EDITOR}/ui/${file}`)])
)

/** A module's key: its path from the repository's root, with no extension nor `/index` */
const keyOf = (path) =>
	normalize(path)
		.split('\\')
		.join('/')
		.replace(/\.(tsx?|js)$/, '')
		.replace(/\/index$/, '')

/** What the client gives the map editor alone, by its name */
const INTERNAL = '@v12-engine/client/internal'

/** The file of a module's key */
const fileOf = (key) =>
	key === INTERNAL
		? `${CLIENT}/api/internal.ts`
		: [`${key}.ts`, `${key}.tsx`, `${key}/index.ts`, `${key}/index.tsx`].find((file) => existsSync(join(ROOT, file)))

/** Where a module named in a file is, by its key: by its path, or the client's name for it (`@v12-engine/client/internal`) */
const keyFrom = (file, spec) => (byPath(spec) ? keyOf(targetOf(file, spec)) : spec)

/**
 * What a source gives of other modules: by the module's path, its names (as they are there) or everything, and the
 * name it gives a whole module under (`export * as x`)
 */
function reExports(source) {
	const out = []
	for (const match of source.matchAll(/export\s+(?:type\s+)?(?:\*(?:\s+as\s+(\w+))?|\{([^}]*)\})\s+from\s+'([.#][^']*|@v12-engine\/client[^']*)'/g))
		out.push([
			match[3],
			match[2] === undefined
				? 'all'
				: match[2]
						.split(',')
						.map(
							(part) =>
								part
									.trim()
									.replace(/^type\s+/, '')
									.split(/\s+as\s+/)[0]
						)
						.filter(Boolean),
			match[1]
		])
	return out
}

/** The names an import takes: `{ a, type B, c as d }`, a default, or `* as x` */
function clauseNames(clause) {
	const names = []
	const braces = /\{([^}]*)\}/.exec(clause)
	if (braces)
		names.push(
			...braces[1]
				.split(',')
				.map(
					(part) =>
						part
							.trim()
							.replace(/^type\s+/, '')
							.split(/\s+as\s+/)[0]
				)
				.filter(Boolean)
		)
	const rest = clause
		.replace(/\{[^}]*\}/, '')
		.replace(/,/g, ' ')
		.trim()
	if (rest.startsWith('* as')) names.push(rest)
	else if (rest) names.push(`default ${rest}`)
	return names
}

/** Made once a run, when first asked */
const once = (make) => {
	let made
	return () => (made ??= make())
}

/** What `@v12-engine/editor` gives, by the module each comes from: names, or everything a module has (`export *`) */
const editorApi = once(() => {
	const given = new Map()
	const add = (key, names, seen = new Set()) => {
		if (seen.has(key)) return
		seen.add(key)
		const had = given.get(key)
		if (had === 'all') return
		if (names === 'all') given.set(key, 'all')
		else given.set(key, new Set([...(had ?? []), ...names]))
		// what that module gives of another's, under the same names, is that other's
		const file = fileOf(key)
		if (!file) return
		for (const [spec, from, namespace] of reExports(read(file))) {
			const target = keyFrom(file, spec)
			// a module given as a namespace of its own (`export * as x`): all of it, where that name is given
			if (namespace) {
				if (names === 'all' || names.includes(namespace)) add(target, 'all', new Set(seen))
			} else if (from === 'all') add(target, names, seen)
			else {
				const wanted = names === 'all' ? from : from.filter((name) => names.includes(name))
				if (wanted.length) add(target, wanted, seen)
			}
		}
	}
	const api = `${EDITOR}/index.ts`
	// what it gives of the client's is by the client's names (`@v12-engine/client/internal`): keyed by them
	for (const [spec, names] of reExports(read(api))) add(keyFrom(api, spec), names)
	return given
})

/** Where each name of the client's internal entry comes from, by its module's key */
const internalFrom = once(() => {
	const file = `${CLIENT}/api/internal.ts`
	const from = new Map()
	for (const [spec, names] of reExports(read(file))) if (names !== 'all') for (const name of names) from.set(name, keyFrom(file, spec))
	return from
})

/** Whether the editor gives a game a name of the client's internal entry: by that name, or with the whole of its module */
function givenOn(name) {
	const by = editorApi().get(INTERNAL)
	if (by === 'all' || by?.has(name)) return true
	const module = internalFrom().get(name)
	const given = module && editorApi().get(module)
	return given === 'all' || !!(given && given.has(name))
}

/** What a panel's file imports that a game could not: `<import>: <name>`, or the package's name */
export function checkPanelSource(panel, file, source = read(file)) {
	const own = new Set((PANELS[panel] ?? []).map(keyOf))
	const problems = []
	for (const match of source.matchAll(/import\s+(?:type\s+)?([\s\S]*?)\s+from\s+'([^']+)'/g)) {
		const [, clause, spec] = match
		if (!byPath(spec)) {
			// what a game has of the client's (its entries); of what the client gives the editor alone, what the editor gives on
			if (spec === INTERNAL) {
				for (const name of clauseNames(clause)) if (!givenOn(name)) problems.push(`${spec}: ${name}`)
			} else if (
				!/^(solid-js|@solid-primitives\/|@v12-engine\/engine|@v12-engine\/render|@v12-engine\/client(\/(kit|hud|debug|app|campaign-worker|looks-file|common|lite|lite-views))?$)/.test(
					spec
				)
			)
				problems.push(spec)
			continue
		}
		const target = keyOf(targetOf(file, spec))
		// the panel's own parts
		if (own.has(target)) continue
		const given = editorApi().get(target)
		for (const name of clauseNames(clause))
			if (given !== 'all' && !(name.startsWith('* as') ? false : given?.has(name))) problems.push(`${spec}: ${name}`)
	}
	return problems
}

/*
 * The melee brain on the public kit (AI plan D3): every file of `ai/melee` imports only what `@v12-engine/engine/ai`
 * (`packages/engine/src/ai/index.ts`) or `@v12-engine/engine` (`packages/engine/src/index.ts`) gives by name, from the
 * module it is given from, and its own folder. What the melee brain needs that the kit lacks is added to the kit
 */

/** What the two entry points give, by the module each name comes from: names, or everything a module has */
const enginePublic = once(() => {
	const given = new Map()
	const add = (key, names, seen = new Set()) => {
		if (seen.has(key)) return
		seen.add(key)
		const had = given.get(key)
		if (had === 'all') return
		if (names === 'all') given.set(key, 'all')
		else given.set(key, new Set([...(had ?? []), ...names]))
		const file = fileOf(key)
		if (!file) return
		for (const [spec, from] of reExports(read(file))) {
			const target = keyOf(targetOf(file, spec))
			if (from === 'all') add(target, names, seen)
			else {
				const wanted = names === 'all' ? from : from.filter((name) => names.includes(name))
				if (wanted.length) add(target, wanted, seen)
			}
		}
	}
	for (const entry of [`${ENGINE}/index.ts`, `${ENGINE}/ai/index.ts`])
		for (const [spec, names] of reExports(read(entry))) add(keyOf(join(dirname(entry), spec)), names)
	return given
})

/** What a file of the melee brain imports that the kit does not give: `<import>: <name>`, or the package's name */
export function checkMeleeSource(file, source = read(file)) {
	const problems = []
	for (const match of source.matchAll(/import\s+(?:type\s+)?([\s\S]*?)\s+from\s+'([^']+)'/g)) {
		const [, clause, spec] = match
		if (!byPath(spec)) {
			problems.push(spec)
			continue
		}
		const target = keyOf(targetOf(file, spec))
		// its own folder
		if (target.startsWith(`${ENGINE}/ai/melee/`)) continue
		const given = enginePublic().get(target)
		for (const name of clauseNames(clause)) if (given !== 'all' && !given?.has(name)) problems.push(`${spec}: ${name}`)
	}
	return problems
}

/** The small sums the engine writes once (`smoothstep`, `lerp`, `clamp`: master plan HA3), and where one may be again */
export const SUMS_AGAIN = /\b(?:const|function)\s+(smooth(?:step)?|lerp|clamp)\b\s*(?:=|\()/

export const rules = [
	rule('every import goes the way the layers allow', () => SOURCES.flatMap(files).flatMap((file) => checkImports(file))),

	rule('a starter’s rules import the engine by its name only, and nothing that needs a screen: they run on its server too', () =>
		startersRules().flatMap((file) => checkImports(file, read(file), 'game:starter'))
	),

	rule('a package reaches another by its name only, never by a path out of its own folder', () => {
		const problems = []
		for (const [folder, sources] of [
			['packages/engine', [ENGINE]],
			['packages/client', [CLIENT, 'packages/client/plugin']],
			['packages/editor', [EDITOR, 'packages/editor/plugin']],
			['apps/example', [EXAMPLE]],
			// the desktop example is a project of its own, as one that installed the packages is
			['apps/desktop', ['apps/desktop/src']],
			['apps/gallery', ['apps/gallery/src']]
		])
			for (const file of sources.flatMap(files))
				for (const spec of importsOf(read(file))) if (byPath(spec) && outside(folder, targetOf(file, spec))) problems.push(`${file} imports ${spec}`)
		// a starter is a project of its own: it reaches nothing of the repository by a path
		for (const starter of files(STARTERS))
			for (const spec of importsOf(read(starter)))
				if (spec.startsWith('.') && outside(starter.split('/').slice(0, 4).join('/'), targetOf(starter, spec)))
					problems.push(`${starter} imports ${spec}`)
		return problems
	}),

	rule("the engine's core imports no pack: a pack builds on the core, which knows only the shape of one (packs/pack.ts) (E3)", () =>
		corePackImports().map(({ file, spec }) => `${file} imports ${spec}`)
	),

	rule('the engine knows nothing about rendering or the page', () => none(files(ENGINE), /\bdocument\.|\bwindow\./, 'names the page')),

	rule('the small sums are written once, in the engine (`smoothstep`, `lerp`, `clamp`: master plan HA3)', () => {
		// what makes ground textures runs in a worker that loads nothing of the engine: it keeps its own
		const own = new Set([`${ENGINE}/math.ts`, `${CLIENT}/client/groundTextures.ts`])
		return SOURCES.flatMap(files).flatMap((file) => {
			const name = own.has(file) ? undefined : withoutComments(read(file)).match(SUMS_AGAIN)?.[1]
			return name ? [`${file} writes its own ${name}`] : []
		})
	}),

	rule('the computer player’s kit never takes the world: it plays from a seat, under its fog (AI plan)', () => {
		// the seat itself is the one place that touches the world, and a seat over a worker's port; the melee player's old seat (deprecated)
		const seats = new Set([`${ENGINE}/ai/computer.ts`, `${ENGINE}/ai/worker.ts`, `${ENGINE}/ai/melee/seat.ts`])
		return files(`${ENGINE}/ai`)
			.filter((file) => !seats.has(file))
			.flatMap((file) => [
				...importsOf(read(file))
					.filter((spec) => /\/world$/.test(spec))
					.map((spec) => `${file} imports ${spec}`),
				...(/\bWorld\b/.test(read(file)) ? [`${file} names World`] : [])
			])
	}),

	rule(
		'the melee brain is built on the public kit and nothing else: what it imports, `@v12-engine/engine/ai` or `@v12-engine/engine` gives (AI plan D3)',
		() => files(`${ENGINE}/ai/melee`).flatMap((file) => checkMeleeSource(file).map((what) => `${file}: ${what}`))
	),

	rule('the computer player’s kit reads the game through the view, never by walking the snapshot (AI plan A2)', () =>
		// the view is the one place that walks `Snapshot.entities`: everything else asks it
		none(
			files(`${ENGINE}/ai`).filter((file) => !file.endsWith('/view.ts')),
			/snapshot\.entities\.(filter|find|some|every|forEach|map)\b/,
			'walks the snapshot'
		)
	),

	rule('the server names nothing of the screen: it runs in Node', () =>
		files(`${ENGINE}/server`).flatMap((file) =>
			importsOf(read(file))
				.filter((spec) => /^@v12-engine\/client|^@babylonjs|^solid-js|^@solid-primitives/.test(spec))
				.map((spec) => `${file} imports ${spec}`)
		)
	),

	rule('the HUD and the map editor know no app of scenes: what they open is handed to them', () => {
		// but the editor's scene of an app (`editorScene`): the editor made a scene of the app, the app knowing nothing of it
		const bridge = `${EDITOR}/ui/editorScene.tsx`
		return [...files(EDITOR), ...files(`${CLIENT}/ui`), ...files(`${CLIENT}/client`)]
			.filter((file) => file !== bridge)
			.flatMap((file) =>
				importsOf(read(file))
					.filter((spec) => /\/app\/|\/app$/.test(spec))
					.map((spec) => `${file} imports ${spec}`)
			)
	}),

	rule('the HUD reads and acts through what is documented of the client, and nothing else (S20)', () =>
		// `HudClient` (`GameClient.forHud()`): what a game's own HUD can use too, and what the HUD hands on to a game's own
		// piece. A game's own code the client runs (a menu's line) is run by the client, given the whole of it. The debug
		// tools (`ui/debug`) are drawn by it, and given the same
		[...files(`${CLIENT}/ui/hud`), ...files(`${CLIENT}/ui/debug`), `${CLIENT}/ui/HeroHud.tsx`].flatMap((file) => [
			...(/\bGameClient\b/.test(read(file)) ? [`${file} names GameClient: the HUD is given a HudClient`] : []),
			...importsOf(read(file))
				.filter((spec) => /\/(GameClient|PlayerController)$/.test(spec))
				.map((spec) => `${file} imports ${spec}`)
		])
	),

	rule('nothing of the interface makes a client of what it was given: no cast to GameClient (U6)', () =>
		none(files(`${CLIENT}/ui`), /\bas (unknown as )?GameClient\b/, 'casts to GameClient')
	),

	rule('the client reaches the simulation through its session only', () => {
		// debug tools are the exception, and they say so; and so are what makes a world for a game played in the page,
		// before there is a client (`prepareGame`), what keeps one in the browser for it (`saveGame`), and what shares
		// one with a relay for others to watch (`GameShare`)
		const allowed = [
			`${CLIENT}/client/debug/NavDebug.ts`,
			`${CLIENT}/client/prepare.ts`,
			`${CLIENT}/client/saves.ts`,
			`${CLIENT}/client/screens/share.ts`
		]
		return none(
			[...files(`${CLIENT}/client`), ...files(`${CLIENT}/ui`), ...files(`${EDITOR}/ui`)].filter((file) => !allowed.includes(file)),
			/\btype World\b|\{ World\b|, World\b|\bEntity,|\btype Entity\b/,
			'names the world or its entities'
		)
	}),

	rule('the editor’s own panels are made of what a game can use: its API, the kit, Solid, Babylon and the engine (editor-panels G1)', () =>
		Object.entries(PANELS).flatMap(([panel, own]) => own.flatMap((file) => checkPanelSource(panel, file).map((what) => `${file}: ${what}`)))
	),

	rule(
		'a game (`createGame`) reaches its view only by `game.view(() => import(…))`: a server and a test take the game without the client (AP4)',
		() => gameRoots().flatMap((file) => checkLazyView(read(file)).map((what) => `${file}: ${what}`))
	)
]

/** The projects whose games are made with `createGame`: the starters, the example's games, the apps made from a starter */
const GAME_PROJECTS = [STARTERS, `${EXAMPLE}/games`, 'apps/gallery/src', 'apps/test-game/src', 'apps/desktop/src']

/** The files that make a game (`createGame`) or give one its view (`.view(`), and a starter's `game.ts`, whatever it says */
export const gameRoots = () =>
	GAME_PROJECTS.flatMap(files).filter((file) => {
		if (/\/(layers|tests)\//.test(file)) return false
		const code = withoutComments(read(file))
		return /\bcreateGame\(|\bgame\.view\(|Game\.view\(/.test(code) || (file.startsWith(`${STARTERS}/`) && /\/src\/game\.ts$/.test(file))
	})

/** What a file in the view's place: the client, the editor, a view's file or folder, the desktop shell's own */
const VIEWISH = /^@v12-engine\/(client|editor)(\/|$)|(^|\/)(view|desktop)(\/|\.tsx?$|$)/

/**
 * What a file that makes a game imports of its view other than by `game.view(() => import(…))`: a static import of the
 * client, the editor, a view's file or the desktop shell, or an import of anything as it runs outside a `.view(` call.
 * A line each
 */
export function checkLazyView(source) {
	const code = withoutComments(source)
	const problems = []
	for (const match of code.matchAll(/(?:\bfrom\s*|^\s*import\s+)['"]([^'"]+)['"]/gm))
		if (VIEWISH.test(match[1])) problems.push(`imports ${match[1]} as it loads: a view is fetched by \`game.view(() => import('…'))\``)
	for (const line of code.split('\n'))
		if (/\bimport\s*\(/.test(line) && !/\.view\(/.test(line)) problems.push(`fetches a module outside its view's loader: ${line.trim()}`)
	return problems
}

/**
 * Where the engine's core imports a pack (`packs/<name>/`): what the index exports and the fixture game turns on are
 * the two files that may
 */
export function corePackImports(sources = files(ENGINE), allowed = new Set([`${ENGINE}/index.ts`, `${ENGINE}/fixture.ts`])) {
	return sources
		.filter((file) => !file.startsWith(`${ENGINE}/packs/`) && !allowed.has(file))
		.flatMap((file) =>
			importsOf(read(file))
				.filter((spec) => byPath(spec))
				.filter((spec) => {
					const target = targetOf(file, spec)
					return target.startsWith(`${ENGINE}/packs/`) && !/\/packs\/pack(\.ts)?$/.test(target)
				})
				.map((spec) => ({ file, spec }))
		)
}
