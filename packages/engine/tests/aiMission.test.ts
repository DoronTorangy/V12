/**
 * The mission brain (AI plan D4): `missionBrain` and its parts, one test each (hold a place, patrol, guard, ambush, a
 * wave from a spawner, flee, give up), each part's units taken back after a word had them, the parts kept through a
 * save; and the three missions of the campaign that was (The Long Road: Homecoming, The Crossing, The Giant), each a
 * short list of parts and rules, as B2 rebuilt the Red Hand when the campaign left the example. On the fixture game,
 * with a mage of its own here: a hero whose spell hurts
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules, type World } from '@v12-engine/engine'
import {
	type AiOptions,
	ambush,
	type Brain,
	type BrainDef,
	fleeWhen,
	guard,
	holdPosition,
	missionBrain,
	patrol,
	surrenderWhen,
	waveFrom,
	when
} from '@v12-engine/engine/ai'
import { brainOf, checkComputerSave, checkDeterminism, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const fixture = fixtureGame()
const hero = fixture.units.find((def) => def.id === 'hero')!
/** The fixture game, and a mage: a hero whose one spell hurts a rival */
const withMage: Rules = {
	...fixture,
	units: [...fixture.units, { ...hero, id: 'mage', name: 'Mage', hero: { ...hero.hero!, learns: ['bolt'] } }],
	abilities: [
		...fixture.abilities!,
		{
			id: 'bolt',
			name: 'Bolt',
			description: 'Hits a rival for 50',
			target: 'unit',
			targets: { enemies: true },
			manaCost: 10,
			cooldown: 3,
			range: 6,
			effects: [{ type: 'damage', amount: 50 }]
		}
	]
}

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold: 0, lumber: 0 } }
]

const gameOf = (...brains: BrainDef[]): Rules => ({ ...withMage, brains })
const worldOf = (game: Rules, size = 128) => createWorld({ terrain: flatTerrain(size), rules: game, seed: 7, players })

/** So many units of a type for a player in a row from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** The computer at the enemy's seat with a brain, every second: its brain */
function seat(world: World, brain: BrainDef, options: AiOptions = {}): Brain {
	world.computers.seat(ENEMY, { every: 1, ...options, brain })
	return brainOf(world, ENEMY)!
}

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)
const near = (world: World, id: number, at: { x: number; z: number }, within: number) => {
	const entity = world.entities.get(id)
	return !!entity && Math.hypot(entity.pos.x - at.x, entity.pos.z - at.z) <= within
}
const attackWith = (world: World, ids: number[], at: { x: number; z: number }) =>
	world.issue({ type: 'attack', player: PLAYER, entities: ids, point: at })
const moveTo = (world: World, ids: number[], at: { x: number; z: number }) =>
	world.issue({ type: 'order', player: PLAYER, entities: ids, order: { type: 'move', point: at } })

describe('the mission brain', () => {
	it('is the rules, the words, its parts, the picker, squads and micro, and nothing that builds, scouts or answers raids', async () => {
		const brain = missionBrain({ id: 'test.mission', modules: [holdPosition({ x: 40, z: 40 }), surrenderWhen(() => false)] })
		const world = await worldOf(gameOf(brain))
		const ai = seat(world, brain)
		expect(ai.modules.map((module) => module.id)).toEqual(['rules', 'words', 'mission.hold:40,40', 'mission.surrender', 'goals', 'squads', 'micro'])
		expect(ai.goals.list().map((goal) => goal.id)).toEqual(['mission.hold:40,40'])
	})
})

