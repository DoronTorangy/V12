/**
 * The computer player, saves and areas for custom content (item 76): a build order of the game's, the computer's turn
 * in parts the game changes, abilities it aims as the game says, what systems keep in themselves through a save, and
 * areas added and taken away while the game runs
 */
import { abilityCast, constructionStarted, enteredArea, leftArea, unitTrained } from '@v12-engine/engine'
import { defineEffect } from '@v12-engine/engine'
import { consider, defineGoal, meleeArmyOf, Scouting } from '@v12-engine/engine/ai'
import { fixtureGame, flatTerrain, run, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type ComputerPlayer,
	type ComputerSystem,
	dist,
	createWorld,
	loadWorld,
	saveWorld,
	type System,
	type World,
	fighting
} from '@v12-engine/engine'
import { inspect } from '@v12-engine/engine/debug'
import { defineComputer } from '@v12-engine/engine/ai'
import type { Rules } from '@v12-engine/engine'
import { type Brain, meleeBrain } from '@v12-engine/engine/ai'
import { againstTheRest } from '@v12-engine/engine/server'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		banishment: object
	}
}

/** The fixture game, with the melee brain for its computers */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const testWorld = (terrain = flatTerrain()) => engineWorld(fixture, { terrain })

/**
 * The fixture with what the cases of fights and answers need besides: a caster (an archer with mana and a heal), a
 * flyer, and a smith that archers need
 */
const wider: Rules = (() => {
	const game = fixtureGame()
	const of = (id: string) => game.units.find((def) => def.id === id)!
	const archer = of('archer')
	archer.requires = ['smith']
	of('worker').builds = [...of('worker').builds!, 'smith']
	game.units.push(
		{
			...structuredClone(archer),
			id: 'caster',
			name: 'Caster',
			requires: undefined,
			stats: { ...archer.stats, mana: 100, manaRegen: 1 },
			abilities: ['heal']
		},
		{ ...structuredClone(of('soldier')), id: 'flyer', name: 'Flyer', flying: true, abilities: undefined },
		{ ...structuredClone(of('barracks')), id: 'smith', name: 'Smith', trains: undefined, researches: undefined, cost: { gold: 150, lumber: 50 } }
	)
	return { ...game, brains: [meleeBrain], ai: {} }
})()

async function base(world: World) {
	world.spawn('hall', ENEMY, { x: 70, z: 70 })
	world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
	for (let i = 0; i < 5; i++) world.spawn('worker', ENEMY, { x: 72 + i * 1.3, z: 75 })
	world.player(ENEMY).resources.gold = 2000
	world.player(ENEMY).resources.lumber = 2000
}

describe('the computer player', () => {
	it('follows the game’s build order before anything of its own', async () => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		const started: string[] = []
		world.events.on(constructionStarted, (entity) => entity.owner === ENEMY && started.push(entity.def.id))
		world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 10000 }, plans: { order: ['barracks', 'supply', 'barracks'] } },
			brain: meleeBrain
		})
		run(world, 90)
		expect(started.slice(0, 3)).toEqual(['barracks', 'supply', 'barracks'])
	})

	it('aims an ability of the game’s own as the ability says', async () => {
		const aimed: number[] = []
		// an effect the computer could make nothing of: the ability says where
		const banish: AbilityDef = {
			id: 'banish',
			name: 'Banish',
			target: 'unit',
			targets: { enemies: true },
			range: 8,
			cooldown: 30,
			effects: [{ type: 'banishment' }],
			ai: (view) => {
				const target = view.enemies[0]
				if (target) aimed.push(target.id)
				return target ? { point: { x: target.x, z: target.z }, target: target.id } : null
			}
		}
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: {
				...fixture,
				abilities: [...(fixture.abilities ?? []), banish],
				effects: [...(fixture.effects ?? []), defineEffect({ type: 'banishment', run: () => {} })]
			},
			seed: 3,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		// both still in the game
		world.spawn('hall', ENEMY, { x: 80, z: 80 })
		world.spawn('hall', PLAYER, { x: 10, z: 80 })
		const caster = world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		caster.setAbilities([{ id: 'banish', level: 1, cooldown: 0, autocast: false }])
		const target = world.spawn('soldier', PLAYER, { x: 34, z: 30 })
		caster.get(fighting)!.passive = target.get(fighting)!.passive = true
		const cast: string[] = []
		world.events.on(abilityCast, (event) => cast.push(event.ability.id))
		world.computers.seat(ENEMY, { enemyBases: [{ x: 80, z: 80 }], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(world, 3)
		expect(aimed).toContain(target.id)
		expect(cast).toContain('banish')
	})
})

