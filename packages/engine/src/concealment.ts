import { cellsChanged, groundReshaped, rustled } from '#engine/engineEvents'
import type { Entity } from './entity'
import { exposure, detection } from './entity'
import type { GamePack } from './packs/pack'
import { defineHook, type HookDef } from './hooks'
import type { System } from './registry'
import type { World } from './world'
import { replicateEvent } from './replication'
import { floodCells } from './cellPatches'

/**
 * Hiding places painted on a map, as a layer of cells (`CellLayerDef`): tall grass, a forest's edge. Who stands in one
 * is seen by another team only from inside the same patch of it (the cells of the layer that touch, sides or corners),
 * or from close by (`reach`). An attacker in one is seen by whom it hits for a moment, as anyone is (`expose`), and
 * what detects the invisible (`entity.detected`) sees it too. A game turns it on, on as many layers as it likes:
 *
 *     export const rules = { ...myGame, packs: [concealmentPack({ layer: 'bush' })] }
 *
 * Everything that asks what a team sees (`world.isVisibleTo`) goes by it: what units pick to attack, the commands a
 * player may give, the fog's memory, and each player's snapshots, so the computer player and the players over a wire
 * see what the rules let them. Nothing is saved: it is worked out from the layer and where everyone stands
 *
 * @beta
 */
export interface ConcealmentOptions {
	/** The layer of cells that hides (`Terrain.cells`): any cell of it with a value other than 0 */
	layer: string
	/** How near, in cells, someone of another team has to be to see into it from outside: 2 when left out */
	reach?: number
	/**
	 * What it hides: units on the ground, of anyone, when left out (not structures, not what flies). A game's own, to hide
	 * heroes only or let some types never hide
	 */
	hides?: (world: World, entity: Entity) => boolean
	/**
	 * Whether a team sees a hidden entity anyway, after what the patch and `reach` make of it: a ward, a scout's ability.
	 * Asked only of what would otherwise be hidden
	 */
	seenBy?: (world: World, entity: Entity, team: number) => boolean
	/**
	 * Whether one hidden in it gives itself away by moving, as the brush of a hero arena game shakes: the teams that do not see it are
	 * told where it moves in it and steps into it (a `rustle` event, where they see the ground; not who), and their
	 * screens shake the bushes there. `true` for every team, a function to say for each (`team`), no when left out:
	 * a hidden unit shakes nothing on the screens of those who do not see it
	 */
	rustle?: boolean | ((world: World, entity: Entity, team: number) => boolean)
	/** How often one moving in it is told again, in seconds: 0.3 when left out. Stepping in is told at once */
	rustleEvery?: number
	/** The id of its hook and its system, to replace or leave out: `concealment:<layer>` when left out */
	id?: string
	/**
	 * Which cells of the layer hide, by their index: every cell that is not 0 when left out. The patches are of the
	 * cells that do (those that touch), so grass that is cut or burnt neither hides nor joins two patches. What the
	 * foliage pack hides by: a style that conceals, in a state that still does (`foliagePack`). Asked as the patches are
	 * worked out, not for every unit
	 */
	conceals?: (world: World, cell: number) => boolean
	/**
	 * Other layers whose cells decide what hides (`conceals`), by id: the patches are worked out again when one of them
	 * changes, as when the layer itself does. The foliage pack's state layer (`foliageStateLayer`)
	 */
	follows?: readonly string[]
	/**
	 * Told of each unit on the map as the count goes through the units at the start of a tick (alive, not inside
	 * anything), with the cell it stands in (`unit`), and once the count is done (`done`, whether it changed cells of the
	 * layer or of one it follows: the count is made again of the patches as they are now). What the foliage pack
	 * tramples by, in the same pass over the units as the count (`FoliageStyleDef.trample`). Never told from a `visible`
	 * asked before the tick's count
	 */
	eachUnit?: { unit(world: World, entity: Entity, cell: number): void; done(world: World): boolean }
}

/** What a world's patches of a layer are, worked out once and again when the layer changes */
interface Patches {
	/** The cells of the layer this was worked out from: another array (the map resized, a save loaded) works it out again */
	cells: Uint8Array | undefined
	/** The patch of each cell, 1 and up; 0 for none */
	of: Int32Array
	/** Which cells hide, of a layer whose pack says (`ConcealmentOptions.conceals`): filled again as the patches are worked out */
	hiding: Uint8Array | undefined
	/** Which cells of the layer hide, as the pack on it says: every cell not 0 where none says */
	conceals: ConcealmentOptions['conceals']
	/** The highest patch number given yet: a patch parted from another is given the next */
	next: number
	/** Scratch of a parting (`part`): the cells a search went through, by the search's stamp, and which search each */
	searched: Int32Array
	searcher: Uint8Array
	stamp: number
	dirty: boolean
	/** Whether `occupied` was worked out yet: at the start of every tick, by the system, and never in the middle of one */
	counted: boolean
	/** The patches each team has someone on the ground in, by team */
	occupied: Map<number, Set<number>>
	stop: () => void
}

