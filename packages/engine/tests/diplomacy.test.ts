/**
 * Diplomacy, sight and movement that change while a game runs (item 70): what two players are to each other, teams,
 * shared vision, invisibility from a buff, a hook on what a team sees, speed by where a unit is, and a unit turned
 * into another type
 */
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	canAttack,
	createWorld,
	defineHook,
	type RuleSettingsInit,
	LocalSession,
	loadWorld,
	morph,
	saveWorld,
	type World,
	harvesterOf,
	type Rules,
	type UnitTypeDef,
	moving,
	fighting,
	detection
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const THIRD = 3

/** The fixture with a flyer, a buff that slows and one that makes invisible */
const fixture = fixtureGame()
const flyer: UnitTypeDef = {
	...fixture.units.find((def) => def.id === 'archer')!,
	id: 'flyer',
	name: 'Flyer',
	flying: true,
	stats: { health: 300, attackDamage: 20, attackSpeed: 1, attackRange: 4, moveSpeed: 5 }
}
const game: Rules = {
	...fixture,
	units: [...fixture.units, flyer],
	buffs: [
		...fixture.buffs!,
		{ id: 'windWalk', name: 'Wind Walk', invisible: true },
		{ id: 'slow', name: 'Slow', harmful: true, percent: { moveSpeed: -0.5 } }
	]
}

/** The fixture with rules of a test's own */
const gameWith = (rules: RuleSettingsInit = {}): Rules => ({ ...game, settings: rules })

/** A world of the fixture with a third player, on a team of their own */
const worldWith = (rules: RuleSettingsInit = {}, game = gameWith(rules)) =>
	createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] },
			{ id: THIRD, name: 'Third', team: 3, color: [0, 1, 0] }
		]
	})

const relationIn = (session: LocalSession, player: number) => session.snapshot().players.find((state) => state.id === player)!.relation

describe('what two players are to each other', () => {
	it('is what the rules set, whatever their teams, and back to their teams when unset', async () => {
		const world = await worldWith()
		const session = new LocalSession(world, PLAYER)
		const mine = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const theirs = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
		expect(canAttack(world, mine, theirs)).toBe(true)
		expect(relationIn(session, ENEMY)).toBe('enemy')

		world.sides.setRelation(PLAYER, ENEMY, 'ally')
		expect([world.areAllies(PLAYER, ENEMY), world.areEnemies(ENEMY, PLAYER)]).toEqual([true, false])
		expect(canAttack(world, mine, theirs)).toBe(false)
		expect(relationIn(session, ENEMY)).toBe('ally')

		world.sides.setRelation(ENEMY, PLAYER, 'neutral')
		expect([world.areAllies(PLAYER, ENEMY), world.areEnemies(PLAYER, ENEMY)]).toEqual([false, false])
		expect(relationIn(session, ENEMY)).toBe('neutral')

		world.sides.setRelation(PLAYER, ENEMY, null)
		expect(world.areEnemies(PLAYER, ENEMY)).toBe(true)
	})

	it('changes with a player gone over to another team, a new one too, sight and all', async () => {
		const world = await worldWith()
		const session = new LocalSession(world, PLAYER)
		world.sides.setTeam(THIRD, 1)
		expect(world.areAllies(PLAYER, THIRD)).toBe(true)
		expect(relationIn(session, THIRD)).toBe('ally')

		world.sides.setTeam(PLAYER, 9)
		expect(session.team).toBe(9)
		expect(world.fog.teams).toContain(9)
		expect(world.areEnemies(PLAYER, THIRD)).toBe(true)
		// what the player's units see is the new team's
		const scout = world.spawn('soldier', PLAYER, { x: 30, z: 30 })
		run(world, 0.2)
		expect(world.fog.isVisible(9, scout.pos.x, scout.pos.z)).toBe(true)
	})

	it('is kept in a save, as is what a team shares of its sight', async () => {
		const game = gameWith()
		const world = await worldWith({}, game)
		world.sides.setRelation(PLAYER, ENEMY, 'ally')
		world.sides.shareVision(3, 1)
		world.sides.setTeam(THIRD, 5)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.areAllies(PLAYER, ENEMY)).toBe(true)
		expect(loaded.sides.visionOf(3)).toEqual([1])
		expect(loaded.player(THIRD).team).toBe(5)
	})
})

