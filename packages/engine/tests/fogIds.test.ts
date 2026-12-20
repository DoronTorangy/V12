/**
 * What a player is told through the fog names only what they know (RV13): the caster of a spell that lands in sight
 * from out of it, the ability of a blow from an unknown hand, the building a seen unit came out of when that is unseen,
 * and what the team remembers of a structure, which is no one seat's own
 */
import { abilityCast, abilityImpact, createWorld, damaged, defineComponent, LocalSession, unitTrained, type GamePack } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, TEST_PLAYERS } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1
const ENEMY = 2

async function setup() {
	const fixture = fixtureGame()
	const world = await createWorld({ terrain: flatTerrain(), rules: fixture, players: TEST_PLAYERS.map((player) => ({ ...player })) })
	const mine = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	// the enemy's, far out of sight, and one close
	const hidden = world.spawn('archer', ENEMY, { x: 55, z: 55 })
	const near = world.spawn('soldier', ENEMY, { x: 14, z: 10 })
	const session = new LocalSession(world, PLAYER)
	world.step()
	return { world, session, mine, hidden, near, ability: world.registry.ability(fixture.abilities![0].id) }
}

describe('events told through the fog', () => {
	it('a spell landing in sight from out of it does not name its caster', async () => {
		const { world, session, mine, hidden, ability } = await setup()
		const point = { x: 12, z: 10 }
		world.events.emit(abilityCast, { caster: hidden, ability, level: 1, point })
		world.events.emit(abilityImpact, { caster: hidden, ability, level: 1, point, radius: 2 })
		world.events.emit(abilityCast, { caster: mine, ability, level: 1, point })
		world.events.emit(abilityImpact, { caster: mine, ability, level: 1, point, radius: 2 })
		world.step()
		const events = session.snapshot().events
		for (const type of ['cast', 'strike']) {
			const told = events.filter((event) => event.type === type)
			expect(told.map((event) => (event as { id?: number }).id)).toEqual([undefined, mine.id])
		}
		world.dispose()
	})

	it('a blow from an unknown source does not name its ability', async () => {
		const { world, session, mine, hidden, near, ability } = await setup()
		const blow = { target: mine, amount: 5, type: 'physical' as const, crit: false, attack: false, ability: ability.id }
		world.events.emit(damaged, { ...blow, source: hidden })
		world.events.emit(damaged, { ...blow, source: near })
		world.step()
		const told = session.snapshot().events.filter((event) => event.type === 'damage')
		expect(told.map((event) => (event as { ability?: string }).ability)).toEqual([undefined, ability.id])
		world.dispose()
	})

	it('a unit seen come out of a building not seen does not name the building', async () => {
		const { world, session, near } = await setup()
		const far = world.spawn('hall', ENEMY, { x: 50, z: 50 })
		const here = world.spawn('hall', ENEMY, { x: 16, z: 14 })
		world.events.emit(unitTrained, { building: far, unit: near })
		world.events.emit(unitTrained, { building: here, unit: near })
		world.step()
		const told = session.snapshot().events.filter((event) => event.type === 'trained')
		expect(told.map((event) => (event as { building?: number }).building)).toEqual([undefined, here.id])
		world.dispose()
	})
})

/** A component shaped for each player told: who it was told to */
const told = defineComponent<{ n: number }, { to?: number }>({ id: 'test.told', replicate: 'everyone',
	snapshot: (_value, _entity, view) => ({ to: view.player }) })
const pack: GamePack = { id: 'test.told', components: [told] }

describe('what a team remembers of a structure', () => {
	it('is not the shape the seat that saw it was told', async () => {
		const fixture = fixtureGame()
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: { ...fixture, packs: [...(fixture.packs ?? []), pack] },
			players: [...TEST_PLAYERS, { id: 3, name: 'Mate', team: 1, color: [0, 1, 0] as [number, number, number] }]
		})
		const scout = world.spawn('soldier', PLAYER, { x: 45, z: 50 })
		const hall = world.spawn('hall', ENEMY, { x: 52, z: 50 })
		hall.set(told, { n: 1 })
		const first = new LocalSession(world, PLAYER)
		const mate = new LocalSession(world, 3)
		world.step()
		const shown = (session: LocalSession) => session.snapshot().entities.find((entity) => entity.id === hall.id)
		// in sight, each is told its own shape
		expect(shown(first)).toMatchObject({ visible: true, components: { 'test.told': { to: PLAYER } } })
		// out of sight: remembered by the team, the shape that one seat was told is not the other's
		world.place(scout, { x: 5, z: 5 })
		for (let i = 0; i < 30; i++) world.step()
		expect(shown(first)).toMatchObject({ visible: false })
		const remembered = shown(mate)
		expect(remembered).toMatchObject({ visible: false })
		expect(remembered?.components?.['test.told']).toBeUndefined()
		world.dispose()
	})
})