describe('a computer player in a save', () => {
	it('carries on with its plans in the loaded game, seated again by the load', async () => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		const options = { enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 400, attackEvery: 60 } } }
		const system = world.computers.seat(ENEMY, { ...options, brain: meleeBrain })
		run(world, 20)
		// what it went through: an attack sent, a hero saved up for
		meleeArmyOf(system.computer).restore({ ...meleeArmyOf(system.computer).save(), attacks: 2, waveSize: 10, nextAttack: 333 })
		const remembered = meleeArmyOf(system.computer).save()

		const loaded = await loadWorld(saveWorld(world), { rules: fixture })
		const again = loaded.computers.get(ENEMY) as ComputerSystem<Brain>
		expect(meleeArmyOf(again.computer).save()).toEqual(remembered)
	})
})

describe('melee’s computer players in a save', () => {
	it('are seated again by the game as it loads, with their plans, and only once', async () => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 400, attackEvery: 60 } } })
		run(world, 20)
		const system = world.computers.get(ENEMY) as ComputerSystem<Brain>
		const army = meleeArmyOf(system.computer)
		army.restore({ ...army.save(), attacks: 3, nextAttack: 444 })
		const remembered = army.save()

		// no scene adds it again: the game does, as it loads (`afterLoad`)
		const loaded = await loadWorld(saveWorld(world), { rules: fixture })
		const seated = loaded.systems.filter((each) => each.name === `ai-${ENEMY}`) as ComputerSystem<Brain>[]
		expect(seated).toHaveLength(1)
		expect(meleeArmyOf(seated[0].computer).save()).toEqual(remembered)
		// the commands its seat sends go on being numbered from where they were
		expect(system.session.lastSeq).toBeGreaterThan(0)
		expect(seated[0].session.lastSeq).toBe(system.session.lastSeq)
		expect(saveWorld(loaded).state['core.computers']).toMatchObject({ [ENEMY]: { options: { settings: { army: { firstAttack: 400 } } } } })
		// and it plays on: its workers keep working
		const before = loaded.player(ENEMY).resources.gold
		run(loaded, 30)
		expect(loaded.player(ENEMY).resources.gold).not.toBe(before)
	})
})

describe('a system that keeps state in itself', () => {
	const counter = (): System & { count: number } => ({
		name: 'test.counter',
		count: 0,
		update() {
			this.count++
		},
		save() {
			return { count: this.count }
		},
		restore(_world, data) {
			this.count = (data as { count: number }).count
		}
	})

	it('has it saved, and back when loaded, with the game told it was', async () => {
		let after = 0
		const game = { ...fixture, systems: [...(fixture.systems ?? []), counter], afterLoad: (world: World) => void (after = world.tick) }
		const world = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }] })
		run(world, 1)
		const made = world.systems.find((system) => system.name === 'test.counter') as ReturnType<typeof counter>
		const save = saveWorld(world)
		expect(save.systems?.['test.counter']).toEqual({ count: made.count })

		const loaded = await loadWorld(save, { rules: game })
		expect((loaded.systems.find((system) => system.name === 'test.counter') as ReturnType<typeof counter>).count).toBe(made.count)
		expect(after).toBe(world.tick)
	})

	it('added again after loading, gets what it kept', async () => {
		const world = await testWorld()
		const ai = counter()
		ai.name = 'test.later'
		world.addSystem(ai)
		run(world, 0.5)
		const save = saveWorld(world)
		const loaded = await loadWorld(save, { rules: fixture })
		const again = counter()
		again.name = 'test.later'
		loaded.addSystem(again)
		expect(again.count).toBe(ai.count)
	})
})

