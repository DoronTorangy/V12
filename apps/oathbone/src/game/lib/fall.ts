/**
 * Kingdoms that fall: farms that burn, streets that come down one house after another, a tower that topples into the sea, the bell that
 * stops. A mission writes the end of a country as a timetable, by the clock or by what has happened:
 *
 *     timetable(world, [
 *         { at: 0, bells: 'square' },                                              // rung from now on, heard over the whole country
 *         { at: 20, burn: 'mill *' },                                              // everything whose name begins so
 *         { at: 45, burn: 'east town', over: 90, from: 'east gate',                 // a region: its houses, the nearest to the gate first
 *           people: { who: ['salt_villager_1'], to: 'south gate', owner: ALLY } },  //   those who live there run out as it catches
 *         { when: 'outer wall', after: 8, fall: 'great hall', how: 'cave', look: true },
 *         { when: 'great hall', silence: true }                                    // the bells stop
 *     ])
 *     signal(world, 'outer wall')        // what a `when` waits for. A thing with a name on the map says its own as it comes down
 *
 * or at once, from its own code: `smoke(world, things)`, `burn(world, things, how)`, `bringDown(world, things, how)`, `ring(world, place)`,
 * `silence(world)`. `standing(world, things)` is how many of them are still whole, `mission.on(cameDown, …)` hears each fall.
 *
 * **Things** are said by name: `'mill house'`, `'mill *'` (all whose names begin so), a region of the map (the houses and buildings in it),
 * an area (`{ kind: 'circle', x, z, radius }`), or an entity. The scenery's houses (doodads: a town of hundreds costs the rules nothing) and
 * the races' own buildings alike.
 *
 * **What becomes of them.** A house that burns smokes and cracks for some seconds, stands in flames for the better part of a minute, breaks
 * into pieces of itself, and is a ruin for the rest of the mission: no two at the same moment. What only `fall`s groans first, so that all
 * look up. `how`: `crumble` (a house), `cave` (a hall: from its middle), `topple` (a tower, toward `to`), `slide` (off its cliff, toward
 * `to`), `sink`. With `look` the camera turns to it for a moment, if it is out of sight, and back: any key or click of the player's ends that.
 *
 * What a model becomes as it burns and after is told by `look/scenery.json` (`steps`); one that says nothing is charred and leaves rubble.
 * All of it is in a save. How it looks and sounds is `look/fallen.ts`
 */
import {
	areaShapeOf,
	type AreaShape,
	BLOCKS_BUILD,
	BLOCKS_WALK,
	changeScenery,
	defineComponent,
	defineEvent,
	defineListener,
	Entity,
	entityDied,
	exactMath,
	type GamePack,
	inShape,
	type MapDoodad,
	type PlayerId,
	type SceneryFall,
	terrainPatch,
	type Vec2,
	type World
} from '@v12-engine/engine'
import scenery from '../../look/scenery.json'
import { hashOf } from '../../look/noise'
import { GRASS } from '../plants'
import type { LandTile } from '../tiles'
import { away, type Place, placeOf } from './units'

export type Things = string | AreaShape | Entity

export interface Burns {
	/** Seconds from the first to the last of them, the nearest to `from` first; all within a few seconds when left out */
	over?: number
	from?: Place
	/** Seconds each stands in flames: 30 to 55 when left out */
	lasts?: number
	/** Who comes running out of each as it catches, and where they run: gone once they are there */
	people?: { who: readonly string[]; to: Place; owner: PlayerId; each?: number }
}
export interface Falls {
	over?: number
	from?: Place
	/** By what it is when left out (`scenery.json`): a house crumbles, a tower topples */
	how?: SceneryFall
	/** Where it falls to, for what topples or slides */
	to?: Place
	/** Whether the camera turns to it for a moment */
	look?: boolean
}
type Deed =
	| { smoke: Things; over?: number; from?: Place }
	| ({ burn: Things } & Burns)
	| ({ fall: Things } & Falls)
	| { bells: Place }
	| { silence: true }
	| { signal: string }
/** One line of a timetable: `at` seconds from when it was laid, or `after` seconds from a signal (`when`) */
export type Act = Deed & ({ at: number } | { when: string; after?: number })

const RULE = {
	/** Ticks between two looks. One thing begins to fall in each: a street told to fall at once goes in a wave, some five a second */
	every: 6,
	/** Ticks between two changes of the scenery (a house takes fire, comes down, is a ruin): never two in one, so that no frame shows two */
	turns: 2,
	/** Seconds between two tellings of all that burns */
	tells: 3,
	/** Seconds a house smokes and cracks before it is in flames, and stands in them */
	cracks: [5, 11],
	burns: [30, 55],
	/** Seconds what falls without burning groans first */
	groans: 3.2,
	/** Things told to burn at once start within so many seconds */
	apart: 4,
	/** How far into its fall what is left of it is there, by how it goes */
	ruin: { crumble: 0.55, cave: 0.6, topple: 0.85, slide: 0.9, sink: 0.9 },
	bell: 2.9,
	/** How near a fire people who cannot fight do not stay, and how far they run */
	flees: { near: 7, far: 13 },
	/** From how high on a thing is great: seen, heard and felt from far */
	great: 9
} as const