describe('the parts', () => {
	it('holdPosition: its units hold the place, fight what comes, go back; a word takes them, and they come back after', async () => {
		const brain = missionBrain({ id: 'test.hold', modules: [holdPosition({ x: 60, z: 60 }, { radius: 10 })] })
		const world = await worldOf(gameOf(brain))
		const camp = row(world, ENEMY, 4, { x: 58, z: 58 })
		const ai = seat(world, brain)
		run(world, 2)
		expect(ai.goals.held('mission.hold:60,60')?.units).toEqual(camp)
		expect(ai.squads.named('mission.hold:60,60')?.current?.kind).toBe('defend')
		// one of the player's walks in: fought, then they are back at the place
		const intruder = world.spawn('soldier', PLAYER, { x: 80, z: 62 }).id
		attackWith(world, [intruder], { x: 60, z: 60 })
		run(world, 30, () => !world.entities.get(intruder)?.alive)
		expect(world.entities.get(intruder)?.alive ?? false).toBe(false)
		run(world, 15)
		for (const id of camp) if (world.entities.get(id)?.alive) expect(near(world, id, { x: 60, z: 60 }, 12)).toBe(true)
		// told to attack far away for 8 s: they go, and walk back to their post once the word is over
		world.computers.tell(ENEMY, 'attack', { at: { x: 100, z: 20 }, seconds: 8 })
		run(world, 6)
		expect(ai.goals.taken()['word:attack']?.units).toEqual(expect.arrayContaining(camp.filter((id) => world.entities.get(id)?.alive)))
		const away = camp.filter((id) => world.entities.get(id)?.alive && !near(world, id, { x: 60, z: 60 }, 12))
		expect(away.length).toBeGreaterThan(0)
		run(world, 40)
		expect(ai.goals.taken()['word:attack']).toBeUndefined()
		for (const id of camp) if (world.entities.get(id)?.alive) expect(near(world, id, { x: 60, z: 60 }, 12)).toBe(true)
	}, 60_000)

	it('patrol: its units walk the round again and again', async () => {
		const brain = missionBrain({
			id: 'test.patrol',
			modules: [
				patrol([
					{ x: 30, z: 30 },
					{ x: 70, z: 30 }
				])
			]
		})
		const world = await worldOf(gameOf(brain))
		const guards = row(world, ENEMY, 2, { x: 30, z: 30 })
		const ai = seat(world, brain)
		const visits: string[] = []
		for (let i = 0; i < 90; i++) {
			run(world, 1)
			const end = near(world, guards[0], { x: 30, z: 30 }, 8) ? 'west' : near(world, guards[0], { x: 70, z: 30 }, 8) ? 'east' : undefined
			if (end && visits.at(-1) !== end) visits.push(end)
		}
		expect(visits.slice(0, 4)).toEqual(['west', 'east', 'west', 'east'])
		expect(ai.squads.named('mission.patrol:30,30>70,30')?.current?.kind).toBe('patrol')
	}, 60_000)

	it('guard: its units follow the unit it guards, and hold round a building; let go of once what it guards is gone', async () => {
		const brain = missionBrain({
			id: 'test.guard',
			modules: [guard('caravan', { units: { type: 'soldier', near: 'caravan', within: 6 } }), guard('tower hall', { radius: 8 })]
		})
		const world = await worldOf(gameOf(brain))
		const caravan = world.spawn('worker', ENEMY, { x: 20, z: 20 }, { name: 'caravan' })
		const riders = row(world, ENEMY, 2, { x: 22, z: 22 }, 'soldier')
		world.spawn('hall', ENEMY, { x: 90, z: 90 }, { name: 'tower hall' })
		const halberds = row(world, ENEMY, 3, { x: 84, z: 84 })
		const ai = seat(world, brain)
		run(world, 2)
		expect(ai.squads.named('mission.guard:caravan')?.current?.kind).toBe('escort')
		expect(ai.squads.named('mission.guard:tower hall')?.current?.kind).toBe('defend')
		expect(ai.goals.held('mission.guard:tower hall')?.units).toEqual(halberds)
		world.issue({ type: 'order', player: ENEMY, entities: [caravan.id], order: { type: 'move', point: { x: 60, z: 30 } } })
		run(world, 20)
		for (const id of riders) expect(near(world, id, caravan.pos, 6)).toBe(true)
		world.kill(caravan)
		run(world, 3)
		expect(ai.goals.held('mission.guard:caravan')).toBeUndefined()
		expect(ai.squads.named('mission.guard:caravan')).toBeUndefined()
	}, 60_000)

	it('ambush: waits on hold, springs as a rival walks into reach, and goes back to wait once the fight is over', async () => {
		const brain = missionBrain({ id: 'test.ambush', modules: [ambush({ x: 60, z: 60 }, { radius: 8 })] })
		const world = await worldOf(gameOf(brain))
		const hidden = row(world, ENEMY, 3, { x: 59, z: 59 }, 'archer')
		const ai = seat(world, brain)
		run(world, 2)
		expect(ai.squads.named('mission.ambush:60,60')?.current?.kind).toBe('hold')
		// one walks past at a distance: nothing
		const walker = world.spawn('soldier', PLAYER, { x: 30, z: 74 }).id
		moveTo(world, [walker], { x: 90, z: 74 })
		run(world, 8)
		expect(lines(ai).some((line) => line.includes('springs'))).toBe(false)
		// it walks in
		moveTo(world, [walker], { x: 60, z: 62 })
		run(world, 30, () => lines(ai).some((line) => line.includes('springs')))
		expect(lines(ai).find((line) => line.includes('springs'))).toMatch(/^mission\.ambush:60,60 springs: 1 in reach/)
		run(world, 40, () => lines(ai).includes('mission.ambush:60,60 goes back to wait'))
		expect(world.entities.get(walker)?.alive ?? false).toBe(false)
		run(world, 15)
		expect(ai.squads.named('mission.ambush:60,60')?.current?.kind).toBe('hold')
		for (const id of hidden) expect(near(world, id, { x: 60, z: 60 }, 8)).toBe(true)
		expect(ai.report().sections['mission.ambush:60,60']).toMatchObject({ part: 'ambush', times: 1 })
	}, 60_000)

	it('ambush then: a word once the fight is over; once: it springs the first time only', async () => {
		const brain = missionBrain({ id: 'test.ambushThen', modules: [ambush({ x: 60, z: 60 }, { radius: 8, once: true, then: { say: 'retreat' } })] })
		const world = await worldOf(gameOf(brain))
		world.spawn('hall', ENEMY, { x: 100, z: 100 })
		row(world, ENEMY, 3, { x: 59, z: 59 }, 'archer')
		const ai = seat(world, brain)
		run(world, 2)
		const walker = world.spawn('soldier', PLAYER, { x: 66, z: 60 }).id
		run(world, 40, () => lines(ai).some((line) => line.startsWith('told "retreat"')))
		expect(world.entities.get(walker)?.alive ?? false).toBe(false)
		expect(lines(ai).some((line) => line.startsWith('told "retreat"'))).toBe(true)
	}, 60_000)

	it('waveFrom: what comes out of the spawner gathers there, and goes as a wave once the group is whole', async () => {
		const brain = missionBrain({ id: 'test.wave', modules: [waveFrom('pit', { group: { soldier: 3 } })] })
		const world = await worldOf(gameOf(brain))
		world.spawn('barracks', ENEMY, { x: 100, z: 100 }, { name: 'pit' })
		const hall = world.spawn('hall', PLAYER, { x: 24, z: 24 })
		// the player's hall is known to it: a scout of its stands by
		world.spawn('soldier', ENEMY, { x: 24, z: 34 })
		const ai = seat(world, brain)
		// the mission's own rules spawn one at the pit every 4 seconds
		const spawned: number[] = []
		for (let i = 0; i < 3; i++) {
			spawned.push(world.spawn('soldier', ENEMY, { x: 96, z: 96 }).id)
			run(world, 4)
			if (i < 2) expect(lines(ai).some((line) => line.includes('sends wave'))).toBe(false)
		}
		run(world, 2, () => lines(ai).some((line) => line.includes('sends wave')))
		expect(lines(ai).find((line) => line.includes('sends wave'))).toBe('mission.wave:pit sends wave 1 of 3 at (24, 24)')
		expect(ai.squads.named('mission.wave:pit 1')?.data.units).toEqual(spawned)
		expect(ai.squads.named('mission.wave:pit 1')?.current?.kind).toBe('attack')
		void hall
	}, 60_000)

	it('waveFrom every: with what has gathered, each time its time comes', async () => {
		const brain = missionBrain({ id: 'test.waveEvery', modules: [waveFrom({ x: 100, z: 100 }, { group: 6, every: 10, target: { x: 30, z: 30 } })] })
		const world = await worldOf(gameOf(brain))
		const ai = seat(world, brain)
		row(world, ENEMY, 2, { x: 99, z: 99 })
		run(world, 8)
		expect(lines(ai).some((line) => line.includes('sends wave'))).toBe(false)
		run(world, 4)
		expect(lines(ai).find((line) => line.includes('sends wave'))).toBe('mission.wave:100,100 sends wave 1 of 2 at (30, 30)')
	}, 60_000)

	it('fleeWhen: the army runs while the condition holds, and the parts take their units back after', async () => {
		let afraid = false
		const brain = missionBrain({
			id: 'test.flee',
			modules: [holdPosition({ x: 60, z: 60 }), fleeWhen(() => afraid, { to: { x: 110, z: 110 } })]
		})
		const world = await worldOf(gameOf(brain))
		const camp = row(world, ENEMY, 3, { x: 59, z: 59 })
		const ai = seat(world, brain)
		run(world, 2)
		afraid = true
		run(world, 25)
		expect(ai.goals.held('mission.flee')?.units).toEqual(camp)
		for (const id of camp) expect(near(world, id, { x: 110, z: 110 }, 8)).toBe(true)
		afraid = false
		run(world, 30)
		expect(ai.goals.held('mission.flee')).toBeUndefined()
		expect(ai.goals.held('mission.hold:60,60')?.units).toEqual(camp)
		for (const id of camp) expect(near(world, id, { x: 60, z: 60 }, 12)).toBe(true)
	}, 60_000)

	it('surrenderWhen: gives up once the condition holds, once', async () => {
		const brain = missionBrain({ id: 'test.surrender', modules: [surrenderWhen({ units: { type: 'soldier', max: 0 } })] })
		const world = await worldOf(gameOf(brain))
		world.spawn('hall', ENEMY, { x: 100, z: 100 })
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const last = world.spawn('soldier', ENEMY, { x: 90, z: 90 })
		const ai = seat(world, brain)
		run(world, 3)
		expect(world.player(ENEMY).defeated).toBeFalsy()
		world.kill(last)
		run(world, 3)
		expect(world.player(ENEMY).defeated).toBe(true)
		expect(lines(ai).filter((line) => line === 'mission.surrender: gives up')).toHaveLength(1)
	})
})

