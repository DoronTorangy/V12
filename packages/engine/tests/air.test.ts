import { describe, expect, it } from 'vitest'
import { dist, generateTerrain, LocalSession, reaches, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A flyer that hits the ground and the air, and a catapult that throws at the ground alone, trained at an aviary */
const FLYER: UnitTypeDef = {
	id: 'flyer',
	name: 'Flyer',
	kind: 'unit',
	radius: 0.6,
	flying: true,
	stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 4, moveSpeed: 5 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 20, targets: ['ground', 'air'] }],
	cost: { gold: 100 },
	supply: 2,
	buildTime: 10
}
const catapult: UnitTypeDef = {
	id: 'catapult',
	name: 'Catapult',
	kind: 'unit',
	radius: 0.7,
	stats: { health: 300, attackDamage: 30, attackSpeed: 0.5, attackRange: 10, moveSpeed: 3 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 10, projectileSpeed: 10, splash: 2, ground: true }]
}
const aviary: UnitTypeDef = {
	...fixtureGame().units.find((unit) => unit.id === 'barracks')!,
	id: 'aviary',
	name: 'Aviary',
	trains: ['flyer'],
	researches: []
}
const game: Rules = { ...fixtureGame(), units: [...fixtureGame().units, FLYER, catapult, aviary] }

const def = (world: Awaited<ReturnType<typeof testWorld>>, type: string) => ({ def: world.registry.unit(type) })