describe('areas', () => {
	it('are added and taken away while the game runs, and kept in a save', async () => {
		const world = await testWorld()
		const entered: string[] = []
		const left: string[] = []
		world.events.on(enteredArea, (event) => entered.push(event.area))
		world.events.on(leftArea, (event) => left.push(event.area))
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.areas.add({ id: 'test.zone', shape: { kind: 'circle', x: 20, z: 20, radius: 3 } })
		run(world, 0.1)
		expect(entered).toEqual(['test.zone'])
		expect(world.areas.inside('test.zone').map((entity) => entity.id)).toEqual([unit.id])

		const loaded = await loadWorld(saveWorld(world), { rules: fixture })
		expect(loaded.areas.has('test.zone')).toBe(true)
		expect(loaded.areas.inside('test.zone')).toHaveLength(1)

		expect(world.areas.remove('test.zone')).toBe(true)
		expect(left).toEqual(['test.zone'])
		expect(world.areas.has('test.zone')).toBe(false)
		expect(world.areas.remove('test.zone')).toBe(false)
	})
})

describe('a game’s own computer player (features-plan B1)', () => {
	/** A computer player that counts how often it thought, and remembers it through a save */
	class Counter implements ComputerPlayer {
		thoughts = 0
		constructor(readonly options: unknown) {}
		think() {
			this.thoughts++
		}
		save() {
			return { thoughts: this.thoughts }
		}
		restore(memory: unknown) {
			this.thoughts = (memory as { thoughts: number }).thoughts
		}
	}
	const counting = {
		...fixture,
		brains: [defineComputer('test.counting', (_session, _context, options) => new Counter(options))]
	}

	it('is what the computer is seated with, thinks about once a second, and remembers what it did through a save', async () => {
		const world = await createWorld({
			terrain: flatTerrain(48),
			rules: counting,
			seed: 1,
			players: [{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }]
		})
		const system = world.computers.seat<Counter>(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 5 } } })
		expect(system.computer).toBeInstanceOf(Counter)
		expect((system.computer as Counter).options).toMatchObject({ settings: { army: { firstAttack: 5 } } })
		run(world, 3)
		expect(system.computer.thoughts).toBe(3)
		const loaded = await loadWorld(saveWorld(world), { rules: counting })
		const again = loaded.computers.get(ENEMY) as ComputerSystem<Counter>
		expect(again.computer.thoughts).toBe(3)
	})

	it('is the first brain the game lists where it gives none of its own (fixture lists the engine’s melee brain); none at all is refused', async () => {
		const world = await testWorld(flatTerrain(96))
		const system = world.computers.seat(ENEMY, { enemyBases: [], settings: { heroes: { most: 1 } } }) as ComputerSystem<Brain>
		expect(system.computer.def).toBe(meleeBrain)
		expect(system.computer.options).toMatchObject({ settings: { heroes: { most: 1 } } })
		const without = await createWorld({
			terrain: flatTerrain(48),
			rules: { ...fixture, brains: undefined },
			seed: 1,
			players: [{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }]
		})
		expect(() => without.computers.seat(ENEMY)).toThrow(/gives no computer player.*Rules\.brains/)
	})
})

describe('a computer player of one of two races (features-plan B2)', () => {
	/** A second roster in the same game, the first's types under other names: what the game lists first is the first race */
	const unit = (id: string) => fixture.units.find((def) => def.id === id)!
	const undead = [
		{ ...unit('worker'), id: 'acolyte', name: 'Acolyte', builds: ['gravehold', 'boneSpire', 'crypt'] },
		{ ...unit('hall'), id: 'gravehold', name: 'Gravehold', trains: ['acolyte'], requires: undefined, upgradesTo: undefined },
		{ ...unit('supply'), id: 'boneSpire', name: 'Bone Spire' },
		{ ...unit('barracks'), id: 'crypt', name: 'Crypt', trains: ['ghoul'], requires: undefined },
		{ ...unit('soldier'), id: 'ghoul', name: 'Ghoul', requires: undefined }
	]
	const twoRaces = { ...fixture, units: [...fixture.units, ...undead] }

	it('plays its own race: its workers, its hall, its farms and barracks, none of the other’s', async () => {
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: twoRaces,
			seed: 7,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 3000, lumber: 3000 } }
			]
		})
		world.spawn('gravehold', ENEMY, { x: 70, z: 70 })
		world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
		for (let i = 0; i < 4; i++) world.spawn('acolyte', ENEMY, { x: 72 + i * 1.3, z: 75 })
		const made: string[] = []
		world.events.on(constructionStarted, (entity) => entity.owner === ENEMY && made.push(entity.def.id))
		world.events.on(unitTrained, ({ unit }) => unit.owner === ENEMY && made.push(unit.def.id))
		world.computers.seat(ENEMY, { enemyBases: [{ x: 10, z: 10 }], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(world, 120)
		expect(made).toContain('acolyte')
		expect(made.some((id) => id === 'boneSpire' || id === 'crypt')).toBe(true)
		for (const human of ['worker', 'supply', 'barracks', 'hall', 'soldier']) expect(made, human).not.toContain(human)
	})
})

