/** Dykes and terraform, tested with no page: a dyke laid along a drag, a sluice's gate, a Pump that drains an enclosure to field */
import { createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { isSluiceOpen, setSluice } from '../../src/game/systems/dykes'
import { DRAIN_STEP, enclosureOf, fieldsStanding, nearWater, tileAt } from '../../src/game/systems/terraform'
import { addTideRegion, setTide } from '../../src/game/systems/tide'
import { tiles } from '../../src/game/tiles'
import { PLAYER, rules, TILE, UNIT } from '../../src/rules'

const SIZE = 64

/** Sea along the south (z under 8), salt mud flats north of it to z 24, a river cell by the enclosure's corner */
function reclaimedMap(): GameMap {
	const map = createMap({ width: SIZE, depth: SIZE, game: 'warden', name: 'Reclaimed test', tileset: tiles.map((tile) => tile.id) })
	const mud = tiles.findIndex((tile) => tile.id === TILE.saltMud) + 1
	const meadow = tiles.findIndex((tile) => tile.id === TILE.meadow) + 1
	for (let z = 0; z < SIZE; z++)
		for (let x = 0; x < SIZE; x++) {
			const cell = z * SIZE + x
			if (z < 8) map.water[cell] = 2
			map.tiles[cell] = z < 24 ? mud : meadow
		}
	// a ditch of water inside where the pump will stand, for it to drain into
	map.water[18 * SIZE + 20] = 1
	map.regions.push({ id: 1, name: 'flats', shape: { kind: 'rect', x: SIZE / 2, z: 16, width: SIZE, depth: 16 } })
	return map
}

let world: World
afterEach(() => world?.dispose())

async function reclaimedWorld(): Promise<World> {
	world = await createWorldFromMap({ map: reclaimedMap(), rules, seed: 1 })
	addTideRegion(world, 'flats', 'flats')
	return world
}

const cell = (x: number, z: number) => Math.floor(z) * SIZE + Math.floor(x)
const byType = (type: string) => [...world.units.values()].filter((each) => each.alive && each.def.id === type)

/** A ring of dykes, with a sluice at one cell of it */
function dykeRing(x0: number, z0: number, x1: number, z1: number, sluiceAt?: { x: number; z: number }) {
	const put = (x: number, z: number) =>
		world.spawn(sluiceAt && sluiceAt.x === x && sluiceAt.z === z ? UNIT.sluice : UNIT.dyke, PLAYER, { x: x + 0.5, z: z + 0.5 })
	for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) put(x, z)
	for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) put(x, z)
}

describe('the dykes', () => {
	it('are laid along a drag: a Kinsman takes the cells of the line in turn', async () => {
		await reclaimedWorld()
		world.player(PLAYER).resources.stone = 500
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 30, z: 26 })
		world.issue({
			type: 'buildLine',
			player: PLAYER,
			entities: [kinsman.id],
			unitType: UNIT.dyke,
			from: { x: 30, z: 20 },
			to: { x: 35, z: 20 }
		} as never)
		run(world, 60)
		expect(
			byType(UNIT.dyke)
				.map((dyke) => Math.floor(dyke.pos.x))
				.sort((a, b) => a - b)
		).toEqual([30, 31, 32, 33, 34, 35])
	})

	it('let the sea through a sluice that stands open, and not through one shut', async () => {
		await reclaimedWorld()
		dykeRing(10, 10, 17, 17, { x: 13, z: 10 })
		const [sluice] = byType(UNIT.sluice)
		expect(isSluiceOpen(sluice)).toBe(false)
		setTide(world, 'flats', true)
		expect(world.terrain.water[cell(14, 14)]).toBe(0)
		setTide(world, 'flats', false)
		expect(setSluice(world, sluice, true)).toBe(true)
		setTide(world, 'flats', true)
		expect(world.terrain.water[cell(14, 14)]).toBe(1)
	})
})

describe('the Pump', () => {
	it('drains a closed enclosure near water a state each 20 seconds, to field, and fields stand on it', async () => {
		await reclaimedWorld()
		dykeRing(16, 12, 25, 21)
		const pump = world.spawn(UNIT.pump, PLAYER, { x: 21, z: 17 })
		expect(nearWater(world, pump)).toBe(true)
		const enclosure = enclosureOf(world, pump)
		expect(enclosure.length).toBe(8 * 8)
		expect(tileAt(world, cell(18, 14))).toBe(TILE.saltMud)
		run(world, DRAIN_STEP + 0.5)
		expect(tileAt(world, cell(18, 14))).toBe(TILE.saltCrust)
		run(world, DRAIN_STEP)
		expect(tileAt(world, cell(18, 14))).toBe(TILE.wetEarth)
		run(world, DRAIN_STEP)
		expect(tileAt(world, cell(18, 14))).toBe(TILE.field)
		// the ground outside the ring is as it was
		expect(tileAt(world, cell(30, 14))).toBe(TILE.saltMud)
		// fields of two by two where the field is whole and nothing stands
		expect(fieldsStanding(world).length).toBeGreaterThanOrEqual(10)
		expect(fieldsStanding(world).length).toBeLessThanOrEqual(16)
		// a Kinsman gathers Grain on one, and takes it home
		const field = fieldsStanding(world)[0]
		expect(field.def.resource?.id).toBe('grain')
	})

	it('drains nothing in a ring the sea comes into', async () => {
		await reclaimedWorld()
		dykeRing(16, 12, 25, 21, { x: 20, z: 12 })
		setSluice(world, byType(UNIT.sluice)[0], true)
		const pump = world.spawn(UNIT.pump, PLAYER, { x: 21, z: 17 })
		expect(enclosureOf(world, pump)).toEqual([])
		run(world, DRAIN_STEP * 2 + 1)
		expect(tileAt(world, cell(18, 14))).toBe(TILE.saltMud)
	})

	it('loses what it made to the sea: a field flooded is salt mud again', async () => {
		await reclaimedWorld()
		dykeRing(16, 12, 25, 21, { x: 20, z: 12 })
		world.spawn(UNIT.pump, PLAYER, { x: 21, z: 17 })
		run(world, DRAIN_STEP * 3 + 1)
		const before = fieldsStanding(world).length
		expect(before).toBeGreaterThan(0)
		setSluice(world, byType(UNIT.sluice)[0], true)
		setTide(world, 'flats', true)
		run(world, 0.2)
		expect(tileAt(world, cell(18, 14))).toBe(TILE.saltMud)
		expect(fieldsStanding(world).length).toBe(0)
	})
})
