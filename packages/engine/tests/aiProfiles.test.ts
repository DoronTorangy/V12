/**
 * Profiles (AI plan D1): the layers (the brain's, the game's, the difficulty, the personality, the seat's own); every
 * number of the melee brain read from the settings; insane seeing through the fog and nothing else doing so, with half again of
 * its income; a cap on commands a think; slips; the weights of a personality; flags as data and as functions (No Mercy,
 * Random Paths, Allow Home Changes, Groups Flee, the micro's); a game's own difficulty and personality, offered in the
 * lobby; a map player's own profile; and a game played twice and from a save by an insane and an easy computer
 */
import { defineRace, resourcesDeposited } from '@v12-engine/engine'
import { Economy } from '@v12-engine/engine/ai'
import { Scouting } from '@v12-engine/engine/ai'
import { Defence } from '@v12-engine/engine/ai'
import { Micro } from '@v12-engine/engine/ai'
import { Team } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import {
	type ComputerSystem,
	createMap,
	type Entity,
	createWorld,
	createWorldFromMap,
	LocalSession,
	loadWorld,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { seatSettingsOf } from '@v12-engine/engine/server'
import { type AiModule, type AiOptions, type Brain, defineBrain, defineComputer, meleeBrain, resolveProfile } from '@v12-engine/engine/ai'
import { checkDeterminism, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers */
const fixture = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const colour = (r: number, g: number, b: number) => [r, g, b] as [number, number, number]
const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: colour(1, 1, 0), neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: colour(0, 0, 1), resources: { gold: 500, lumber: 500 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: colour(1, 0, 0), resources: { gold: 500, lumber: 500 } }
]

/** A game with a difficulty and a personality of its own */
const game = {
	...fixture,
	ai: {
		difficulties: { brutal: { every: 0.25, army: { firstAttack: 60, waveSize: 12 } }, handful: { commandsPerThink: 2 }, clumsy: { mistakes: 1 } },
		personalities: { sneaky: { weights: { creep: 2 }, flags: { kite: false } } }
	}
}

async function worldOf(): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(96), rules: game, seed: 5, players })
	world.spawn('hall', ENEMY, { x: 70, z: 70 })
	world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
	world.spawn('hall', PLAYER, { x: 20, z: 20 })
	run(world, 1)
	return world
}

function seat(world: World, options: AiOptions = {}, brain = meleeBrain): ComputerSystem<Brain> {
	return world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], ...options, brain }) as ComputerSystem<Brain>
}

function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** What the melee player's army remembers (its module's memory) */
const legacyOf = (system: ComputerSystem<Brain>) => system.computer.module('melee.army')!.save!() as { nextAttack: number }

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)

