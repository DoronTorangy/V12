/**
 * `apps/test-game`, the project inside the repository that a starter makes (decision 8, OG3): written by
 * `npm run install-test -- --write apps/test-game` from the create package, never by hand, and checked against it by
 * the create package's tests (`create.test.ts`), which fail when it drifts: the starter changed and the project not
 * made again.
 *
 * It is the starter made with every layer and the library read as it is written (`source`), as a project in `apps/` is.
 */
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// the library's version, what a project made by the create package asks for (the five packages are versioned as one)
const { version } = JSON.parse(await readFile(new URL('../../packages/create/package.json', import.meta.url), 'utf8'))

const repository = fileURLToPath(new URL('../..', import.meta.url))

/** How `apps/test-game` is made: the starter and its options, as `npm create @v12-engine` takes them */
export const TEST_GAME = { starter: 'empty', title: 'Test game', editor: true, server: 'single', tests: true, assets: true, source: true }

/**
 * `apps/gallery`, the same way, with what is the gallery's own besides: the starter made as the test game is (the empty
 * one, every layer), and then the files that make it the gallery (its rules, its look, its map in code, its tests, its turbo outputs and
 * the README) kept as they are, and the few lines of the starter's files that it changes (`patches`). Every other file
 * is the starter's, file for file, and the create package's tests fail when one drifts. `own` is a file's path, or a
 * folder's with a `/` at its end
 */
export const GALLERY = {
	options: { ...TEST_GAME, title: 'Asset gallery' },
	own: [
		'README.md',
		'public/',
		'src/gallery.ts',
		'src/maps/',
		'src/rules.ts',
		'src/look.ts',
		'src/view.ts',
		'turbo.json',
		'tests/gallery.test.ts',
		'tests/rules.test.ts'
	],
	patches: {
		// every file of the package in a build: the gallery names its models from the package's manifest, not one by one in code
		'vite.config.ts': [
			[
				'\t\tassetsPackage(),',
				"\t\t// every file of it in a build: the gallery names its models from the package's manifest, not one by one in code\n\t\tassetsPackage({ copy: 'all' }),"
			]
		]
	}
}

/**
 * `apps/desktop` (campaign plan SH2), the same way: the campaign starter, played in the page with nothing of a server's
 * or an editor's, with the `desktop` layer, which is the shell whole (FS2, Electron's since FS5): its main process
 * (`electron/`), what the page asks of it (`src/shell.ts`, `src/desktop.ts`), their tests. Its own are its test of the
 * campaign in the shell, the checks of the shell on a real Mac (`measure/`) and the README
 */
export const DESKTOP = {
	options: { starter: 'campaign', title: 'The Long Road', editor: false, server: 'none', tests: true, assets: true, desktop: true, source: true },
	own: ['README.md', 'measure/', 'tests/desktop.test.ts'],
	patches: {}
}

/**
 * `apps/examples`, the same way: the examples starter, every layer, the library read as it is written. Its examples are
 * changed in `packages/create/starters/examples` and made again; but one of its own, the Paladin's fight, which is
 * this repository's alone and changed where it is
 */
