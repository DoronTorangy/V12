import { defineComponent } from './components'
import type { CellLayerDef } from './cellLayers'
import type { FOLIAGE_STATE, FoliageStyleDef } from './foliage'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Grass growing back. A cell cut, crushed, scorched or burnt comes back by itself where its style says (`regrows`: so
 * many seconds after, then `grows` seconds growing), or when the game says (`regrow`). What the rules keep for it is
 * the world's (`regrowState`, saved): each layer's cells waiting, in the order they are due (then by cell), each with
 * what it does then: start growing (for so many ticks), or stand whole. A tick looks at the front of each layer's list
 * alone, and does at most `REGROW_A_TICK` cells of it; nothing is done while nothing waits, and a list waiting on its
 * first cell costs a comparison. A cell given a new time (ruined again, regrown by the game) keeps its old place in the
 * list, which is passed over when it comes up: each cell's entry now is kept beside the list (`at`: when it is due and
 * what it does then, `keyOf`; not saved), and a save keeps only what is still to come
 */

/** The most cells of a layer grown back (or set growing) a tick: the rest the next ticks, in their order */
const REGROW_A_TICK = 1024

/** What a list is cut back to its waiting part at: once this much of it is done, and half */
const COMPACT_AT = 1024

/** Seconds a cell takes to grow back once it starts by itself, where its style does not say (`FoliageStyleDef.grows`) */
const GROWS = 10

/** A layer's cells waiting to grow back, in the order they are due, then by cell, from `head` */
interface RegrowQueue {
	/** The cells, by index */
	cells: number[]
	/** The tick each is due at */
	due: number[]
	/** What each does then: starts growing for so many ticks (0: whole at once), or stands whole (-1: it grew) */
	grow: number[]
	/** Who had it grow back, by id: 0 for nobody (by itself) */
	by: number[]
	/** Where the waiting part starts: what is before it is done */
	head: number
}

/** What names a cell's entry now (`FoliageRegrowth.index`): when it is due, and whether it is to stand whole then or start growing */
const keyOf = (due: number, grow: number): number => due * 2 + (grow < 0 ? 1 : 0)

/** The cells of the pack's layers that wait to grow back, by layer (`RegrowQueue`) */
type RegrowState = Record<string, RegrowQueue>

/**
 * Where a foliage pack keeps its regrowth (`FoliageRegrowth`), on the pack: for its world state's save to find
 *
 * @internal
 */
export const REGROWTH = Symbol('foliage regrowth')

/** The regrowth of a world's game: none where it has no foliage pack */
const regrowthOf = (world: World): FoliageRegrowth | undefined =>
	(world.registry.assembly?.rules.packs?.find((pack) => REGROWTH in pack) as (GamePack & { [REGROWTH]: FoliageRegrowth }) | undefined)?.[REGROWTH]

/**
 * What waits to grow back in a world (`RegrowState`): plain data, kept by a save as what is still to come, each list
 * from its waiting part
 *
 * @internal
 */
export const regrowState = /* @__PURE__ */ defineComponent<RegrowState>({
	id: 'foliage.regrow',
	default: () => ({}),
	save: (state, world) => saved(state, regrowthOf(world))
})

/** A save's copy of what waits: each list from its waiting part, without what was passed over (given a new time since) */
function saved(state: RegrowState, regrowth: FoliageRegrowth | undefined): RegrowState {
	const copy: RegrowState = {}
	for (const layer of Object.keys(state).sort()) {
		const queue = state[layer]
		const at = regrowth?.indexOf(queue)
		const kept: RegrowQueue = { cells: [], due: [], grow: [], by: [], head: 0 }
		for (let i = queue.head; i < queue.cells.length; i++) {
			if (at && at[queue.cells[i]] !== keyOf(queue.due[i], queue.grow[i])) continue
			kept.cells.push(queue.cells[i])
			kept.due.push(queue.due[i])
			kept.grow.push(queue.grow[i])
			kept.by.push(queue.by[i])
		}
		if (kept.cells.length) copy[layer] = kept
	}
	return copy
}

