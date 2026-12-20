import { cellsChanged, cellsSeen } from '#engine/engineEvents'
import { type AreaShape, inShape, shapeBounds } from './areas'
import type { Terrain } from './terrain'
import type { World } from './world'
import { type FoliageStyleDef, foliageStyleProblem } from './foliage'
import { replicateEvent, type SessionView } from './replication'
import { CellMemory, teamMemory } from './session/memory'

/**
 * A layer of cells a game paints its maps with, for its rules to read: where the bushes are, what burns, where a
 * lane runs. A value per cell (0 to 255, 0 being none), kept with the map (`GameMap.cells`), in the world's ground
 * (`Terrain.cells`, read with `terrain.cellAt`), its saves and what each player is sent. The rules change it while
 * the game runs with `world.setCells`: the players who see a cell are told at once, the others as it comes into their
 * sight (`TeamMemory.cells`), so a change in the dark is not given away. The editor paints the layers a game lists
 * (`Rules.cellLayers`), with the values it names
 *
 * @beta
 */
export interface CellLayerDef {
	/** Its key in `Terrain.cells` and in the map's file */
	id: string
	/** What the editor calls it */
	name: string
	/** What it is for, for the editor's tooltip */
	description?: string
	/** The colour the editor shows it in, 0 to 1 each */
	color?: [number, number, number]
	/**
	 * The values the editor paints with, named: `[{ value: 1, name: 'Bush' }]`. One value, 1, named after the layer when
	 * left out: a layer of cells that are or are not. Of a layer of grass or bushes, its styles (`CellLayerValue.foliage`)
	 */
	values?: CellLayerValue[]
	/**
	 * How fast one on foot goes over a cell of the layer that is not 0, as a multiplier of its speed: a swamp at 0.5. 1
	 * when left out; a cell of several such layers is slowed by each (`groundSpeedOfCell`)
	 */
	speed?: number
}

/**
 * A value a layer of cells is painted with (`CellLayerDef.values`): its number in the cells, what the editor calls it,
 * and, of a layer of grass or bushes, the style it is to the rules
 *
 * @beta
 */
export interface CellLayerValue {
	/** The value in the cells, 1 to 255 */
	value: number
	/** What the editor calls it */
	name: string
	/** The colour the editor shows it in, 0 to 1 each: the layer's when left out */
	color?: [number, number, number]
	/**
	 * Of a layer of grass or bushes (`foliagePack`): what this style is to the rules (`FoliageStyleDef`), whether it
	 * hides, burns, slows. Over the layer's own (`FoliageLayerOptions.style`)
	 */
	foliage?: FoliageStyleDef
}

/**
 * What a `data.json`, or a map's definitions, says of a value of a layer of cells (`DataCellLayer.values`): its name,
 * colour and style, any of them, over the game's value of the same number; one the game has not is a value of its own
 *
 * @beta
 */
export type DataCellLayerValue = Partial<Omit<CellLayerValue, 'value'>>

/**
 * What a `data.json` (`GameData.cellLayers`, every map) or a map's definitions (`GameMap.definitions`, that map alone)
 * says of one of the game's layers of cells: its values, by their number, each over the code's (`DataCellLayerValue`),
 * or `false` to take one of the game's out. What the editor writes of a style made or changed there:
 * `{ "grass": { "values": { "3": { "name": "Dry field", "foliage": { "flammable": 1 } } } } }`
 *
 * @beta
 */