const known = new WeakMap<World, Map<string, Patches>>()

/** The hook of a concealment pack, with how it hides: what its patches are worked out by, wherever they are asked for */
interface ConcealingHook extends HookDef {
	readonly concealing: ConcealmentOptions
}

/** How the game's pack on a layer hides in it (`conceals`, `follows`), read from its hook: none where no pack is on it */
function concealingOf(world: World, layer: string): ConcealmentOptions | undefined {
	for (const hook of world.registry.assembly?.hooks ?? []) {
		const concealing = (hook as Partial<ConcealingHook>).concealing
		if (concealing?.layer === layer) return concealing
	}
	return undefined
}

/** The patches of the layer of a world, worked out again when the layer, or one it follows, changed since */
function patchesOf(world: World, layer: string): Patches {
	let byLayer = known.get(world)
	if (!byLayer) known.set(world, (byLayer = new Map()))
	let patches = byLayer.get(layer)
	if (!patches) {
		const how = concealingOf(world, layer)
		const follows = how?.follows ?? []
		const made: Patches = {
			cells: undefined,
			of: new Int32Array(0),
			hiding: undefined,
			conceals: how?.conceals,
			next: 0,
			searched: new Int32Array(0),
			searcher: new Uint8Array(0),
			stamp: 0,
			dirty: true,
			counted: false,
			occupied: new Map(),
			stop: () => {}
		}
		// the cells that changed followed one by one, where that is sure to come to what working them all out again
		// would; else only marked, worked out at the next ask, so a layer changed many times in a tick is worked out once
		const stopCells = world.events.on(cellsChanged, (change) => {
			if (change.layer === layer || follows.includes(change.layer)) follow(world, made, layer, change.cells)
		})
		// the ground reshaped with its layers of cells as the patch has them (`World.reshapeGround`), which no change of
		// cells is said for: worked out again whole, as a world loaded from a save made after works them out
		const stopGround = world.events.on(groundReshaped, ({ patch }) => {
			const cells = patch.cells
			if (cells && (layer in cells || follows.some((id) => id in cells))) made.dirty = true
		})
		made.stop = () => {
			stopCells()
			stopGround()
		}
		byLayer.set(layer, (patches = made))
	}
	const cells = world.terrain.cells[layer]
	if (patches.dirty || patches.cells !== cells) {
		label(world, patches, cells)
		patches.cells = cells
		patches.dirty = false
	}
	return patches
}

/**
 * The patches of a layer of a world worked out again whole at the next ask: after what decides which cells hide
 * changed while no cell did (a style's `conceals` changed in play, `debug.cellStyles`), who has someone in which
 * counted again of them
 *
 * @internal
 */
export function markPatchesStale(world: World, layer: string): void {
	const patches = known.get(world)?.get(layer)
	if (!patches) return
	patches.dirty = true
	// who is in which patch counted again of the new patches, at the next ask
	patches.counted = false
}

/**
 * The patches of a layer: each cell the number of the patch it is in, of the cells that hide and touch (corners too).
 * Into the patches' own arrays, where they are the size of the map
 */
function label(world: World, patches: Patches, cells: Uint8Array | undefined): void {
	const { width, depth } = world.terrain
	// a new one each time: as quick as clearing the last (zeroed as it is made), and nothing holds the last
	const of = (patches.of = new Int32Array(width * depth))
	if (!cells) return
	// the cells that hide, each asked once: every cell not 0, or those of them the pack says
	let hiding = cells
	const { conceals } = patches
	if (conceals) {
		if (patches.hiding?.length !== cells.length) patches.hiding = new Uint8Array(cells.length)
		hiding = patches.hiding!
		for (let c = 0; c < cells.length; c++) hiding[c] = cells[c] && conceals(world, c) ? 1 : 0
	}
	let next = 0
	const stack: number[] = []
	// each patch the one flood fill a game's `patchCells` is too, numbered in the order its first cell comes
	for (let start = 0; start < hiding.length; start++) if (hiding[start] && !of[start]) floodCells(width, depth, hiding, -1, start, of, ++next, stack)
	patches.next = next
}

