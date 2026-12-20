/**
 * Whether a game comes out the same (determinism plan D1): the simulation's state as data and as a hash, and a check
 * that runs a world twice, and on from a save, and says the first tick and the first thing they differ at. What a
 * replay of commands, a save that goes on exactly and a game the same in every browser stand on
 */
import { type Rules, loadWorld } from './game'
import { decodeSave, encodeSave, saveWorld, type WorldSave } from './save'
import type { Registry } from './registry'
import { teamMemory } from './session/memory'
import type { World } from './world'
import { fighting } from './entity'
import { hashText } from './math'

/**
 * The simulation's state as plain data: its save, which holds all of it, but what each team's screens remember of the
 * map, which is the watchers' (`teamMemory`)
 *
 * @beta
 */
export function worldState(world: World): WorldSave {
	return decided(saveWorld(world, { reseat: false }), world.registry)
}

/**
 * A save as what decides the game: without what each team's screens remember of the map (`teamMemory`: kept in the
 * world for who comes back, written by whoever watches it, and read by nothing that decides), and, with the rules, the
 * components nobody would have made had nobody asked for them (`unasked`)
 */
function decided(save: WorldSave, registry?: Registry): WorldSave {
	const { [teamMemory.id]: _memory, ...state } = save.state
	const kept = (components: Record<string, unknown>) => (registry ? unasked(registry, components) : components)
	return {
		...save,
		state: kept(state),
		players: save.players.map((player) => ({ ...player, state: kept(player.state) })),
		entities: save.entities.map((entity) =>
			entity.components ? { ...entity, components: kept(entity.components as Record<string, unknown>) } : entity
		)
	}
}

/**
 * Where two saves of a game first differ, as `checkDeterminism` looks (what decides first: the tick, the random state,
 * the players, the entities): the path to it (`entities[id 11].pos.x`) and what each holds there, or nothing when they
 * are the same. What the screens remember of the map, and the hash of the rules they were made with, are left out;
 * with the game's `registry`, so are components that hold what they are made with (a screen asking for one makes it).
 * What a replay that came apart says at its checkpoints (`runReplay`), and `v12 save diff`
 *
 * @beta
 */
export function saveDifference(a: WorldSave, b: WorldSave, registry?: Registry): Difference | undefined {
	const ordered = (save: WorldSave) => {
		const { hash: _rules, ...state } = decided(save, registry)
		return { ...Object.fromEntries(FIRST.map((key) => [key, (state as Partial<Compared>)[key]])), ...state }
	}
	return firstDifference(ordered(a), ordered(b))
}

/**
 * Components as they would be had nobody asked for one that was not there: one that holds what its component makes
 * when asked for (its `default`) is left out. Asking makes one, and a watcher's screen asks for what it shows (a
 * player's objectives), so a world watched and the same world unwatched differ in that alone
 */
function unasked(registry: Registry, components: Record<string, unknown>): Record<string, unknown> {
	const kept: Record<string, unknown> = {}
	for (const [id, value] of Object.entries(components)) {
		const made = registry.component(id)?.default?.()
		if (made !== undefined && JSON.stringify(made) === JSON.stringify(value)) continue
		kept[id] = value
	}
	return kept
}

/**
 * The simulation's state as a hash: two worlds with the same hash are, to all that is saved of them, the same. Fourteen
 * hex digits (cyrb53, of the save as JSON, but the hash of the rules, which another build of the same code writes
 * otherwise): enough to tell drift, not to stand against someone forging a state
 *
 * @beta
 */
export const worldHash = (world: World): string => {
	// the rules' own hash names the code they were built from, which another build of the same game writes otherwise
	const { hash: _rules, ...state } = worldState(world)
	return hashText(canonical(state))
}

/**
 * JSON with the keys of every object in order: the same state as text however it was put together (a component a
 * watcher made early comes first in its object, and later where nobody watched)
 */
function canonical(value: unknown): string {
	return JSON.stringify(value, (_key, each: unknown) => {
		if (!each || typeof each !== 'object' || Array.isArray(each)) return each
		const sorted: Record<string, unknown> = {}
		for (const key of Object.keys(each).sort()) sorted[key] = (each as Record<string, unknown>)[key]
		return sorted
	})
}

