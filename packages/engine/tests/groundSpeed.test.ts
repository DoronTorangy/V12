/**
 * Ground that slows (master plan FI5): a unit on a tile of half speed walks at half, and on a layer of cells that
 * slows; what flies or sails is not slowed; the game's own `moveSpeed` keeps the last word; the speed of a cell as the
 * rules know it
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, defineCellLayer, defineTile, type Rules, groundSpeedAt, groundSpeedOfCell, type UnitTypeDef } from '@v12-engine/engine'
import { flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 4 }, sight: 10 }
const hawk: UnitTypeDef = { ...scout, id: 'hawk', name: 'Hawk', flying: true }
const grass = defineTile({ id: 'grass', name: 'Grass' })
const mud = defineTile({ id: 'mud', name: 'Mud', speed: 0.5 })
const swamp = defineCellLayer({ id: 'swamp', name: 'Swamp', speed: 0.5 })
const game: Rules = { id: 'ground', name: 'Ground', units: [scout, hawk], tiles: [grass, mud], cellLayers: [swamp] }

/** A flat world with the right half painted mud, and a band of swamp across the bottom */
async function muddyWorld(changes: Partial<Rules> = {}) {
	const terrain = flatTerrain(48)
	const registry = createRegistry({ ...game, ...changes })
	const mudIndex = registry.tileIds.indexOf('mud') + 1
	for (let z = 0; z < 48; z++) for (let x = 24; x < 48; x++) terrain.tiles[z * 48 + x] = mudIndex
	const swampCells = new Uint8Array(48 * 48)
	for (let z = 40; z < 48; z++) for (let x = 0; x < 24; x++) swampCells[z * 48 + x] = 1
	terrain.cells.swamp = swampCells
	return testWorld({ ...game, ...changes }, { terrain })
}

/** How far a unit of the type gets from a point in two seconds, walking east */
async function walked(type: string, from: { x: number; z: number }, changes: Partial<Rules> = {}): Promise<number> {
	const world = await muddyWorld(changes)
	const unit = world.spawn(type, 1, from)
	order(world, [unit], { type: 'move', point: { x: from.x + 20, z: from.z } })
	run(world, 2)
	const went = unit.pos.x - from.x
	world.dispose()
	return went
}

describe('ground that slows', () => {
	it('halves the walk on a tile of half speed, and on a layer of cells that slows', async () => {
		const onGrass = await walked('scout', { x: 4, z: 20 })
		const inMud = await walked('scout', { x: 28, z: 20 })
		const inSwamp = await walked('scout', { x: 4, z: 44 })
		expect(onGrass).toBeGreaterThan(6)
		expect(inMud).toBeGreaterThan(2)
		expect(inMud).toBeLessThan(onGrass * 0.6)
		expect(inSwamp).toBeLessThan(onGrass * 0.6)
	})

	it('slows nothing that flies, and nothing where the game’s own moveSpeed says otherwise', async () => {
		const flown = await walked('hawk', { x: 28, z: 20 })
		expect(flown).toBeGreaterThan(6)
		const owned = await walked('scout', { x: 28, z: 20 }, { settings: { movement: { moveSpeed: (_world, _entity, speed) => speed } } })
		expect(owned).toBeGreaterThan(6)
	})

	it('says the speed of a cell, and of a unit where it stands', async () => {
		const world = await muddyWorld()
		expect(groundSpeedOfCell(world, 4, 20)).toBe(1)
		expect(groundSpeedOfCell(world, 28, 20)).toBe(0.5)
		expect(groundSpeedOfCell(world, 4, 44)).toBe(0.5)
		// mud in the swamp: both
		world.terrain.cells.swamp[44 * 48 + 28] = 1
		expect(groundSpeedOfCell(world, 28, 44)).toBe(0.25)
		const walker = world.spawn('scout', 1, { x: 28, z: 20 })
		const flyer = world.spawn('hawk', 1, { x: 28, z: 20 })
		expect(groundSpeedAt(world, walker)).toBe(0.5)
		expect(groundSpeedAt(world, flyer)).toBe(1)
		world.dispose()
	})
})
