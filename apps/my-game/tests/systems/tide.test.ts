/** The tide, tested with no page: on a small map of sea, flats and a shoal, the sea comes and goes as the rules say */
import { createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import {
	addTideRegion,
	BARE_ROCK,
	reachedBySea,
	ruinedByTide,
	scheduleTide,
	SEA_OVER_LAND,
	setTide,
	tidePreview,
	tideRegion
} from '../../src/game/systems/tide'
import { tideAsked } from '../../src/game/units/heroes'
import { LAYER } from '../../src/ids'
import { PLAYER, rules, UNIT } from '../../src/rules'

const SIZE = 64

/** Sea along the south (z under 8), the flats north of it to z 24, dry ground beyond; a shoal of the sea at x 20–30 */
function seaMap(): GameMap {
	const map = createMap({ width: SIZE, depth: SIZE, game: 'warden', name: 'Tide test' })
	for (let z = 0; z < 8; z++) for (let x = 0; x < SIZE; x++) map.water[z * SIZE + x] = 2
	map.regions.push(
		{ id: 1, name: 'flats', shape: { kind: 'rect', x: SIZE / 2, z: 16, width: SIZE, depth: 16 } },
		{ id: 2, name: 'shoal', shape: { kind: 'rect', x: 25, z: 4, width: 10, depth: 4 } }
	)
	return map
}

let world: World
afterEach(() => world?.dispose())

async function tideWorld(): Promise<World> {
	world = await createWorldFromMap({ map: seaMap(), rules, seed: 1 })
	addTideRegion(world, 'flats', 'flats')
	addTideRegion(world, 'shoal', 'shoal')
	return world
}

const cell = (x: number, z: number) => Math.floor(z) * SIZE + Math.floor(x)
const flooded = (x: number, z: number) => world.terrain.cells[LAYER.flooded]?.[cell(x, z)] ?? 0
const water = (x: number, z: number) => world.terrain.water[cell(x, z)]

/** A ring of dykes round a square of the flats, its corners at (x0, z0) and (x1, z1), the cells between them inside */
function dykeRing(x0: number, z0: number, x1: number, z1: number): void {
	for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) world.spawn(UNIT.dyke, PLAYER, { x: x + 0.5, z: z + 0.5 })
	for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) world.spawn(UNIT.dyke, PLAYER, { x: x + 0.5, z: z + 0.5 })
}

describe('the tide', () => {
	it('comes over the flats on its schedule and goes out again: every 300 seconds for 90', async () => {
		await tideWorld()
		scheduleTide(world, { period: 300, flood: 90, regions: ['flats'] })
		run(world, 299)
		expect(water(32, 16)).toBe(0)
		run(world, 2)
		expect(water(32, 16)).toBe(1)
		expect(flooded(32, 16)).toBe(SEA_OVER_LAND)
		expect(water(32, 30)).toBe(0)
		run(world, 90)
		expect(water(32, 16)).toBe(0)
		expect(flooded(32, 16)).toBe(0)
	})

	it('pushes who stands on the flats to dry ground, and ruins what was built on the mud', async () => {
		await tideWorld()
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 32, z: 14 })
		const tent = world.spawn(UNIT.tent, PLAYER, { x: 40, z: 16 })
		const ruined: number[] = []
		world.events.on(ruinedByTide, ({ entity }) => ruined.push(entity))
		setTide(world, 'flats', true)
		run(world, 0.2)
		expect(kinsman.alive).toBe(true)
		expect(kinsman.pos.z).toBeGreaterThanOrEqual(24)
		expect(tent.alive).toBe(false)
		expect(ruined).toEqual([tent.id])
	})

	it('goes no farther than it reaches from the sea: what a ring of dykes encloses stays dry', async () => {
		await tideWorld()
		dykeRing(10, 12, 17, 19)
		const inside = world.spawn(UNIT.tent, PLAYER, { x: 14, z: 16 })
		const region = tideRegion(world, 'flats')!
		const reached = new Set(reachedBySea(world, region.cells))
		expect(reached.has(cell(14, 16))).toBe(false)
		expect(reached.has(cell(30, 16))).toBe(true)
		setTide(world, 'flats', true)
		run(world, 0.2)
		expect(water(14, 16)).toBe(0)
		expect(water(30, 16)).toBe(1)
		expect(inside.alive).toBe(true)
		// a gap in the ring, and the sea is in
		setTide(world, 'flats', false)
		world.kill(
			[...world.units.values()].find((each) => each.def.id === UNIT.dyke && Math.floor(each.pos.x) === 10 && Math.floor(each.pos.z) === 15)!
		)
		setTide(world, 'flats', true)
		run(world, 0.2)
		expect(water(14, 16)).toBe(1)
		expect(inside.alive).toBe(false)
	})

	it('leaves a shoal as bare rock at low water, and covers it again', async () => {
		await tideWorld()
		expect(water(25, 4)).toBe(2)
		setTide(world, 'shoal', false)
		expect(water(25, 4)).toBe(0)
		expect(flooded(25, 4)).toBe(BARE_ROCK)
		setTide(world, 'shoal', true)
		expect(water(25, 4)).toBe(2)
		expect(flooded(25, 4)).toBe(0)
	})

	it('drains a stretch for its seconds when Anneth’s Ebb asks, and the sea comes back', async () => {
		await tideWorld()
		world.events.emit(tideAsked, { how: 'ebb' as const, caster: 0, player: PLAYER, x: 25, z: 4, radius: 2, seconds: 10 })
		run(world, 1)
		expect(water(25, 4)).toBe(0)
		run(world, 10)
		expect(water(25, 4)).toBe(2)
	})

	it('floods a dry stretch when Flood-Call asks, for its seconds', async () => {
		await tideWorld()
		world.events.emit(tideAsked, { how: 'flood' as const, caster: 0, player: PLAYER, x: 32, z: 40, radius: 3, seconds: 20 })
		run(world, 1)
		expect(water(32, 40)).toBe(1)
		run(world, 20)
		expect(water(32, 40)).toBe(0)
	})

	it('shows the player where the water will stand in thirty seconds (Read the Tide)', async () => {
		await tideWorld()
		scheduleTide(world, { period: 300, flood: 90, regions: ['flats'], first: 20 })
		const shown: { shapes: unknown[] }[] = []
		world.events.on(tidePreview, (preview) => shown.push(preview))
		world.events.emit(tideAsked, { how: 'read' as const, caster: 0, player: PLAYER, x: 0, z: 0, radius: 30, seconds: 30 })
		run(world, 0.2)
		expect(shown[0].shapes).toHaveLength(1)
	})

	it('gathers nothing under the sea', async () => {
		await tideWorld()
		const rubble = world.spawn(UNIT.rubble, 0, { x: 33, z: 15 })
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 33, z: 26 })
		const { order } = await import('@v12-engine/engine/testing')
		setTide(world, 'flats', true)
		order(world, [kinsman], { type: 'harvest', target: rubble.id })
		run(world, 15)
		expect(world.player(PLAYER).resources.stone ?? 0).toBe(100)
	})
})
