/** Ground that changes: the tide that takes it, and the land of whoever holds a markstone */
import { captureOf, capturePoint, loadWorld, saveWorld, terrainPatch, WATER_DEEP, WATER_NONE, WATER_SHALLOW } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { drownedByTide, raiseTide, setTideSpeed, stonesOf, tideAt, tideBehind, turnLand } from '../../src/game/lib/index'
import { rules } from '../../src/game/rules'
import { ENEMY, PLAYER } from '../../src/ids'
import { play, SIZE, worldOf } from './world'

it('the tide comes along its path, waded first and deep after, drowns who stays, and leaves high ground dry', async () => {
	const world = await worldOf()
	// a skerry, higher than the sea will stand
	const skerry = terrainPatch(world.terrain, { x: 20, z: 30, width: 4, depth: 4 })
	world.reshapeGround({ ...skerry, heights: skerry.heights.map(() => 3) })
	const drowned: number[] = []
	world.events.on(drownedByTide, ({ entity }) => void drowned.push(entity))
	const water = (x: number, z: number) => world.terrain.water[z * SIZE + x]
	const slow = world.spawn('shoalguard', PLAYER, { x: 12, z: 32 })
	const ahead = world.spawn('shoalguard', PLAYER, { x: 45, z: 32 })
	const high = world.spawn('shoalguard', PLAYER, { x: 22, z: 32 })
	raiseTide(world, { path: 'road', width: 20, surface: 2, speed: 2 })
	play(world, 5)
	expect(tideAt(world)).toBeCloseTo(10)
	expect(water(10, 32)).toBe(WATER_SHALLOW)
	expect(slow.alive).toBe(true)
	expect(tideBehind(world, ahead.pos)).toBeCloseTo(31, 0)
	play(world, 15)
	expect(water(10, 32)).toBe(WATER_DEEP)
	expect(water(22, 32)).toBe(WATER_NONE)
	expect(water(10, 50)).toBe(WATER_NONE)
	expect(drowned).toEqual([slow.id])
	expect(high.alive && ahead.alive).toBe(true)
	setTideSpeed(world, 0)
	const at = tideAt(world)
	play(world, 3)
	expect(tideAt(world)).toBe(at)
})

it('the sea that is there already rises with it, and stays as deep as it was', async () => {
	const world = await worldOf()
	const sea = terrainPatch(world.terrain, { x: 4, z: 24, width: 12, depth: 6 })
	world.reshapeGround({ ...sea, water: sea.water.map(() => WATER_DEEP), waterHeights: sea.waterHeights.map(() => 1.2) })
	const surface = (x: number, z: number) => world.terrain.waterHeights[z * (SIZE + 1) + x]
	raiseTide(world, { path: 'road', width: 20, surface: 2, speed: 2 })
	play(world, 4)
	expect([surface(8, 27), surface(8, 32)]).toEqual([2, 2])
	expect(world.terrain.water[27 * SIZE + 9]).toBe(WATER_DEEP)
	expect(world.terrain.water[32 * SIZE + 9]).toBe(WATER_SHALLOW)
	// where its front has not come yet, the sea lies as it did
	expect(surface(15, 27)).toBeCloseTo(1.2)
})

it('goes on from a save as if there had been none, and is small in it', async () => {
	const world = await worldOf()
	raiseTide(world, { path: 'road', width: 20, surface: 2, speed: 2 })
	play(world, 6)
	const save = saveWorld(world)
	expect(JSON.stringify(save.state['oathbone.tide']).length).toBeLessThan(200)
	const again = await loadWorld(save, { rules: rules.toRules() })
	for (const one of [world, again]) play(one, 6)
	expect(tideAt(again)).toBe(tideAt(world))
	expect([...again.terrain.water]).toEqual([...world.terrain.water])
})

it("a markstone's ground turns to its holder's land, and back to the map's own", async () => {
	const world = await worldOf()
	world.spawn('markstone', world.neutral, { x: 30, z: 30 }, { name: 'cairn' })
	play(world, 1)
	// (the ground counts its tiles from 1)
	const tile = (x: number, z: number) => world.registry.tileIds[world.terrain.tiles[z * SIZE + x] - 1]
	const before = tile(33, 31)
	turnLand(world, ['cairn'], { radius: 8, lands: { [PLAYER]: 'windhollow', [ENEMY]: 'coldforge' } })
	expect(captureOf(world, 'cairn')?.owner).toBeNull()
	capturePoint(world, 'cairn', PLAYER)
	play(world, 4)
	expect(['goldGrass', 'meadow']).toContain(tile(33, 31))
	expect(stonesOf(world, PLAYER)).toEqual(['cairn'])
	expect(tile(45, 31)).toBe(before)
	capturePoint(world, 'cairn', ENEMY)
	play(world, 4)
	expect(['ash', 'warmBasalt']).toContain(tile(33, 31))
	capturePoint(world, 'cairn', null)
	play(world, 4)
	expect(tile(33, 31)).toBe(before)
})

it('the land of who holds a markstone already is turned at once where it is asked to be settled', async () => {
	const world = await worldOf()
	for (const [name, x] of [
		['cairn', 16],
		['ford', 46]
	] as const)
		world.spawn('markstone', world.neutral, { x, z: 30 }, { name })
	play(world, 1)
	const tile = (x: number, z: number) => world.registry.tileIds[world.terrain.tiles[z * SIZE + x] - 1]
	const before = tile(19, 31)
	capturePoint(world, 'cairn', ENEMY)
	turnLand(world, ['cairn', 'ford'], { radius: 8, lands: { [PLAYER]: 'windhollow', [ENEMY]: 'coldforge' }, settled: true })
	expect(['ash', 'warmBasalt']).toContain(tile(19, 31))
	expect(tile(49, 31)).toBe(before)
	// what the map had there is not forgotten
	capturePoint(world, 'cairn', null)
	play(world, 4)
	expect(tile(19, 31)).toBe(before)
})