describe('how hard a computer player plays (features-plan B3)', () => {
	const thoughts = async (difficulty: 'easy' | 'normal' | 'hard') => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		const system = world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], difficulty, brain: meleeBrain })
		run(world, 4)
		return { count: system.computer.thinks, memory: meleeArmyOf(system.computer).save() }
	}

	it('thinks more often, attacks sooner and with more, the harder it is', async () => {
		const [easy, normal, hard] = await Promise.all([thoughts('easy'), thoughts('normal'), thoughts('hard')])
		expect([easy.count, normal.count, hard.count]).toEqual([2, 4, 8])
		expect(easy.memory.nextAttack).toBeGreaterThan(normal.memory.nextAttack)
		expect(hard.memory.nextAttack).toBeLessThan(normal.memory.nextAttack)
		expect(easy.memory.waveSize).toBeLessThan(hard.memory.waveSize)
	})

	it('does what its options say over what its difficulty does', async () => {
		const world = await testWorld(flatTerrain(96))
		const system = world.computers.seat(ENEMY, { enemyBases: [], difficulty: 'easy', settings: { army: { firstAttack: 30 } }, brain: meleeBrain })
		expect(meleeArmyOf(system.computer).save().nextAttack).toBe(30)
	})

	it('is what its seat chose in the lobby, by the server’s default computer player', () => {
		const seats = [
			{ player: PLAYER, name: 'West', base: { x: 10, z: 10 } },
			{ player: ENEMY, name: 'East', base: { x: 80, z: 80 } }
		]
		expect(againstTheRest(seats[1], seats, { difficulty: 'hard' })).toEqual({ enemyBases: [{ x: 10, z: 10 }], difficulty: 'hard' })
		expect(againstTheRest(seats[1], seats, { difficulty: 'insane', personality: 'rusher' })).toEqual({
			enemyBases: [{ x: 10, z: 10 }],
			difficulty: 'insane',
			personality: 'rusher'
		})
		// a name the game does not have is passed on, and played as the defaults (the brain says so in the log)
		expect(againstTheRest(seats[1], seats, { difficulty: 'impossible' })).toEqual({ enemyBases: [{ x: 10, z: 10 }], difficulty: 'impossible' })
	})
})

describe('what a computer player’s army goes for (features-plan B4)', () => {
	/** Its base, and an army of footmen ready at home: nothing to defend, no attack due */
	async function armed() {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		for (let i = 0; i < 6; i++) world.spawn('soldier', ENEMY, { x: 66 + i, z: 66 })
		return world
	}

	it('is the goal that scores highest: a game’s own over the engine’s, and the scores kept for whoever looks', async () => {
		const world = await armed()
		const raids: number[] = []
		const raid = defineGoal({
			id: 'test.raid',
			considerations: [
				consider(
					'always',
					() => 0.6,
					(x) => x
				)
			],
			run: (ai) => void raids.push(ai.view.mine.length)
		})
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			goals: [raid],
			settings: { army: { firstAttack: 10000 } },
			brain: meleeBrain
		})
		run(world, 2)
		expect(system.computer.goals.best).toBe('test.raid')
		expect(system.computer.goals.scores).toMatchObject({ defend: 0, attack: 0, 'test.raid': 0.6 })
		expect(raids.length).toBeGreaterThan(0)
		// and what it is thinking is in the player's inspection, for the debug tools
		const inspected = inspect(world, { player: ENEMY })
		expect(inspected?.ai).toMatchObject({ goal: 'test.raid' })
	})
})

