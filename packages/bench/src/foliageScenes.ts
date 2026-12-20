/**
 * The scenes grass and bushes are measured on (GRASS-PLAN GR2): the same cells, looks, walkers and camera every time,
 * from fixed seeds, for the frames scenario (`scripts/frames/scenarios/grass.mjs`, which imports this into the page),
 * the CPU bench (`bench/foliage.bench.ts`, in Node) and the browser specs that come later.
 *
 * Built on the API as it is: a style is a value of a layer's cells (`world.setCells`), drawn the same today whatever the
 * value, and a look is a `FoliageLook` a layer (`client.cellLayers.set(layer, foliage(look))`). The rows after GR2 add to
 * a scene (a style's look, the fire), they do not change what an earlier baseline measured: a new field of a scene is
 * one an older run did not have.
 *
 *   meadow   a 256 x 256 map, 60% of it tall grass in patches, the game's look of it (8 tufts a cell), thinned far off
 *   mixed    the meadow's grass in six styles (the values 1 to 6, each its own look since GR5), and two bush models in
 *            clumps over a second layer
 *   walkers  the meadow, and 200 footmen crossing the middle of it and back the whole time
 *   fire     a front burning across the meadow with the wind: the rules burn it (GR13: the CPU bench's fire tick and
 *            the determinism script's fire, on `foliageFireWorld`), the screen draws it (GR14: the frames scenario plays
 *            it in the example's melee with grass that burns, `FOLIAGE_FIRE_SCENE`, lit before the camera,
 *            `lightFoliageFront`)
 *   auto     a 256 x 256 map whose ground is 85% grass tiles, grass grown from them (`FoliageLook.on`, GR17) at its
 *            default density, no cell of the layer painted
 */
import { type CellLayerViewFactories, foliage, type FoliageLook } from '@v12-engine/client'
import {
	defineCellLayer,
	type FoliageFire,
	foliagePack,
	type GameMap,
	ignite,
	type MapEnvironment,
	type PlayerId,
	type PlayerInit,
	type Rules,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, testWorld } from '@v12-engine/engine/testing'

/** A scene's name, as `--scene` takes it */
export type FoliageSceneName = 'meadow' | 'mixed' | 'walkers' | 'fire' | 'auto'

/** A layer of a scene: which cells of it hold foliage, with which values, and how it is drawn */
export interface FoliageSceneLayer {
	/** The cell layer (`CellLayerDef.id`) of melee's: `bush`, or `blight` for a second one (melee has two) */
	layer: string
	/** The part of the map's cells it covers, 0 to 1: exactly so many, the highest of its noise */
	coverage: number
	/** The seed of its noise: another seed, other patches */
	seed: number
	/** How many cells across a patch is, about */
	patch: number
	/** How many styles it is painted with: the values 1 to `styles`, in patches of their own. 1 when left out */
	styles?: number
	/** How it is drawn: `foliage(look)` set on the layer */
	look: FoliageLook
}

/** The units that walk through a scene: footmen of the player, in a block, sent across and back without end */
export interface FoliageSceneWalkers {
	/** How many */
	count: number
	/** The unit type, of melee's */
	type: string
	/** The block's middle where they start, and the point they patrol to and back from */
	from: Vec2
	to: Vec2
}

/** What burns in a scene: the wind it burns in, and where it is set alight */
export interface FoliageSceneFire {
	/** The wind, as the map's environment says it (`MapWind`): degrees around from north (90 blows east, +x), strength 0 to 1 */
	wind: { around: number; strength: number }
	/** The column of cells set alight across the whole map at the start (`ignite`), at this x */
	x: number
	/** How many seconds a cell of its grass burns (`FoliageStyleDef.burns`) */
	burns: number
	/**
	 * Where the screen's run sets it alight (the frames scenario: `lightFoliageFront`): columns of cells at these x,
	 * from `z[0]` to `z[1]`, about where the camera looks, the wind blowing them east. Each round lit again five cells
	 * further on, into what has not burnt
	 */
	front: { x: readonly number[]; z: readonly [number, number] }
}

/** The ground's paint of a scene: `coverage` of its cells `tile` in patches (the highest of a noise), the rest `rest` */
export interface FoliageSceneTiles {
	tile: string
	rest: string
	coverage: number
	seed: number
	patch: number
}

