/**
 * Components: state a game module or a mod keeps on entities, for the whole world and for each player.
 * And creep camps, which are built on them and are a feature a game turns on.
 */
import { describe, expect, it } from 'vitest'
import {
	campMember,
	createWorld,
	decodeSave,
	defineComponent,
	defineHook,
	encodeSave,
	type Rules,
	loadWorld,
	LocalSession,
	saveWorld,
	spawnCamp,
	fighting
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const ALLY = 3

const burning = defineComponent<{ seconds: number }>({ id: 'test.burning' })
const kills = defineComponent<number>({ id: 'test.kills', default: () => 0 })
const score = defineComponent<{ points: number; log: string[] }>({ id: 'test.score', default: () => ({ points: 0, log: [] }) })
const secret = defineComponent<string>({ id: 'test.secret', replicate: 'owner' })
const banner = defineComponent<string>({ id: 'test.banner', replicate: 'allies' })
const glow = defineComponent<{ color: string }>({ id: 'test.glow', replicate: 'everyone' })
/** The fixture, with the components its tests give */
const game = (): Rules => ({ ...fixtureGame(), components: [burning, kills, score, secret, banner, glow] })

/** Player, an ally of theirs, and an enemy */
const threeSides = () =>
	createWorld({
		terrain: flatTerrain(),
		rules: game(),
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})

describe('components', () => {
	it('are typed state on an entity, and the world knows who has one', async () => {
		const world = await testWorld(game())
		const a = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const b = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		expect(a.get(burning)).toBeUndefined()
		a.set(burning, { seconds: 3 })
		b.set(burning, { seconds: 1 })
		expect(a.get(burning)?.seconds).toBe(3)
		expect([...world.index.with(burning)]).toEqual([a, b])

		b.remove(burning)
		expect(b.has(burning)).toBe(false)
		expect([...world.index.with(burning)]).toEqual([a])
		// what leaves the world leaves the index, and the debug checks see it all stays in step
		world.kill(a)
		run(world, 0.1)
		expect(world.index.with(burning).size).toBe(0)
	})

	it('keep state for the whole game and for each player, made from their default when first asked for', async () => {
		const world = await testWorld(game())
		expect(world.state(kills)).toBe(0)
		world.setState(kills, 4)
		expect(world.state(kills)).toBe(4)
		world.player(PLAYER).state(score).points += 10
		expect(world.player(PLAYER).state(score).points).toBe(10)
		expect(world.player(ENEMY).state(score).points).toBe(0)
		// with nothing to start from, it has to be set first
		expect(() => world.state(burning)).toThrow(/no default/)
	})

	it('go into a save and come back from it', async () => {
		const world = await testWorld(game())
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		soldier.set(burning, { seconds: 2.5 })
		world.setState(kills, 7)
		world.player(ENEMY).state(score).log.push('first blood')
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game() })
		const twin = loaded.entities.get(soldier.id)!
		expect(twin.get(burning)).toEqual({ seconds: 2.5 })
		expect([...loaded.index.with(burning)]).toEqual([twin])
		expect(loaded.state(kills)).toBe(7)
		expect(loaded.player(ENEMY).state(score).log).toEqual(['first blood'])

		// a Map would not come back the same: the save says so, and where
		soldier.set(burning, new Map() as never)
		expect(() => saveWorld(world)).toThrow(/soldier#\d+\.components\.test\.burning is a Map/)
	})

	it('are sent to the players they are for, as copies', async () => {
		const world = await threeSides()
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.spawn('soldier', ENEMY, { x: 22, z: 20 })
		unit.set(secret, 'plans')
		unit.set(banner, 'blue')
		unit.set(glow, { color: 'gold' })
		unit.set(burning, { seconds: 1 })
		run(world, 0.2)
		const seen = (player: number) => new LocalSession(world, player).snapshot().entities.find((entity) => entity.id === unit.id)!.components
		expect(seen(PLAYER)).toEqual({ 'test.secret': 'plans', 'test.banner': 'blue', 'test.glow': { color: 'gold' } })
		expect(seen(ALLY)).toEqual({ 'test.banner': 'blue', 'test.glow': { color: 'gold' } })
		expect(seen(ENEMY)).toEqual({ 'test.glow': { color: 'gold' } })
		;(seen(ENEMY)!['test.glow'] as { color: string }).color = 'red'
		expect(unit.get(glow)!.color).toBe('gold')
	})
})

describe('the idle hook', () => {
	it('lets a game have units with nothing to do do something else', async () => {
		const sentries: Rules = {
			...fixtureGame(),
			hooks: [
				defineHook({
					hook: 'idle',
					id: 'standFast',
					// sentries never leave their post, whatever comes close
					run(_world, event) {
						if (event.entity.def.id === 'soldier') event.handled = true
					}
				})
			]
		}
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: sentries,
			players: [
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		const sentry = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const archer = world.spawn('archer', PLAYER, { x: 20, z: 24 })
		world.spawn('soldier', ENEMY, { x: 26, z: 22 })
		run(world, 1)
		expect(sentry.get(fighting)!.autoTarget).toBe(0)
		expect(archer.get(fighting)!.autoTarget).not.toBe(0)
	})
})

describe('creep camps', () => {
	const creepWorld = (game: Rules) =>
		createWorld({
			terrain: flatTerrain(64),
			rules: game,
			players: [
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: 3, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
			]
		})

	it('are a feature: in a game without it, creeps are units like any other', async () => {
		const world = await creepWorld({ ...fixtureGame(), packs: [] })
		const camp = spawnCamp(world, 3, { x: 40, z: 40 }, ['creep', 'creep'])
		const [a] = camp.members.map((id) => world.get(id)!)
		expect(a.get(campMember)?.camp).toBe(camp.id)
		// nobody sleeps at night without it
		world.clock.setHour(22)
		run(world, 0.5)
		expect(a.asleep).toBe(false)
		// and by day they fight back, as idle units do
		world.clock.setHour(12)
		const archer = world.spawn('archer', PLAYER, { x: 40, z: 47 })
		// a look around first: what nobody has seen cannot be attacked
		run(world, 0.2)
		order(world, [archer], { type: 'attack', target: a.id })
		run(world, 3)
		expect(a.get(fighting)!.autoTarget).toBe(archer.id)
	})

	it('sleep at night where the heroes pack is on, in a game with days', async () => {
		const world = await creepWorld({ ...fixtureGame(), day: { length: 480, start: 8, dawn: 6, dusk: 18 } })
		const camp = spawnCamp(world, 3, { x: 40, z: 40 }, ['creep', 'creep'])
		world.clock.setHour(22)
		run(world, 0.5)
		expect(camp.members.every((id) => world.get(id)!.asleep)).toBe(true)
	})
})