/** What a thing of the scenery is as it comes down: `look/scenery.json`'s word, over this file's for what is not in it */
export interface Dress {
	wide: number
	deep: number
	high: number
	steps?: readonly string[]
	fires?: readonly (readonly number[])[]
	fall?: SceneryFall
	/** Where nobody walks: the middle, x and z, how wide and how deep, as it stands unturned */
	blocks?: readonly (readonly number[])[]
}
const HOUSE: Dress = { wide: 5, deep: 4, high: 4.5 }
const OWN: Record<string, Partial<Dress>> = {
	'harrowfell/fisher_house_1': {},
	'harrowfell/fisher_house_2': {},
	'harrowfell/fisher_house_3': {},
	'harrowfell/net_loft': { high: 5.5 },
	'harrowfell/mushroom_house': { wide: 5, deep: 5, high: 6 },
	'harrowfell/moth_pavilion': { wide: 6, deep: 6, high: 5, fall: 'cave' },
	'harrowfell/lighthouse': { wide: 6.5, deep: 6.5, high: 16, fall: 'topple' },
	'harrowfell/harbor_gate': { wide: 10, deep: 3, high: 6.4, fall: 'cave' },
	'harrowfell/harbor_wall': {
		wide: 6,
		deep: 2,
		high: 3.8,
		steps: ['harrowfell/harbor_wall', 'harrowfell/harbor_wall', 'harrowfell/harbor_wall_broken']
	},
	'harrowfell/brick_gate': { wide: 8, deep: 3, high: 6, fall: 'cave' },
	'harrowfell/brick_wall': { wide: 6, deep: 2, high: 4, steps: ['harrowfell/brick_wall', 'harrowfell/brick_wall', 'harrowfell/brick_wall_broken'] },
	'harrowfell/bridge_stone': { wide: 8, deep: 4, high: 3, fall: 'cave' },
	'harrowfell/bridge_wood': { wide: 8, deep: 3, high: 2, fall: 'cave' },
	'harrowfell/bridge_rope': { wide: 8, deep: 2, high: 2, fall: 'cave' }
}
/** (`models/` and `.glb` are left off or not, as a map writes it) */
const nameOf = (model: string) => model.replace(/^models\//, '').replace(/\.glb$/, '')
/** As a map's doodad names it */
const pathOf = (name: string) => (name.endsWith('.glb') ? name : `${name}.glb`)
const told = scenery as unknown as Record<string, Partial<Dress> | undefined>
/** The name of the whole one, by that of the same in flames; and what is a ruin already */
const wholeOf = new Map(
	Object.entries(told).flatMap(([name, dress]) =>
		dress?.steps?.[1] && nameOf(dress.steps[1]) !== name ? [[nameOf(dress.steps[1]), name] as const] : []
	)
)
const ruins = new Set(Object.values(told).flatMap((dress) => (dress?.steps?.[2] ? [nameOf(dress.steps[2])] : [])))
const isRuin = (name: string) => name.endsWith('_ruin') || ruins.has(name)
/** What is known of a model as something that can burn and fall; nothing for a tree, a rock */
export function dressOf(model: string): Dress | undefined {
	const own = nameOf(model)
	const name = wholeOf.get(own) ?? own
	const said = told[name]
	if (isRuin(name) || !(OWN[name] || said?.steps)) return undefined
	return { ...HOUSE, ...OWN[name], ...said }
}

type Step = 'waits' | 'cracked' | 'burning' | 'groans' | 'falling'
/** One thing on its way down */
interface Going {
	/** The doodad's id, or an entity's under 0 */
	id: number
	name?: string
	step: Step
	/** When it takes the next step, in the world's seconds */
	next: number
	/** What was asked of it: to smoke and stand so, to burn down, to fall */
	end: 'smoke' | 'burn' | 'fall'
	lasts?: number
	how?: SceneryFall
	to?: Vec2
	look?: boolean
	people?: { who: readonly string[]; to: Vec2; owner: PlayerId; each: number }
	/** What it was, kept while it is in the air: what is left of it stands where it stood */
	was?: MapDoodad
}
interface Fallen {
	going: Going[]
	acts: { act: Act; at?: number }[]
	/** What has been signalled, and when */
	signals: Record<string, number>
	bell?: Vec2 & { next: number }
	/** Who runs, and where they are gone */
	people: { id: number; to: Vec2 }[]
	/** How many pieces of rubble were laid: their ids */
	laid: number
}
const fallen = defineComponent<Fallen>({ id: 'oathbone.fallen', default: () => ({ going: [], acts: [], signals: {}, people: [], laid: 0 }) })

/** Something took a step on its way down: for the screens, and for a mission's own ears (`mission.on(cameDown, …)`) */
export interface FallStep {
	id: number
	name?: string
	step: Exclude<Step, 'waits'> | 'down'
	x: number
	z: number
	yaw: number
	/** Across, up and deep, as it stood there */
	size: [number, number, number]
	/** Where it burns, about its foot and turned with it: x, y, z and how large */
	fires?: number[][]
	how?: SceneryFall
	to?: Vec2
	look?: boolean
	/** Seconds until it falls, as it groans; seconds it takes, as it falls */
	lasts?: number
}
export const fallStep = defineEvent<FallStep>({ id: 'oathbone.fallStep', replicate: 'everyone' })
/** What burns and smokes, all of it: said every few seconds, for a screen that came late (a save, somebody who joins) */
export const fallNow = defineEvent<{ steps: FallStep[] }>({ id: 'oathbone.fallNow', replicate: 'everyone' })
export const bellTolls = defineEvent<Vec2 & { last?: boolean }>({ id: 'oathbone.bellTolls', replicate: 'everyone' })
/** A thing is down */
export const cameDown = defineEvent<{ id: number; name?: string; x: number; z: number }>({ id: 'oathbone.cameDown' })

/** 0 to 1, a thing's own: the same in every game of it */
const dice = (id: number, nth: number) => hashOf(id, nth, 77)
const between = ([low, high]: readonly [number, number] | readonly number[], share: number) => low + (high - low) * share

// ---- which things

/** Ids are the doodads', and the entities' under 0 */
function idsOf(world: World, things: Things): number[] {
	if (things instanceof Entity) return things.alive ? [-things.id] : []
	const region = typeof things === 'string' ? areaShapeOf({ region: things }, world.map.regions) : things
	if (region) {
		const houses = world.map.doodads.filter((doodad) => dressOf(doodad.model) && inShape(region, doodad)).map(({ id }) => id)
		const buildings = [...world.entities.values()].filter((one) => one.isBuilding && one.alive && !one.def.invulnerable && inShape(region, one.pos))
		return [...houses, ...buildings.map(({ id }) => -id)]
	}
	const name = things as string
	const begins = name.endsWith('*') ? name.slice(0, -1) : undefined
	const is = (own: string | undefined) => own !== undefined && (begins !== undefined ? own.startsWith(begins) : own === name)
	const named = world.map.doodads.filter((doodad) => is(doodad.name) && !isRuin(nameOf(doodad.model))).map(({ id }) => id)
	const entity = begins === undefined ? world.named(name) : undefined
	return entity?.alive ? [...named, -entity.id] : named
}

const placeOfId = (world: World, id: number): Vec2 | undefined =>
	id < 0 ? world.entities.get(-id)?.pos : world.map.doodads.find((doodad) => doodad.id === id)

/** Puts things on their way, the nearest to `from` first, over so many seconds. One on its way already goes on as it was, but for one that only smokes */
function begin(
	world: World,
	things: Things,
	{ over, from }: { over?: number; from?: Place },
	make: (id: number, at: number) => Going,
	falls = false
): void {
	const state = world.state(fallen)
	const was = new Map(state.going.map((going) => [going.id, going]))
	// (what burns may still be told to fall now; what falls is let fall)
	const busy = new Set(state.going.filter(({ end, step }) => end === 'fall' || step === 'falling' || (end === 'burn' && !falls)).map(({ id }) => id))
	const ids = idsOf(world, things).filter((id) => !busy.has(id))
	if (!ids.length) return
	const start = from !== undefined ? placeOf(world, from) : undefined
	const far = new Map(ids.map((id) => [id, start ? away(placeOfId(world, id)!, start) : dice(id, 1)]))
	ids.sort((a, b) => far.get(a)! - far.get(b)! || a - b)
	const taken = new Set(ids)
	const seconds = over ?? (ids.length > 1 ? RULE.apart : 0)
	const apart = seconds / Math.max(ids.length - 1, 1)
	const names = new Map(world.map.doodads.flatMap(({ id, name }) => (taken.has(id) && name ? [[id, name] as const] : [])))
	for (const id of ids) {
		const entity = id < 0 ? world.entities.get(-id) : undefined
		const name = entity && world.nameOf(entity)
		if (name) names.set(id, name)
	}
	const added = ids.map((id, i): Going => {
		const made = make(id, world.time + apart * (i + (i ? (dice(id, 2) - 0.5) * 0.8 : 0)))
		const before = was.get(id)
		// in flames already: it burns on until its time to fall
		const burning = before?.step === 'burning' && { step: before.step, next: Math.min(made.next, before.next) }
		return { name: names.get(id), ...made, ...burning }
	})
	world.setState(fallen, { ...state, going: [...state.going.filter(({ id }) => !taken.has(id)), ...added] })
}

// ---- what a mission says

export const smoke = (world: World, things: Things, how: { over?: number; from?: Place } = {}): void =>
	begin(world, things, how, (id, next) => ({ id, step: 'waits', next, end: 'smoke' }))

export function burn(world: World, things: Things, how: Burns = {}): void {
	const { lasts, people } = how
	const run = people && { who: people.who, to: placeOf(world, people.to), owner: people.owner, each: people.each ?? 2 }
	begin(world, things, how, (id, next) => ({
		id,
		step: 'waits',
		next,
		end: 'burn',
		...(lasts !== undefined && { lasts }),
		...(run && { people: run })
	}))
}

export function bringDown(world: World, things: Things, falls: Falls = {}): void {
	const { how, look } = falls
	const to = falls.to !== undefined ? placeOf(world, falls.to) : undefined
	begin(
		world,
		things,
		falls,
		(id, next) => ({ id, step: 'waits', next, end: 'fall', ...(how && { how }), ...(to && { to }), ...(look && { look }) }),
		true
	)
}

/** A bell rung in alarm from now on, until `silence` or until what it hangs in comes down */
export function ring(world: World, place: Place): void {
	world.setState(fallen, { ...world.state(fallen), bell: { ...placeOf(world, place), next: world.time } })
}
export function silence(world: World): void {
	const { bell, ...rest } = world.state(fallen)
	if (!bell) return
	world.setState(fallen, rest)
	world.events.emit(bellTolls, { x: bell.x, z: bell.z, last: true })
}

export function timetable(world: World, acts: readonly Act[]): void {
	const state = world.state(fallen)
	const laid = acts.map((act) => ({ act: plain(act), ...('at' in act && { at: world.time + act.at }) }))
	world.setState(fallen, { ...state, acts: [...state.acts, ...laid] })
}
/** (a save holds no entity but by its id: an act that names one is refused, not lost) */
function plain(act: Act): Act {
	if (Object.values(act).some((value) => value instanceof Entity))
		throw new Error('A timetable names its things: give the building a name on the map')
	return act
}

/** Something has happened that lines of a timetable wait for */
export function signal(world: World, what: string): void {
	const state = world.state(fallen)
	if (state.signals[what] === undefined) world.setState(fallen, { ...state, signals: { ...state.signals, [what]: world.time } })
}

/** How many of them stand and are not in flames */
export function standing(world: World, things: Things): number {
	const going = new Set(
		world
			.state(fallen)
			.going.filter(({ step }) => step === 'burning' || step === 'groans' || step === 'falling')
			.map(({ id }) => id)
	)
	return idsOf(world, things).filter((id) => !going.has(id)).length
}

// ---- what becomes of them

function sizeOf(world: World, id: number): Pick<FallStep, 'x' | 'z' | 'yaw' | 'size' | 'fires'> | undefined {
	if (id < 0) {
		const one = world.entities.get(-id)
		if (!one) return undefined
		const across = one.halfWidth * 2
		return { x: one.pos.x, z: one.pos.z, yaw: one.facing, size: [across, Math.max(3, across * 1.1), across] }
	}
	const doodad = world.map.doodads.find((each) => each.id === id)
	return doodad && sizeOfDoodad(doodad)
}
function sizeOfDoodad(doodad: MapDoodad): Pick<FallStep, 'x' | 'z' | 'yaw' | 'size' | 'fires'> {
	const { wide, deep, high, fires } = dressOf(doodad.model) ?? { ...HOUSE, ...told[nameOf(doodad.model)] }
	const [sx, sy, sz] = doodad.scale
	return {
		x: doodad.x,
		z: doodad.z,
		yaw: doodad.yaw,
		size: [wide * sx, high * sy, deep * sz],
		...(fires?.length && { fires: fires.map(([x, y, z, size = 1]) => [x * sx, y * sy, z * sz, size * sy]) })
	}
}

/** Charred: a house with no burning model of its own */
const CHAR: [number, number, number] = [0.42, 0.37, 0.36]
const RUBBLE_IDS = 1_200_000_000
/** What is left of what has no ruin of its own: stones, beams, about where its walls were */
const RUBBLE = ['forest/rock_medium_1', 'wilds/log_1', 'forest/rock_medium_2', 'wilds/log_2', 'harrowfell/shards_1', 'wilds/log_3'].map(pathOf)
/** The heap in its middle: a broken wall pressed flat */
const HEAP = pathOf('harrowfell/brick_wall_broken')
/** What of its walls stands still, at two of its sides: a ruin is seen from far by what stands */
const WALLS = ['harrowfell/ruin_wall', 'harrowfell/brick_wall_broken'].map(pathOf)

/** A bridge, whether its map made it one that is walked on or only set it over a ford */
const isBridge = (was: MapDoodad): boolean => !!was.bridge || nameOf(was.model).includes('bridge')

const ruinModel = (was: MapDoodad): string | undefined => dressOf(was.model)?.steps?.[2] ?? (isRuin(nameOf(was.model)) ? was.model : undefined)

/** The circle a ruin keeps off about its middle, smaller than the house's. None where its model says where its walls stand, or none was */
function ruinKeeps(was: MapDoodad): Pick<MapDoodad, 'radius' | 'blocks'> | undefined {
	const ruin = ruinModel(was)
	if (!was.radius || isBridge(was) || (ruin && told[nameOf(ruin)]?.blocks)) return undefined
	return { radius: was.radius * (ruin ? 0.75 : 0.6), blocks: was.blocks }
}

function ruinOf(world: World, was: MapDoodad): MapDoodad[] {
	const ruin = ruinModel(was)
	const blocks = ruinKeeps(was) ?? { radius: undefined, blocks: undefined, bridge: undefined }
	if (ruin) return [{ ...was, model: pathOf(ruin), animation: undefined, tint: undefined, light: undefined, ...blocks }]
	const { size } = sizeOfDoodad(was)
	if (isBridge(was)) return stumps(world, was, size)
	return rubble(world, was, size, was.yaw, was.id, ruinKeeps(was))
}

/** The cells under a thing and a little round it, each with how far outside its walls it is, in cells: an edge no two houses share */
function under({ terrain }: World, at: Vec2, [wide, , deep]: readonly number[], yaw: number): { x: number; z: number; out: number }[] {
	const reach = Math.hypot(wide, deep) / 2 + 2
	const [sin, cos] = [exactMath.sin(yaw), exactMath.cos(yaw)]
	const cells: { x: number; z: number; out: number }[] = []
	for (let z = Math.max(0, Math.floor(at.z - reach)); z < Math.min(terrain.depth, Math.ceil(at.z + reach)); z++)
		for (let x = Math.max(0, Math.floor(at.x - reach)); x < Math.min(terrain.width, Math.ceil(at.x + reach)); x++) {
			const [dx, dz] = [x + 0.5 - at.x, z + 0.5 - at.z]
			const out = Math.max(Math.abs(dx * cos - dz * sin) - wide / 2, Math.abs(dx * sin + dz * cos) - deep / 2) + hashOf(x, z, 5) * 1.6
			if (out <= 1.6) cells.push({ x, z, out })
		}
	return cells
}

/** No grass on it again */
function mow(world: World, at: Vec2, size: readonly number[], yaw: number): void {
	const { terrain } = world
	if (!terrain.cells[GRASS]) return
	world.setCells(
		GRASS,
		under(world, at, size, yaw).map(({ x, z }) => z * terrain.width + x),
		0
	)
}

/** The ground under what burned: black in the middle, ash round it. Stone and planks stay what they are */
function scorch(world: World, at: Vec2, size: readonly number[], yaw: number): void {
	const { terrain, registry } = world
	const cells = under(world, at, size, yaw)
	if (!cells.length) return
	const [x0, z0] = [Math.min(...cells.map(({ x }) => x)), Math.min(...cells.map(({ z }) => z))]
	const width = Math.max(...cells.map(({ x }) => x)) - x0 + 1
	const patch = terrainPatch(terrain, { x: x0, z: z0, width, depth: Math.max(...cells.map(({ z }) => z)) - z0 + 1 })
	const kept = (['planks', 'saltFlags'] as LandTile[]).map((id) => registry.tile(id))
	const [black, grey] = [registry.tile('cinder'), registry.tile('ash')]
	for (const { x, z, out } of cells) {
		const i = (z - z0) * width + x - x0
		if (!kept.includes(patch.tiles[i])) patch.tiles[i] = out < 0.7 ? black : grey
	}
	delete patch.cells
	world.reshapeGround(patch)
	mow(world, at, size, yaw)
}

/**
 * The cells under a thing of the scenery as they will be once it is down, all of them as it begins to fall: what its walls kept shut opened
 * (`setDown` of a map's script shuts them along the walls), and what its ruin keeps off shut. The ways of the map are cut again for each
 * tick in which cells change, which costs a frame on a large map: so a fall changes them once, and its ruin finds them as it needs them
 */
function clear(world: World, was: MapDoodad, ruin: boolean): void {
	if (isBridge(was)) return
	const dress = dressOf(was.model)
	const walls = dress?.blocks ?? []
	const left = ruin ? (told[nameOf(dress?.steps?.[2] ?? '')]?.blocks ?? []) : []
	const circle = ruin ? ruinKeeps(was) : undefined
	const kept = circle?.blocks ? circle : undefined
	if (!walls.length && !left.length && !kept) return
	const { terrain } = world
	const [scale] = was.scale
	const reach = Math.max(dress ? (Math.hypot(dress.wide, dress.deep) / 2 + 1) * scale : 0, kept?.radius ?? 0)
	const x0 = Math.max(0, Math.floor(was.x - reach))
	const z0 = Math.max(0, Math.floor(was.z - reach))
	const width = Math.min(terrain.width, Math.ceil(was.x + reach)) - x0
	const depth = Math.min(terrain.depth, Math.ceil(was.z + reach)) - z0
	if (width <= 0 || depth <= 0) return
	const patch = terrainPatch(terrain, { x: x0, z: z0, width, depth })
	const [sin, cos] = [exactMath.sin(was.yaw), exactMath.cos(was.yaw)]
	const within = (blocks: readonly (readonly number[])[], x: number, z: number) =>
		blocks.some(([bx, bz, w, d]) => Math.abs(x - bx) <= w / 2 && Math.abs(z - bz) <= d / 2)
	for (let i = 0; i < width * depth; i++) {
		const [ax, az] = [x0 + (i % width) + 0.5 - was.x, z0 + Math.floor(i / width) + 0.5 - was.z]
		const [dx, dz] = [ax / scale, az / scale]
		const [x, z] = [dx * cos - dz * sin, dx * sin + dz * cos]
		if (within(left, x, z)) patch.blocked[i] |= BLOCKS_WALK
		else if (kept && Math.sqrt(ax * ax + az * az) <= kept.radius!) patch.blocked[i] = kept.blocks === 'walk' ? BLOCKS_WALK : BLOCKS_BUILD
		else if (within(walls, x, z)) patch.blocked[i] = 0
	}
	delete patch.cells
	world.reshapeGround(patch)
}

/** What slides or sinks is gone, with all it was made of but what floats */
const goesWhole = (how: SceneryFall | undefined): boolean => how === 'slide' || how === 'sink'

const towards = (from: Vec2, to: Vec2, far: number): Vec2 => {
	const share = Math.min(1, far / Math.max(away(from, to), 0.1))
	return { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share }
}

/** Beams that float where a house went under: only on water */
function flotsam(world: World, at: Vec2, size: readonly number[], seed: number): MapDoodad[] {
	const { terrain } = world
	const spots = Array.from({ length: 6 }, (_, i) => {
		const turn = dice(seed, 60 + i) * 6.28
		const far = (0.25 + 0.5 * dice(seed, 70 + i)) * Math.max(size[0], size[2])
		return { i, x: at.x + exactMath.cos(turn) * far, z: at.z + exactMath.sin(turn) * far }
	}).filter(
		({ x, z }) => x > 0 && z > 0 && x < terrain.width && z < terrain.depth && terrain.water[Math.floor(z) * terrain.width + Math.floor(x)] > 0
	)
	if (!spots.length) return []
	const state = world.state(fallen)
	world.setState(fallen, { ...state, laid: state.laid + spots.length })
	return spots.map(({ i, x, z }, n): MapDoodad => {
		const scale = 0.45 + 0.35 * dice(seed, 80 + i)
		// (a doodad stands on the bed: up to the water's face)
		const y = Math.max(0, terrain.waterHeightAt(x, z) - terrain.heightAt(x, z)) - 0.12
		return {
			id: RUBBLE_IDS + state.laid + n,
			model: pathOf(`wilds/log_${(i % 3) + 1}`),
			x,
			z,
			y,
			yaw: dice(seed, 90 + i) * 6.28,
			roll: 0.1,
			scale: [scale, scale, scale],
			tint: [0.5, 0.46, 0.44]
		}
	})
}

/** What is left of a bridge: what held it at both its ends, broken off, and some of it in the water between them */
function stumps(world: World, was: MapDoodad, [wide, , deep]: readonly number[]): MapDoodad[] {
	const state = world.state(fallen)
	const [sin, cos] = [exactMath.sin(was.yaw), exactMath.cos(was.yaw)]
	const stone = nameOf(was.model).includes('stone')
	const model = (
		stone ? ['harrowfell/ruin_column_broken', 'forest/rock_medium_1', 'forest/rock_medium_2'] : ['wilds/log_1', 'wilds/log_2', 'wilds/log_3']
	).map(pathOf)
	const left = [
		...[-1, 1].flatMap((end) => [-1, 1].map((side) => [end * 0.46, side * 0.42, 0])),
		[-0.36, 0.1, 1],
		[-0.22, 0.34, 2],
		[-0.1, -0.2, 1],
		[0.05, 0.2, 2],
		[0.2, -0.32, 1],
		[0.34, 0.05, 2]
	]
	world.setState(fallen, { ...state, laid: state.laid + left.length })
	return left.map(([u, v, kind], i): MapDoodad => {
		const [a, b] = [dice(was.id, 40 + i * 2), dice(was.id, 41 + i * 2)]
		const [px, pz] = [u * wide, v * deep]
		// (a post of wood is a log on its end, broken at a slant)
		const post = !kind && !stone
		const size = kind ? (stone ? 0.8 + a * 0.6 : 0.8 + a * 0.3) : stone ? 1.15 + a * 0.5 : 0.55 + a * 0.2
		return {
			id: RUBBLE_IDS + state.laid + i,
			model: model[kind],
			x: was.x + px * cos + pz * sin,
			z: was.z - px * sin + pz * cos,
			y: post ? 0.3 : -0.15,
			yaw: b * 6.28,
			pitch: post ? 1.35 + a * 0.3 : (a - 0.5) * 0.35,
			roll: (b - 0.5) * 0.35,
			scale: [size, size, size],
			tint: stone ? [0.8, 0.78, 0.76] : [0.55, 0.5, 0.47]
		}
	})
}

function rubble(world: World, at: Vec2, size: readonly number[], yaw: number, seed: number, keeps?: Partial<MapDoodad> | 0): MapDoodad[] {
	const state = world.state(fallen)
	const count = Math.min(14, 5 + Math.round((size[0] * size[2]) / 5))
	world.setState(fallen, { ...state, laid: state.laid + count })
	const heap: [number, number, number] = [size[0] * 0.2, 0.2 + size[1] * 0.02, size[2] * 0.24]
	return Array.from({ length: count }, (_, i): MapDoodad => {
		const [a, b, c] = [dice(seed, 10 + i * 3), dice(seed, 11 + i * 3), dice(seed, 12 + i * 3)]
		// one where its middle was, the rest along the walls, some fallen in
		const side = i % 4
		const [u, v] = !i ? [0, 0] : i % 5 === 4 ? [a - 0.5, b - 0.5] : side < 2 ? [a - 0.5, (side - 0.5) * 0.9] : [(side - 2.5) * 0.9, a - 0.5]
		const [sin, cos] = [exactMath.sin(yaw), exactMath.cos(yaw)]
		const [px, pz] = [u * size[0], v * size[2]]
		const wall = i === 1 || i === 2
		const grown = 0.55 + b * 0.75
		const beam = i % 2 === 1
		return {
			id: RUBBLE_IDS + state.laid + i,
			model: wall ? WALLS[(i + seed) % 2] : i ? RUBBLE[(i + seed) % RUBBLE.length] : HEAP,
			x: at.x + px * cos + pz * sin,
			z: at.z - px * sin + pz * cos,
			y: -0.12 * grown,
			yaw: wall ? yaw + (side < 2 ? 0 : Math.PI / 2) : c * 6.28,
			...(i && !wall && { pitch: beam ? -0.35 * b : (a - 0.5) * 0.4, roll: (b - 0.5) * 0.4 }),
			scale: !i ? heap : wall ? [0.62 + b * 0.2, 0.5 + a * 0.35, 0.6] : beam ? [grown, grown, grown] : [grown * 0.7, grown * 0.5, grown * 0.65],
			// (all of it sooted: the bricks' red taken out of them, wood nearly black, stone a dull grey)
			tint: !i || (wall && WALLS[(i + seed) % 2] === HEAP) ? [0.27, 0.36, 0.42] : beam && !wall ? [0.3, 0.27, 0.27] : [0.42, 0.38, 0.38],
			// (the first keeps off what the house did)
			...(i === 0 && keeps ? keeps : {})
		}
	})
}

const say = (world: World, going: Going, step: FallStep['step'], lasts?: number) => {
	const at = sizeOf(world, going.id)
	if (!at) return
	const { id, name, how, to, look } = going
	world.events.emit(fallStep, {
		id,
		step,
		...at,
		...(name && { name }),
		...(how && { how }),
		...(to && { to }),
		...(look && { look }),
		...(lasts !== undefined && { lasts })
	})
}

/** Those who lived there come out of the door and run */
function runOut(world: World, going: Going): void {
	const { people } = going
	const at = sizeOf(world, going.id)
	if (!people || !at) return
	const count = Math.max(1, Math.round(people.each * (0.5 + dice(going.id, 5))))
	const out: Fallen['people'] = []
	for (let i = 0; i < count; i++) {
		// (a model's front is its +z)
		const far = at.size[2] / 2 + 1 + i * 0.5
		const aside = (i - (count - 1) / 2) * 0.9
		const spot = {
			x: at.x + exactMath.sin(at.yaw) * far + exactMath.cos(at.yaw) * aside,
			z: at.z + exactMath.cos(at.yaw) * far - exactMath.sin(at.yaw) * aside
		}
		const who = people.who[Math.floor(dice(going.id, 6 + i) * people.who.length)]
		const one = world.spawn(who, people.owner, spot)
		world.issue({ type: 'order', player: people.owner, entities: [one.id], order: { type: 'move', point: people.to } })
		out.push({ id: one.id, to: people.to })
	}
	const state = world.state(fallen)
	world.setState(fallen, { ...state, people: [...state.people, ...out] })
}

/** The next step of one: what it is after, nothing once it is done with */
function goOn(world: World, going: Going): Going | undefined {
	const { id, end, step } = going
	const doodad = id >= 0 && step !== 'falling' ? world.map.doodads.find((each) => each.id === id) : undefined
	const entity = id < 0 ? world.entities.get(-id) : undefined
	if (id < 0 ? !entity?.alive : step !== 'falling' && !doodad) return undefined
	const after = (step: Step, seconds: number): Going => ({ ...going, step, next: world.time + seconds })
	switch (step) {
		case 'waits':
			if (end === 'fall') {
				const groans = RULE.groans * (0.8 + dice(id, 3) * 0.4)
				say(world, going, 'groans', groans)
				return after('groans', groans)
			}
			say(world, going, 'cracked')
			if (entity && entity.health > entity.maxHealth * 0.55)
				world.damage(entity, entity.health - entity.maxHealth * 0.55, undefined, { damageType: 'true' })
			return after('cracked', end === 'smoke' ? Infinity : between(RULE.cracks, dice(id, 3)))
		case 'cracked': {
			const lasts = going.lasts !== undefined ? going.lasts * (0.8 + dice(id, 4) * 0.4) : between(RULE.burns, dice(id, 4))
			if (doodad) {
				const burning = dressOf(doodad.model)?.steps?.[1]
				const whole = !burning || nameOf(burning) === nameOf(doodad.model)
				const tint = doodad.tint ?? [1, 1, 1]
				changeScenery(world, {
					put: [
						{
							...doodad,
							...(whole ? { tint: [tint[0] * CHAR[0], tint[1] * CHAR[1], tint[2] * CHAR[2]] } : { model: pathOf(burning) }),
							light: { ...doodad.light, on: false }
						}
					]
				})
			}
			say(world, going, 'burning')
			runOut(world, going)
			return { ...after('burning', lasts), lasts }
		}
		case 'burning':
		case 'groans': {
			if (entity) {
				say(world, going, 'falling')
				world.kill(entity, undefined, false, 'fell')
				return undefined
			}
			const how = going.how ?? dressOf(doodad!.model)?.fall ?? 'crumble'
			const { size } = sizeOfDoodad(doodad!)
			const time = Math.min(
				5,
				{ crumble: 1.1, cave: 2.4, topple: 2.6, slide: 3.2, sink: 2.5 }[how] * Math.min(2, Math.max(0.8, Math.sqrt(Math.max(...size) / 5)))
			)
			const { x, z } = doodad!
			const to = going.to ?? { x: x + (dice(id, 7) - 0.5) * 20, z: z + (dice(id, 8) - 0.5) * 20 }
			say(world, { ...going, how, to }, 'falling', time)
			changeScenery(world, { remove: [id], falls: { how, time, to } })
			clear(world, doodad!, !goesWhole(how))
			// (its grass now, with its walls: the ways are cut once for both)
			if (!goesWhole(how) && !isBridge(doodad!)) mow(world, doodad!, size, doodad!.yaw)
			return { ...after('falling', time * RULE.ruin[how]), how, to, was: structuredClone(doodad!) }
		}
		case 'falling': {
			const was = going.was!
			const { x, z, name } = was
			if (goesWhole(going.how)) {
				// into the water where it slid to, or where it stood
				const drifts = flotsam(
					world,
					going.how === 'slide' && going.to ? towards(was, going.to, sizeOfDoodad(was).size[0]) : was,
					sizeOfDoodad(was).size,
					id
				)
				if (drifts.length) changeScenery(world, { put: drifts })
			} else {
				changeScenery(world, { put: ruinOf(world, was) })
				if (!isBridge(was)) scorch(world, was, sizeOfDoodad(was).size, was.yaw)
			}
			world.events.emit(fallStep, { id, step: 'down', ...sizeOfDoodad(was), ...(name && { name }), how: going.how, to: going.to })
			down(world, { id, ...(name && { name }), x, z })
			return undefined
		}
	}
}

function down(world: World, what: { id: number; name?: string; x: number; z: number }): void {
	world.events.emit(cameDown, what)
	if (what.name) signal(world, what.name)
	// (the bell that hung in it)
	const { bell } = world.state(fallen)
	if (bell && away(bell, what) < 4) silence(world)
}

/** A line whose time has come */
function carryOut(world: World, act: Act): void {
	if ('smoke' in act) smoke(world, act.smoke, act)
	else if ('burn' in act) burn(world, act.burn, act)
	else if ('fall' in act) bringDown(world, act.fall, act)
	else if ('bells' in act) ring(world, act.bells)
	else if ('silence' in act) silence(world)
	else signal(world, act.signal)
}

/** People who cannot fight do not stand about beside a fire */
function flee(world: World, going: readonly Going[]): void {
	for (const each of going) {
		if (each.step !== 'burning' && each.step !== 'groans') continue
		const at = placeOfId(world, each.id)
		if (!at) continue
		for (const one of world.query({ near: at, radius: RULE.flees.near, kinds: ['unit'] })) {
			if (!one.alive || one.def.attacks?.length || one.def.race === 'dreadmarrow' || one.def.ignored || one.def.invulnerable || one.orders.length)
				continue
			const far = Math.max(away(one.pos, at), 0.1)
			const point = { x: one.pos.x + ((one.pos.x - at.x) / far) * RULE.flees.far, z: one.pos.z + ((one.pos.z - at.z) / far) * RULE.flees.far }
			world.issue({ type: 'order', player: one.owner, entities: [one.id], order: { type: 'move', point } })
		}
	}
}

/**
 * Those whose time has come go on: of what changes the scenery one at a time, a fall that begins before a ruin before a house that takes
 * fire. `looks`: whether this is one of the looks, where all the rest goes on too and a fall may begin
 */
function goOnWith(world: World, looks: boolean): void {
	const { time } = world
	const { going } = world.state(fallen)
	const due = going.filter(({ next }) => time >= next)
	const begins = ({ step }: Going) => step === 'groans' || step === 'burning'
	const changes = due.filter(({ id, step }) => id >= 0 && step !== 'waits')
	const heavy = (looks ? changes.find(begins) : undefined) ?? changes.find(({ step }) => step === 'falling') ?? changes.find((each) => !begins(each))
	let falls = !!heavy && begins(heavy)
	for (const each of going) {
		const light = looks && due.includes(each) && !changes.includes(each) && !(begins(each) && falls)
		if (each !== heavy && !light) {
			// a building in flames loses its health to them, so that its bar and its looks know
			const entity = looks && each.id < 0 && each.step === 'burning' ? world.entities.get(-each.id) : undefined
			if (entity?.alive) {
				const left = Math.max((each.next - time) * (world.tickRate / RULE.every), 1)
				world.damage(entity, (entity.health * 0.9) / left, undefined, { damageType: 'true' })
			}
			continue
		}
		falls ||= begins(each)
		const next = goOn(world, each)
		const now = world.state(fallen)
		world.setState(fallen, { ...now, going: now.going.flatMap((other) => (other.id !== each.id ? [other] : next ? [next] : [])) })
	}
}

const system = {
	name: 'oathbone.fall',
	phase: 'cleanup' as const,
	every: RULE.turns,
	update(world: World) {
		const { time } = world
		if (world.tick % RULE.every >= RULE.turns) return goOnWith(world, false)
		// (what burns is told again and again: a screen may have come to it late, by a save or in the middle)
		if (world.tick % (RULE.tells * world.tickRate) < RULE.every) {
			const steps = world.state(fallen).going.flatMap((going): FallStep[] => {
				const at = going.step === 'cracked' || going.step === 'burning' ? sizeOf(world, going.id) : undefined
				return at ? [{ id: going.id, step: going.step as 'cracked' | 'burning', ...at }] : []
			})
			if (steps.length) world.events.emit(fallNow, { steps })
		}
		const { acts, signals } = world.state(fallen)
		const due = acts.filter(({ act, at }) => time >= (at ?? ('when' in act ? (signals[act.when] ?? Infinity) + (act.after ?? 0) : Infinity)))
		if (due.length) {
			world.setState(fallen, { ...world.state(fallen), acts: acts.filter((each) => !due.includes(each)) })
			for (const { act } of due) carryOut(world, act)
		}
		goOnWith(world, true)
		const state = world.state(fallen)
		if (state.bell && time >= state.bell.next) {
			world.events.emit(bellTolls, { x: state.bell.x, z: state.bell.z })
			world.setState(fallen, { ...state, bell: { ...state.bell, next: time + RULE.bell } })
		}
		if (world.tick % world.tickRate < RULE.every) {
			flee(world, world.state(fallen).going)
			const { people } = world.state(fallen)
			const safe = people.filter(({ id, to }) => {
				const one = world.entities.get(id)
				return !one?.alive || away(one.pos, to) < 3
			})
			for (const { id } of safe) {
				const one = world.entities.get(id)
				if (one?.alive) world.kill(one, undefined, false, 'removed')
			}
			if (safe.length) world.setState(fallen, { ...world.state(fallen), people: people.filter((each) => !safe.includes(each)) })
		}
	}
}

export const fallPack: GamePack = {
	id: 'oathbone.fall',
	components: [fallen],
	events: [fallStep, fallNow, bellTolls, cameDown],
	systems: [system],
	listeners: [
		// a building that came down of it leaves its ruin too, and says its name
		defineListener({
			event: entityDied,
			id: 'oathbone.fell',
			run(world, { entity, reason }) {
				if (!entity.isBuilding || reason !== 'fell') return
				const { id, pos, halfWidth, facing } = entity
				const name = world.nameOf(entity)
				const across = halfWidth * 1.8
				changeScenery(world, { put: rubble(world, pos, [across, across, across], facing, id) })
				scorch(world, pos, [across, across, across], facing)
				down(world, { id: -id, ...(name && { name }), x: pos.x, z: pos.z })
			}
		})
	]
}
