/** The Withering: how it goes over the land, what stops it, what it leaves, what a save keeps */
import { loadWorld, saveWorld, statsOf, type World } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import {
	alightAt,
	burnLand,
	burntAt,
	deadOf,
	fedOf,
	setWithering,
	starve,
	wither,
	witheredPart,
	WITHERING,
	witheringAt,
	witheringSources
} from '../../src/game/lib/withering'
import { rules } from '../../src/game/rules'
import { ENEMY, PLAYER } from '../../src/ids'
import { play, SIZE, worldOf } from './world'

const MIDDLE = { x: 32, z: 32 }
const cells = (world: World) => world.terrain.cells[WITHERING] ?? new Uint8Array(SIZE * SIZE)
const dead = (world: World) => cells(world).reduce((sum, value) => sum + (deadOf(value) >= 0.5 ? 1 : 0), 0)

it('goes out from a place, uneven and no farther than its reach', async () => {
	const world = await worldOf()
	wither(world, { id: 'pit', from: MIDDLE, reach: 24, speed: 1 })
	play(world, 15)
	const early = dead(world)
	expect(early).toBeGreaterThan(20)
	expect(witheringAt(world, MIDDLE)).toBe(1)
	play(world, 30)
	expect(dead(world)).toBeGreaterThan(early * 1.5)
	// (its edge is no circle: of the cells as far from the middle some are dead and some are not)
	const ring = Array.from({ length: 64 }, (_, i) => witheringAt(world, { x: 32 + Math.cos(i / 10) * 13, z: 32 + Math.sin(i / 10) * 13 }))
	expect(Math.max(...ring) - Math.min(...ring)).toBeGreaterThan(0.4)
	const settled = dead(world)
	play(world, 20)
	expect(dead(world)).toBe(settled)
	expect(witheredPart(world, { kind: 'circle', ...MIDDLE, radius: 4 })).toBe(1)
	expect(witheringAt(world, { x: 1, z: 1 })).toBe(0)
})

it('is at each place of a front at its time', async () => {
	const world = await worldOf()
	wither(world, {
		id: 'north',
		from: { x: 4, z: 32 },
		reach: 120,
		passes: [
			{ place: { x: 24, z: 32 }, at: 20 },
			{ place: 'gate', at: 60 }
		]
	})
	const [near, far] = [
		{ x: 24, z: 32 },
		{ x: 58, z: 50 }
	]
	play(world, 17)
	expect(witheringAt(world, near)).toBeLessThan(0.5)
	play(world, 5)
	expect(witheringAt(world, near)).toBeGreaterThanOrEqual(0.45)
	expect(witheringAt(world, far)).toBe(0)
	play(world, 40)
	expect(witheringAt(world, far)).toBeGreaterThanOrEqual(0.45)
	expect(() => wither(world, { id: 'short', from: { x: 4, z: 32 }, reach: 5, passes: [{ place: 'gate', at: 60 }] })).toThrow('never comes to')
})

it('stands still at no pace, and starved draws in to a scar that nothing heals', async () => {
	const world = await worldOf()
	wither(world, { id: 'pit', from: MIDDLE, reach: 22, speed: 0.5, grown: 18 })
	const before = dead(world)
	expect(before).toBeGreaterThan(100)
	setWithering(world, { pace: 0 })
	play(world, 5)
	expect(dead(world)).toBe(before)
	expect(fedOf(cells(world)[32 * SIZE + 32])).toBe(1)
	starve(world, 'pit')
	play(world, 40)
	expect(witheringSources(world)[0].fed).toBe(false)
	expect(dead(world)).toBe(before)
	expect(cells(world).some((value) => fedOf(value) > 0)).toBe(false)
	// (what was only touched lives again)
	expect(cells(world).filter((value) => value > 0 && deadOf(value) < 0.1).length).toBeLessThan(before * 0.2)
})

