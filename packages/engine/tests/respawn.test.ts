/**
 * Heroes that come back by themselves (features-plan F1): after a while that grows with their level, at their side's
 * home, kept through a save, shown as a revive, and waited for by the computer player
 */
import { describe, expect, it } from 'vitest'
import {
	heroState,
	createWorld,
	decodeSave,
	encodeSave,
	homeOf,
	loadWorld,
	LocalSession,
	respawnIn,
	reviveHero,
	saveWorld,
	setHeroLevel,
	respawnPack,
	type World,
	productionOf
} from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game with a second type of hero */
const fixture = fixtureGame()
const withMage = { ...fixture, units: [...fixture.units, { ...fixture.units.find((def) => def.id === 'hero')!, id: 'mage', name: 'Mage' }] }

/** The fixture game with heroes that come back: two sides, a hall each (their home), and a hero each, far apart */
const game = { ...withMage, packs: [...withMage.packs!, respawnPack()] }
const HOME = { x: 14, z: 50 }
async function twoSides(): Promise<World> {
	const world = await createWorld({
		terrain: flatTerrain(64),
		rules: game,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Red', team: 2, color: [1, 0, 0] }
		]
	})
	world.spawn('hall', 1, HOME)
	world.spawn('hall', 2, { x: 50, z: 14 })
	world.spawn('hero', 1, { x: 10, z: 10 })
	world.spawn('hero', 2, { x: 54, z: 54 })
	return world
}

const heroOf = (world: World, player: number) => [...world.entities.values()].find((entity) => entity.owner === player && entity.has(heroState))!

describe('a hero that comes back by itself (F1)', () => {
	it('comes back after 4 seconds and 2 more a level, at its side’s home', async () => {
		const world = await twoSides()
		const hero = heroOf(world, 1)
		setHeroLevel(world, hero, 3)
		world.place(hero, { x: 48, z: 48 })
		world.kill(hero)
		expect(respawnIn(world, hero)).toBe(10)
		run(world, 9.5)
		expect(hero.alive).toBe(false)
		run(world, 1)
		expect(hero.alive).toBe(true)
		const home = homeOf(world, 1)!
		expect(home).toMatchObject(HOME)
		expect(Math.hypot(hero.pos.x - home.x, hero.pos.z - home.z)).toBeLessThan(5)
		expect(hero.health).toBe(hero.maxHealth)
		expect(respawnIn(world, hero)).toBeUndefined()
		world.dispose()
	})

	it('is shown as a revive: how far along, and how long to go', async () => {
		const world = await twoSides()
		const session = new LocalSession(world, 1)
		const hero = heroOf(world, 1)
		world.kill(hero)
		run(world, 3)
		const summary = session
			.update(0.1)
			.at(-1)!
			.players.find((player) => player.id === 1)!.own!.heroes[0]
		expect(summary.alive).toBe(false)
		expect(summary.reviving).toBeCloseTo(0.5, 1)
		expect(summary.respawnIn).toBeCloseTo(3, 0)
		world.dispose()
	})

	it('is kept through a save', async () => {
		const world = await twoSides()
		world.kill(heroOf(world, 2))
		run(world, 2)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const hero = heroOf(loaded, 2)
		expect(respawnIn(loaded, hero)).toBeCloseTo(4, 1)
		run(loaded, 4.2)
		expect(hero.alive).toBe(true)
		world.dispose()
		loaded.dispose()
	})

	it('is waited for by the computer player, not revived at its altar', async () => {
		const world = await createWorld({
			terrain: flatTerrain(64),
			rules: game,
			seed: 2,
			players: [
				{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] },
				{ id: 2, name: 'Red', team: 2, color: [1, 0, 0], resources: { gold: 5000, lumber: 5000 } }
			]
		})
		const altar = world.spawn('altar', 2, { x: 40, z: 40 })
		world.spawn('hall', 2, { x: 50, z: 50 })
		const hero = world.spawn('hero', 2, { x: 30, z: 30 })
		world.computers.seat(2, { enemyBases: [{ x: 5, z: 5 }], settings: { army: { firstAttack: 10000 }, heroes: { most: 1 } }, brain: meleeBrain })
		run(world, 0.5)
		world.kill(hero)
		run(world, 3)
		expect(productionOf(altar)?.queue.some((item) => item.kind === 'revive')).toBe(false)
		run(world, 3.5)
		expect(hero.alive).toBe(true)
		// at its side's home: with no point of that name, its structure nearest where it fell, the altar
		expect(Math.hypot(hero.pos.x - altar.pos.x, hero.pos.z - altar.pos.z)).toBeLessThan(5)
		world.dispose()
	})

	it('is the game’s to say: how long, where, and which heroes', async () => {
		const game = {
			...withMage,
			packs: [...withMage.packs!, respawnPack({ time: () => 1, at: () => ({ x: 10, z: 10 }), heroes: (_world, hero) => hero.def.id === 'hero' })]
		}
		const world = await createWorld({
			terrain: flatTerrain(48),
			rules: game,
			players: [
				{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] }
			]
		})
		const hero = world.spawn('hero', 1, { x: 30, z: 30 })
		const mage = world.spawn('mage', 1, { x: 32, z: 30 })
		world.kill(hero)
		world.kill(mage)
		run(world, 1.2)
		expect(hero.alive).toBe(true)
		expect(Math.hypot(hero.pos.x - 10, hero.pos.z - 10)).toBeLessThan(2)
		expect(mage.alive).toBe(false)
		expect(respawnIn(world, mage)).toBeUndefined()
		world.dispose()
	})
})

describe('a hero that comes back by itself while it is being revived at an altar', () => {
	it('is taken out of the altar’s queue, the revive given back, and may be revived there again when it falls', async () => {
		const world = await twoSides()
		const altar = world.spawn('altar', 1, { x: 20, z: 20 })
		const hero = heroOf(world, 1)
		world.player(1).resources.gold = 1000
		world.kill(hero)
		run(world, 0.1)
		// back by itself in 6 seconds; the altar would take 24
		world.issue({ type: 'revive', player: 1, building: altar.id, hero: hero.id })
		run(world, 0.1)
		expect(productionOf(altar)!.queue).toHaveLength(1)
		expect(world.player(1).resources.gold).toBeLessThan(1000)
		run(world, 6.5)
		expect(hero.alive).toBe(true)
		expect(productionOf(altar)!.queue).toHaveLength(0)
		expect(world.player(1).resources.gold).toBe(1000)
		expect(hero.reviving).toBe(false)
		// fallen again: revived at the altar as any fallen hero is
		world.kill(hero)
		run(world, 0.1)
		world.issue({ type: 'revive', player: 1, building: altar.id, hero: hero.id })
		run(world, 0.1)
		expect(productionOf(altar)!.queue).toHaveLength(1)
		world.dispose()
	})
})

describe('a hero that comes back by itself, twice', () => {
	it('is not brought back early by the wait of a death it came back from at an altar', async () => {
		const world = await twoSides()
		const hero = [...world.entities.values()].find((entity) => entity.owner === 1 && entity.has(heroState))!
		setHeroLevel(world, hero, 10)
		world.kill(hero)
		// 24 seconds to wait; back at an altar after 10, and fallen again after 15
		run(world, 10)
		reviveHero(world, hero, { x: 20, z: 40 })
		run(world, 5)
		world.kill(hero)
		run(world, 10)
		// the first wait is over: not this one
		expect(hero.alive).toBe(false)
		expect(respawnIn(world, hero)).toBeGreaterThan(10)
		run(world, 15)
		expect(hero.alive).toBe(true)
		world.dispose()
	})
})