/** The eight cells about one, in order round it (a corner, a side, a corner…): what is asked of a cell that stops hiding */
const ROUND_X = [-1, 0, 1, 1, 1, 0, -1, -1] as const
const ROUND_Z = [-1, -1, -1, 0, 1, 1, 1, 0] as const

/**
 * Cells of the layer, or of one it follows, changed: each that started or stopped hiding is followed into the
 * patches where that is sure (`leave`, `join`), so that a fire that changes cells every tick does not have the whole
 * map worked out again every tick. Where it is not, the patches are marked to be worked out again at the next ask
 */
function follow(world: World, patches: Patches, layer: string, changed: readonly number[]): void {
	if (patches.dirty) return
	const cells = world.terrain.cells[layer]
	if (!cells || patches.cells !== cells || patches.of.length !== cells.length) return void (patches.dirty = true)
	const { of, conceals } = patches
	for (let i = 0; i < changed.length; i++) {
		const cell = changed[i]
		const was = of[cell] !== 0
		const now = cells[cell] !== 0 && (!conceals || conceals(world, cell))
		if (was === now) continue
		if (!(was ? leave(world, patches, cell) : join(world, patches, cell))) return void (patches.dirty = true)
	}
}

/**
 * A cell stops hiding: out of its patch. The patch stays one where the cells about it that hide touch each other
 * round it (one run of them round the cell, a corner between two sides counting as touching): any way through the
 * cell goes round it. Else the patch may have come apart there, and the parts are looked for (`part`)
 */
function leave(world: World, patches: Patches, cell: number): boolean {
	const { width, depth } = world.terrain
	const { of } = patches
	of[cell] = 0
	const x = cell % width
	const z = (cell - x) / width
	// which of the eight hide, round the cell
	let mask = 0
	for (let i = 0; i < 8; i++) {
		const nx = x + ROUND_X[i]
		const nz = z + ROUND_Z[i]
		if (nx >= 0 && nz >= 0 && nx < width && nz < depth && of[nz * width + nx]) mask |= 1 << i
	}
	// a corner between two sides that hide is passed through (the sides touch across it)
	let joined = mask
	for (let i = 0; i < 8; i += 2) if (!(mask & (1 << i)) && mask & (1 << ((i + 7) & 7)) && mask & (1 << (i + 1))) joined |= 1 << i
	// the runs of them round the cell: where one starts after one that does not hide
	const starts: number[] = []
	for (let i = 0; i < 8; i++) if (joined & (1 << i) && !(joined & (1 << ((i + 7) & 7)))) starts.push(i)
	if (starts.length <= 1) return true
	// a cell of each run, of those that hide (a run starts at one, or at a corner joined between two that do)
	const from = starts.map((i) => {
		const at = mask & (1 << i) ? i : (i + 1) & 7
		return (z + ROUND_Z[at]) * width + x + ROUND_X[at]
	})
	part(world, patches, from)
	return true
}

/**
 * A patch may have come apart: searches from a cell of each part, a step each in turn, through the cells of the
 * patch. Two that meet are one part; one that runs out has gone through a part of its own, given a patch number of
 * its own. It stops as soon as one search is left: what it goes through is about the smaller parts, not the patch
 */
function part(world: World, patches: Patches, from: number[]): void {
	const { width, depth } = world.terrain
	const { of } = patches
	if (patches.searched.length !== of.length) {
		patches.searched = new Int32Array(of.length)
		patches.searcher = new Uint8Array(of.length)
		patches.stamp = 0
	}
	const stamp = ++patches.stamp
	const { searched, searcher } = patches
	const patch = of[from[0]]
	const count = from.length
	// each search's cells to go on from, the cells it went through, and the search it is one with now
	const queues = from.map((cell) => [cell])
	const heads = from.map(() => 0)
	const went = from.map((cell) => [cell])
	const one = from.map((_, i) => i)
	const done = from.map(() => false)
	const find = (i: number) => {
		while (one[i] !== i) i = one[i] = one[one[i]]
		return i
	}
	from.forEach((cell, i) => {
		searched[cell] = stamp
		searcher[cell] = i
	})
	let going = count
	while (going > 1) {
		for (let s = 0; s < count && going > 1; s++) {
			if (one[s] !== s || done[s]) continue
			if (heads[s] >= queues[s].length) {
				done[s] = true
				going--
				continue
			}
			const cell = queues[s][heads[s]++]
			const x = cell % width
			const z = (cell - x) / width
			for (let i = 0; i < 8; i++) {
				const nx = x + ROUND_X[i]
				const nz = z + ROUND_Z[i]
				if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
				const n = nz * width + nx
				if (of[n] !== patch) continue
				if (searched[n] === stamp) {
					// met another search: one part, gone on as one
					const other = find(searcher[n])
					if (other === s) continue
					one[other] = s
					for (let k = heads[other]; k < queues[other].length; k++) queues[s].push(queues[other][k])
					for (const each of went[other]) went[s].push(each)
					going--
					continue
				}
				searched[n] = stamp
				searcher[n] = s
				queues[s].push(n)
				went[s].push(n)
			}
		}
	}
	// the parts that ran out, but one where none is left going: patches of their own
	let kept = from.findIndex((_, s) => one[s] === s && !done[s])
	for (let s = 0; s < count; s++) {
		if (one[s] !== s || s === kept) continue
		if (kept < 0) {
			kept = s
			continue
		}
		const number = ++patches.next
		for (const cell of went[s]) of[cell] = number
	}
}