it('comes out of a building of the Dreadmarrow while it stands', async () => {
	const world = await worldOf()
	const furnace = world.spawn('gravefurnace', ENEMY, MIDDLE)
	play(world, 1)
	// (there as the map begins: its land has long been dead)
	expect(witheringAt(world, { x: 32, z: 40 })).toBe(1)
	expect(witheringSources(world)).toHaveLength(1)
	world.kill(furnace)
	play(world, 2)
	expect(witheringSources(world)[0].fed).toBe(false)
	setWithering(world, { buildings: false })
	world.spawn('gravefurnace', ENEMY, { x: 12, z: 12 })
	play(world, 2)
	expect(witheringSources(world)).toHaveLength(1)
})

it('dulls the living that stand on it, and not the Dreadmarrow', async () => {
	const world = await worldOf()
	wither(world, { id: 'pit', from: MIDDLE, reach: 16, grown: 16 })
	const alive = world.spawn('shoalguard', PLAYER, MIDDLE)
	const away = world.spawn('shoalguard', PLAYER, { x: 4, z: 4 })
	play(world, 1)
	const marked = (id: number) => world.entities.get(id)!.buffs.some((buff) => buff.id === 'oathbone.withered')
	expect(marked(alive.id)).toBe(true)
	expect(marked(away.id)).toBe(false)
	expect(statsOf(world, alive).sight).toBeLessThan(statsOf(world, away).sight)
	world.place(alive, { x: 6, z: 4 })
	play(world, 1)
	expect(marked(alive.id)).toBe(false)
})

it('goes on from a save as it would have without one', async () => {
	const world = await worldOf()
	wither(world, { id: 'pit', from: MIDDLE, reach: 26, speed: 0.8, grown: 6 })
	play(world, 6)
	const loaded = await loadWorld(saveWorld(world), { rules: rules.toRules() })
	play(world, 10)
	play(loaded, 10)
	expect(Array.from(cells(loaded))).toEqual(Array.from(cells(world)))
})

it('burns land to the same ash, and does nothing there to who stands on it', async () => {
	const world = await worldOf()
	burnLand(world, { id: 'wood', from: MIDDLE, reach: 14, speed: 1 })
	setWithering(world, { pace: 0 })
	const near = world.spawn('shoalguard', PLAYER, { x: 34, z: 32 })
	play(world, 8)
	expect(burntAt(world, MIDDLE)).toBe(1)
	expect(alightAt(world, MIDDLE)).toBe(false)
	expect(cells(world).some((_, i) => alightAt(world, { x: i % SIZE, z: Math.floor(i / SIZE) }))).toBe(true)
	expect(witheringAt(world, MIDDLE)).toBe(0)
	expect(witheredPart(world, { kind: 'circle', ...MIDDLE, radius: 3 })).toBe(0)
	expect(near.buffs.some((buff) => buff.id === 'oathbone.withered')).toBe(false)
	expect(fedOf(cells(world)[32 * SIZE + 32])).toBe(0)
	const loaded = await loadWorld(saveWorld(world), { rules: rules.toRules() })
	for (const each of [world, loaded]) {
		starve(each, 'wood')
		play(each, 2)
	}
	const out = dead(world)
	for (const each of [world, loaded]) play(each, 12)
	// (put out: its last line burns out, and it goes no farther)
	expect(dead(world)).toBe(out)
	expect(cells(world).some((_, i) => alightAt(world, { x: i % SIZE, z: Math.floor(i / SIZE) }))).toBe(false)
	expect(Array.from(cells(loaded))).toEqual(Array.from(cells(world)))
})

it('burns out by itself at its reach, and withers over what burnt', async () => {
	const world = await worldOf()
	burnLand(world, { id: 'wood', from: MIDDLE, reach: 8, speed: 2 })
	play(world, 10)
	expect(cells(world).some((_, i) => alightAt(world, { x: i % SIZE, z: Math.floor(i / SIZE) }))).toBe(false)
	expect(burntAt(world, MIDDLE)).toBe(1)
	wither(world, { id: 'pit', from: MIDDLE, reach: 20, grown: 20 })
	expect(witheringAt(world, MIDDLE)).toBe(1)
})