export const EXAMPLES = {
	options: { starter: 'examples', title: 'Examples', editor: true, server: 'single', tests: true, assets: true, source: true },
	// the Paladin's fight, this repository's alone (its characters and clips are Mixamo's, which the published starter
	// does not carry), and the docs' banner made of it: their folders, its models and its test, and the lines that list
	// them in the showcase category; and the
	// scripts that play every example in a browser (`scripts/lite.mjs`, the renderer migration's checklist)
	own: ['src/examples/showcase/paladin/', 'src/examples/showcase/banner/', 'public/models/paladin/', 'tests/paladin.test.ts', 'scripts/'],
	patches: {
		'src/examples/showcase/index.ts': [
			[
				"import { dragonExample, dragonRules } from './dragon/index'\n",
				"import { dragonExample, dragonRules } from './dragon/index'\nimport { paladinExample, paladinRules } from './paladin/index'\nimport { bannerExample, bannerRules } from './banner/index'\n"
			],
			[
				'\t\tdragonRules(game)\n',
				"\t\tdragonRules(game)\n\t\t// the Paladin's fight, this repository's own (`./paladin`)\n\t\tpaladinRules(game)\n\t\t// the docs' banner (`./banner`)\n\t\tbannerRules(game)\n"
			],
			['\t\tdragonExample,\n', '\t\tdragonExample,\n\t\tpaladinExample,\n\t\tbannerExample,\n']
		],
		'src/examples/showcase/looks.ts': [
			[
				"import { dragonLooks } from './dragon/looks'\n",
				"import { dragonLooks } from './dragon/looks'\nimport { paladinLooks } from './paladin/looks'\nimport { bannerLooks } from './banner/looks'\n"
			],
			['\t\tdragonLooks.view!({', '\t\tpaladinLooks.view!(dragonLooks.view!({'],
			[
				'\t\t\tfx: { ...view.fx, defs: { ...presetFx([...EFFECTS]), ...view.fx?.defs } }\n\t\t}),\n',
				'\t\t\tfx: { ...view.fx, defs: { ...presetFx([...EFFECTS]), ...view.fx?.defs } }\n\t\t})),\n'
			],
			['\t\t...dragonLooks.looks,\n', '\t\t...dragonLooks.looks,\n\t\t...paladinLooks.looks,\n\t\t...bannerLooks.looks,\n']
		]
	}
}

/**
 * `apps/test-game`, the same way: the empty starter, every layer, and its own besides, the repository's measuring scenes:
 * the 100 footmen field (the `footmen` scene, map and unit, the army command) and its two buttons, the parts merged or not
 * and 100 or 1000 footmen (`src/mergeToggle.ts`, `src/armyToggle.ts`), with the lines of the starter's files that add
 * them (`patches`, made from the files as they are: every other line of them is still the starter's)
 */