/** A scene: the map's size, its layers, who walks in it, and whether it can be built on the code as it is */
export interface FoliageScene {
	name: FoliageSceneName
	/** What it is, for the report */
	about: string
	/** The map's cells each way */
	size: number
	layers: FoliageSceneLayer[]
	walkers?: FoliageSceneWalkers
	/** What burns in it, where it burns */
	fire?: FoliageSceneFire
	/** The ground's paint, where it says: the part of the map painted `tile` in patches, the rest `rest` (GR17: grass grown from it) */
	tiles?: FoliageSceneTiles
	/** Why it cannot be built yet, where it cannot: the frames scenario says so and measures nothing of it */
	notYet?: string
	/** The camera's distances of this scene over the others' (`FOLIAGE_CAMERA`): the fire's further out, to see its front whole */
	camera?: { distance?: number; farthest?: number }
}

/**
 * The look the meadow is drawn with: melee's tall grass as the game ships it (its code's colours and its
 * `cellLayers.json`: 2.9 tall, 8 tufts a cell, sway 3), thinned from 45 cells from the camera (past the middle of the view at the game's zoom, 32) to a quarter at 100. Kept
 * here, not read from the game, so that a change of the game's look does not move the baseline
 */
export const MEADOW_LOOK: FoliageLook = {
	color: [0.16, 0.36, 0.1],
	tip: [0.5, 0.68, 0.24],
	height: 2.9,
	density: 8,
	sway: 3,
	size: [1.2, 1.6],
	far: { from: 45, to: 100, keep: 0.25 }
}

/** The bushes of `mixed`: two of the forest's models, one a half as often, under a cell each in clumps */
export const BUSH_LOOK: FoliageLook = {
	models: [{ src: 'forest/bush_common.glb' }, { src: 'forest/bush_common_flowers.glb', weight: 0.5 }],
	density: 0.7,
	height: 1.6
}

const MEADOW: FoliageSceneLayer = { layer: 'bush', coverage: 0.6, seed: 2611, patch: 14, look: MEADOW_LOOK }

/**
 * The look of `mixed`'s grass (GR5): the meadow's, and five more styles of the same shape over it, each its own height,
 * colours, sizes, turn, thickness and light. All of one shape, so one mesh a chunk whatever the styles: what a style
 * costs is its numbers in the copies and the style table, not a draw call
 */
export const MIXED_LOOK: FoliageLook = {
	...MEADOW_LOOK,
	styles: {
		2: { height: 3.6, colors: { tip: [0.62, 0.66, 0.3], vary: 0.2, patches: { scale: 10, amount: 0.5, to: [0.7, 0.6, 0.3] } } },
		3: { height: 2.2, density: 10, sizes: { each: [0.9, 1.4], width: [0.8, 1.3] }, colors: { tip: [0.4, 0.62, 0.22], hue: 0.05 } },
		4: { rotation: { lean: 18, leanTo: 'wind' }, colors: { stops: [{ at: 0.5, color: [0.4, 0.55, 0.2] }], tip: [0.66, 0.7, 0.32] } },
		5: { placing: { clump: { scale: 6, amount: 0.6 } }, sizes: { noise: { amount: 0.3 } }, light: { translucency: 0.5, specular: 0.2 } },
		6: {
			height: 1.8,
			density: 6,
			colors: { tip: [0.72, 0.62, 0.3], dry: { to: [0.6, 0.5, 0.3], amount: 0.3 }, saturation: 0.2 },
			light: { footFade: 0.2 }
		}
	}
}

/**
 * The look of `auto` (GR17): the meadow's, grown from the ground's grass tiles (`on`) at what that grows at when it says
 * nothing more (a tuft a cell, 0.7 of the meadow's height), no cell painted
 */
export const AUTO_LOOK: FoliageLook = { ...MEADOW_LOOK, on: { tiles: ['grass', 'darkGrass'] } }