/**
 * A quick hash of what a game that came apart differs in first: the tick, the random state, each player's resources,
 * upgrades and supply, and each entity's id, type, owner, place, facing, health, mana, whether it lives, its orders (how
 * many, and the first's kind and target), its buffs (which, and the time left) and its attack's cooldown and swing. Read
 * off the world as it is, with no save: 0.4 ms at 1000 units a side, where `worldHash` takes 66. What a
 * replay of commands keeps every few seconds and checks as it plays (`recordCommands`), and what `checkDeterminism`
 * compares every tick, for the tick a game came apart at; what it leaves out (components, areas, the fog) the whole
 * state, compared every so often, has
 *
 * @beta
 */
export function worldFingerprint(world: World): string {
	const values: number[] = [world.tick, world.rng.save()]
	for (const player of world.players.values()) {
		values.push(player.id, player.supplyUsed, player.supplyCap)
		for (const key of Object.keys(player.resources).sort()) values.push(player.resources[key] ?? 0)
		for (const [upgrade, level] of player.upgrades) values.push(wordOf(upgrade), level)
	}
	for (const entity of world.entities.values()) {
		values.push(
			entity.id,
			wordOf(entity.def.id),
			entity.owner,
			entity.pos.x,
			entity.pos.z,
			entity.facing,
			entity.health,
			entity.mana,
			entity.alive ? 1 : 0
		)
		const order = entity.orders[0]
		values.push(entity.orders.length, order ? wordOf(order.type) : 0, order?.init.target ?? 0)
		values.push(entity.buffs.length)
		for (const buff of entity.buffs) values.push(wordOf(buff.id), buff.remaining)
		if (entity.get(fighting)) values.push(entity.get(fighting)!.cooldown, entity.get(fighting)!.swing)
	}
	return hashWords(new Uint32Array(Float64Array.from(values).buffer))
}

/** A short text as a number, for the fingerprint: FNV-1a of its characters */
function wordOf(text: string): number {
	let h = 0x811c9dc5
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
	return h >>> 0
}