export const TEST_GAME_VARIANT = {
	options: TEST_GAME,
	// (and its check in a browser, `scripts/lite.mjs`: the renderer migration's)
	own: ['src/armyToggle.ts', 'src/mergeToggle.ts', 'scripts/'],
	patches: {
		'src/main.ts': [
			[
				" */\nimport { appScenes, sceneAsked, startApp } from '@v12-engine/client/app'\n",
				" */\nimport { appScenes, gameScene, sceneAsked, sceneRef, startApp } from '@v12-engine/client/app'\n"
			],
			[
				"import { game } from './game'\n",
				"import { game } from './game'\nimport { withArmyToggle } from './armyToggle'\nimport { withMergeToggle } from './mergeToggle'\n"
			],
			[
				"\tmenu: { description: 'A game made with V12.' },\n",
				"\tmenu: { description: 'A game made with V12.' },\n\t// a button for the army scene below, before the usual ones\n\thome: { buttons: [{ label: '100 footmen', scene: sceneRef('footmen') }] },\n"
			],
			[
				"\n/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`), made at the first texture: the page goes on while they are made */\n",
				"\n// 100 footmen on a field of their own (`armyField` in src/rules.ts): zoom in and pan to see units near the camera and in\n// view drawn with a skeleton each, the rest as copies of one mesh. Opens straight with `/?footmen`. A button over the map\n// switches whether the footmen's parts are merged into one mesh (`src/mergeToggle.ts`), with the draws a frame; another switches\n// between 100 and 1000 footmen (`src/armyToggle.ts`)\nscenes.push(\n\tgameScene({\n\t\tid: 'footmen',\n\t\tname: '100 footmen',\n\t\tgame,\n\t\tview: (view) => withArmyToggle(withMergeToggle(view, 'footman')),\n\t\tmap: () => game.loadMap('footmen'),\n\t\tonStart: game.toStart(),\n\t\texit: { label: 'Home', scene: sceneRef('home') }\n\t})\n)\n\n/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`), made at the first texture: the page goes on while they are made */\n"
			]
		],
		'src/rules.ts': [
			[
				" */\nimport { createGame, createMap, defineIds, type GameMap, hotGame, type IdOf, presetGenerator, presetTiles } from '@v12-engine/engine'\n",
				" */\nimport {\n\tcreateGame,\n\tcreateMap,\n\tdefineCommand,\n\tdefineIds,\n\ttype GameMap,\n\thotGame,\n\ttype IdOf,\n\toneOf,\n\ttype PlayerId,\n\tpresetGenerator,\n\tpresetTiles,\n\ttype Vec2,\n\ttype World\n} from '@v12-engine/engine'\n"
			],
			[
				"/** The ids of the game's unit types, named once: `UNIT.scout` everywhere else */\nexport const UNIT = defineIds('scout')\n",
				"/** The ids of the game's unit types, named once: `UNIT.scout` everywhere else */\nexport const UNIT = defineIds('scout', 'footman')\n"
			],
			[
				'\n/**\n * The maps of the game. There is one, made here in code: a flat field of 32 cells a side, a player with a start in its\n',
				"\ngame.unit({\n\tid: UNIT.footman,\n\tname: 'Footman',\n\tkind: 'unit',\n\tradius: 0.45,\n\tstats: { health: 480, attackDamage: 12, attackSpeed: 1.25, attackRange: 0.5, armor: 10, moveSpeed: 4.05 },\n\tsight: 10,\n\tattacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]\n})\n\n/**\n * The maps of the game. There is one, made here in code: a flat field of 32 cells a side, a player with a start in its\n"
			],
			[
				"// once the editor has saved the field: game.maps(mapsFrom({ './maps/field.vgmap.json': field }))\ngame.maps({ field: flatField() })\n",
				"// once the editor has saved the field: game.maps(mapsFrom({ './maps/field.vgmap.json': field }))\n/**\n * A wider field for an army: what the 100 footmen scene (`src/main.ts`) plays, to see how a crowd of units with a\n * model is drawn up close and far (copies of one mesh beyond 25 cells or off the screen, a skeleton each near and in\n * view)\n */\nfunction armyField(): GameMap {\n\tconst map = createMap({ name: 'Footmen', width: 64, depth: 64, players: 1, game: 'test-game', tileset: tiles.map((tile) => tile.id) })\n\tmap.players[0].start = { x: 32, z: 32 }\n\treturn map\n}\n\ngame.maps({ field: flatField(), footmen: armyField() })\n\n/** The army sizes the footmen scene switches between (`armyCommand`) */\nexport const ARMY_SIZES = ['100', '1000'] as const\n\n/** Footmen of a player in a square of ranks round a point, 1.5 apart: 100 is 10 by 10, 1000 is 32 by 32 (24 in the last rank) */\nfunction layArmy(world: World, owner: PlayerId, at: Vec2, count: number): void {\n\tconst side = Math.ceil(Math.sqrt(count))\n\tconst from = -((side - 1) * 1.5) / 2\n\tfor (let i = 0; i < count; i++) {\n\t\tconst row = Math.floor(i / side)\n\t\tconst column = i % side\n\t\tworld.spawn(UNIT.footman, { at: { x: at.x + from + column * 1.5, z: at.z + from + row * 1.5 }, owner })\n\t}\n}\n\n/**\n * The footmen scene's army made again at another size: the sender's footmen taken away, and as many as asked laid out\n * round the middle of the field (`src/armyToggle.ts` sends it). Only on the army field\n */\nexport const armyCommand = defineCommand('test.army', { count: oneOf(...ARMY_SIZES) }, (world, player, { count }) => {\n\tif (world.map?.name !== 'Footmen') return\n\tfor (const each of [...world.entities.values()])\n\t\tif (each.alive && each.owner === player && each.def.id === UNIT.footman) world.kill(each, undefined, false, 'removed')\n\tlayArmy(world, player, { x: world.terrain.width / 2, z: world.terrain.depth / 2 }, Number(count))\n})\ngame.command(armyCommand)\n"
			],
			[
				'\tfor (const player of map?.players ?? []) {\n\t\tif (player.start) world.spawn(UNIT.scout, { at: player.start, owner: player.id })\n',
				"\tfor (const player of map?.players ?? []) {\n\t\tif (!player.start) continue\n\t\tif (map?.name !== 'Footmen') {\n\t\t\tworld.spawn(UNIT.scout, { at: player.start, owner: player.id })\n\t\t\tcontinue\n\t\t}\n\t\t// the army field: 100 footmen in ranks of ten round the start (1000 with the scene's button, `armyCommand`)\n\t\tlayArmy(world, player.id, player.start, 100)\n"
			]
		],
		'src/view.ts': [
			[
				"import { type GameView, hotView, liteView, presetView, type UnitVisual } from '@v12-engine/client'\n",
				"import { type GameView, hotView, liteView, presetView, type UnitVisual } from '@v12-engine/client'\nimport { characters } from '@v12-engine/assets'\n"
			],
			[
				'\t\t\t\t]\n',
				"\t\t\t\t]\n\t\t\t},\n\t\t\t// the shared art's knight: drawn as copies of one mesh, its clips baked, beyond 25 cells or off the screen, with a\n\t\t\t// skeleton of its own nearer while it is in view (`UnitLook.baked` says otherwise). The shapes are what shows\n\t\t\t// until the model has loaded\n\t\t\tfootman: {\n\t\t\t\theight: 1.8,\n\t\t\t\tmodel: { src: characters.models.knight, scale: 0.7 },\n\t\t\t\tshapes: [\n\t\t\t\t\t{ shape: 'box', size: [0.62, 1, 0.42], offset: [0, 0.5, 0], color: 'team' },\n\t\t\t\t\t{ shape: 'sphere', size: [0.42, 0.42, 0.42], offset: [0, 1.22, 0], color: [0.75, 0.77, 0.8] }\n\t\t\t\t]\n"
			]
		]
	}
}