/** The scenes by name */
export const FOLIAGE_SCENES: Record<FoliageSceneName, FoliageScene> = {
	meadow: { name: 'meadow', about: '256 x 256, 60% tall grass, the game look (8 tufts a cell), far thinning', size: 256, layers: [MEADOW] },
	mixed: {
		name: 'mixed',
		about: 'the meadow in six styles of grass of one shape (values 1-6, each its own look), and two bush models in clumps on a second layer',
		size: 256,
		layers: [
			{ ...MEADOW, styles: 6, look: MIXED_LOOK },
			{ layer: 'blight', coverage: 0.08, seed: 977, patch: 6, look: BUSH_LOOK }
		]
	},
	walkers: {
		name: 'walkers',
		about: 'the meadow, 200 footmen crossing the middle of it and back, laying it down as they go (a trail that stands up in 8 s)',
		size: 256,
		layers: [{ ...MEADOW, look: { ...MEADOW_LOOK, walked: { flatten: 0.6, recover: 8 } } }],
		walkers: { count: 200, type: 'footman', from: { x: 128, z: 104 }, to: { x: 128, z: 152 } }
	},
	fire: {
		name: 'fire',
		about: 'a front burning across a denser meadow (90% grass) with the wind, seen from as far as the game zooms out',
		size: 256,
		// (GR19: 90% of the cells, so that about 2,000 burn in view at once; the camera at the game's farthest, 48 cells,
		// `FARTHEST_ZOOM`: it was 56, zoomed out to 72, further than a player can, and drew more chunks than they see)
		layers: [{ ...MEADOW, coverage: 0.9 }],
		fire: { wind: { around: 90, strength: 0.5 }, x: 20, burns: 6, front: { x: [104, 112, 120, 128, 136, 144, 152], z: [96, 160] } },
		camera: { distance: 48, farthest: 48 }
	},
	auto: {
		name: 'auto',
		about: '256 x 256, 85% of the ground grass tiles, grass grown from them at its default density (a tuft a cell), no cell painted',
		size: 256,
		layers: [{ layer: 'bush', coverage: 0, seed: 2611, patch: 14, look: AUTO_LOOK }],
		tiles: { tile: 'grass', rest: 'dirt', coverage: 0.85, seed: 4409, patch: 18 }
	}
}

/**
 * The example's scene the fire scene is played in on the screen: melee with its bushes the foliage pack's, which burn
 * (`apps/example/src/scenes/grassEditor.ts`, opened by its address), the scene's map made and played in its editor
 */
export const FOLIAGE_FIRE_SCENE = 'grass-editor'

/** Where the players' bases are: in two corners, off the middle the camera looks at */
export const FOLIAGE_STARTS: readonly Vec2[] = [
	{ x: 36, z: 36 },
	{ x: 220, z: 220 }
]

/**
 * The camera's path, the same for every scene: still over the middle at the game's zoom, a pan across, and still again
 * zoomed all the way out. Distances in cells; the pan's speed in cells a second (an edge scroll's)
 */
export const FOLIAGE_CAMERA = {
	middle: { x: 128, z: 128 },
	distance: 32,
	farthest: 48,
	pan: { from: { x: 88, z: 128 }, to: { x: 168, z: 128 }, speed: 18 }
} as const

/** A number of 0 to 1 from two whole numbers and a seed: the same on every machine (integer arithmetic only) */
function hash(x: number, z: number, seed: number): number {
	let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	h ^= h >>> 16
	return (h >>> 0) / 4294967296
}

/** Smooth noise of 0 to 1 over the cells, a patch about `scale` cells across: two octaves of value noise */
function noise(x: number, z: number, scale: number, seed: number): number {
	const octave = (s: number, salt: number) => {
		const fx = x / s
		const fz = z / s
		const ix = Math.floor(fx)
		const iz = Math.floor(fz)
		const tx = fx - ix
		const tz = fz - iz
		const sx = tx * tx * (3 - 2 * tx)
		const sz = tz * tz * (3 - 2 * tz)
		const a = hash(ix, iz, seed + salt)
		const b = hash(ix + 1, iz, seed + salt)
		const c = hash(ix, iz + 1, seed + salt)
		const d = hash(ix + 1, iz + 1, seed + salt)
		return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz
	}
	return octave(scale, 0) * 0.7 + octave(scale / 2.5, 101) * 0.3
}

/**
 * A layer's cells in a scene: `coverage` of the map's cells, the highest of its noise (patches with ragged edges),
 * each the value of its style (1 to `styles`, in patches of their own). The same every time for the same layer
 */
export function foliageCells(size: number, layer: Pick<FoliageSceneLayer, 'coverage' | 'seed' | 'patch' | 'styles'>): Uint8Array {
	const count = size * size
	if (layer.coverage <= 0) return new Uint8Array(count)
	const scores = new Float32Array(count)
	for (let z = 0; z < size; z++)
		for (let x = 0; x < size; x++) scores[z * size + x] = noise(x, z, layer.patch, layer.seed) + hash(x, z, layer.seed + 7) * 0.08
	// exactly so many cells: the threshold the `coverage`'s highest score
	const sorted = Float32Array.from(scores).sort()
	const threshold = sorted[Math.min(count - 1, Math.floor(count * (1 - layer.coverage)))]!
	const styles = Math.max(1, Math.min(255, layer.styles ?? 1))
	const cells = new Uint8Array(count)
	for (let c = 0; c < count; c++) {
		if (scores[c]! < threshold) continue
		const x = c % size
		const z = (c - x) / size
		cells[c] = styles === 1 ? 1 : 1 + Math.min(styles - 1, Math.floor(noise(x, z, layer.patch * 2, layer.seed + 50) * styles))
	}
	return cells
}