/** What the pack tells its regrowth of itself: its layers, their state layers, its styles, and how to tell of what grew */
export interface RegrowthHost {
	/** The pack's layers, in order */
	readonly layers: readonly string[]
	/** Each layer's state layer */
	readonly states: readonly string[]
	/** The values of the state layer (`FOLIAGE_STATE`) */
	readonly state: typeof FOLIAGE_STATE
	/** What a style is to the rules (`foliageStyle`) */
	style(game: { cellLayers: readonly CellLayerDef[]; packs?: readonly GamePack[] }, layer: string, value: number): FoliageStyleDef | undefined
	/** Cells stood whole again (`foliageRegrown`), by whom where someone had them */
	regrown(world: World, layer: string, cells: number[], by: number): void
}

/** How each style of the pack's layers grows back, by layer and value, in ticks of a game */
interface RegrowStyles {
	/** The layers of cells it was worked out of */
	of: readonly CellLayerDef[]
	/** The length of a tick it was worked out for */
	dt: number
	/** By layer, by value: ticks after it is ruined that it starts to grow back by itself; -1 for never */
	after: Int32Array[]
	/** By layer, by value: ticks it grows over once it starts by itself */
	grows: Int32Array[]
}

/**
 * Grass growing back, the pack's: what each of its styles says of it, and what a tick and the calls do with a world's
 * `regrowState`. One a pack, for every world of its game: the cells' times now (`at`) are kept by the list they are of
 *
 * @internal
 */
export class FoliageRegrowth {
	/** The system that runs it */
	readonly system: System
	/** Each list's cells' entries now, by cell: the one still to come (`keyOf`), -1 for none */
	private readonly index = new WeakMap<RegrowQueue, Float64Array>()
	private styles: RegrowStyles | undefined
	/** Scratch of a tick: what grows whole, starts growing, and for how long, of a layer */
	private readonly whole: number[] = []
	private readonly wholeBy: number[] = []
	private readonly starting: number[] = []
	private readonly startingFor: number[] = []

	constructor(private readonly host: RegrowthHost) {
		this.system = {
			name: 'foliage.regrow',
			phase: 'resolve',
			update: (world) => {
				// nothing ever waited to grow back: nothing to look at
				if (!world.states.has(regrowState)) return
				this.tick(world, world.state(regrowState))
			}
		}
	}

	/** Each cell's time now of a list (`index`): none where it was never asked for in this process (a save's, loaded) */
	indexOf(queue: RegrowQueue): Float64Array | undefined {
		return this.index.get(queue)
	}

	/** How each style grows back, worked out once for a game's layers of cells and its tick */
	private stylesOf(world: World): RegrowStyles {
		const { cellLayers } = world.registry
		if (this.styles?.of === cellLayers && this.styles.dt === world.dt) return this.styles
		const game = { cellLayers, packs: world.registry.assembly?.rules.packs }
		const styles: RegrowStyles = { of: cellLayers, dt: world.dt, after: [], grows: [] }
		for (const layer of this.host.layers) {
			const after = new Int32Array(256).fill(-1)
			const grows = new Int32Array(256)
			for (let value = 1; value < 256; value++) {
				const style = this.host.style(game, layer, value)
				const regrows = style?.regrows
				if (typeof regrows === 'number' && Number.isFinite(regrows)) after[value] = Math.max(1, Math.round(Math.max(0, regrows) / world.dt))
				grows[value] = Math.max(0, Math.round(Math.max(0, style?.grows ?? GROWS) / world.dt))
			}
			styles.after.push(after)
			styles.grows.push(grows)
		}
		return (this.styles = styles)
	}

	/** A layer's list of a world, made where it has none; and its cells' times now, worked out of it where they were not kept */
	private queueOf(world: World, l: number): { queue: RegrowQueue; at: Float64Array } {
		const state = world.state(regrowState)
		const layer = this.host.layers[l]
		const queue = (state[layer] ??= { cells: [], due: [], grow: [], by: [], head: 0 })
		let at = this.index.get(queue)
		if (!at) {
			// (a list of a save holds only what is still to come: one entry a cell)
			at = new Float64Array(world.terrain.width * world.terrain.depth).fill(-1)
			for (let i = queue.head; i < queue.cells.length; i++) at[queue.cells[i]] = keyOf(queue.due[i], queue.grow[i])
			this.index.set(queue, at)
		}
		return { queue, at }
	}