/** The variants of a project of the repository made from a starter, by the folder they are in (`apps/…`): the test game when none */
export const variantOf = (folder) =>
	/[\\/]gallery$/.test(folder) ? GALLERY : /[\\/]desktop$/.test(folder) ? DESKTOP : /[\\/]examples$/.test(folder) ? EXAMPLES : TEST_GAME_VARIANT

const isOwn = (own, path) => own.some((each) => (each.endsWith('/') ? path.startsWith(each) : path === each))

/** What is in a project folder and not of the starter's making: what a run of it leaves (installs, builds, turbo's logs, the app packaged and the shell's addon) */
const LEFT_BY_RUNS = new Set(['node_modules', 'dist', '.turbo', 'out', 'electron/presentation.node'])

/**
 * The files of the test game as the starter makes them for `folder` (a folder of the repository), by their paths in it:
 * made in a folder of the system's, with the way back to the repository written as it is from `folder`
 */
export async function testGameFiles(folder = join(repository, 'apps/test-game'), options = variantOf(folder).options) {
	const { createProject } = await import('../../packages/create/index.mjs')
	const scratch = await mkdtemp(join(tmpdir(), 'v12-test-game-'))
	try {
		// the folder's own name: the project's name and its game's id are taken from it
		const made = join(scratch, folder.split(sep).pop())
		await createProject(made, options)
		// the source layer's way to the repository's root, from where it was made, as it is from the folder
		const way = (from) => relative(from, repository).split(sep).join('/') || '.'
		const madeWay = way(made)
		const folderWay = way(resolve(folder))
		const files = new Map()
		for (const path of await filesIn(made)) {
			const bytes = await readFile(join(made, path))
			const text = bytes.toString('utf8')
			// what is not words (a starter's model, a picture) is kept as its bytes: read as words it would be written back broken
			if (!Buffer.from(text, 'utf8').equals(bytes)) files.set(path, bytes)
			else files.set(path, text.includes(madeWay) ? text.replaceAll(`${madeWay}/`, `${folderWay}/`) : text)
		}
		// the lines the project changes of the starter's files (one that is not there to change is the starter's change: say
		// so), in the file's own line endings: a checkout on Windows may have the starter's files with CRLF
		for (const [path, changes] of Object.entries(variantOf(folder).patches)) {
			let text = files.get(path)
			const eol = text?.includes('\r\n') ? '\r\n' : '\n'
			for (const [from, to] of changes.map((change) => change.map((lines) => lines.replaceAll('\n', eol)))) {
				if (text === undefined || !text.includes(from))
					throw new Error(`${path} of the starter has no longer the line ${JSON.stringify(from)} that ${folder} changes: see GALLERY.patches`)
				text = text.replace(from, () => to)
			}
			files.set(path, text)
		}
		return files
	} finally {
		await rm(scratch, { recursive: true, force: true })
	}
}