/** The cells of a layer as `world.setCells` takes them: the cells of each value */
export function cellsByValue(cells: Uint8Array): Map<number, number[]> {
	const by = new Map<number, number[]>()
	for (let c = 0; c < cells.length; c++) {
		const value = cells[c]!
		if (!value) continue
		let list = by.get(value)
		if (!list) by.set(value, (list = []))
		list.push(c)
	}
	return by
}

/**
 * The scene's map, from an empty map of its size (`createMap`, or the editor's `newMap`, which knows the game's
 * tiles): the players' starts in two corners and every layer's cells, so the game lays them as it loads
 */
export function foliageSceneMap(scene: FoliageScene, base: GameMap): GameMap {
	if (base.width !== scene.size || base.depth !== scene.size)
		throw new Error(`The ${scene.name} scene is ${scene.size} cells across, not ${base.width}`)
	const players = base.players.map((player, i) => (FOLIAGE_STARTS[i] ? { ...player, start: { ...FOLIAGE_STARTS[i]! } } : player))
	const cells: Record<string, Uint8Array> = { ...base.cells }
	for (const layer of scene.layers) cells[layer.layer] = foliageCells(scene.size, layer)
	// the ground's paint, where the scene says: its tile in patches, the rest another
	let { tiles } = base
	if (scene.tiles) {
		const tile = base.tileset.indexOf(scene.tiles.tile) + 1
		const rest = base.tileset.indexOf(scene.tiles.rest) + 1
		if (!tile || !rest)
			throw new Error(`The ${scene.name} scene paints ${scene.tiles.tile} and ${scene.tiles.rest}: the game has ${base.tileset.join(', ')}`)
		const patches = foliageCells(scene.size, scene.tiles)
		tiles = patches.map((each) => (each ? tile : rest))
	}
	// the values of a layer of several styles named in the map's definitions: a value the game does not name is drawn as
	// the layer (GR7), so its look of its own would not be
	const named = scene.layers.filter((layer) => (layer.styles ?? 1) > 1)
	const definitions = named.length
		? {
				...base.definitions,
				cellLayers: {
					...base.definitions?.cellLayers,
					...Object.fromEntries(
						named.map((layer) => [
							layer.layer,
							{ values: Object.fromEntries(Array.from({ length: layer.styles! }, (_, i) => [i + 1, { name: `Style ${i + 1}` }])) }
						])
					)
				}
			}
		: base.definitions
	return { ...base, name: `Foliage: ${scene.name}`, players, cells, tiles, ...(definitions && { definitions }) }
}

/** The looks a scene's layers are drawn with, by layer: each set on the client as `foliage(look)` */
export function foliageSceneLooks(scene: FoliageScene): Record<string, FoliageLook> {
	return Object.fromEntries(scene.layers.map((layer) => [layer.layer, layer.look]))
}

/**
 * The scene's map as the editor makes one of its size (with the game's tiles): what the frames scenario opens and
 * plays, as the editor's Play does (`openGame`'s `made`). By the scene's name, for a page that has only strings to give
 */
export function editorFoliageMap(editor: { newMap(size: number): GameMap }, name: FoliageSceneName): GameMap {
	const scene = FOLIAGE_SCENES[name]
	if (!scene) throw new Error(`There is no foliage scene "${name}": ${Object.keys(FOLIAGE_SCENES).join(', ')}`)
	return foliageSceneMap(scene, editor.newMap(scene.size))
}

/**
 * Draws a scene's layers with its looks on a client's layers (`client.cellLayers`): each a copy, so that a script may
 * change a part's look (`far` taken off to compare) without changing the scene's
 */
export function setFoliageLooks(views: { set(layer: string, look: CellLayerViewFactories): void }, scene: FoliageScene | FoliageSceneName): void {
	const of = typeof scene === 'string' ? FOLIAGE_SCENES[scene] : scene
	for (const [layer, look] of Object.entries(foliageSceneLooks(of))) views.set(layer, foliage({ ...look }))
}

/**
 * The scene's walkers put down in a block and sent across and back without end (a patrol): their ids. Nothing when the
 * scene has none
 */