/**
 * A cell starts hiding: into the patch about it, or a patch of its own where none is about. Where it joins two
 * patches into one it is not followed (false): the patches are worked out again
 */
function join(world: World, patches: Patches, cell: number): boolean {
	const { width, depth } = world.terrain
	const { of } = patches
	const x = cell % width
	const z = (cell - x) / width
	let found = 0
	for (let i = 0; i < 8; i++) {
		const nx = x + ROUND_X[i]
		const nz = z + ROUND_Z[i]
		if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
		const patch = of[nz * width + nx]
		if (!patch || patch === found) continue
		if (found) return false
		found = patch
	}
	of[cell] = found || ++patches.next
	return true
}

/** Units on the ground, not structures: what hides when a game does not say */
const onTheGround = (_world: World, entity: Entity) => !entity.def.footprint && !entity.flying && entity.def.kind === 'unit'

/**
 * The patch of a layer an entity stands in, 1 and up, or 0 where it stands in none (`ConcealmentOptions`). For a
 * game's rules and screen: who is in the grass
 *
 * @beta
 */
export function patchAt(world: World, layer: string, x: number, z: number): number {
	const { terrain } = world
	if (x < 0 || z < 0 || x >= terrain.width || z >= terrain.depth) return 0
	return patchesOf(world, layer).of[Math.floor(z) * terrain.width + Math.floor(x)]
}

/**
 * A game where what stands in a layer of cells is hidden from the teams that are not in it with them (see
 * `ConcealmentOptions`): a `visible` hook, and a system that works out who has someone in which patch at the start of
 * every tick (the same in every copy of the game, whoever asks what in between). On as many layers as it is given
 *
 * @beta
 */
export function concealmentPack(options: ConcealmentOptions): GamePack {
	const { layer, hides = onTheGround, seenBy } = options
	const reach = options.reach ?? 2
	const id = options.id ?? `concealment:${layer}`
	const { rustle } = options
	const count: System = {
		name: id,
		phase: 'commands',
		update(world) {
			if (!world.terrain.cells[layer]) return
			const patches = patchesOf(world, layer)
			const { eachUnit } = options
			countOccupied(world, patches, hides, eachUnit)
			// what the pass changed (grass trampled flat) counted again, of the patches as it left them
			if (eachUnit?.done(world)) countOccupied(world, patchesOf(world, layer), hides)
			if (rustle) tellRustles(world, layer, patches, hides, rustle, options.rustleEvery ?? 0.3)
		}
	}
	const visible = defineHook({
		hook: 'visible',
		id,
		run(world, event) {
			if (!event.visible) return
			const { entity, team } = event
			if (!world.terrain.cells[layer]) return
			const patches = patchesOf(world, layer)
			const { width, depth } = world.terrain
			const { x, z } = entity.pos
			if (x < 0 || z < 0 || x >= width || z >= depth) return
			const patch = patches.of[Math.floor(z) * width + Math.floor(x)]
			if (!patch || !hides(world, entity)) return
			// seen for a moment by whom it hit, and by what sees the invisible
			if (entity.get(exposure)?.has(team) || entity.get(detection)?.has(team)) return
			// worked out at the start of the tick; once, where nothing ticked yet (a world just made or loaded: as it would be)
			if (!patches.counted) countOccupied(world, patches, hides)
			if (patches.occupied.get(team)?.has(patch)) return
			// someone of the team close by. Into a list of its own (asked for every entity, team and target search, and
			// nothing in the loop asks again): not the caller's, which may be going through a query of its own
			for (const near of world.spatial.query(x, z, reach, nearby)) {
				if (near === entity || !near.alive || near.hidden) continue
				if (world.player(near.owner).team !== team || world.player(near.owner).neutral) continue
				const dx = near.pos.x - x
				const dz = near.pos.z - z
				if (dx * dx + dz * dz <= reach * reach) return
			}
			if (seenBy?.(world, entity, team)) return
			event.visible = false
		}
	})
	// how it hides, for its patches wherever they are asked for: this hook, its system, `patchAt`
	const hook: ConcealingHook = { ...visible, concealing: options }
	return { id: 'concealment', options, hooks: [hook], systems: [count] }
}