describe('sight', () => {
	it('is shared by one team with another, without an alliance', async () => {
		const world = await worldWith()
		const theirs = world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		world.spawn('soldier', PLAYER, { x: 5, z: 5 })
		run(world, 0.2)
		expect(world.isVisibleTo(theirs, 1)).toBe(false)
		world.sides.shareVision(2, 1)
		run(world, 0.2)
		expect(world.isVisibleTo(theirs, 1)).toBe(true)
		expect(world.areEnemies(PLAYER, ENEMY)).toBe(true)
		world.sides.shareVision(2, 1, false)
		run(world, 0.2)
		expect(world.isVisibleTo(theirs, 1)).toBe(false)
	})

	it('loses a unit made invisible by a buff, until it is found', async () => {
		const world = await worldWith()
		const session = new LocalSession(world, ENEMY)
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const walker = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
		run(world, 0.2)
		expect(world.isVisibleTo(walker, 1)).toBe(true)
		applyBuff(world, walker, 'windWalk', 10)
		expect(world.sight.isInvisible(walker)).toBe(true)
		expect(world.isVisibleTo(walker, 1)).toBe(false)
		// its own player is told it is unseen
		expect(session.snapshot().entities.find((entity) => entity.id === walker.id)!.unseen).toBe(true)
		walker.set(detection, new Map([[1, 5]]))
		expect(world.isVisibleTo(walker, 1)).toBe(true)
	})

	it('is the visible hook’s to change: units in brush seen only from up close', async () => {
		const world = await worldWith()
		const brush = { x: 20, z: 10 }
		world.hooks.add(
			defineHook({
				hook: 'visible',
				id: 'test.brush',
				run(world, event) {
					const inBrush = Math.hypot(event.entity.pos.x - brush.x, event.entity.pos.z - brush.z) < 2
					if (!inBrush || !event.visible) return
					const close = [...world.entities.values()].some(
						(other) =>
							world.player(other.owner).team === event.team && Math.hypot(other.pos.x - event.entity.pos.x, other.pos.z - event.entity.pos.z) < 3
					)
					event.visible = close
				}
			})
		)
		world.spawn('soldier', PLAYER, { x: 14, z: 10 })
		const hiding = world.spawn('soldier', ENEMY, brush)
		run(world, 0.2)
		expect(world.isVisibleTo(hiding, 1)).toBe(false)
		world.spawn('soldier', PLAYER, { x: 21.5, z: 10 })
		expect(world.isVisibleTo(hiding, 1)).toBe(true)
	})
})

describe('movement', () => {
	it('goes at the speed the rules say for where a unit is', async () => {
		// half as fast in the west half of the map
		const world = await worldWith({ movement: { moveSpeed: (_world, entity, speed) => (entity.pos.x < 24 ? speed / 2 : speed) } })
		const west = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const east = world.spawn('soldier', PLAYER, { x: 40, z: 10 })
		run(world, 0.2)
		expect(west.get(moving)!.speed).toBeCloseTo(east.get(moving)!.speed / 2)
	})
})

describe('a unit turned into another type', () => {
	it('moves, fights, gathers and casts as the new one, keeping what it went through', async () => {
		const world: World = await testWorld(game)
		const worker = world.spawn('worker', PLAYER, { x: 10, z: 10 })
		worker.health -= 50
		applyBuff(world, worker, 'slow', 30)
		expect(harvesterOf(worker)).toBeDefined()
		morph(world, worker, 'flyer')
		expect(worker.def.id).toBe('flyer')
		expect(worker.flying).toBe(true)
		expect(harvesterOf(worker)).toBeUndefined()
		expect(worker.get(fighting)).toBeDefined()
		expect(worker.health).toBe(worker.maxHealth - 50)
		expect(worker.buffs.map((buff) => buff.id)).toContain('slow')
		// it flies about as a flyer does
		world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'move', point: { x: 30, z: 10 } } })
		run(world, 2)
		expect(worker.pos.x).toBeGreaterThan(12)
	})
})