/** cyrb53 of 32-bit words: the bits of numbers, hashed as they are */
function hashWords(words: Uint32Array): string {
	let h1 = 0xdeadbeef
	let h2 = 0x41c6ce57
	for (const word of words) {
		h1 = Math.imul(h1 ^ word, 2654435761)
		h2 = Math.imul(h2 ^ word, 1597334677)
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

/**
 * Where two states first differ: the path to it (`entities[id 11].pos.x`) and what each holds there. Nothing when they
 * are the same. Lists of things with an `id` are named by it, the rest by their place
 *
 * @beta
 */
export function firstDifference(a: unknown, b: unknown, path = ''): Difference | undefined {
	if (Object.is(a, b)) return undefined
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return { path, a, b }
	if (Array.isArray(a) && Array.isArray(b)) {
		for (let i = 0; i < Math.max(a.length, b.length); i++) {
			const each = a[i] ?? b[i]
			const named = each && typeof each === 'object' && 'id' in each ? `[id ${String((each as { id: unknown }).id)}]` : `[${i}]`
			const found = firstDifference(a[i], b[i], `${path}${named}`)
			if (found) return found
		}
		return undefined
	}
	const keys = new Set([...Object.keys(a), ...Object.keys(b)])
	for (const key of keys) {
		const found = firstDifference((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key)
		if (found) return found
	}
	return undefined
}

/**
 * Where two states differ (`firstDifference`)
 *
 * @beta
 */
export interface Difference {
	/** The path to it in the state: `entities[id 11].pos.x` */
	path: string
	/** What the first holds there */
	a: unknown
	/** What the second holds there */
	b: unknown
}

/**
 * Where two runs of a game came apart: the first tick they were looked at and differed, and what differed first
 *
 * @beta
 */
export interface Apart extends Difference {
	/** The tick they were looked at and differed */
	tick: number
}

/**
 * How a game is checked for coming out the same (`checkDeterminism`)
 *
 * @beta
 */
export interface DeterminismOptions {
	/** How many ticks each world runs */
	ticks: number
	/**
	 * How often their whole state is compared, in ticks: every 30 when left out. Their fingerprints
	 * (`worldFingerprint`) are compared every tick, and the whole state at once where those differ, so that the tick
	 * said is the one they came apart at
	 */
	every?: number
	/**
	 * A tick to save a third world at, and load a fourth from that save (`loadWorld`, with `game`): the game saved and
	 * the game loaded are run on side by side and compared. Not done when left out
	 */
	from?: number
	/** The game the save is loaded with, for `from` */
	rules?: Rules
}

/**
 * What the check found: for each run, where it came apart from the first, or `null` for the same to the last tick
 *
 * @beta
 */
export interface DeterminismReport {
	/** A second world made the same way and run the same */
	twice: Apart | null
	/** A world loaded from a save taken at `from`, beside the world the save was taken of: none when `from` was not said */
	fromSave?: Apart | null
}

/**
 * Makes a world twice with `make` (the same seed, the same commands given in it, as a replay would) and runs them side
 * by side, comparing their fingerprints every tick and their states (and the order each player's entities are filed
 * in) every `every` ticks; with `from`, a third is saved at that tick and a fourth loaded
 * from the save, and the two run on side by side. Says, for each, the first tick and thing it differs at, or that it does not. A test of a game's
 * own systems: one that reads `Math.random`, the clock, or the order of something unordered is found here
 *
 *     const report = await checkDeterminism(() => makeMyGame(1), { ticks: 1800, from: 300, rules })
 *     expect(report).toEqual({ twice: null, fromSave: null })
 *
 * @public
 */
export async function checkDeterminism(make: () => World | Promise<World>, options: DeterminismOptions): Promise<DeterminismReport> {
	const { ticks, every = 30, from } = options
	if (from !== undefined && !options.rules) throw new Error('checkDeterminism: a check from a save needs the game to load it with (game)')
	const first = await make()
	const second = await make()
	// the game that is saved at `from` and goes on, and the game loaded from that save beside it
	const saved = from === undefined ? undefined : await make()
	let loaded: World | undefined
	const report: DeterminismReport = { twice: null, ...(from !== undefined && { fromSave: null }) }
	try {
		for (let tick = 1; tick <= ticks; tick++) {
			first.step()
			if (!report.twice) second.step()
			if (saved && !report.fromSave) {
				saved.step()
				loaded?.step()
				if (saved.tick === from) {
					// as a file keeps it (`encodeSave`): what a save cannot hold is lost here as it would be there
					loaded = await loadWorld(decodeSave(encodeSave(saveWorld(saved))), { rules: options.rules! })
				}
			}
			// the fingerprint every tick, for the tick they came apart at; the whole state every `every`, and at once where
			// the fingerprints differ, for what it is
			const whole = tick % every === 0
			if (!report.twice && (whole || worldFingerprint(first) !== worldFingerprint(second)))
				report.twice = apartAt(first.tick, compared(first), compared(second))
			const going = loaded && !report.fromSave && saved!.tick > from!
			if (going && (whole || worldFingerprint(saved!) !== worldFingerprint(loaded!)))
				report.fromSave = apartAt(saved!.tick, compared(saved!), compared(loaded!))
			if (report.twice && (from === undefined || report.fromSave)) break
		}
	} finally {
		first.dispose()
		second.dispose()
		saved?.dispose()
		loaded?.dispose()
	}
	return report
}

/**
 * What is compared of a world: its state (`worldState`), and the order its index gives each player's entities in
 * (`world.index.ownedBy`), which a save does not hold and which decides what is picked first among equals (the closest
 * drop-off, a shopper, who shares the experience): a world loaded from a save has to give them in the same order
 */
type Compared = WorldSave & { owned: Record<number, number[]> }

const compared = (world: World): Compared => ({
	...worldState(world),
	owned: Object.fromEntries([...world.players.keys()].map((player) => [player, [...world.index.ownedBy(player)].map((entity) => entity.id)]))
})

/**
 * What is looked at first: what is decided (the random state, the players, the entities, the order they are filed in)
 * before what follows from it (the fog, which units see), so that what is said is where it began
 */
const FIRST: (keyof Compared)[] = ['tick', 'rng', 'players', 'entities', 'owned', 'units']

const apartAt = (tick: number, a: Compared, b: Compared): Apart | null => {
	const ordered = (state: Compared) => ({ ...Object.fromEntries(FIRST.map((key) => [key, state[key]])), ...state })
	const found = firstDifference(ordered(a), ordered(b))
	return found ? { tick, ...found } : null
}