/** What the `visible` hook finds near a hidden one, kept between asks so that asking allocates nothing */
const nearby: Entity[] = []

/** Where each that hides stood the tick before, and in which patch: what a rustle is told from. Not the world's state */
const stood = new WeakMap<World, Map<number, { x: number; z: number; patch: number }>>()

/** One hidden that moved in a patch, or stepped into one: told to the teams the game says (`ConcealmentOptions.rustle`) */
function tellRustles(
	world: World,
	layer: string,
	patches: Patches,
	hides: NonNullable<ConcealmentOptions['hides']>,
	rustle: NonNullable<ConcealmentOptions['rustle']>,
	seconds: number
): void {
	let was = stood.get(world)
	if (!was) stood.set(world, (was = new Map()))
	const every = Math.max(1, Math.round(seconds / world.dt))
	const { width, depth } = world.terrain
	const teams = typeof rustle === 'function' ? [...new Set([...world.players.values()].filter((p) => !p.neutral).map((p) => p.team))] : undefined
	// the actors only: scenery stands still and is neutral, which neither rustles nor has a team in a patch
	for (const entity of world.units.values()) {
		if (!entity.alive || entity.hidden || !hides(world, entity)) continue
		const { x, z } = entity.pos
		const patch = x < 0 || z < 0 || x >= width || z >= depth ? 0 : patches.of[Math.floor(z) * width + Math.floor(x)]
		const before = was.get(entity.id)
		if (!before) {
			was.set(entity.id, { x, z, patch })
			continue
		}
		const dx = before.x - x
		const dz = before.z - z
		const moved = dx * dx + dz * dz > 1e-4
		const entered = !!patch && patch !== before.patch
		before.x = x
		before.z = z
		before.patch = patch
		if (!patch || !moved || (!entered && (world.tick + entity.id) % every !== 0)) continue
		const told = teams && typeof rustle === 'function' ? teams.filter((team) => rustle(world, entity, team)) : undefined
		if (told && !told.length) continue
		world.events.emit(rustled, { layer, entity, x, z, entered, ...(told && { teams: told }) })
	}
	if (was.size > world.entities.size * 2 + 64) for (const id of was.keys()) if (!world.entities.has(id)) was.delete(id)
}

/** The patches each team has someone in, worked out anew; each unit told to `each` on the way (`ConcealmentOptions.eachUnit`) */
function countOccupied(
	world: World,
	patches: Patches,
	hides: NonNullable<ConcealmentOptions['hides']>,
	each?: ConcealmentOptions['eachUnit']
): void {
	patches.counted = true
	const { occupied, of } = patches
	for (const set of occupied.values()) set.clear()
	const { width, depth } = world.terrain
	// the actors only: scenery stands still and is neutral, which neither rustles nor has a team in a patch
	for (const entity of world.units.values()) {
		if (!entity.alive || entity.hidden) continue
		const { x, z } = entity.pos
		if (x < 0 || z < 0 || x >= width || z >= depth) continue
		const cell = Math.floor(z) * width + Math.floor(x)
		each?.unit(world, entity, cell)
		if (!hides(world, entity)) continue
		const patch = of[cell]
		if (!patch) continue
		const owner = world.player(entity.owner)
		if (owner.neutral) continue
		let set = occupied.get(owner.team)
		if (!set) occupied.set(owner.team, (set = new Set()))
		set.add(patch)
	}
}

/** One hidden moving in a layer: where the player sees the ground, to whom the rules tell it, a shake of the bushes */
export const toldRustle = replicateEvent(rustled, 'rustle', ({ layer, entity, x, z, entered, teams }, view) => {
	if (view.observer || view.knows(entity) || !view.sees(x, z)) return undefined
	if (teams && !teams.includes(view.team)) return undefined
	return { type: 'rustle', layer, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, ...(entered && { entered }) }
})