describe('a computer player that scouts (features-plan B5)', () => {
	it('sends one unit to see each rival base early, and remembers what it saw through a save', async () => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		const bases = [
			{ x: 20, z: 20 },
			{ x: 20, z: 76 }
		]
		const system = world.computers.seat(ENEMY, { enemyBases: bases, settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		// the first is sent soon after the start
		run(world, 20)
		// the scouting's now (AI plan C3): its scout, kept in the brain's memory
		const scout = system.computer.area(Scouting).scout!
		expect(world.get(scout)?.owner).toBe(ENEMY)
		// one at a time: the scout goal holds that one unit while it is on its way, and no other (AI plan B1)
		expect(system.computer.goals.held('scout')?.units).toEqual([scout])
		const went = (at: { x: number; z: number }) =>
			[...world.entities.values()].some((entity) => entity.owner === ENEMY && entity.alive && dist(entity.pos, at) < 8)
		run(world, 90, () => went(bases[0]))
		expect(went(bases[0])).toBe(true)
		run(world, 2)
		// its knowledge has the place looked at (AI plan A3)
		expect(system.computer.knowledge.map.lastLooked(bases[0])).toBeDefined()
		// and on to the next
		run(world, 90, () => went(bases[1]))
		expect(went(bases[1])).toBe(true)
		// seen, and still remembered once loaded
		const loaded = await loadWorld(saveWorld(world), { rules: fixture })
		const again = loaded.computers.get(ENEMY) as ComputerSystem<Brain>
		expect(again.computer.knowledge.map.lastLooked(bases[0])).toBeDefined()
	})
})

describe('a computer player that expands (features-plan B5)', () => {
	async function twoMines(options: { expansions?: number; difficulty?: 'easy' | 'normal' | 'hard' }) {
		const world = await testWorld(flatTerrain(128))
		await base(world)
		// another mine a way off, nobody's
		world.spawn('mine', NEUTRAL, { x: 100, z: 40 })
		world.player(ENEMY).resources.gold = 5000
		world.player(ENEMY).resources.lumber = 5000
		world.computers.seat(ENEMY, {
			enemyBases: [{ x: 10, z: 10 }],
			difficulty: options.difficulty,
			settings: { army: { firstAttack: 10000 }, ...(options.expansions !== undefined && { economy: { expansions: options.expansions } }) },
			brain: meleeBrain
		})
		run(world, 360)
		const halls = [...world.entities.values()].filter(
			(entity) => entity.owner === ENEMY && entity.alive && entity.def.dropOff && entity.def.trains?.includes('worker')
		)
		return { world, halls }
	}

	it('builds another hall by a mine nobody has one at, once the game is under way', async () => {
		const { halls } = await twoMines({})
		expect(halls.length).toBe(2)
		expect(halls.some((hall) => dist(hall.pos, { x: 100, z: 40 }) < 16)).toBe(true)
	})

	it('builds none where it is not to', async () => {
		const { halls } = await twoMines({ difficulty: 'easy' })
		expect(halls.length).toBe(1)
	})
})

describe('a computer player whose army is losing (features-plan B5)', () => {
	it('takes it home from a fight it cannot win, away from home, and waits before it attacks again', async () => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		const home = { x: 70, z: 70 }
		// its few, out on the map, by many of the player's
		const mine = [0, 1, 2, 3].map((i) => world.spawn('soldier', ENEMY, { x: 30 + i, z: 30 }))
		for (let i = 0; i < 12; i++) world.spawn('soldier', PLAYER, { x: 24 + (i % 6), z: 24 + Math.floor(i / 6) })
		// sent whatever the odds (`goOdds: false`): the melee brain of D3 would hold a wave outmatched by their army in sight
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 10, z: 10 }],
			settings: { army: { firstAttack: 0, waveSize: 2, attackEvery: 30, goOdds: false } },
			brain: meleeBrain
		})
		const before = Math.min(...mine.map((unit) => dist(unit.pos, home)))
		// the wave's squad falls back on the odds, by itself: the task turns to `retreat`, home
		let retreated = false
		run(world, 12, () => {
			if (system.computer.squads.named('wave')?.current?.kind === 'retreat') retreated = true
			return false
		})
		expect(retreated).toBe(true)
		expect(system.computer.decisions.list().some((decision) => /squad wave falls back home with \d+ units: attack lost/.test(decision.line))).toBe(
			true
		)
		const alive = mine.filter((unit) => unit.alive)
		expect(alive.length).toBeGreaterThan(0)
		expect(Math.min(...alive.map((unit) => dist(unit.pos, home)))).toBeLessThan(before - 8)
		// not straight back into it
		expect(meleeArmyOf(system.computer).save().nextAttack).toBeGreaterThan(world.tick / world.tickRate + 10)
	})
})