describe('air units', () => {
	it('fly straight over what is in the way of those who walk', async () => {
		const world = await testWorld(game)
		// a wall of trees from one edge of the map to the other
		for (let z = 0; z < 48; z++) world.spawn('tree', NEUTRAL, { x: 24.5, z: z + 0.5 })
		world.spawn('barracks', NEUTRAL, { x: 30, z: 24 })
		const flyer = world.spawn('flyer', PLAYER, { x: 10, z: 24 })
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 27 })
		world.step()
		order(world, [flyer], { type: 'move', point: { x: 38, z: 24 } })
		order(world, [soldier], { type: 'move', point: { x: 38, z: 27 } })
		let furthest = 0
		const time = run(world, 20, () => {
			furthest = Math.max(furthest, Math.abs(flyer.pos.z - 24))
			return world.tick > 2 && flyer.orders.length === 0
		})
		expect(dist(flyer.pos, { x: 38, z: 24 })).toBeLessThan(0.5)
		// as the crow flies
		expect(furthest).toBeLessThan(0.1)
		expect(time).toBeLessThan(28 / FLYER.stats.moveSpeed! + 1)
		expect(soldier.pos.x).toBeLessThan(24)
	})

	it('fly over ground nobody can walk on', async () => {
		const terrain = generateTerrain({ width: 48, depth: 48, seed: 5, hillHeight: 0, rocks: [{ x: 24, z: 24, radius: 7, height: 6 }] })
		const world = await testWorld(game, { terrain })
		const flyer = world.spawn('flyer', PLAYER, { x: 8, z: 24 })
		const soldier = world.spawn('soldier', PLAYER, { x: 8, z: 26 })
		world.step()
		order(world, [flyer, soldier], { type: 'move', point: { x: 24, z: 24 } })
		run(world, 10, () => world.tick > 2 && flyer.orders.length === 0)
		expect(dist(flyer.pos, { x: 24, z: 24 })).toBeLessThan(1)
		run(world, 10)
		// the rock is not for walking on
		expect(dist(soldier.pos, { x: 24, z: 24 })).toBeGreaterThan(4)
	})

	it('stay on the map', async () => {
		const world = await testWorld(game)
		const flyer = world.spawn('flyer', PLAYER, { x: 40, z: 24 })
		world.step()
		order(world, [flyer], { type: 'move', point: { x: 80, z: 24 } })
		run(world, 6)
		expect(flyer.pos.x).toBeLessThanOrEqual(47.5)
		expect(flyer.pos.x).toBeGreaterThan(46)
	})

	it('do not get in the way of those on the ground, and keep from flying inside one another', async () => {
		const world = await testWorld(game)
		const flyers = [0, 1, 2, 3].map((i) => world.spawn('flyer', PLAYER, { x: 10, z: 20 + i * 1.5 }))
		const soldier = world.spawn('soldier', PLAYER, { x: 30, z: 24 })
		world.issue({ type: 'order', player: PLAYER, entities: [soldier.id], order: { type: 'hold' } })
		world.step()
		// all of them to the very spot the soldier stands on
		for (const flyer of flyers) order(world, [flyer], { type: 'move', point: { x: 30, z: 24 } })
		run(world, 12)
		expect(dist(soldier.pos, { x: 30, z: 24 })).toBeLessThan(0.05)
		for (const flyer of flyers) expect(dist(flyer.pos, { x: 30, z: 24 })).toBeLessThan(3)
		for (const a of flyers) for (const b of flyers) if (a !== b) expect(dist(a.pos, b.pos)).toBeGreaterThan(0.9)
	})

	it('are out of reach of what cannot hit the air', async () => {
		const world = await testWorld(game)
		const tree = world.spawn('tree', NEUTRAL, { x: 5.5, z: 5.5 })
		expect(tree.alive).toBe(true)
		for (const type of ['soldier', 'worker', 'catapult', 'hero', 'creep']) {
			expect(reaches(world.registry.unit(type).attacks![0].targets, def(world, 'flyer')), type).toBe(false)
			expect(reaches(world.registry.unit(type).attacks![0].targets, def(world, 'soldier')), type).toBe(true)
		}
		for (const type of ['archer', 'tower', 'flyer']) {
			expect(reaches(world.registry.unit(type).attacks![0].targets, def(world, 'flyer')), type).toBe(true)
			expect(reaches(world.registry.unit(type).attacks![0].targets, def(world, 'hall')), type).toBe(true)
		}
		// kinds and layers together, and an attack for the air alone
		expect(reaches(['air'], def(world, 'flyer'))).toBe(true)
		expect(reaches(['air'], def(world, 'soldier'))).toBe(false)
		expect(reaches(['unit', 'air', 'ground'], def(world, 'hall'))).toBe(false)
		expect(reaches(['unit', 'building'], def(world, 'flyer'))).toBe(false)
	})

	it('soldiers leave them alone, archers shoot them down', async () => {
		const world = await testWorld(game)
		const flyer = world.spawn('flyer', ENEMY, { x: 24, z: 24 })
		world.issue({ type: 'stop', player: ENEMY, entities: [flyer.id] })
		const soldiers = [0, 1].map((i) => world.spawn('soldier', PLAYER, { x: 23 + i * 2, z: 25 }))
		world.step()
		world.issue({ type: 'attack', player: PLAYER, entities: soldiers.map((f) => f.id), point: flyer.pos, target: flyer.id })
		run(world, 5)
		expect(flyer.health).toBe(flyer.maxHealth)

		const archers = [0, 1, 2].map((i) => world.spawn('archer', PLAYER, { x: 20 + i * 1.5, z: 28 }))
		run(world, 30, () => !flyer.alive)
		expect(flyer.alive).toBe(false)
		expect(archers.every((r) => r.alive)).toBe(true)
	})

	it('attack what is on the ground from above', async () => {
		const world = await testWorld(game)
		const flyer = world.spawn('flyer', PLAYER, { x: 10, z: 24 })
		const enemy = world.spawn('soldier', ENEMY, { x: 20, z: 24 })
		world.issue({ type: 'order', player: ENEMY, entities: [enemy.id], order: { type: 'hold' } })
		world.step()
		order(world, [flyer], { type: 'attack', target: enemy.id })
		run(world, 30, () => !enemy.alive)
		expect(enemy.alive).toBe(false)
		// the soldier could do nothing about it
		expect(flyer.health).toBe(flyer.maxHealth)
	})

	it('are not hurt by what a catapult throws', async () => {
		const world = await testWorld(game)
		const catapult = world.spawn('catapult', PLAYER, { x: 12, z: 24 })
		const flyer = world.spawn('flyer', ENEMY, { x: 22, z: 24 })
		const soldier = world.spawn('soldier', ENEMY, { x: 22, z: 24.8 })
		world.issue({ type: 'order', player: ENEMY, entities: [flyer.id, soldier.id], order: { type: 'hold' } })
		world.issue({ type: 'stop', player: ENEMY, entities: [flyer.id] })
		world.step()
		order(world, [catapult], { type: 'attackGround', point: { x: 22, z: 24 } })
		run(world, 4, () => soldier.health < soldier.maxHealth)
		expect(soldier.health).toBeLessThan(soldier.maxHealth)
		expect(flyer.health).toBe(flyer.maxHealth)
	})

	it('come out of the aviary, and the path shown for them is a straight line', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 10, z: 10 })
		const aviary = world.spawn('aviary', PLAYER, { x: 24, z: 24 })
		for (let z = 20; z < 30; z++) world.spawn('tree', NEUTRAL, { x: 30.5, z: z + 0.5 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		world.issue({ type: 'train', player: PLAYER, building: aviary.id, unitType: 'flyer' })
		run(world, 40, () => [...world.entities.values()].some((e) => e.def.id === 'flyer'))
		const flyer = [...world.entities.values()].find((e) => e.def.id === 'flyer')!
		expect(flyer.flying).toBe(true)
		expect(dist(flyer.pos, aviary.pos)).toBeLessThan(5)
		expect(session.findPath({ x: 26, z: 24 }, { x: 36, z: 24 }, true)).toEqual([
			{ x: 26, z: 24 },
			{ x: 36, z: 24 }
		])
		expect(session.findPath({ x: 26, z: 24 }, { x: 36, z: 24 })!.length).toBeGreaterThan(2)
	})
})

