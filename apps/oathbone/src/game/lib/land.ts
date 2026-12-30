/**
 * Markstones whose ground turns to the land of whoever holds them, ring by ring and round each ring as a wind goes: grass where the Windhollow stand, ash where the
 * Coldforge do, and as the map had it while nobody holds it.
 *
 *     turnLand(world, ['north', 'ford', 'cairn', 'mill', 'south'], { radius: 14, lands: { [PLAYER]: 'windhollow', [ENEMY]: 'coldforge' } })
 *     stonesOf(world, PLAYER)                    // the names of those the player holds
 *     mission.on(captured, (world, { id, owner }) => { … })   // the engine's: a stone has a new holder, or none
 *
 * With `settled`, the land of who holds a stone already has turned from the first moment, for a mission that begins with a film.
 * What a stone gives its holder (gold, sight, healing) is `folk`'s own (`markstone`). Water, planks and flagstones stay what they are
 */
import {
	type AreaShape,
	capturesOf,
	cellsIn,
	defineComponent,
	exactMath,
	type GamePack,
	type PlayerId,
	terrainPatch,
	type World
} from '@v12-engine/engine'
import type { Race } from 'folk'
import { GRASS, STYLE } from '../plants'
import type { LandTile } from '../tiles'
import { away } from './units'

/** What a people's land is painted with: its ground, and what lies about on it here and there; what grows there */
const LAND: Record<Race, { ground: LandTile; patches: LandTile; grows: number; thick: number }> = {
	brinehold: { ground: 'seaSand', patches: 'shingle', grows: STYLE.saltGrass, thick: 0.3 },
	coldforge: { ground: 'ash', patches: 'warmBasalt', grows: STYLE.dryGrass, thick: 0.12 },
	windhollow: { ground: 'goldGrass', patches: 'meadow', grows: STYLE.highGrass, thick: 0.75 },
	mothveil: { ground: 'nightSoil', patches: 'moss', grows: STYLE.glowPlants, thick: 0.4 },
	dreadmarrow: { ground: 'ash', patches: 'cinder', grows: STYLE.dryGrass, thick: 0 }
}
/** Never painted over */
const KEPT: readonly LandTile[] = ['planks', 'saltFlags', 'path']
/**
 * How wide a ring of the new land is, in cells, and in how many slices it goes round, one a tick: two rings a second. A ring at once
 * would be ground, grass and ways for the whole land in a single tick, which is a frame lost
 */
const RING = 2.5
const SLICES = 15

interface Turning {
	name: string
	/** The cells round it, in which slice each turns, and what was on it as the map had it */
	cells: number[]
	slices: number[]
	/** How many slices there are */
	all: number
	tiles: number[]
	grass: number[]
	/** Whose land it is turning to, and how many slices of it have */
	owner: PlayerId | null
	turned: number
}
const lands = defineComponent<{ of: Record<number, Race>; stones: Turning[] }>({ id: 'oathbone.lands', default: () => ({ of: {}, stones: [] }) })

export function turnLand(
	world: World,
	stones: readonly string[],
	{ radius, lands: of, settled = false }: { radius: number; lands: Record<number, Race>; settled?: boolean }
): void {
	const { tiles, water } = world.terrain
	const kept = new Set(KEPT.map((tile) => world.registry.tile(tile)))
	const turning = stones.map((name): Turning => {
		const point = capturesOf(world).find(({ id }) => id === name)
		if (!point) throw new Error(`No markstone is called "${name}"`)
		const around: AreaShape = { kind: 'circle', x: point.x, z: point.z, radius }
		// (its edge is ragged: a cell near it is left out by chance)
		const cells = cellsIn(world.terrain, around).filter((cell) => {
			const far = away(middle(world, cell), point) / radius
			return !water[cell] && !kept.has(tiles[cell]) && (far < 0.8 || world.rng.next() > (far - 0.8) * 4)
		})
		const grass = world.terrain.cells[GRASS]
		const slices = cells.map((cell) => sliceOf(middle(world, cell), point))
		const all = slices.reduce((a, b) => Math.max(a, b), 0) + 1
		const stone: Turning = {
			name,
			cells,
			slices,
			all,
			tiles: cells.map((cell) => tiles[cell]),
			grass: cells.map((cell) => grass?.[cell] ?? 0),
			owner: null,
			turned: all
		}
		if (!settled || point.owner === null) return stone
		paint(world, stone, 0, all, of[point.owner])
		return { ...stone, owner: point.owner }
	})
	world.setState(lands, { of, stones: turning })
}

/** The names of the stones a player holds */
export const stonesOf = (world: World, player: PlayerId): string[] =>
	capturesOf(world)
		.filter(({ owner }) => owner === player)
		.map(({ id }) => id)

const middle = (world: World, cell: number) => ({ x: (cell % world.terrain.width) + 0.5, z: Math.floor(cell / world.terrain.width) + 0.5 })

/** The slices from the stone out: round the first ring, then round the next */
function sliceOf(cell: { x: number; z: number }, stone: { x: number; z: number }): number {
	const round = (exactMath.atan2(cell.x - stone.x, cell.z - stone.z) / Math.PI + 1) / 2
	return Math.floor(away(cell, stone) / RING) * SLICES + Math.min(SLICES - 1, Math.floor(round * SLICES))
}

/** Paints the slices from one up to another in the new land */
function paint(world: World, stone: Turning, from: number, to: number, race: Race | undefined): void {
	const land = race && LAND[race]
	const tile = (id: LandTile) => world.registry.tile(id)
	const now = stone.slices.flatMap((slice, i) => (slice >= from && slice < to ? [i] : []))
	if (!now.length) return
	const { width } = world.terrain
	const [xs, zs] = [now.map((i) => stone.cells[i] % width), now.map((i) => Math.floor(stone.cells[i] / width))]
	const [x, z] = [xs.reduce((a, b) => Math.min(a, b)), zs.reduce((a, b) => Math.min(a, b))]
	const patch = terrainPatch(world.terrain, {
		x,
		z,
		width: xs.reduce((a, b) => Math.max(a, b)) - x + 1,
		depth: zs.reduce((a, b) => Math.max(a, b)) - z + 1
	})
	const grown = new Map<number, number[]>()
	now.forEach((i, at) => {
		patch.tiles[(zs[at] - z) * patch.width + xs[at] - x] = land ? tile(world.rng.next() < 0.22 ? land.patches : land.ground) : stone.tiles[i]
		const grows = land ? (world.rng.next() < land.thick ? land.grows : 0) : stone.grass[i]
		grown.set(grows, [...(grown.get(grows) ?? []), stone.cells[i]])
	})
	delete patch.cells
	world.reshapeGround(patch)
	for (const [grows, cells] of grown) world.setCells(GRASS, cells, grows)
}

const system = {
	name: 'oathbone.lands',
	phase: 'cleanup' as const,
	update(world: World) {
		const { of, stones } = world.state(lands)
		if (!stones.length) return
		const points = new Map(capturesOf(world).map((point) => [point.id, point]))
		let changed = false
		const next = stones.map((stone) => {
			const point = points.get(stone.name)
			if (!point) return stone
			const from = point.owner === stone.owner ? stone.turned : 0
			if (from >= stone.all) return stone
			changed = true
			paint(world, stone, from, from + 1, point.owner === null ? undefined : of[point.owner])
			return { ...stone, owner: point.owner, turned: from + 1 }
		})
		if (changed) world.setState(lands, { of, stones: next })
	}
}

export const landPack: GamePack = { id: 'oathbone.lands', components: [lands], systems: [system] }
