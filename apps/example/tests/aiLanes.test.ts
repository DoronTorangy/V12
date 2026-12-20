/**
 * The lanes brain (AI plan D5): a computer player for a game of lanes, on the lanes game the example had before it left
 * (`bench/lanesGame.ts`: melee's heroes on the engine's lanes, a core and a fountain a side, two players a side).
 * Its parts one at a time (the lanes read from its side's end, its hero walking behind its wave, resting at home, helping
 * an ally's hero, taking a camp, its last hits), then its whole games, in files of their own so that they run beside each other
 * (`aiLanesGames.slow.test.ts`: two against two computers until a side wins; `aiLanesSides.slow.test.ts`: a side of computers against
 * heroes left standing, from either side, the same twice and from a save)
 */
import { describe, expect, it } from 'vitest'
import { healed, lastHitsOf, type World, heroOfState } from '@v12-engine/engine'
import { type Brain, laneAt, lanesBrainOf, type LanesModule, lanesTargets, onLane, UnitSet } from '@v12-engine/engine/ai'
import { brainOf } from '@v12-engine/engine/testing'
import { BLUE, lanesWorld, RED } from '#example/scenes/lanesGame'
import { run } from './helpers'

const playOf = (ai: Brain) => (ai.module('lanes') as LanesModule).play
const heroOf = (world: World, player: number) => [...world.entities.values()].find((entity) => entity.owner === player && entity.def.hero)!
const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)
const towersOf = (world: World, team: number) =>
	[...world.entities.values()].filter((entity) => entity.alive && entity.def.id === 'tower' && world.player(entity.owner).team === team)

describe('the lanes brain', () => {
	it('is the rules, the words, the team, the lanes, the picker, squads and micro; a push a lane, rest, help and camps', async () => {
		const world = await lanesWorld({ computers: [BLUE[0]] })
		const ai = brainOf(world, BLUE[0])!
		expect(ai.modules.map((module) => module.id)).toEqual(['rules', 'words', 'team', 'lanes', 'goals', 'squads', 'micro'])
		expect(ai.goals.list().map((goal) => goal.id)).toEqual([
			// the team's: what a person's push and hold ask (AI3)
			'pinged',
			'lanes.push:top',
			'lanes.push:mid',
			'lanes.push:bottom',
			'lanes.back',
			'lanes.help',
			'lanes.camp'
		])
		// a variant leaves a goal out by its data
		const calm = lanesBrainOf({ id: 'test.calm', lanes: { help: false, camps: false } })
		const other = await lanesWorld({ brain: calm, computers: [BLUE[0]] })
		expect(
			brainOf(other, BLUE[0])!
				.goals.list()
				.map((goal) => goal.id)
		).not.toContain('lanes.camp')
	})

	it('reads each lane from its side’s end: where its spawner stands', async () => {
		const world = await lanesWorld({ computers: [BLUE[0], RED[1]] })
		run(world, 1)
		for (const player of [BLUE[0], RED[1]]) {
			const play = playOf(brainOf(world, player)!)
			expect(play.lanes().map((lane) => lane.path)).toEqual(['top', 'mid', 'bottom'])
			for (const lane of play.lanes()) {
				// its own end is by its core; the far end by theirs
				const core = [...world.entities.values()].find(
					(entity) => entity.def.id === 'core' && world.player(entity.owner).team === world.player(player).team
				)!
				expect(Math.hypot(laneAt(lane, 0).x - core.pos.x, laneAt(lane, 0).z - core.pos.z)).toBeLessThan(12)
				expect(onLane(lane, laneAt(lane, 30)).along).toBeCloseTo(30, 3)
				expect(onLane(lane, core.pos).along).toBeLessThan(10)
			}
			const home = play.home()!
			const core = [...world.entities.values()].find(
				(entity) => entity.def.id === 'core' && world.player(entity.owner).team === world.player(player).team
			)!
			expect(Math.hypot(home.x - core.pos.x, home.z - core.pos.z)).toBeLessThan(1)
		}
	})
})