/**
 * Makes the test game again in `folder`: what was there of the starter's making and is no longer goes, what runs left
 * (installs, builds) and what is the project's own (`GALLERY.own`) stays. A file is written only where its words
 * changed, and none is taken away first: a dev server running on the folder never finds its config or a module gone
 * for a moment (and come back without its plugins, or reload every page for a file that is the same)
 */
export async function writeTestGame(folder = join(repository, 'apps/test-game'), options = variantOf(folder).options) {
	const { own } = variantOf(folder)
	const files = await testGameFiles(folder, options)
	for (const [path, text] of files) {
		if (isOwn(own, path)) continue
		const file = join(folder, path)
		if (existsSync(file) && (await sameAs(file, text))) continue
		await mkdir(dirname(file), { recursive: true })
		await writeFile(file, text)
	}
	if (existsSync(folder)) {
		for (const path of await filesIn(folder)) if (!isOwn(own, path) && !files.has(path)) await rm(join(folder, path), { force: true })
		await removeEmptyFolders(folder)
	}
	return [...files.keys()].filter((path) => !isOwn(own, path))
}

/** The folders of a project that have nothing in them, taken away (what the starter no longer makes may leave some) */
async function removeEmptyFolders(folder, under = '') {
	for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
		const path = under ? `${under}/${entry.name}` : entry.name
		if (!entry.isDirectory() || LEFT_BY_RUNS.has(path)) continue
		await removeEmptyFolders(folder, path)
		if (!(await readdir(join(folder, path))).length) await rm(join(folder, path), { recursive: true })
	}
}

/**
 * How the test game in `folder` differs from what the starter makes: the files missing, those it has that the starter
 * does not make, and those whose words differ. Nothing in each when it is as made. The project's own files
 * (`GALLERY.own`) are not the starter's to judge, but must be there
 */
export async function testGameDrift(folder = join(repository, 'apps/test-game'), options = variantOf(folder).options) {
	const { own } = variantOf(folder)
	const files = new Map([...(await testGameFiles(folder, options))].filter(([path]) => !isOwn(own, path)))
	const there = new Set(await filesIn(folder))
	const missing = [...files.keys()].filter((path) => !there.has(path))
	for (const each of own) if (![...there].some((path) => isOwn([each], path))) missing.push(each)
	const extra = [...there].filter((path) => !files.has(path) && !isOwn(own, path))
	// line endings apart: a checkout on Windows has the project's files with CRLF, and a package.json is written with LF
	const lf = (text) => text.replaceAll('\r\n', '\n')
	const changed = []
	for (const [path, content] of files) {
		if (!there.has(path)) continue
		const same = Buffer.isBuffer(content) ? await sameAs(join(folder, path), content) : lf(await readFile(join(folder, path), 'utf8')) === lf(content)
		if (!same) changed.push(path)
	}
	return { missing, extra, changed }
}

/** Whether a file holds what a starter's file does: its words, or its bytes for one that is not words */
async function sameAs(file, content) {
	return Buffer.isBuffer(content) ? (await readFile(file)).equals(content) : (await readFile(file, 'utf8')) === content
}

/** Every file in a folder, by its path in it with `/`, but what runs leave there */
async function filesIn(folder, under = '') {
	const out = []
	for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
		if (entry.name === '.DS_Store') continue
		const path = under ? `${under}/${entry.name}` : entry.name
		if (LEFT_BY_RUNS.has(path)) continue
		if (entry.isDirectory()) out.push(...(await filesIn(folder, path)))
		else out.push(path)
	}
	return out.sort()
}