describe('a profile', () => {
	it('is layered: the brain’s, the game’s, the difficulty, the personality, the seat’s own', () => {
		const { profile, layers, unknown } = resolveProfile(
			{
				difficulty: 'hard',
				personality: 'rusher',
				settings: { army: { waveSize: 10 }, economy: { workers: 7 }, flags: { kite: false, heroesFlee: false } }
			},
			{ module: game },
			{ economy: { workers: 3, lumberjacks: 2 } }
		)
		// the brain's where nothing else says, the engine's of how well it plays
		expect(profile).toMatchObject({ economy: { lumberjacks: 2 }, vision: 'fair' })
		// the difficulty's, under the personality's
		expect(profile).toMatchObject({ difficulty: 'hard', every: 0.5, defence: { radius: 22 }, scouting: { lookEvery: 60 } })
		expect(profile).toMatchObject({
			personality: 'rusher',
			army: { firstAttack: 90, attackEvery: 30 },
			economy: { expansions: 0 },
			weights: { creep: 0.5 }
		})
		// the seat's own over all, its flags taken into their areas
		expect(profile).toMatchObject({
			army: { waveSize: 10 },
			economy: { workers: 7 },
			micro: { kite: false, heroesFlee: false },
			flags: { noMercy: true }
		})
		expect(layers).toHaveLength(4)
		expect(unknown).toEqual([])
		// a name the game does not have: the defaults, and said so
		expect(resolveProfile({ difficulty: 'impossible' }).unknown).toEqual(['difficulty "impossible"'])
		expect(resolveProfile({ difficulty: 'impossible' }).profile).toMatchObject({ every: 1 })
		// a game's own, by name
		expect(resolveProfile({ difficulty: 'brutal', personality: 'sneaky' }, { module: game }).profile).toMatchObject({
			every: 0.25,
			army: { firstAttack: 60, waveSize: 12 },
			weights: { creep: 2 },
			micro: { kite: false }
		})
	})

	it('gives the melee brain every number it plays by', async () => {
		const world = await worldOf()
		const system = seat(world, {
			settings: {
				economy: { workers: 4, lumberjacks: 1, expansions: 2 },
				army: { firstAttack: 77, attackEvery: 20, waveSize: 3 },
				defence: { radius: 9, odds: 0.8, towers: 3 },
				team: { helpOdds: 0.7 },
				squads: { retreatAt: 0.2 },
				micro: { unitsFlee: 0.4, heroesFlee: 0.6 },
				scouting: { lookEvery: 33 },
				heroes: { most: 1 }
			}
		})
		const ai = system.computer
		run(world, 2)
		expect(ai.area(Economy).options).toMatchObject({ workers: 4, lumberjacks: 1, expansions: 2 })
		expect(ai.area(Defence).radius).toBe(9)
		expect(ai.area(Defence).options).toMatchObject({ odds: 0.8, towers: 3 })
		expect(ai.area(Scouting).lookEvery).toBe(33)
		expect(ai.area(Micro).options).toMatchObject({ unitsFlee: 0.4, heroesFlee: 0.6 })
		expect(ai.area(Team).options).toMatchObject({ helpOdds: 0.7 })
		expect(ai.squads.make('test', []).options.retreatAt).toBe(0.2)
		expect(legacyOf(system).nextAttack).toBe(77)
		expect(ai.report().playing).toMatchObject({ difficulty: 'normal', personality: 'balanced', economy: { workers: 4 }, heroes: { most: 1 } })
		// how often each difficulty thinks: easy every two seconds, hard twice a second
		const thinks: number[] = []
		for (const [difficulty, every] of [
			['easy', 2],
			['normal', 1],
			['hard', 0.5]
		] as const) {
			const other = await worldOf()
			const brain = seat(other, { difficulty }).computer
			run(other, 6)
			expect(brain.profile.every).toBe(every)
			thinks.push(brain.thinks)
		}
		expect(thinks[0]).toBeLessThan(thinks[1])
		expect(thinks[1]).toBeLessThan(thinks[2])
	})

	it('sees through the fog on insane, and on nothing else: an observer’s session, the one way to', async () => {
		for (const difficulty of ['easy', 'normal', 'hard', 'insane']) {
			const world = await worldOf()
			// far out of its sight
			world.spawn('soldier', PLAYER, { x: 14, z: 80 })
			const system = seat(world, { difficulty })
			run(world, 2)
			expect((system.session as LocalSession).observer).toBe(difficulty === 'insane')
			expect(system.computer.view.enemies.units().length > 0).toBe(difficulty === 'insane')
		}
	})

	it('gives insane half again of what its workers bring in, through the game’s hook, and takes it back when unseated', async () => {
		const gathered = async (difficulty: string, unseat = false) => {
			const world = await worldOf()
			let amount = 0
			world.events.on(resourcesDeposited, (event) => event.player === ENEMY && event.kind === 'gold' && (amount += event.amount))
			row(world, ENEMY, 4, { x: 72, z: 75 }, 'worker')
			seat(world, { difficulty, settings: { army: { firstAttack: 10_000 }, economy: { workers: 4 } } })
			if (unseat) {
				world.computers.unseat(ENEMY)
				const mine = [...world.entities.values()].find((each) => each.def.id === 'mine')!
				world.issue({
					type: 'order',
					player: ENEMY,
					entities: [...world.entities.values()].filter((each) => each.owner === ENEMY && each.def.id === 'worker').map((each) => each.id),
					order: { type: 'harvest', target: mine.id }
				})
			}
			run(world, 60)
			return { amount, hooks: world.hooks.handlers('beforeDeposit') }
		}
		const normal = await gathered('hard')
		const insane = await gathered('insane')
		expect(insane.hooks).toEqual([`core.ai.handicap.${ENEMY}`])
		expect(normal.hooks).toEqual([])
		expect(insane.amount).toBeGreaterThan(normal.amount * 1.3)
		expect((await gathered('insane', true)).hooks).toEqual([])
	}, 30_000)

	it('gives a handicap of health, damage and build time through the game’s hooks, and takes it back when unseated (RV92)', async () => {
		const handicapped = {
			...game,
			ai: { ...game.ai, difficulties: { ...game.ai.difficulties, tough: { handicap: { health: 1.5, damage: 2, buildTime: 0.5 } } } }
		}
		const world = await createWorld({ terrain: flatTerrain(96), rules: handicapped, seed: 5, players })
		const before = world.spawn('soldier', ENEMY, { x: 70, z: 74 })
		const theirs = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const base = before.maxHealth
		const handicaps = () =>
			(['stats', 'beforeDamage', 'beforeProduce'] as const)
				.flatMap((hook) => world.hooks.handlers(hook))
				.filter((id) => id.startsWith('core.ai.handicap'))
		world.computers.seat(ENEMY, { difficulty: 'tough', brain: meleeBrain })
		run(world, 1)
		expect(handicaps()).toEqual([`core.ai.handicap.health.${ENEMY}`, `core.ai.handicap.damage.${ENEMY}`, `core.ai.handicap.buildTime.${ENEMY}`])
		const after = world.spawn('soldier', ENEMY, { x: 72, z: 74 })
		run(world, 1)
		// what it had and what it makes after, never the other side's
		expect(before.maxHealth).toBe(base * 1.5)
		expect(after.maxHealth).toBe(base * 1.5)
		expect(theirs.maxHealth).toBe(base)
		const hit = (source: Entity) =>
			world.hooks.run('beforeDamage', { target: theirs, source, amount: 10, type: 'physical', attack: true, crit: false, cancelled: false }).amount
		expect([hit(before), hit(theirs)]).toEqual([20, 10])
		const made = (player: number) =>
			world.hooks.run('beforeProduce', { player, producer: before, kind: 'unit', id: 'soldier', cost: {}, time: 10, cancelled: false }).time
		expect([made(ENEMY), made(PLAYER)]).toEqual([5, 10])
		world.computers.unseat(ENEMY)
		run(world, 1)
		expect(before.maxHealth).toBe(base)
		expect([hit(before), made(ENEMY)]).toEqual([10, 10])
		expect(handicaps()).toEqual([])
	})

	it('gives a game’s own computer (defineComputer) the difficulty’s vision and income as well (RV61)', async () => {
		const own = defineComputer('test.own', () => ({ think() {} }))
		const seatOwn = async (difficulty: string) => {
			const world = await worldOf()
			const system = world.computers.seat(ENEMY, { difficulty, brain: own })
			return { world, session: system.session as LocalSession, hooks: world.hooks.handlers('beforeDeposit') }
		}
		const insane = await seatOwn('insane')
		expect(insane.session.observer).toBe(true)
		expect(insane.hooks).toEqual([`core.ai.handicap.${ENEMY}`])
		insane.world.computers.unseat(ENEMY)
		expect(insane.world.hooks.handlers('beforeDeposit')).toEqual([])
		const hard = await seatOwn('hard')
		expect(hard.session.observer).toBe(false)
		expect(hard.hooks).toEqual([])
	})

	it('sends no more commands a think than its profile lets it', async () => {
		const world = await worldOf()
		const busy: AiModule = {
			id: 'busy',
			think: (ai) => {
				for (let i = 0; i < 5; i++) ai.send({ type: 'ping', point: { x: 50, z: 50 }, kind: 'look' })
			}
		}
		const system = seat(world, { difficulty: 'handful' }, defineBrain({ id: 'test.busy', modules: [busy] }))
		run(world, 2)
		expect(system.computer.sent).toBe(2)
		expect(system.computer.held).toBe(3)
		expect(system.computer.report()).toMatchObject({ sent: 2, held: 3 })
	})

	it('slips as often as its mistakes say: its fights left alone, its waves sooner', async () => {
		const world = await worldOf()
		const system = seat(world, { difficulty: 'clumsy', settings: { army: { attackEvery: 100, firstAttack: 3, waveSize: 2 } } })
		row(world, ENEMY, 2, { x: 62, z: 78 })
		run(world, 8)
		expect(system.computer.report().micro!.slipped).toBeGreaterThanOrEqual(5)
		const sent = system.computer.decisions.list().find((decision) => decision.line.startsWith('sends wave 1'))!
		// the next wave sooner than a hundred seconds on
		expect(legacyOf(system).nextAttack - sent.tick / world.tickRate).toBeLessThan(100)
		// with none, never
		const other = await worldOf()
		const steady = seat(other)
		run(other, 8)
		expect(steady.computer.report().micro!.slipped).toBeUndefined()
	})

	it('weighs its goals as its personality and profile say', async () => {
		const world = await worldOf()
		row(world, ENEMY, 6, { x: 62, z: 78 })
		const system = seat(world, { settings: { army: { firstAttack: 3, waveSize: 6 }, weights: { attack: 0.5 } } })
		run(world, 5)
		expect(system.computer.goals.scores.attack).toBeCloseTo(0.4)
		const sneaky = seat(await worldOf(), { personality: 'sneaky' })
		expect(sneaky.computer.profile.weights).toEqual({ creep: 2 })
		expect(sneaky.computer.area(Micro).options.kite).toBe(false)
	})

	it('takes a flag as a function of the brain, asked each think', async () => {
		const world = await worldOf()
		const system = seat(world, { settings: { flags: { unitsFlee: (ai: Brain) => (ai.time > 10 ? 0.5 : false) } } })
		run(world, 2)
		expect(system.computer.area(Micro).options.unitsFlee).toBe(false)
		run(world, 10)
		expect(system.computer.area(Micro).options.unitsFlee).toBe(0.5)
	})

	it('has no mercy where told: a wave goes before its time when what it saw of them is weak', async () => {
		const world = await worldOf()
		row(world, ENEMY, 6, { x: 62, z: 78 })
		// one of theirs, seen
		world.spawn('soldier', PLAYER, { x: 64, z: 64 })
		const system = seat(world, { settings: { army: { firstAttack: 10_000, waveSize: 6 }, flags: { noMercy: true } } })
		run(world, 6, () => lines(system.computer).some((line) => line.startsWith('sends wave 1')))
		expect(lines(system.computer).some((line) => line.startsWith('sends wave 1'))).toBe(true)
		const merciful = seat(await worldOf(), { settings: { army: { firstAttack: 10_000, waveSize: 6 } } })
		expect(lines(merciful.computer).some((line) => line.startsWith('sends wave'))).toBe(false)
	})

	it('takes ways of its own to the target with Random Paths, and builds its hall again where it stood without Allow Home Changes', async () => {
		const ways = new Set<string>()
		for (let seed = 1; seed <= 6; seed++) {
			const world = await createWorld({ terrain: flatTerrain(96), rules: game, seed, players })
			world.spawn('hall', ENEMY, { x: 70, z: 70 })
			world.spawn('hall', PLAYER, { x: 20, z: 20 })
			row(world, ENEMY, 4, { x: 62, z: 78 })
			const system = seat(world, { settings: { army: { firstAttack: 3, waveSize: 4 }, flags: { randomPaths: true, allowHomeChanges: false } } })
			run(world, 6)
			const wave = system.computer.squads.named('wave')
			ways.add(JSON.stringify(wave?.current?.data.via ?? 'straight'))
			expect(system.computer.plans.build.get('melee.hall')?.near).toEqual({ x: 70, z: 70 })
		}
		// straight, or round one side or the other: not the same way for every seed
		expect(ways.size).toBeGreaterThan(1)
		expect([...ways].some((way) => way !== '"straight"')).toBe(true)
		const world = await worldOf()
		row(world, ENEMY, 4, { x: 62, z: 78 })
		const plain = seat(world, { settings: { army: { firstAttack: 3, waveSize: 4 } } })
		run(world, 6)
		expect(plain.computer.squads.named('wave')?.current?.data.via).toBeUndefined()
		expect(plain.computer.plans.build.get('melee.hall')?.near).toBeUndefined()
	})

	it('lets groups fight on to the last without Groups Flee', async () => {
		const world = await worldOf()
		const system = seat(world, { settings: { flags: { groupsFlee: false } } })
		run(world, 2)
		expect(system.computer.squads.make('test', []).options.retreatAt).toBe(false)
	})

	it('offers each seat in the lobby a difficulty and a personality, the game’s own among them', () => {
		const settings = seatSettingsOf(game)
		expect(settings.difficulty?.options).toEqual(['easy', 'normal', 'hard', 'insane', 'brutal', 'handful', 'clumsy'])
		expect(settings.personality?.options).toEqual(['balanced', 'rusher', 'turtle', 'expander', 'harasser', 'sneaky'])
		expect(seatSettingsOf({ ...game, ai: { lobby: false } })).not.toHaveProperty('personality')
		expect(seatSettingsOf({ ...fixture, ai: undefined })).not.toHaveProperty('difficulty')
	})

	it('is read from the map for a player it gives the computer, under what the seat says', async () => {
		const map = createMap({ width: 96, depth: 96, players: 2 })
		map.players[0].start = { x: 20, z: 20 }
		map.players[1].start = { x: 70, z: 70 }
		map.players[1].controller = 'computer'
		map.players[1].data = { ai: { difficulty: 'hard', personality: 'turtle', settings: { flags: { scout: false } } } }
		const world = await createWorldFromMap({ map, rules: game, seed: 5 })
		const fromMap = (world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }] }) as ComputerSystem<Brain>).computer
		expect(fromMap.profile).toMatchObject({
			difficulty: 'hard',
			personality: 'turtle',
			every: 0.5,
			army: { firstAttack: 300 },
			flags: { scout: false }
		})
		expect(fromMap.goals.get('scout')).toBeUndefined()
		// the lobby's say over the map's
		world.computers.unseat(ENEMY)
		const fromLobby = (world.computers.seat(ENEMY, { difficulty: 'easy' }) as ComputerSystem<Brain>).computer
		expect(fromLobby.profile).toMatchObject({ difficulty: 'easy', personality: 'turtle' })
		// a player the map gives a person is not read
		map.players[1].controller = 'person'
		const other = await createWorldFromMap({ map, rules: game, seed: 5 })
		expect((other.computers.seat(ENEMY) as ComputerSystem<Brain>).computer.profile).toMatchObject({
			difficulty: 'normal',
			personality: 'balanced'
		})
	})

	it('takes what the world gives every seat (a campaign’s difficulty) under what the seat says and over the map, through a save', async () => {
		const map = createMap({ width: 96, depth: 96, players: 2 })
		map.players[0].start = { x: 20, z: 20 }
		map.players[1].start = { x: 70, z: 70 }
		map.players[1].controller = 'computer'
		map.players[1].data = { ai: { difficulty: 'easy', personality: 'turtle' } }
		const world = await createWorldFromMap({ map, rules: game, seed: 5 })
		expect(world.computers.defaults).toEqual({})
		world.computers.defaults = { difficulty: 'hard' }
		// over the map's difficulty, the map's personality kept
		const seated = (world.computers.seat(ENEMY) as ComputerSystem<Brain>).computer
		expect(seated.profile).toMatchObject({ difficulty: 'hard', personality: 'turtle' })
		// the seat's own say over it
		world.computers.unseat(ENEMY)
		expect((world.computers.seat(ENEMY, { difficulty: 'insane' }) as ComputerSystem<Brain>).computer.profile.difficulty).toBe('insane')
		// kept in a save: a computer seated after a load gets it too
		world.computers.unseat(ENEMY)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.computers.defaults).toEqual({ difficulty: 'hard' })
		expect((loaded.computers.seat(ENEMY) as ComputerSystem<Brain>).computer.profile.difficulty).toBe('hard')
	})

	it('takes the layer of the race it plays: the game’s, under the difficulty, and the map’s for that race (RV92)', async () => {
		const raced = {
			...game,
			races: [defineRace({ id: 'orc', name: 'Orc' }), defineRace({ id: 'elf', name: 'Elf' })],
			ai: {
				...game.ai,
				defaults: { economy: { workers: 9 } },
				races: {
					orc: { personality: 'rusher', every: 1.5, economy: { workers: 5, lumberjacks: 1 }, flags: { kite: false } },
					elf: { economy: { workers: 12 } }
				}
			}
		}
		// over the game's defaults, under the difficulty (hard's every) and the seat
		const orc = resolveProfile({ difficulty: 'hard', settings: { economy: { lumberjacks: 3 } } }, { module: raced }, undefined, 'orc')
		expect(orc.profile).toMatchObject({ personality: 'rusher', every: 0.5, economy: { workers: 10, lumberjacks: 3 }, micro: { kite: false } })
		expect(resolveProfile({}, { module: raced }, undefined, 'orc').profile).toMatchObject({ every: 1.5, economy: { workers: 5 } })
		// the lobby's personality over the race's; another race, and none, get none of it
		expect(resolveProfile({ personality: 'turtle' }, { module: raced }, undefined, 'orc').profile.personality).toBe('turtle')
		expect(resolveProfile({}, { module: raced }, undefined, 'elf').profile).toMatchObject({ personality: 'balanced', economy: { workers: 12 } })
		expect(resolveProfile({}, { module: raced }).profile).toMatchObject({ every: 1, economy: { workers: 9 } })

		// seated: the race the player plays, and the map's settings for it over the map's own
		const map = createMap({ width: 96, depth: 96, players: 2 })
		map.players[0].start = { x: 20, z: 20 }
		map.players[1].start = { x: 70, z: 70 }
		map.players[1].controller = 'computer'
		map.players[1].race = 'orc'
		map.players[1].data = {
			ai: { settings: { economy: { lumberjacks: 4 } }, races: { orc: { flags: { scout: false } }, elf: { economy: { lumberjacks: 6 } } } }
		}
		const world = await createWorldFromMap({ map, rules: raced, seed: 5 })
		const seated = (world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }] }) as ComputerSystem<Brain>).computer
		expect(seated.profile).toMatchObject({ personality: 'rusher', every: 1.5, economy: { workers: 5, lumberjacks: 4 }, flags: { scout: false } })
		expect(seated.settings.economy).toMatchObject({ workers: 5, lumberjacks: 4 })
		expect(seated.goals.get('scout')).toBeUndefined()
	})

	it('plays the same game twice, and on from a save, an insane computer against an easy one', async () => {
		const played = { ...game, brains: [meleeBrain] }
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(96), rules: played, seed: 9, players })
			for (const [player, at] of [
				[PLAYER, { x: 24, z: 24 }],
				[ENEMY, { x: 70, z: 70 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 5; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				row(world, player, 3, { x: at.x - 6, z: at.z + 8 })
			}
			world.computers.seat(ENEMY, {
				enemyBases: [{ x: 24, z: 24 }],
				difficulty: 'insane',
				settings: { army: { firstAttack: 30 }, flags: { randomPaths: true } },
				brain: meleeBrain
			})
			world.computers.seat(PLAYER, {
				enemyBases: [{ x: 70, z: 70 }],
				difficulty: 'easy',
				personality: 'rusher',
				settings: { army: { firstAttack: 30 } },
				brain: meleeBrain
			})
			return world
		}
		expect(await checkDeterminism(make, { ticks: 1500, from: 450, rules: played })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