describe('a computer player’s army in a fight (features-plan B5)', () => {
	it('hits one rival at a time, all of it: one that casts first, then the weakest', async () => {
		const world = await engineWorld(wider, { terrain: flatTerrain(96) })
		await base(world)
		const wave = [0, 1, 2, 3, 4, 5].map((i) => world.spawn('soldier', ENEMY, { x: 40 + (i % 3), z: 40 + Math.floor(i / 3) }))
		const caster = world.spawn('caster', PLAYER, { x: 34, z: 34 })
		for (let i = 0; i < 3; i++) world.spawn('soldier', PLAYER, { x: 33 + i, z: 33 })
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 30, z: 30 }],
			settings: { army: { firstAttack: 0, waveSize: 4 } },
			brain: meleeBrain
		})
		// whom the wave hits is the micro's to say (C2): the report has it
		const hitting = () => system.computer.report().micro!.fights.find((fight) => fight.squad === 'wave')?.target?.id
		run(world, 4, () => hitting() === caster.id)
		expect(hitting()).toBe(caster.id)
		// all of them on it: what each was told, carried out at the next tick
		world.step()
		const on = wave.filter((unit) => unit.alive && unit.orders[0]?.init.target === caster.id)
		expect(on.length).toBeGreaterThanOrEqual(3)
		run(world, 15, () => !caster.alive)
		expect(caster.alive).toBe(false)
	})
})

describe('a computer player that trains against what it sees (features-plan B5)', () => {
	it('answers flyers with what hits the air, and remembers what it saw', async () => {
		const world = await engineWorld(wider, { terrain: flatTerrain(96) })
		await base(world)
		world.spawn('barracks', ENEMY, { x: 62, z: 62 })
		// what archers need: what it trains has to be what it can
		world.spawn('smith', ENEMY, { x: 76, z: 60 })
		world.spawn('supply', ENEMY, { x: 58, z: 76 })
		world.spawn('supply', ENEMY, { x: 56, z: 72 })
		// the player's flyers, in sight of its base
		for (let i = 0; i < 3; i++) world.spawn('flyer', PLAYER, { x: 60 + i * 2, z: 80 })
		const trained: string[] = []
		world.events.on(unitTrained, ({ unit }) => unit.owner === ENEMY && trained.push(unit.def.id))
		const system = world.computers.seat(ENEMY, { enemyBases: [{ x: 10, z: 10 }], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		run(world, 60)
		const soldiers = trained.filter((id) => id !== 'worker')
		expect(soldiers.length).toBeGreaterThan(0)
		expect(soldiers).not.toContain('soldier')
		expect(system.computer.knowledge.enemy.mostSeen('flyer')).toBe(3)
	})
})

describe('a computer player that builds toward an answer (features-plan B5, a gap closed)', () => {
	/** When the computer begins its smith, with the player's flyers in sight or not */
	async function smithAt(flyers: boolean): Promise<number> {
		const world = await engineWorld(wider, { terrain: flatTerrain(96) })
		await base(world)
		world.spawn('barracks', ENEMY, { x: 62, z: 62 })
		world.spawn('supply', ENEMY, { x: 58, z: 76 })
		world.spawn('supply', ENEMY, { x: 56, z: 72 })
		world.spawn('altar', ENEMY, { x: 76, z: 76 })
		// only a little more than a smith costs: not enough for one built by the way, enough for one that is wanted
		const smith = world.registry.unit('smith').cost!
		world.player(ENEMY).resources.gold = (smith.gold ?? 0) + 120
		world.player(ENEMY).resources.lumber = 3000
		if (flyers) for (let i = 0; i < 3; i++) world.spawn('flyer', PLAYER, { x: 60 + i * 2, z: 80 })
		world.computers.seat(ENEMY, { enemyBases: [{ x: 10, z: 10 }], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		return run(world, 150, () => [...world.entities.values()].some((entity) => entity.owner === ENEMY && entity.def.id === 'smith'))
	}

	it('puts up what the answer to flyers needs, a smith for archers, as soon as it sees them', async () => {
		const seen = await smithAt(true)
		const unseen = await smithAt(false)
		expect(seen).toBeLessThan(unseen)
	})
})
