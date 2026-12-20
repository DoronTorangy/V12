/**
 * Seeing and hiding with items: a dust that lifts the fog over a place anywhere (`reveal`), a ward put down that sees
 * and is hidden after a while (`invisible.after`, `hits`, `lifetime`), and a lens that finds what is hidden (`detect`).
 * The fixture game with the three items and what they cast
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, applyBuff, type BuffDef, createItem, type Rules, giveItem, type ItemDef, LocalSession, refreshVitals, statsOf, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const ward: UnitTypeDef = {
	id: 'ward',
	name: 'Ward',
	kind: 'unit',
	radius: 0.3,
	stats: { health: 3 },
	sight: 12,
	sightNight: 12,
	lifetime: 60,
	invisible: { after: 2 },
	uses: 3
}
const abilities: AbilityDef[] = [
	{ id: 'revealArea', name: 'Reveal', target: 'point', range: 1000, cooldown: 10, effects: [{ type: 'reveal', radius: 9, duration: 5 }] },
	{ id: 'plantWard', name: 'Plant', target: 'point', range: 6, cooldown: 1, effects: [{ type: 'spawn', unit: 'ward' }] },
	{ id: 'sweep', name: 'Sweep', target: 'none', cooldown: 25, effects: [{ type: 'detect', radius: 14, duration: 8 }] }
]
const items: ItemDef[] = [
	{ id: 'revealingDust', name: 'Dust', tier: 'consumable', cost: { gold: 50 }, charges: 2, ability: 'revealArea' },
	{ id: 'sentryWard', name: 'Ward', tier: 'consumable', cost: { gold: 75 }, charges: 2, ability: 'plantWard' },
	{ id: 'oracle', name: 'Oracle', tier: 'consumable', cost: { gold: 150 }, ability: 'sweep' }
]
// a barrel whose type says more health than hits: the hits are what count (B42)
const barrel: UnitTypeDef = { id: 'barrel', name: 'Barrel', kind: 'unit', radius: 0.4, stats: { health: 100, armor: 0 }, sight: 2, uses: 3 }
const tough: BuffDef = { id: 'tough', name: 'Tough', stats: { health: 50 }, duration: 10 }
const fixture = fixtureGame()
const game: Rules = {
	...fixture,
	units: [...fixture.units, ward, barrel],
	abilities: [...fixture.abilities!, ...abilities],
	items: [...fixture.items!, ...items],
	buffs: [...(fixture.buffs ?? []), tough]
}
const testWorld = () => worldOf(game)

const setup = async () => {
	const world = await testWorld()
	const hero = world.spawn('hero', PLAYER, { x: 8, z: 8 })
	// far from the hero, out of its sight
	const enemy = world.spawn('hero', ENEMY, { x: 40, z: 40 })
	world.issue({ type: 'stop', player: PLAYER, entities: [hero.id] })
	world.issue({ type: 'stop', player: ENEMY, entities: [enemy.id] })
	run(world, 0.2)
	const team = (player: number) => world.player(player).team
	return { world, hero, enemy, team }
}

const use = (world: Awaited<ReturnType<typeof testWorld>>, hero: Parameters<typeof giveItem>[1], item: string, point?: { x: number; z: number }) => {
	const carried = createItem(world, item)
	giveItem(world, hero, carried)
	order(world, [hero], { type: 'cast', item: carried.id, point })
}

describe('dust of revealing', () => {
	it('lets the team see an area anywhere for 5 seconds, and everyone can tell', async () => {
		const { world, hero, enemy, team } = await setup()
		const spot = { x: 40, z: 38 }
		expect(world.fog.isVisible(team(PLAYER), spot.x, spot.z)).toBe(false)

		use(world, hero, 'revealingDust', spot)
		run(world, 0.3)
		expect(world.fog.isVisible(team(PLAYER), spot.x, spot.z)).toBe(true)
		expect(world.isVisibleTo(enemy, team(PLAYER))).toBe(true)
		// the hero did not walk there
		expect(hero.pos.x).toBeLessThan(10)

		// the enemy is told about it, and that it is not theirs
		const theirs = new LocalSession(world, ENEMY).snapshot().reveals
		expect(theirs).toHaveLength(1)
		expect(theirs[0]).toMatchObject({ x: 40, z: 38, radius: 9, ours: false })
		expect(new LocalSession(world, PLAYER).snapshot().reveals[0].ours).toBe(true)

		run(world, 5)
		expect(world.fog.isVisible(team(PLAYER), spot.x, spot.z)).toBe(false)
		expect(world.reveals).toHaveLength(0)
	})
})

describe('sentry wards', () => {
	it('see around them for 60 seconds; enemies see them only for the first 2', async () => {
		const { world, hero, enemy, team } = await setup()
		// the enemy stands next to the spot and sees it go down
		order(world, [enemy], { type: 'move', point: { x: 12, z: 12 } })
		run(world, 12)
		world.issue({ type: 'stop', player: ENEMY, entities: [enemy.id] })
		use(world, hero, 'sentryWard', { x: 10, z: 10 })
		run(world, 0.5)
		const ward = [...world.entities.values()].find((entity) => entity.def.id === 'ward')!
		expect(ward.owner).toBe(PLAYER)
		expect(world.isVisibleTo(ward, team(ENEMY))).toBe(true)

		run(world, 2)
		expect(world.isVisibleTo(ward, team(ENEMY))).toBe(false)
		// out of the snapshot, and nothing can be aimed at it
		expect(new LocalSession(world, ENEMY).snapshot().entities.some((entity) => entity.id === ward.id)).toBe(false)
		order(world, [enemy], { type: 'attack', target: ward.id })
		run(world, 2)
		expect(ward.health).toBe(3)
		// its owner knows it is hidden, and how long it has left
		const seen = new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === ward.id)!
		expect(seen.unseen).toBe(true)
		expect(seen.lifetime!.total).toBe(60)
		expect(seen.lifetime!.left).toBeCloseTo(55.5, 0)

		// it sees for its team, wherever the hero goes
		order(world, [hero], { type: 'move', point: { x: 4, z: 40 } })
		run(world, 20)
		expect(world.fog.isVisible(team(PLAYER), 14, 14)).toBe(true)

		run(world, 40)
		expect(ward.alive).toBe(false)
		expect(world.fog.isVisible(team(PLAYER), 14, 14)).toBe(false)
	})

	it('are found with an oracle, and go down in 3 hits whatever strikes them', async () => {
		const { world, hero, enemy, team } = await setup()
		use(world, hero, 'sentryWard', { x: 10, z: 10 })
		run(world, 3)
		const ward = [...world.entities.values()].find((entity) => entity.def.id === 'ward')!
		expect(world.isVisibleTo(ward, team(ENEMY))).toBe(false)

		// the enemy hero comes close and sweeps
		order(world, [enemy], { type: 'move', point: { x: 18, z: 18 } })
		run(world, 10)
		use(world, enemy, 'oracle')
		run(world, 0.3)
		expect(world.isVisibleTo(ward, team(ENEMY))).toBe(true)
		expect(new LocalSession(world, ENEMY).snapshot().entities.find((entity) => entity.id === ward.id)?.unseen).toBe(true)

		// a hero hits harder than 3, and it still takes 3
		order(world, [enemy], { type: 'attack', target: ward.id })
		run(world, 7, () => ward.health < 3)
		expect(ward.health).toBe(2)
		run(world, 6, () => !ward.alive)
		expect(ward.alive).toBe(false)
	})

	it('are found for a while only', async () => {
		const { world, hero, enemy, team } = await setup()
		use(world, hero, 'sentryWard', { x: 10, z: 10 })
		order(world, [enemy], { type: 'move', point: { x: 18, z: 18 } })
		run(world, 10)
		world.issue({ type: 'stop', player: ENEMY, entities: [enemy.id] })
		const ward = [...world.entities.values()].find((entity) => entity.def.id === 'ward')!
		use(world, enemy, 'oracle')
		run(world, 0.3)
		expect(world.isVisibleTo(ward, team(ENEMY))).toBe(true)
		run(world, 8)
		expect(world.isVisibleTo(ward, team(ENEMY))).toBe(false)
	})
})

describe('a type whose health counts hits', () => {
	it('keeps its uses as its most health whatever its stats say, and goes down in that many hits', async () => {
		const { world, hero } = await setup()
		const keg = world.spawn('barrel', ENEMY, { x: 10, z: 8 })
		expect(keg.maxHealth).toBe(3)
		// its vitals brought in line with its stats, and something that adds health: still 3
		refreshVitals(world, keg)
		expect(keg.maxHealth).toBe(3)
		applyBuff(world, keg, 'tough', undefined, hero)
		expect(statsOf(world, keg).health).toBe(3)
		refreshVitals(world, keg)
		expect([keg.health, keg.maxHealth]).toEqual([3, 3])
		// nor is it told to anyone as other than its type's
		expect(new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === keg.id)?.maxHealth).toBeUndefined()

		order(world, [hero], { type: 'attack', target: keg.id })
		run(world, 20, () => !keg.alive)
		expect(keg.alive).toBe(false)
	})
})