describe('the air navigation', () => {
	/** One step as going through every flyer for each works it out: the push of each that overlaps, in the order they came */
	function stepAll(flyers: { x: number; z: number; vx: number; vz: number; radius: number }[], dt: number) {
		const blend = Math.min(dt / 0.15, 1)
		for (let i = 0; i < flyers.length; i++) {
			const flyer = flyers[i]
			let wantX = 0
			let wantZ = 0
			for (let j = 0; j < flyers.length; j++) {
				if (j === i) continue
				const other = flyers[j]
				const dx = flyer.x - other.x
				const dz = flyer.z - other.z
				const reach = flyer.radius + other.radius
				const distance = Math.sqrt(dx * dx + dz * dz)
				if (distance >= reach) continue
				const push = (reach - distance) * 6
				wantX += (distance > 1e-4 ? dx / distance : i < j ? 1 : -1) * push
				wantZ += (distance > 1e-4 ? dz / distance : 0) * push
			}
			flyer.vx += (wantX - flyer.vx) * blend
			flyer.vz += (wantZ - flyer.vz) * blend
		}
		for (const flyer of flyers) {
			flyer.x = Math.min(Math.max(flyer.x + flyer.vx * dt, 0.5), 63.5)
			flyer.z = Math.min(Math.max(flyer.z + flyer.vz * dt, 0.5), 63.5)
		}
	}

	it('pushes flyers apart as going through every one of them would, to the last bit, looking only at those near (RV42)', async () => {
		const { AirNavigation } = await import('#engine/navigation/air')
		const air = new AirNavigation(64, 64)
		let seed = 7
		const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
		// a crowd of sizes, one of them wide, two on the very same spot, and some on the edges of where cells part
		const flyers = Array.from({ length: 120 }, (_, i) => ({
			x: 20 + next() * 20,
			z: 20 + next() * 20,
			vx: 0,
			vz: 0,
			radius: i === 5 ? 2.5 : 0.3 + next()
		}))
		flyers[9].x = flyers[8].x
		flyers[9].z = flyers[8].z
		flyers.forEach((flyer, i) => air.addAgent(i + 1, flyer, { radius: flyer.radius, speed: 4, flying: true }))
		const out = { x: 0, z: 0, vx: 0, vz: 0, cx: 0, cz: 0, nx: 0, nz: 0 }
		for (let tick = 0; tick < 90; tick++) {
			air.update(1 / 30)
			stepAll(flyers, 1 / 30)
		}
		flyers.forEach((flyer, i) => {
			air.readAgent(i + 1, out)
			expect([out.x, out.z, out.vx, out.vz]).toEqual([flyer.x, flyer.z, flyer.vx, flyer.vz])
		})
	})
})