export interface DataCellLayer {
	/** The layer's values, by number (1 to 255): each over the game's of that number, a new one, or `false` for none */
	values?: Record<number, DataCellLayerValue | false>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Why what a `data.json` says of the game's layers of cells (`GameData.cellLayers`) is not right, where it first is
 * not: nothing when it is
 *
 * @beta
 */
export function dataCellLayersProblem(said: unknown): string | undefined {
	if (!isRecord(said)) return 'cellLayers is no object by layer'
	for (const [layer, entry] of Object.entries(said)) {
		if (!isRecord(entry)) return `cellLayers.${layer} is no object`
		const other = Object.keys(entry).find((key) => key !== 'values')
		if (other) return `cellLayers.${layer}.${other} is nothing a layer says as data (values)`
		if (entry.values === undefined) continue
		if (!isRecord(entry.values)) return `cellLayers.${layer}.values is no object by value`
		for (const [key, value] of Object.entries(entry.values)) {
			const what = `cellLayers.${layer}.values.${key}`
			if (!/^[1-9]\d{0,2}$/.test(key) || Number(key) > 255) return `${what}: a value is a number from 1 to 255`
			if (value === false) continue
			if (!isRecord(value)) return `${what} is no object, or false for none`
			for (const [field, held] of Object.entries(value)) {
				if (field === 'name') {
					if (typeof held !== 'string' || !held) return `${what}.name is no word`
				} else if (field === 'color') {
					if (!Array.isArray(held) || held.length !== 3 || !held.every((part) => typeof part === 'number' && part >= 0 && part <= 1))
						return `${what}.color is no colour, [r, g, b] from 0 to 1`
				} else if (field === 'foliage') {
					const wrong = foliageStyleProblem(held, `${what}.foliage`)
					if (wrong) return wrong
				} else return `${what}.${field} is nothing a value says (name, color, foliage)`
			}
		}
	}
	return undefined
}

/**
 * A game's layers of cells with what its data says of them laid over (`DataCellLayer`): each value over the layer's of
 * the same number, field by field (its `foliage` style too), one the layer has not added (named `Style <n>` where it
 * says no name), one said `false` taken out; in the order of their numbers. A layer that lists no values has its one
 * value, 1, first. A layer the game has not is left out. The layers given are not changed
 *
 * @beta
 */
export function layCellLayerData(layers: readonly CellLayerDef[], said: Readonly<Record<string, DataCellLayer>>): CellLayerDef[] {
	return layers.map((def) => {
		const over = said[def.id]?.values
		if (!over) return def
		const values = new Map(cellLayerValues(def).map((each) => [each.value, each]))
		for (const [key, entry] of Object.entries(over)) {
			const value = Number(key)
			if (entry === false) {
				values.delete(value)
				continue
			}
			const under = values.get(value) ?? { value, name: `Style ${value}` }
			const foliage = under.foliage || entry.foliage ? { ...under.foliage, ...entry.foliage } : undefined
			values.set(value, { ...under, ...entry, value, ...(foliage && { foliage }) })
		}
		return { ...def, values: [...values.values()].sort((a, b) => a.value - b.value) }
	})
}

/**
 * Typed help for writing a layer of cells
 *
 * @public
 */
export const defineCellLayer = (def: CellLayerDef): CellLayerDef => def

/**
 * The values a layer is painted with, as the editor offers them: its own, or 1, named after the layer
 *
 * @beta
 */
export const cellLayerValues = (def: CellLayerDef): CellLayerValue[] => def.values ?? [{ value: 1, name: def.name }]

/**
 * The cells of a terrain in a shape, as indices into its layers: the cells whose middle is in it
 *
 * @beta
 */
export function cellsIn(terrain: Pick<Terrain, 'width' | 'depth'>, shape: AreaShape): number[] {
	const { width, depth } = terrain
	const { x0, z0, x1, z1 } = shapeBounds(shape)
	const cells: number[] = []
	for (let cz = Math.max(Math.floor(z0), 0); cz < Math.min(Math.ceil(z1), depth); cz++) {
		for (let cx = Math.max(Math.floor(x0), 0); cx < Math.min(Math.ceil(x1), width); cx++) {
			if (inShape(shape, { x: cx + 0.5, z: cz + 0.5 })) cells.push(cz * width + cx)
		}
	}
	return cells
}

/** Whether a team sees a cell of the ground: its middle */
const seesCell = (world: World, team: number, cell: number): boolean =>
	world.fog.isVisible(team, (cell % world.terrain.width) + 0.5, Math.floor(cell / world.terrain.width) + 0.5)

/** What a team sees of the ground now, a byte a cell: none where it sees all of it (or the fog has nothing of it, which `seesCell` says) */
const sightOf = (world: World, team: number): Uint8Array | undefined => (world.fog.isRevealed(team) ? undefined : world.fog.cells(team)?.visible)

/**
 * Cells of a layer the rules set (`world.setCells`), each with what it was: what each team that does not see a cell
 * keeps of it as it last knew it (`TeamMemory.cells`, a `CellMemory` a layer), to be told when it comes into sight. A
 * cell set back to what the team knows is nothing to tell; one the team sees is told now. A fire changes cells every
 * tick: each team's sight is read as its grid, and nothing is made but a layer's memory the first time
 */
export function rememberUnseenCells(world: World, layer: string, cells: readonly number[], was: readonly number[], value: number): void {
	const memories = world.state(teamMemory)
	const size = world.terrain.width * world.terrain.depth
	for (const team of world.fog.teams) {
		let known = memories[team]?.cells?.[layer]?.ready(size)
		const sight = sightOf(world, team)
		const all = !sight && world.fog.isRevealed(team)
		for (let i = 0; i < cells.length; i++) {
			const cell = cells[i]
			if (all || (sight ? sight[cell] !== 0 : seesCell(world, team, cell))) {
				known?.forget(cell)
				continue
			}
			const knew = known?.has(cell) ? known.known[cell] : was[i]
			if (knew === value) {
				known?.forget(cell)
				continue
			}
			if (!known) {
				const memory = (memories[team] ??= { structures: {}, cleared: [] })
				known = ((memory.cells ??= {})[layer] ??= new CellMemory()).ready(size)
			}
			known.remember(cell, knew)
		}
	}
}

/**
 * Of what a team sees as bits (`FogOfWar.sightBits`, rows of `words` words), the 32 cells from `first` on, in order of
 * the cells as a layer's memory holds them (`CellMemory.held`): the rows they are in, each piece taken from a word or two
 */
function sightWord(sight: Uint32Array, words: number, width: number, depth: number, first: number): number {
	let z = Math.floor(first / width)
	let x = first - z * width
	let word = 0
	for (let filled = 0; filled < 32 && z < depth; z++, x = 0) {
		const count = Math.min(32 - filled, width - x)
		const at = z * words + (x >>> 5)
		const shift = x & 31
		let piece = sight[at] >>> shift
		if (shift !== 0 && shift + count > 32) piece |= sight[at + 1] << (32 - shift)
		if (count < 32) piece &= (1 << count) - 1
		word |= piece << filled
		filled += count
	}
	return word
}

/**
 * The cells changed out of a team's sight that are in it now (`TeamMemory.cells`), told to the team as they are now
 * (`cellsSeen`, in order of the cells) and forgotten: after the fog is worked out again (`fogSystem`). A layer's
 * memory is gone through a word of 32 cells at a time, those it remembers none of passed over, each held against what
 * the team sees of those 32 as bits (`FogOfWar.sightBits`) where the fog has them, else cell by cell
 */
export function tellCellsInSight(world: World): void {
	if (!world.states.has(teamMemory)) return
	const memories = world.state(teamMemory)
	const { width, depth } = world.terrain
	const words = Math.ceil(width / 32)
	for (const [key, memory] of Object.entries(memories)) {
		if (!memory.cells) continue
		const team = Number(key)
		const all = world.fog.isRevealed(team)
		const bits = all ? undefined : world.fog.sightBits(team)
		const sight = all || bits ? undefined : sightOf(world, team)
		for (const [layer, known] of Object.entries(memory.cells)) {
			if (known.count === 0) continue
			const { held } = known.ready(width * depth)
			let seen: number[] | undefined
			for (let word = 0; word < held.length; word++) {
				let found = held[word]
				if (found === 0) continue
				// the cells of the word in sight, at once where the fog has them as bits
				if (!all && bits) found &= sightWord(bits, words, width, depth, word << 5)
				while (found !== 0) {
					const low = found & -found
					const cell = (word << 5) + 31 - Math.clz32(low)
					found ^= low
					if (all || bits || (sight ? sight[cell] !== 0 : seesCell(world, team, cell))) (seen ??= []).push(cell)
				}
			}
			if (!seen) continue
			const byValue = new Map<number, number[]>()
			for (const cell of seen) {
				known.forget(cell)
				const value = world.terrain.cellAt(layer, (cell % width) + 0.5, Math.floor(cell / width) + 0.5)
				let cells = byValue.get(value)
				if (!cells) byValue.set(value, (cells = []))
				cells.push(cell)
			}
			for (const [value, cells] of byValue) world.events.emit(cellsSeen, { team, layer, cells, value })
			if (known.count === 0) delete memory.cells[layer]
		}
		if (Object.keys(memory.cells).length === 0) delete memory.cells
	}
}

/**
 * What a team remembers of cells the rules changed out of its sight (`TeamMemory.cells`), as a save keeps it: by
 * layer, the value it last knew by cell, a copy. `undefined` where it remembers none; a layer it remembered and has
 * forgotten all of may stay, empty, until the team's next look
 *
 * @beta
 */
export function rememberedCells(world: World, team: number): Record<string, Record<number, number>> | undefined {
	const cells = world.states.has(teamMemory) ? world.state(teamMemory)[team]?.cells : undefined
	if (!cells) return undefined
	const size = world.terrain.width * world.terrain.depth
	return Object.fromEntries(Object.entries(cells).map(([layer, known]) => [layer, known.ready(size).toRecord()]))
}

/**
 * The world's ground as a team knows it: its layers' cells as the team last saw those changed out of its sight
 * (`TeamMemory.cells`). The ground itself where the team knows all of it, or for an observer (no team)
 */
export function groundKnownTo(world: World, team: number | undefined): Terrain {
	const { terrain } = world
	const known = team === undefined || !world.states.has(teamMemory) ? undefined : world.state(teamMemory)[team]?.cells
	if (!known) return terrain
	const size = terrain.width * terrain.depth
	const cells: Record<string, Uint8Array> = { ...terrain.cells }
	for (const [layer, memory] of Object.entries(known)) {
		const values = (cells[layer] = new Uint8Array(cells[layer] ?? size))
		memory.ready(size).forEach((cell, was) => (values[cell] = was))
	}
	return Object.create(terrain, { cells: { value: cells } }) as Terrain
}

/** Whether the seat's player is told of cells their team sees changed, rather than as they come into sight: an observer is told of all */
const toldNow = (view: SessionView, cell: number): boolean => view.observer || seesCell(view.world, view.team, cell)

/** A layer's cells changed (`world.setCells`): to those who see them. The others are told as they come into sight (`toldCellsSeen`) */
export const toldCells = replicateEvent(cellsChanged, 'cells', ({ layer, cells, value, over }, view) => {
	const at = cells.filter((cell) => toldNow(view, cell))
	return at.length ? { type: 'cells', layer, at, value, ...(over !== undefined && { over: Math.round(over * 100) / 100 }) } : undefined
})

/**
 * Cells changed out of a team's sight came into it (`tellCellsInSight`): to the team, as they are now, said to be seen
 * so (`seen`: a screen does not show them changing now). An observer was told already
 */
export const toldCellsSeen = replicateEvent(cellsSeen, 'cells', ({ team, layer, cells, value }, view) =>
	!view.observer && view.team === team ? { type: 'cells', layer, at: [...cells], value, seen: true } : undefined
)