	/**
	 * Cells of a layer were ruined or burnt (in order of their indices): each to grow back by itself where its style
	 * says (`regrows`), and nothing it waited for before; never where its style does not
	 */
	ruined(world: World, l: number, cells: readonly number[]): void {
		if (!cells.length) return
		const { after, grows } = this.stylesOf(world)
		const values = world.terrain.cells[this.host.layers[l]]
		const waits = after[l]
		// nothing to wait for: no list made, and what waited in one waits no more
		let any = false
		for (let i = 0; i < cells.length && !any; i++) any = waits[values?.[cells[i]] ?? 0] >= 0
		if (!any) {
			if (!world.states.has(regrowState) || !world.state(regrowState)[this.host.layers[l]]) return
			const { at } = this.queueOf(world, l)
			for (const cell of cells) at[cell] = -1
			return
		}
		const { queue, at } = this.queueOf(world, l)
		const add: { cell: number; due: number; grow: number }[] = []
		for (const cell of cells) {
			const value = values?.[cell] ?? 0
			const wait = waits[value]
			if (wait < 0) {
				at[cell] = -1
				continue
			}
			add.push({ cell, due: world.tick + wait, grow: grows[l][value] })
		}
		this.add(
			queue,
			at,
			add.map((each) => each.cell),
			add.map((each) => each.due),
			add.map((each) => each.grow),
			undefined
		)
	}

	/**
	 * Has cells of a layer grow back (`regrow`): those ruined or burnt, and those growing where it is at once. Over
	 * `over` ticks (growing, whole at its end), or at once (0). The cells that started to, in order
	 */
	regrow(world: World, l: number, cells: readonly number[], over: number, by: number): number[] {
		const { state } = this.host
		const terrain = world.terrain
		const values = terrain.cells[this.host.layers[l]]
		const states = terrain.cells[this.host.states[l]]
		const now = over <= 0
		const which = cells.filter((cell) => {
			if (!values?.[cell]) return false
			const was = states?.[cell] ?? state.whole
			return was === state.flattened || was === state.cut || was === state.burnt || (now && was === state.growing)
		})
		if (!which.length) return which
		const layer = this.host.layers[l]
		if (now) {
			world.setCells(this.host.states[l], which, state.whole)
			// nothing waits for them any more
			if (world.states.has(regrowState) && world.state(regrowState)[layer]) {
				const { at } = this.queueOf(world, l)
				for (const cell of which) at[cell] = -1
			}
			this.host.regrown(world, layer, which, by)
			return which
		}
		world.setCells(this.host.states[l], which, state.growing, { over: over * world.dt })
		const { queue, at } = this.queueOf(world, l)
		this.add(
			queue,
			at,
			which,
			which.map(() => world.tick + over),
			which.map(() => -1),
			by
		)
		return which
	}

	/**
	 * Entries into a list, in its order (by when due, then by cell): merged in from the end, so that what comes after
	 * all that waits (as most does) costs only its own room. Each cell's time now is the one given; one given twice is
	 * there once (as a cell given the same entry again)
	 */
	private add(
		queue: RegrowQueue,
		at: Float64Array,
		cells: readonly number[],
		due: readonly number[],
		grow: readonly number[],
		by: number | undefined
	): void {
		if (!cells.length) return
		const order = cells.map((_, k) => k)
		order.sort((a, b) => due[a] - due[b] || cells[a] - cells[b])
		const fresh: number[] = []
		for (const k of order) {
			const key = keyOf(due[k], grow[k])
			if (at[cells[k]] === key) continue
			at[cells[k]] = key
			fresh.push(k)
		}
		if (!fresh.length) return
		this.compact(queue)
		let i = queue.cells.length - 1
		let j = fresh.length - 1
		for (let k = 0; k < fresh.length; k++) {
			queue.cells.push(0)
			queue.due.push(0)
			queue.grow.push(0)
			queue.by.push(0)
		}
		for (let w = queue.cells.length - 1; j >= 0; w--) {
			const k = fresh[j]
			if (i >= queue.head && (queue.due[i] > due[k] || (queue.due[i] === due[k] && queue.cells[i] > cells[k]))) {
				queue.cells[w] = queue.cells[i]
				queue.due[w] = queue.due[i]
				queue.grow[w] = queue.grow[i]
				queue.by[w] = queue.by[i]
				i--
			} else {
				queue.cells[w] = cells[k]
				queue.due[w] = due[k]
				queue.grow[w] = grow[k]
				queue.by[w] = by ?? 0
				j--
			}
		}
	}

