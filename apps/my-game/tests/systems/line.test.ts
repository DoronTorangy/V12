/** The Compact's line, the tithe and the fence, tested with no page (`book-two.md` §6, T11) */
import { createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { lightHearth } from '../../src/game/systems/hearth'
import { exemptFromLine, lineDrawn, lineWasCrossed, pastTheLine, PUSH } from '../../src/game/systems/line'
import { startTithe, titheOf } from '../../src/game/systems/tithe'
import { dashesOf } from '../../src/look/lineDashes'
import { ENEMY, PLAYER, RES, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

/** Dry ground 96 across, the line north to south at x = 50, the ford's stone at (30, 80) */
async function reach(more: (map: GameMap) => void = () => {}): Promise<World> {
	const map = createMap({ width: 96, depth: 96, game: 'warden', name: 'Line test' })
	map.paths.push({
		id: 900,
		name: 'line',
		points: [
			{ x: 50, z: 2 },
			{ x: 50, z: 94 }
		],
		width: 1
	})
	map.points.push({ id: 901, name: 'stone', x: 30, z: 80, facing: 0 })
	more(map)
	world = await createWorldFromMap({ map, rules, seed: 3 })
	lightHearth(world, PLAYER, { x: 48, z: 48 })
	return world
}

/** A tent a Kinsman builds at a point */
function buildTent(at: { x: number; z: number }) {
	world.player(PLAYER).resources[RES.timber] = 500
	const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: at.x - 3, z: at.z })
	order(world, [kinsman], { type: 'build', unitType: UNIT.tent, point: at })
	run(world, 60, () => [...world.units.values()].some((each) => each.def.id === UNIT.tent && each.alive && !each.get?.('construction' as never)))
	run(world, 40)
}

describe('the Compact’s line', () => {
	it('is crossed by a building with a cell past it, and not by one this side', async () => {
		await reach()
		expect(pastTheLine(world, { x: 53, z: 40 })).toBe(true)
		expect(pastTheLine(world, { x: 46, z: 40 })).toBe(false)
		buildTent({ x: 44.5, z: 48.5 })
		expect(lineWasCrossed(world)).toBe(false)
		buildTent({ x: 53.5, z: 48.5 })
		expect(lineWasCrossed(world)).toBe(true)
	})

	it('is not crossed in a region a mission lets (the joint land)', async () => {
		await reach((map) => map.regions.push({ id: 902, name: 'newLand', shape: { kind: 'rect', x: 56, z: 48, width: 10, depth: 20 } } as never))
		exemptFromLine(world, 'newLand')
		buildTent({ x: 55.5, z: 48.5 })
		expect(lineWasCrossed(world)).toBe(false)
	})

	it('is the far side of the map’s Redhand camp where it has one', async () => {
		await reach((map) => map.points.push({ id: 903, name: 'redhandCamp', x: 20, z: 50, facing: 0 }))
		expect(pastTheLine(world, { x: 30, z: 40 })).toBe(true)
		expect(pastTheLine(world, { x: 60, z: 40 })).toBe(false)
	})

	it('is sent for the view to draw, and drawn as dashes along it', async () => {
		await reach()
		const sent: { points: { x: number; z: number }[] }[] = []
		world.events.on(lineDrawn, (payload) => sent.push(payload))
		run(world, 11)
		expect(sent[0]?.points).toEqual([
			{ x: 50, z: 2 },
			{ x: 50, z: 94 }
		])
		const dashes = dashesOf(sent[0].points)
		expect(dashes.length).toBeGreaterThan(30)
		expect(dashes.every(({ from, to }) => from.x === 50 && to.z > from.z)).toBe(true)
	})
})

describe('the tithe', () => {
	it('sends a cart with a tenth of the Grain at the season, and pays it at the stone', async () => {
		await reach()
		world.spawn(UNIT.granary, PLAYER, { x: 40.5, z: 70.5 })
		world.player(PLAYER).resources[RES.grain] = 600
		startTithe(world, { every: 8, seasons: 2 })
		run(world, 8.6)
		expect(world.player(PLAYER).resources[RES.grain]).toBe(540)
		const cart = [...world.units.values()].find((each) => each.def.id === UNIT.cart && each.alive)!
		expect(cart).toBeDefined()
		order(world, [cart], { type: 'move', point: { x: 30, z: 80 } })
		run(world, 20, () => titheOf(world).paid === 1)
		expect(titheOf(world)).toEqual({ paid: 1, missed: 0 })
		expect(cart.alive).toBe(false)
	})

	it('is missed when a cart is lost on the road', async () => {
		await reach()
		world.spawn(UNIT.granary, PLAYER, { x: 40.5, z: 70.5 })
		world.player(PLAYER).resources[RES.grain] = 100
		startTithe(world, { every: 4, seasons: 1 })
		run(world, 4.6)
		const cart = [...world.units.values()].find((each) => each.def.id === UNIT.cart && each.alive)!
		world.kill(cart)
		run(world, 0.2)
		expect(titheOf(world)).toEqual({ paid: 0, missed: 1 })
	})
})

describe('the fence and the push', () => {
	it('keeps cattle on their side, a line of fence across their way', async () => {
		await reach()
		for (let z = 30; z <= 66; z++) world.spawn(UNIT.fence, PLAYER, { x: 60.5, z: z + 0.5 })
		const cow = world.spawn(UNIT.cow, ENEMY, { x: 66, z: 48 })
		order(world, [cow], { type: 'move', point: { x: 54, z: 48 } })
		run(world, 12)
		expect(cow.pos.x).toBeGreaterThan(60.5)
	})

	it('moves a cow four cells off the Kinsman who pushes it, and strikes nothing', async () => {
		await reach()
		const kinsman = world.spawn(UNIT.kinsman, PLAYER, { x: 40, z: 40 })
		const cow = world.spawn(UNIT.cow, ENEMY, { x: 41.5, z: 40 })
		run(world, 0.5)
		const hp = cow.health
		const off = () => Math.hypot(cow.pos.x - kinsman.pos.x, cow.pos.z - kinsman.pos.z)
		const before = off()
		order(world, [kinsman], { type: 'cast', ability: 'push', target: cow.id, point: cow.pos })
		run(world, 5)
		expect(off()).toBeGreaterThan(before + PUSH - 1)
		expect(cow.health).toBe(hp)
	})
})