export function sendFoliageWalkers(world: World, scene: FoliageScene | FoliageSceneName, owner: PlayerId): number[] {
	const walkers = (typeof scene === 'string' ? FOLIAGE_SCENES[scene] : scene).walkers
	if (!walkers) return []
	const across = Math.ceil(Math.sqrt(walkers.count * 2))
	const ids: number[] = []
	for (let i = 0; i < walkers.count; i++) {
		const column = i % across
		const row = Math.floor(i / across)
		const at = { x: walkers.from.x + (column - across / 2) * 1.2, z: walkers.from.z - row * 1.2 }
		ids.push(world.spawn(walkers.type, owner, at).id)
	}
	world.issue({ type: 'order', player: owner, entities: ids, order: { type: 'patrol', point: walkers.to } })
	return ids
}

/** The players of the fire scene's world in the rules: a neutral one and `teams` teams of one each */
export function foliageFirePlayers(teams = 8): PlayerInit[] {
	return [
		{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
		...Array.from({ length: teams }, (_, i) => ({
			id: i + 1,
			name: `Player ${i + 1}`,
			team: i + 1,
			color: [i / teams, 0.5, 1 - i / teams] as [number, number, number]
		}))
	]
}

/**
 * The game the fire scene burns in, in the rules alone: the engine's fixture game with the meadow's layer (`bush`) of
 * tall grass that hides and burns for the scene's seconds, and the foliage pack on it, its fire as `fire` says
 */
export function foliageFireGame(fire: FoliageFire = {}): Rules {
	const fixture = fixtureGame()
	const scene = FOLIAGE_SCENES.fire
	const grass = defineCellLayer({
		id: scene.layers[0]!.layer,
		name: 'Tall grass',
		values: [{ value: 1, name: 'Tall grass', foliage: { conceals: true, flammable: 1, burns: scene.fire!.burns } }]
	})
	return { ...fixture, cellLayers: [grass], packs: [...fixture.packs!, foliagePack({ layer: grass.id, fire })] }
}

/**
 * The fire scene's world in the rules (`foliageFireGame`): the meadow on its map, `teams` teams (eight when left out)
 * of four soldiers each about it (who see, hide, and are hurt where the fire says), the scene's wind, and, unless `lit`
 * is false, its column set alight across the whole map. The same every time. The meadow as the rules' benches have
 * always measured it (60% grass, `MEADOW`): the screen's field is denser (`FOLIAGE_SCENES.fire`), to have 2,000 cells
 * burning in view
 */
export async function foliageFireWorld(options: { fire?: FoliageFire; lit?: boolean; teams?: number } = {}): Promise<World> {
	const scene = FOLIAGE_SCENES.fire
	const { size } = scene
	const teams = options.teams ?? 8
	const terrain = flatTerrain(size)
	terrain.cells[scene.layers[0]!.layer] = foliageCells(size, { ...scene.layers[0]!, coverage: MEADOW.coverage })
	const world = await testWorld(foliageFireGame(options.fire), { terrain, players: foliageFirePlayers(teams), seed: 11 })
	world.setEnvironment({ wind: scene.fire!.wind } as Partial<MapEnvironment>)
	for (let i = 0; i < teams * 4; i++) world.spawn('soldier', 1 + (i % teams), { x: 16 + ((i * 53) % (size - 32)), z: 16 + ((i * 97) % (size - 32)) })
	if (options.lit !== false) {
		const column: number[] = []
		for (let z = 0; z < size; z++) column.push(z * size + scene.fire!.x)
		ignite(world, scene.layers[0]!.layer, column)
	}
	return world
}

/**
 * The fire scene's front set alight on a world playing it (the frames scenario, the screen's): its columns of the
 * layer's cells (`FoliageSceneFire.front`), five cells further east each `round`, in the scene's wind. How many cells
 * were set alight (those burnt already do not catch again)
 */
export function lightFoliageFront(world: World, round = 0): number {
	const scene = FOLIAGE_SCENES.fire
	const { size } = scene
	const layer = scene.layers[0]!.layer
	world.setEnvironment({ wind: scene.fire!.wind } as Partial<MapEnvironment>)
	const cells = world.terrain.cells[layer]
	const front: number[] = []
	const { x: columns, z: [from, to] } = scene.fire!.front
	for (const column of columns) {
		const x = Math.min(size - 1, column + 5 * round)
		for (let z = from; z < to; z++) if (cells?.[z * size + x]) front.push(z * size + x)
	}
	ignite(world, layer, front)
	return front.length
}