	/** A list cut back to its waiting part, where much of it is done */
	private compact(queue: RegrowQueue): void {
		const { head } = queue
		if (head < COMPACT_AT || head * 2 < queue.cells.length) return
		queue.cells.splice(0, head)
		queue.due.splice(0, head)
		queue.grow.splice(0, head)
		queue.by.splice(0, head)
		queue.head = 0
	}

	/**
	 * A tick: of each layer's list, the cells due by now, at most `REGROW_A_TICK`, in their order: those whose time it
	 * still is (not given another since, still ruined or growing, still grass) start growing (one `setCells` for each
	 * length of growing) or stand whole (one `setCells`, told by whom)
	 */
	private tick(world: World, state: RegrowState): void {
		const { tick } = world
		const { layers } = this.host
		for (let l = 0; l < layers.length; l++) {
			const queue = state[layers[l]]
			if (!queue || queue.head >= queue.cells.length || queue.due[queue.head] > tick) continue
			this.layerTick(world, l, queue)
		}
	}

	/** A tick of a layer's list that has cells due (`tick`) */
	private layerTick(world: World, l: number, queue: RegrowQueue): void {
		const { state, layers, states } = this.host
		const { tick, terrain } = world
		const { at } = this.queueOf(world, l)
		const values = terrain.cells[layers[l]]
		const kept = terrain.cells[states[l]]
		const { whole, wholeBy, starting, startingFor } = this
		whole.length = wholeBy.length = starting.length = startingFor.length = 0
		let done = 0
		let i = queue.head
		for (; i < queue.cells.length && queue.due[i] <= tick && done < REGROW_A_TICK; i++) {
			const cell = queue.cells[i]
			if (at[cell] !== keyOf(queue.due[i], queue.grow[i])) continue
			at[cell] = -1
			const was = kept?.[cell] ?? state.whole
			if (!values?.[cell]) continue
			const grow = queue.grow[i]
			if (grow < 0) {
				if (was !== state.growing) continue
				whole.push(cell)
				wholeBy.push(queue.by[i])
			} else {
				if (was !== state.flattened && was !== state.cut && was !== state.burnt) continue
				if (grow === 0) {
					whole.push(cell)
					wholeBy.push(0)
				} else {
					starting.push(cell)
					startingFor.push(grow)
				}
			}
			done++
		}
		queue.head = i
		if (queue.head >= queue.cells.length) {
			queue.cells.length = queue.due.length = queue.grow.length = queue.by.length = 0
			queue.head = 0
		} else this.compact(queue)
		const layer = layers[l]
		if (whole.length) {
			world.setCells(states[l], whole, state.whole)
			// told by whom: one event for each who had them, in the order they come first
			const first = wholeBy[0]
			if (wholeBy.every((by) => by === first)) this.host.regrown(world, layer, [...whole], first)
			else
				for (const by of [...new Set(wholeBy)]) {
					const cells = whole.filter((_, k) => wholeBy[k] === by)
					this.host.regrown(world, layer, cells, by)
				}
		}
		if (starting.length) {
			// growing, each length of it apart: the screens are told how long each takes
			const lengths = [...new Set(startingFor)]
			for (const length of lengths) {
				const cells = lengths.length === 1 ? starting : starting.filter((_, k) => startingFor[k] === length)
				world.setCells(states[l], cells, state.growing, { over: length * world.dt })
				const { queue: now, at: times } = this.queueOf(world, l)
				this.add(
					now,
					times,
					cells,
					cells.map(() => tick + length),
					cells.map(() => -1),
					undefined
				)
			}
		}
	}
}