describe('its heroes', () => {
	it('walk behind their wave out of a fight, never into their towers’ reach with no minion of theirs there', async () => {
		const world = await lanesWorld({ computers: [BLUE[0]] })
		const ai = brainOf(world, BLUE[0])!
		const play = playOf(ai)
		const hero = heroOf(world, BLUE[0])
		// the first waves out (15 s), and a while to walk with them
		run(world, 45)
		const held = Object.keys(ai.goals.all()).find((id) => id.startsWith('lanes.push:'))
		expect(held).toBeDefined()
		expect(ai.squads.named(held!)?.current?.kind).toBe('lanes.push')
		// for two minutes: out of a fight for a while, it is on its lane behind its front (in one, micro has it); and whenever
		// it stands in reach of a tower of theirs, a minion of its side is in that reach too
		let calm = 0
		let behind = 0
		let quiet = 0
		for (let i = 0; i < 240; i++) {
			run(world, 0.5)
			const pushing = Object.keys(ai.goals.all()).find((id) => id.startsWith('lanes.push:'))
			const state = pushing && play.state(pushing.slice('lanes.push:'.length))
			const seen = ai.view.byId(hero.id)
			if (!hero.alive || !state || state.front === undefined || !seen) continue
			const foes = ai.view.hostile.alive().near(seen, 12).length
			quiet = foes ? 0 : quiet + 1
			if (quiet >= 8) {
				calm++
				const at = onLane(state.lane, hero.pos)
				if (at.along <= state.front + 3) behind++
			}
			for (const tower of towersOf(world, 2)) {
				const reach = 8 + 1 + 1
				if (Math.hypot(tower.pos.x - hero.pos.x, tower.pos.z - hero.pos.z) > reach) continue
				const covered = [...world.spatial.query(tower.pos.x, tower.pos.z, reach + 1)].some(
					(unit) => unit.alive && unit.isUnit && !unit.def.hero && world.player(unit.owner).team === 1
				)
				expect(covered).toBe(true)
			}
		}
		expect(calm).toBeGreaterThan(20)
		expect(behind / calm).toBeGreaterThan(0.9)
	}, 60_000)

	it('go home hurt, by their recall where nothing is near, heal at the fountain and go back out', async () => {
		const world = await lanesWorld({ computers: [BLUE[0]] })
		const ai = brainOf(world, BLUE[0])!
		const hero = heroOf(world, BLUE[0])
		run(world, 40)
		// out on its lane: hurt
		expect(hero.alive).toBe(true)
		hero.health = hero.maxHealth * 0.2
		run(world, 2)
		expect(ai.goals.held('lanes.back')?.units).toEqual([hero.id])
		expect(lines(ai)).toContain(`stormcaller ${hero.id} goes home to rest at 20%`)
		run(world, 20, () => Math.hypot(hero.pos.x - 10, hero.pos.z - 86) < 8)
		const home = playOf(ai).home()!
		expect(Math.hypot(hero.pos.x - home.x, hero.pos.z - home.z)).toBeLessThan(10)
		// at the fountain: healed, and back out on a lane
		run(world, 30, () => !ai.goals.held('lanes.back'))
		expect(hero.health / hero.maxHealth).toBeGreaterThanOrEqual(0.85)
		run(world, 2)
		expect(Object.keys(ai.goals.all()).some((id) => id.startsWith('lanes.push:'))).toBe(true)
	}, 60_000)

	it('the fountain heals through world.heal, at a rate that does not depend on the tick rate', async () => {
		const world = await lanesWorld({ computers: [] })
		const hero = heroOf(world, BLUE[0])
		const core = [...world.entities.values()].find((entity) => entity.def.id === 'core' && world.areAllies(entity.owner, hero.owner))!
		world.place(hero, { x: core.pos.x + 2, z: core.pos.z + 2 })
		hero.health = hero.maxHealth * 0.5
		hero.hurtAt = -100
		const told: number[] = []
		world.events.on(healed, ({ target, amount }) => target === hero && told.push(amount))
		const before = hero.health
		run(world, 2)
		expect(told.length).toBeGreaterThan(0)
		// 4% of its health a second, over the two seconds (regeneration aside, which is told too)
		expect(hero.health - before).toBeGreaterThanOrEqual(hero.maxHealth * 0.04 * 1.5)
	})

	it('recall where nothing hostile is near', async () => {
		const world = await lanesWorld({ computers: [BLUE[0]] })
		const ai = brainOf(world, BLUE[0])!
		const hero = heroOf(world, BLUE[0])
		// sent far off alone, before any wave, and hurt there
		world.issue({ type: 'order', player: BLUE[0], entities: [hero.id], order: { type: 'move', point: { x: 30, z: 60 } } })
		run(world, 1)
		world.place(hero, { x: 40, z: 50 })
		hero.health = hero.maxHealth * 0.2
		run(world, 3)
		expect(lines(ai)).toContain(`stormcaller ${hero.id} recalls home`)
		// six seconds of channelling, then home
		run(world, 8)
		const home = playOf(ai).home()!
		expect(Math.hypot(hero.pos.x - home.x, hero.pos.z - home.z)).toBeLessThan(10)
	}, 60_000)

	it('help an ally’s hero in a fight with one of theirs', async () => {
		// the computer at blue's second seat; blue's first is a person's, whose hero walks into red's Stormcaller
		const world = await lanesWorld({ computers: [BLUE[1]] })
		const ai = brainOf(world, BLUE[1])!
		const mine = heroOf(world, BLUE[1])
		const ally = heroOf(world, BLUE[0])
		const foe = heroOf(world, RED[0])
		world.place(ally, { x: 24, z: 66 })
		world.place(foe, { x: 27, z: 62 })
		world.issue({ type: 'attack', player: BLUE[0], entities: [ally.id], point: foe.pos, target: foe.id })
		run(world, 3)
		expect(ai.goals.held('lanes.help')?.units).toEqual([mine.id])
		expect(ai.squads.named('lanes.help')?.current?.kind).toBe('escort')
		run(world, 6)
		expect(Math.hypot(mine.pos.x - ally.pos.x, mine.pos.z - ally.pos.z)).toBeLessThan(12)
	}, 60_000)

	it('take a camp with no wave to walk with', async () => {
		const world = await lanesWorld({ computers: [BLUE[0]] })
		const ai = brainOf(world, BLUE[0])!
		const hero = heroOf(world, BLUE[0])
		run(world, 2)
		expect(ai.goals.held('lanes.camp')?.units).toEqual([hero.id])
		expect(ai.squads.named('lanes.camp')?.current?.kind).toBe('creep')
		run(world, 12)
		expect(Math.hypot(hero.pos.x - 30, hero.pos.z - 40)).toBeLessThan(10)
	}, 60_000)

	it('hit the minion their next blow kills, then their hero, then a building, never what their tower guards', async () => {
		const world = await lanesWorld({ computers: [BLUE[0]] })
		const ai = brainOf(world, BLUE[0])!
		const hero = heroOf(world, BLUE[0])
		// out with the first waves, in the fight in the middle of a lane
		const minionsNear = () =>
			[...world.spatial.query(hero.pos.x, hero.pos.z, 10)].filter(
				(unit) => unit.alive && unit.isUnit && !unit.def.hero && world.player(unit.owner).team === 2
			).length
		run(world, 60, () => minionsNear() >= 3)
		run(world, 1)
		const squad = ai.squads.all().squads.find((each) => each.data.units.includes(hero.id))!
		const pick = lanesTargets()
		const seen = ai.view.byId(hero.id)!
		const foes = ai.view.enemies
			.units()
			.alive()
			.near(seen, 14)
			.where((foe, def) => !def.hero && !heroOfState(foe)?.level && !ai.view.isCreep(foe))
		expect(foes.length).toBeGreaterThanOrEqual(3)
		// as they stand: the weakest of them
		const weakest = foes.items.reduce((best, each) => (each.health < best.health ? each : best))
		expect(pick(ai, squad, foes)?.id).toBe(weakest.id)
		// one its next blow kills, though another is weaker in all: the last hit
		const blow = ai.view.strength.statsOf(seen).attackDamage
		const [dying, ...rest] = foes.items
		const pictured = new UnitSet(ai.view, [{ ...dying, health: Math.min(blow, dying.health) }, ...rest.map((each) => ({ ...each, health: 1 + blow }))])
		expect(pick(ai, squad, pictured)?.id).toBe(dying.id)
		expect(lanesTargets({ lastHits: false })(ai, squad, pictured)?.id).toBe(dying.id)
		// a hero of theirs over a minion, the last hit apart; under one of their towers, not at all
		const theirHero = heroOf(world, RED[0])
		const foeHero = { ...dying, id: theirHero.id, type: theirHero.def.id, health: 2000, level: 3 }
		expect(pick(ai, squad, new UnitSet(ai.view, [...rest.map((each) => ({ ...each, health: 1 + blow })), foeHero]))?.id).toBe(theirHero.id)
		// in the game: last hits taken
		run(world, 180)
		expect(lastHitsOf(world, BLUE[0]).lastHits).toBeGreaterThan(10)
		// under a tower of theirs it knows of (one never seen it cannot keep away from), not at all
		const onDuty = () => ai.squads.all().squads.find((each) => each.data.units.includes(hero.id))
		run(
			world,
			60,
			() =>
				!!onDuty() &&
				ai.view.enemies
					.known()
					.buildings()
					.where((_each, def) => !!def.attacks?.length).length > 0
		)
		const tower = ai.view.enemies
			.known()
			.buildings()
			.where((_each, def) => !!def.attacks?.length)
			.first()!
		const guarded = { ...foeHero, x: tower.x + 1, z: tower.z + 1 }
		expect(pick(ai, onDuty()!, new UnitSet(ai.view, [guarded]))).toBeUndefined()
	}, 120_000)
})