describe('the missions of The Long Road, as mission brains', () => {
	/**
	 * Homecoming: the Red Hand holds its camp and guards its hall; its war party comes for the hero as the hero nears,
	 * and runs back to the hall when the hall is hit. Two parts and two rules; it builds nothing
	 */
	const redHand = missionBrain({
		id: 'campaign.redHand',
		modules: [holdPosition('camp hall', { radius: 14, units: { type: 'soldier' } }), guard('camp hall', { units: { type: 'archer' } })],
		rules: [
			when({ units: { role: 'hero', of: 'enemy', near: 'camp hall', within: 30 } })
				.once()
				.named('the hero nears')
				.do((ai) => {
					const hero = ai.view.enemies.withRole('hero').nearest(ai.view.named('camp hall')!)!
					ai.tell('attack', { at: { x: hero.x, z: hero.z }, seconds: 20 }, ai.tick)
				}),
			when({ underAttack: { near: 'camp hall', reach: 8 } })
				.every(10)
				.named('the hall is hit')
				.do({ say: 'defend', data: { at: 'camp hall' } })
		]
	})

	async function homecoming() {
		const world = await worldOf(gameOf(redHand))
		world.spawn('hall', ENEMY, { x: 100, z: 100 }, { name: 'camp hall' })
		world.spawn('barracks', ENEMY, { x: 92, z: 108 })
		const camp = row(world, ENEMY, 5, { x: 96, z: 92 })
		const gunners = row(world, ENEMY, 2, { x: 104, z: 96 }, 'archer')
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const hero = world.spawn('hero', PLAYER, { x: 30, z: 30 })
		world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], brain: redHand })
		return { world, camp, gunners, hero }
	}

	it('Homecoming: the Red Hand holds its camp, comes for the hero as it nears, and runs back when the hall is hit', async () => {
		const { world, camp, gunners, hero } = await homecoming()
		const ai = brainOf(world, ENEMY)!
		run(world, 5)
		expect(ai.goals.held('mission.hold:camp hall')?.units).toEqual(camp)
		expect(ai.goals.held('mission.guard:camp hall')?.units).toEqual(gunners)
		// it builds, trains, gathers and scouts nothing: no module for any of it
		expect(ai.modules.filter((module) => ['economy', 'scouting', 'waves'].includes(module.id) || module.id.startsWith('melee.'))).toEqual([])
		moveTo(world, [hero.id], { x: 94, z: 92 })
		run(world, 40, () => ai.goals.taken()['word:attack'] !== undefined)
		expect(lines(ai)).toContain('rule "the hero nears" fires')
		expect(lines(ai).find((line) => line.startsWith('told "attack"'))).toMatch(/^told "attack": the army of 7 attacks at/)
		moveTo(world, [hero.id], { x: 30, z: 30 })
		const raiders = row(world, PLAYER, 4, { x: 104, z: 112 })
		attackWith(world, raiders, { x: 100, z: 100 })
		run(world, 20, () => ai.goals.taken()['word:defend'] !== undefined)
		expect(lines(ai)).toContain('rule "the hall is hit" fires')
		expect(ai.goals.taken()['word:attack']).toBeUndefined()
		// once the words are over, the camp is the camp's again
		run(world, 60)
		expect(Object.keys(ai.goals.taken())).toEqual([])
		const holding = ai.goals.held('mission.hold:camp hall')?.units ?? []
		expect(holding.length).toBeGreaterThan(0)
		for (const id of holding) expect(camp).toContain(id)
	}, 90_000)

	it('Homecoming plays the same game twice, from a save, and decides the same after a load', async () => {
		const make = async () => {
			const { world, hero } = await homecoming()
			moveTo(world, [hero.id], { x: 94, z: 92 })
			return world
		}
		const game = gameOf(redHand)
		expect(await checkDeterminism(make, { ticks: 1200, from: 300, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkComputerSave(make, { from: 450, ticks: 1500, rules: game })).toBeNull()
	}, 120_000)

	/**
	 * The Crossing: the baron's men watch the river. Two walk the ford, archers lie in wait on the far bank, the baron
	 * holds the island with his guard; they all run to the island when the baron is hurt, and give up once he falls
	 */
	const baronsMen = missionBrain({
		id: 'campaign.baronsMen',
		modules: [
			patrol(['ford west', 'ford east'], { units: { named: ['ford watch 1', 'ford watch 2'] } }),
			ambush('far bank', { radius: 10, units: { type: 'archer' } }),
			guard('baron', { units: { type: 'soldier', near: 'baron', within: 12 } }),
			fleeWhen(
				(ai) => {
					const baron = ai.view.named('baron')
					return !!baron && baron.health < (baron.maxHealth ?? baron.health) / 2
				},
				{ to: 'baron' }
			),
			surrenderWhen({ not: { units: { role: 'hero' } } })
		]
	})

	async function crossing() {
		const world = await worldOf(gameOf(baronsMen))
		world.spawn('supply', ENEMY, { x: 30, z: 64 }, { name: 'ford west' })
		world.spawn('supply', ENEMY, { x: 70, z: 64 }, { name: 'ford east' })
		world.spawn('supply', ENEMY, { x: 64, z: 100 }, { name: 'far bank' })
		world.spawn('soldier', ENEMY, { x: 32, z: 60 }, { name: 'ford watch 1' })
		world.spawn('soldier', ENEMY, { x: 33, z: 60 }, { name: 'ford watch 2' })
		const archers = row(world, ENEMY, 3, { x: 62, z: 98 }, 'archer')
		const baron = world.spawn('mage', ENEMY, { x: 100, z: 40 }, { name: 'baron' })
		const guards = row(world, ENEMY, 3, { x: 96, z: 40 })
		world.spawn('hall', PLAYER, { x: 16, z: 112 })
		const party = row(world, PLAYER, 6, { x: 40, z: 112 }, 'soldier')
		world.computers.seat(ENEMY, { brain: baronsMen })
		return { world, archers, baron, guards, party }
	}

	it('The Crossing: the watch walks the ford, the ambush springs on the far bank, the baron’s guard holds, they give up once he falls', async () => {
		const { world, archers, baron, guards, party } = await crossing()
		const ai = brainOf(world, ENEMY)!
		run(world, 3)
		expect(ai.squads.named('mission.patrol:ford west>ford east')?.current?.kind).toBe('patrol')
		expect(ai.goals.held('mission.ambush:far bank')?.units).toEqual(archers)
		expect(ai.goals.held('mission.guard:baron')?.units).toEqual(guards)
		expect(ai.squads.named('mission.guard:baron')?.current?.kind).toBe('escort')
		// the knights ride by the far bank
		attackWith(world, party, { x: 64, z: 96 })
		run(world, 40, () => lines(ai).some((line) => line.startsWith('mission.ambush:far bank springs')))
		expect(lines(ai).some((line) => line.startsWith('mission.ambush:far bank springs'))).toBe(true)
		// and on to the baron: he falls, and the rest give up
		world.kill(baron)
		run(world, 3)
		expect(world.player(ENEMY).defeated).toBe(true)
		expect(lines(ai)).toContain('mission.surrender: gives up')
	}, 90_000)

	it('The Crossing plays the same game twice and from a save, an ambush sprung and a patrol halfway round as it is saved', async () => {
		const make = async () => {
			const { world, party } = await crossing()
			attackWith(world, party, { x: 64, z: 96 })
			return world
		}
		const game = gameOf(baronsMen)
		expect(await checkDeterminism(make, { ticks: 1500, from: 600, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkComputerSave(make, { from: 600, ticks: 1800, rules: game })).toBeNull()
	}, 120_000)

	/**
	 * The Giant: the golem after Aldric in the ring, every spell of his on Aldric as soon as it is ready. Once the hand-made
	 * `fightAldric` system; now a part that holds the ring and the kit's micro, which casts as the effects say
	 */
	const giant = missionBrain({ id: 'campaign.giant', modules: [holdPosition({ x: 64, z: 64 }, { radius: 30, units: { named: ['golem'] } })] })

	it('The Giant: he goes for the hero in the ring, and casts at him as his spells are ready', async () => {
		const world = await worldOf(gameOf(giant))
		const golem = world.spawn('mage', ENEMY, { x: 64, z: 70 }, { name: 'golem' })
		const aldric = world.spawn('hero', PLAYER, { x: 64, z: 56 })
		aldric.health = aldric.maxHealth = 5000
		const ai = seat(world, giant)
		run(world, 2)
		expect(ai.goals.held('mission.hold:64,64')?.units).toEqual([golem.id])
		let cast = 0
		for (let i = 0; i < 20 && aldric.alive; i++) {
			run(world, 1)
			cast += ai.report().micro!.cast
		}
		expect(cast).toBeGreaterThan(0)
		expect(aldric.health).toBeLessThan(5000)
	}, 60_000)
})
