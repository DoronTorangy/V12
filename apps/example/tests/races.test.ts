/**
 * Races in the engine (features-plan C1): optional, a race per player chosen per seat or given to the world, what a
 * player may make by their race and the `available` hook, the same rule on the screen, kept by a save
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	availableToPlayer,
	checkMap,
	composeGame,
	createRegistry,
	createMap,
	createWorld,
	createWorldFromMap,
	defineHook,
	defineRace,
	type RaceDef,
	editableFields,
	type Rules,
	isAvailable,
	loadWorld,
	LocalSession,
	mapText,
	parseMap,
	type PlayerInit,
	raceOf,
	saveWorld,
	setRace,
	type UnitTypeDef,
	layData,
	type World,
	productionOf
} from '@v12-engine/engine'
import { seatSettingsOf } from '@v12-engine/engine/server'
import { mapMode, racesOfSeats } from '@v12-engine/engine/server'
import { GameState } from '../../../packages/client/src/client/GameState'
import { Hands } from '../../../packages/client/src/client/hands/hands'
import { createUi } from '../../../packages/client/src/client/ui'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER, run } from './helpers'

/** Melee as it was before it had races (C4): its human roster alone, of no race */
const meleeOfOld: Rules = {
	...melee,
	races: undefined,
	units: melee.units.filter((def) => def.race !== 'undead').map(({ race: _race, ...def }) => def),
	upgrades: melee.upgrades?.filter((def) => def.race !== 'undead').map(({ race: _race, ...def }) => def)
}

const human = defineRace({ id: 'human', name: 'Human' })
const undead = defineRace({ id: 'undead', name: 'Undead', description: 'Raise the dead' })

/**
 * Melee with two races: footmen are human, ghouls (footmen by another name) undead, and the barracks trains both,
 * so what decides is the race and nothing else. The rest stays everyone's
 */
const twoRaces: Rules = {
	...meleeOfOld,
	races: [human, undead],
	units: [
		...meleeOfOld.units.map((def): UnitTypeDef => {
			if (def.id === 'footman') return { ...def, race: 'human' }
			if (def.id === 'barracks') return { ...def, trains: [...(def.trains ?? []), 'ghoul'] }
			return def
		}),
		{ ...meleeOfOld.units.find((def) => def.id === 'footman')!, id: 'ghoul', name: 'Ghoul', race: 'undead' }
	]
}

const players = (races: Partial<Record<number, string>> = {}): PlayerInit[] => [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 5000, lumber: 5000 }, race: races[PLAYER] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 5000, lumber: 5000 }, race: races[ENEMY] }
]

const worldOf = (game: Rules, races?: Partial<Record<number, string>>, seed = 7) =>
	createWorld({ terrain: flatTerrain(64), rules: game, seed, players: players(races) })

/** What the player's barracks has in its queue after being told to train each of these */
function trained(world: World, ...types: string[]): string[] {
	const barracks = world.spawn('barracks', PLAYER, { x: 20, z: 20 })
	world.spawn('farm', PLAYER, { x: 30, z: 20 })
	run(world, 0.1)
	for (const unitType of types) world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType })
	run(world, 0.1)
	return productionOf(barracks)!.queue.map((item) => item.id)
}

/** What a lobby offers a computer's seat of a game that says how its computers play (`Rules.ai`, AI plan D1) */
const computerSettings = {
	difficulty: {
		label: 'Difficulty',
		options: ['easy', 'normal', 'hard', 'insane'],
		labels: { easy: 'Easy', normal: 'Normal', hard: 'Hard', insane: 'Insane' },
		default: 'normal'
	},
	personality: {
		label: 'Personality',
		options: ['balanced', 'rusher', 'turtle', 'expander', 'harasser'],
		labels: { balanced: 'Balanced', rusher: 'Rusher', turtle: 'Turtle', expander: 'Expander', harasser: 'Harasser' },
		default: 'balanced'
	}
}

describe('a game without races', () => {
	it('has none anywhere: no race for anyone, none to choose, everything everyone’s', async () => {
		const world = await worldOf(meleeOfOld)
		expect(raceOf(world, PLAYER)).toBeUndefined()
		expect(world.registry.races.all()).toEqual([])
		// what a computer's seat chooses, and no race: the game says how its computers play (`Rules.ai`)
		expect(seatSettingsOf(meleeOfOld)).toEqual(computerSettings)
		expect(new LocalSession(world, PLAYER).snapshot().players.find((player) => player.id === PLAYER)).not.toHaveProperty('race')
		expect(saveWorld(world).players.find((player) => player.init.id === PLAYER)!.init).not.toHaveProperty('race')
		expect(trained(world, 'footman')).toEqual(['footman'])
	})

	it('says so of a player given a race, or of a unit of one', async () => {
		await expect(worldOf(meleeOfOld, { [PLAYER]: 'human' })).rejects.toThrow('the game has no races')
		const units = meleeOfOld.units.map((def) => (def.id === 'footman' ? { ...def, race: 'human' } : def))
		await expect(worldOf({ ...meleeOfOld, units })).rejects.toThrow('Unit type "footman" is of the race "human", which the game does not have')
	})
})

describe('races of a game', () => {
	it('are each player’s: as given, the game’s first where none is, none for the neutral players', async () => {
		const world = await worldOf(twoRaces, { [ENEMY]: 'undead' })
		expect(raceOf(world, PLAYER)).toBe('human')
		expect(raceOf(world, ENEMY)).toBe('undead')
		expect(raceOf(world, NEUTRAL)).toBeUndefined()
		expect(world.registry.race('undead').description).toBe('Raise the dead')
	})

	it('are drawn for those given random, from the world’s own numbers: the same for the same seed', async () => {
		const drawn = async (seed: number) => raceOf(await worldOf(twoRaces, { [PLAYER]: 'random', [ENEMY]: 'random' }, seed), PLAYER)
		const seen = new Set<string | undefined>()
		for (let seed = 1; seed <= 12; seed++) {
			const race = await drawn(seed)
			expect(await drawn(seed)).toBe(race)
			seen.add(race)
		}
		expect([...seen].sort()).toEqual(['human', 'undead'])
	})

	it('are checked as the game is put together and as players are given them', async () => {
		await expect(worldOf(twoRaces, { [PLAYER]: 'orc' })).rejects.toThrow('"orc", which is not a race of the game (human, undead)')
		await expect(worldOf({ ...twoRaces, races: [human, human] })).rejects.toThrow('The race "human" is there twice')
		await expect(worldOf({ ...twoRaces, races: [human, defineRace({ id: 'random', name: 'Random' })] })).rejects.toThrow('cannot be called "random"')
		await expect(worldOf({ ...twoRaces, races: [human] })).rejects.toThrow(
			'Unit type "ghoul" is of the race "undead", which is not a race of the game (human)'
		)
		await expect(
			worldOf({ ...twoRaces, upgrades: [...(twoRaces.upgrades ?? []), { ...twoRaces.upgrades![0], id: 'x', race: 'orc' }] })
		).rejects.toThrow('Upgrade "x" is of the race "orc"')
	})

	it('decide what a player may train: their race’s and everyone’s, the rest refused', async () => {
		const world = await worldOf(twoRaces)
		const told: string[] = []
		world.events.on(messageSent, ({ player, message }) => player === PLAYER && told.push(message.key))
		expect(trained(world, 'ghoul', 'footman', 'rifleman')).toEqual(['footman'])
		expect(told).toContain('cannotDoThat')
		expect(isAvailable(world, PLAYER, 'unit', 'ghoul')).toBe(false)
		expect(isAvailable(world, PLAYER, 'unit', 'peasant')).toBe(true)
		expect(isAvailable(world, PLAYER, 'unit', 'no-such-unit')).toBe(false)
	})

	it('can be changed by the rules: what a player may make follows', async () => {
		const world = await worldOf(twoRaces)
		setRace(world, PLAYER, 'undead')
		expect(raceOf(world, PLAYER)).toBe('undead')
		expect(trained(world, 'ghoul', 'footman')).toEqual(['ghoul'])
		expect(() => setRace(world, PLAYER, 'orc')).toThrow('"orc" is not a race of the game')
		expect(() => setRace(world, NEUTRAL, 'human')).toThrow('plays no race')
	})

	it('are the available hook’s to overrule, and the player’s screen is told where it did', async () => {
		const world = await worldOf(twoRaces)
		world.hooks.add(
			defineHook({
				hook: 'available',
				id: 'test.swap',
				run(_world, event) {
					// a human who may raise ghouls, and may not have footmen
					if (event.race === 'human' && event.id === 'ghoul') event.available = true
					if (event.race === 'human' && event.id === 'footman') event.available = false
				}
			})
		)
		expect(trained(world, 'ghoul', 'footman')).toEqual(['ghoul'])
		const me = new LocalSession(world, PLAYER).snapshot().players.find((player) => player.id === PLAYER)!
		expect(me.race).toBe('human')
		expect(me.own!.availability).toEqual({ ghoul: true, footman: false })
		// the screen's rule, on what it was told
		const facts = { race: me.race, availability: me.own!.availability }
		expect(availableToPlayer(world.registry.unit('ghoul'), facts, 'ghoul')).toBe(true)
		expect(availableToPlayer(world.registry.unit('footman'), facts, 'footman')).toBe(false)
		expect(availableToPlayer(world.registry.unit('rifleman'), facts, 'rifleman')).toBe(true)
		// and without the hook, by the race alone
		expect(availableToPlayer(world.registry.unit('ghoul'), { race: 'human' }, 'ghoul')).toBe(false)
	})

	it('are kept by a save', async () => {
		const world = await worldOf(twoRaces, { [PLAYER]: 'random' }, 3)
		setRace(world, ENEMY, 'undead')
		const loaded = await loadWorld(saveWorld(world), { rules: twoRaces })
		expect(raceOf(loaded, PLAYER)).toBe(raceOf(world, PLAYER))
		expect(raceOf(loaded, ENEMY)).toBe('undead')
	})

	it('are a mod’s to add to', async () => {
		const orc = defineRace({ id: 'orc', name: 'Orc' })
		const game = composeGame(twoRaces, [{ id: 'orcs', name: 'Orcs', version: '1.0.0', apply: (game) => game.races.add(orc) }])
		const world = await worldOf(game, { [PLAYER]: 'orc' })
		expect(raceOf(world, PLAYER)).toBe('orc')
	})
})

describe('a race in the lobby', () => {
	it('is offered for each seat by itself, by name, random among them, the first chosen until someone does', () => {
		expect(seatSettingsOf(twoRaces)).toEqual({
			race: {
				label: 'Race',
				options: ['human', 'undead', 'random'],
				labels: { human: 'Human', undead: 'Undead', random: 'Random' },
				default: 'human'
			},
			...computerSettings
		})
		// a game's own choice of race is left as it is
		const own = { race: { label: 'Side', options: ['undead'], default: 'undead' } }
		expect(seatSettingsOf({ ...twoRaces, server: { seatSettings: own } })).toEqual({ ...computerSettings, ...own })
	})

	it('is what each player of a world made from a map plays', async () => {
		const map = createMap({ width: 32, depth: 32 })
		expect(racesOfSeats({ 1: { race: 'undead', difficulty: 'hard' }, 2: { difficulty: 'easy' } })).toEqual({ 1: 'undead' })
		const world = await mapMode(twoRaces, map).makeWorld({}, { seats: { 1: { race: 'undead' }, 2: { race: 'human' } } })
		expect([raceOf(world, 1), raceOf(world, 2)]).toEqual(['undead', 'human'])
		world.dispose()
		const given = await createWorldFromMap({ map, rules: twoRaces, seed: 1, races: { 2: 'undead' } })
		expect([raceOf(given, 1), raceOf(given, 2)]).toEqual(['human', 'undead'])
		given.dispose()
	})
})

describe('a player’s command card', () => {
	/** What the player's barracks offers to train, as their screen shows it */
	async function card(race: string) {
		const world = await worldOf(twoRaces, { [PLAYER]: race })
		const barracks = world.spawn('barracks', PLAYER, { x: 20, z: 20 })
		run(world, 0.2)
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const controller = new Hands(session, state, createUi(), meleeView)
		controller.select([barracks.id])
		return controller
			.card()
			.map((button) => button.id)
			.filter((id) => id.startsWith('train:'))
	}

	it('has what their race may make, and not another race’s', async () => {
		const humans = await card('human')
		expect(humans).toContain('train:footman')
		expect(humans).not.toContain('train:ghoul')
		const undead = await card('undead')
		expect(undead).toContain('train:ghoul')
		expect(undead).not.toContain('train:footman')
		// what is everyone's is on both
		expect(undead).toContain('train:rifleman')
	})
})

describe('what a race carries (features-plan C2)', () => {
	/** Undead who start with more gold and a ghoul at their start, take half the damage they are dealt, and gather double */
	const withUndeadWays = (heard: string[] = []): Rules => ({
		...twoRaces,
		startingBase: { spawn: (world, player, at) => void world.spawn('townhall', player, at) },
		races: [
			human,
			{
				...undead,
				resources: { gold: 900 },
				startingBase: { spawn: (world, player, at) => void world.spawn('ghoul', player, at) },
				onStart: (world, player) => void heard.push(`start ${player} ${[...world.index.ownedBy(player)].length}`),
				hooks: [
					defineHook({ hook: 'beforeDeposit', id: 'undead.double', run: (_world, event) => void (event.amount *= 2) }),
					// a damage is its source's by default: this one is the target's
					{
						...defineHook({ hook: 'beforeDamage', id: 'undead.tough', run: (_world, event) => void (event.amount /= 2) }),
						of: (event) => event.target.owner
					}
				]
			}
		]
	})

	it('starts its players: its own resources and start in place of the game’s, then its onStart', async () => {
		const heard: string[] = []
		const map = createMap({ width: 48, depth: 48 })
		map.players[0].start = { x: 10, z: 10 }
		map.players[1].start = { x: 38, z: 38 }
		const world = await createWorldFromMap({ map, rules: withUndeadWays(heard), seed: 1, races: { 2: 'undead' } })
		const types = (player: number) => [...world.index.ownedBy(player)].map((entity) => entity.def.id)
		expect(types(1)).toEqual(['townhall'])
		expect(types(2)).toEqual(['ghoul'])
		expect(heard).toEqual(['start 2 1'])
		expect(world.player(1).resources.gold).toBe(500)
		expect(world.player(2).resources.gold).toBe(900)
		// those given resources of their own keep them
		const given = await worldOf(withUndeadWays(), { [ENEMY]: 'undead' })
		expect(given.player(ENEMY).resources.gold).toBe(5000)
		world.dispose()
	})

	it('has hooks of its own, run only for what is of its players', async () => {
		const world = await worldOf(withUndeadWays(), { [ENEMY]: 'undead' })
		const deposit = (player: number) => {
			const worker = world.spawn('peasant', player, { x: 10, z: 10 })
			return world.hooks.run('beforeDeposit', { worker, player, kind: 'gold', amount: 10, cancelled: false }).amount
		}
		expect(deposit(PLAYER)).toBe(10)
		expect(deposit(ENEMY)).toBe(20)
		// whose a damage is, as the race's handler says: who takes it
		const footman = world.spawn('footman', PLAYER, { x: 20, z: 20 })
		const ghoul = world.spawn('ghoul', ENEMY, { x: 21, z: 20 })
		const before = ghoul.health
		world.damage(ghoul, 40, footman)
		expect(before - ghoul.health).toBeLessThan(40)
		const footmanBefore = footman.health
		world.damage(footman, 40, ghoul)
		expect(footmanBefore - footman.health).toBeGreaterThan(before - ghoul.health)
	})

	it('is a kind of the game’s data: its words and numbers changed, its start and hooks the code’s', async () => {
		const game = layData({ ...withUndeadWays(), editable: 'all' }, { races: { undead: { name: 'Restless', resources: { gold: 700 } } } })
		const world = await worldOf(game, { [ENEMY]: 'undead' })
		expect(world.registry.race('undead').name).toBe('Restless')
		const fields = editableFields(game, 'races', world.registry.race('undead')).map((field) => field.path)
		expect(fields).toEqual(expect.arrayContaining(['name', 'description', 'resources.gold']))
		expect(fields.some((path) => path.startsWith('hooks') || path.startsWith('startingBase'))).toBe(false)
		expect(world.redefine('races', 'undead', { name: 'Undead' })).toBe(true)
		expect(world.registry.race('undead').name).toBe('Undead')
		// what it does is still its own
		expect(world.registry.race('undead').hooks).toHaveLength(2)
	})
})

describe('races on a map (features-plan C3)', () => {
	const orc = defineRace({ id: 'orc', name: 'Orc' })
	const threeRaces: Rules = { ...twoRaces, races: [human, undead, orc] }
	const registry = createRegistry(threeRaces)
	/** A map whose first player is fixed to the undead, offering humans and orcs to the rest */
	const fixedMap = () => {
		const map = createMap({ width: 32, depth: 32, players: 3 })
		map.players.forEach((player, i) => (player.start = { x: 6 + i * 10, z: 16 }))
		map.players[0].race = 'undead'
		map.races = ['human', 'orc']
		return map
	}

	it('are kept in its file: a player’s race, and the races it offers', () => {
		const map = fixedMap()
		const text = mapText(map)
		const read = parseMap(JSON.parse(text))
		expect(read.players[0].race).toBe('undead')
		expect(read.races).toEqual(['human', 'orc'])
		// beside the player's colour, not at the end
		expect(text.indexOf('"race"')).toBeLessThan(text.indexOf('"start"') === -1 ? Infinity : text.indexOf('"start"'))
		expect(parseMap(JSON.parse(mapText(createMap({ width: 32, depth: 32 }))))).not.toHaveProperty('races')
	})

	it('make the world: a race the map fixes, unless the code says otherwise; random drawn from what the map offers', async () => {
		const world = await createWorldFromMap({ map: fixedMap(), rules: threeRaces, seed: 1 })
		expect([raceOf(world, 1), raceOf(world, 2)]).toEqual(['undead', 'human'])
		world.dispose()
		const told = await createWorldFromMap({ map: fixedMap(), rules: threeRaces, seed: 1, races: { 1: 'orc' } })
		expect(raceOf(told, 1)).toBe('orc')
		told.dispose()
		const drawn = new Set<string | undefined>()
		for (let seed = 1; seed <= 16; seed++) {
			const each = await createWorldFromMap({ map: fixedMap(), rules: threeRaces, seed, races: { 2: 'random', 3: 'random' } })
			drawn.add(raceOf(each, 2))
			drawn.add(raceOf(each, 3))
			each.dispose()
		}
		expect([...drawn].sort()).toEqual(['human', 'orc'])
	})

	it('are checked: a race the game has not got is an error, a unit of another race a warning', () => {
		const map = fixedMap()
		map.races = ['human', 'elf']
		map.players[1].race = 'goblin'
		map.players[2].race = 'orc'
		map.objects.push(
			{ id: 1, type: 'footman', owner: 1, x: 10, z: 10, facing: 0, scale: 1 },
			{ id: 2, type: 'ghoul', owner: 1, x: 12, z: 10, facing: 0, scale: 1 }
		)
		const problems = checkMap(map, registry).filter((problem) => problem.rule?.includes('race'))
		expect(problems.map(({ rule, error, about }) => ({ rule, error: !!error, about }))).toEqual([
			{ rule: 'unknown-race', error: true, about: undefined },
			{ rule: 'unknown-race', error: true, about: { player: 2 } },
			{ rule: 'other-race', error: false, about: { object: 1 } }
		])
		expect(problems[2].message).toBe('Footman is Human, and Player 1 plays Undead')
		// and in a game without races, any race is one it has not got
		const none = checkMap(fixedMap(), createRegistry(meleeOfOld)).filter((problem) => problem.rule === 'unknown-race')
		expect(none.map((problem) => problem.message)).toEqual([
			'The map offers the race "human", which the game does not have: it has no races',
			'The map offers the race "orc", which the game does not have: it has no races',
			'Player 1 plays the race "undead", which the game does not have: it has no races'
		])
	})

	it('narrow the lobby: what the map offers, and a seat whose race it fixes', () => {
		expect(seatSettingsOf(threeRaces, ['human', 'orc']).race).toMatchObject({ options: ['human', 'orc', 'random'], default: 'human' })
		expect(seatSettingsOf(threeRaces, ['orc']).race).toMatchObject({ options: ['orc'], default: 'orc', labels: { undead: 'Undead' } })
		const mode = mapMode(threeRaces, fixedMap())
		expect(mode.seatSettings?.race.options).toEqual(['human', 'orc', 'random'])
		expect(mode.seats.map((seat) => seat.fixed)).toEqual([{ race: 'undead' }, undefined, undefined])
	})
})

describe('a race’s start as data (campaign plan RC1)', () => {
	/** Melee with a third race made of data alone: no function of its own, a start as data, and no hooks */
	const orc: Rules = {
		...melee,
		races: [
			...melee.races!,
			defineRace({
				id: 'orc',
				name: 'Orc',
				startingBase: { hall: 'townhall', workers: { type: 'peasant', count: 3 }, units: [{ type: 'footman', count: 2 }], onMine: 'cursedMine' }
			})
		]
	}
	/** A map of two starts, a gold mine 12 cells north of the first and none near the second */
	const mapOf = () => {
		const map = createMap({ width: 64, depth: 64 })
		map.players[0].start = { x: 16, z: 16 }
		map.players[1].start = { x: 48, z: 48 }
		map.objects.push({ id: 1, type: 'goldmine', owner: 0, x: 16, z: 28, facing: 0, scale: 1 })
		return map
	}
	const typesOf = (world: World, player: number) =>
		[...world.index.ownedBy(player)]
			.map((entity) => entity.def.id)
			.sort()
			.join(' ')

	it('puts down its hall, its workers facing the closest mine and what it builds on the mine, as melee’s code did', async () => {
		const world = await createWorldFromMap({ map: mapOf(), rules: orc, seed: 1, races: { 1: 'orc', 2: 'orc' } })
		expect(typesOf(world, 1)).toBe('cursedMine footman footman peasant peasant peasant townhall')
		// the workers in a row on the side of the mine, 5 cells from the hall, facing it
		const workers = [...world.index.ownedBy(1)].filter((entity) => entity.def.id === 'peasant')
		for (const worker of workers) {
			expect(worker.pos.z).toBeGreaterThan(19)
			expect(Math.hypot(worker.pos.x - 16, worker.pos.z - 16)).toBeCloseTo(5, 5)
			expect(worker.facing).toBe(0)
		}
		const mine = [...world.index.ownedBy(1)].find((entity) => entity.def.id === 'cursedMine')!
		expect([mine.pos.x, mine.pos.z]).toEqual([16, 28])
		// the second player has no mine near: the one mine of the map is theirs to build on all the same (`onMine` reaches any distance)
		expect(typesOf(world, 2)).toBe('cursedMine footman footman peasant peasant peasant townhall')
		world.dispose()
	})

	it('is checked as the game is put together: a unit type it has not is refused, the one meant named', async () => {
		const bad = (start: RaceDef['startingBase']) => worldOf({ ...orc, races: [...melee.races!, defineRace({ id: 'orc', name: 'Orc', startingBase: start })] })
		await expect(bad({ hall: 'townhal', workers: { type: 'peasant', count: 3 } })).rejects.toThrow(
			'The race "orc" starts with "townhal" (startingBase.hall), which is no unit type of the game. Did you mean "townhall"?'
		)
		await expect(bad({ hall: 'townhall', workers: { type: 'peasant', count: 3 }, units: [{ type: 'nothing', count: 1 }] })).rejects.toThrow(
			'"nothing" (startingBase.units[0].type), which is no unit type of the game'
		)
		await expect(worldOf({ ...melee, startingBase: { hall: 'keep', workers: { type: 'pesant', count: 5 } } })).rejects.toThrow(
			'The game starts with "pesant" (startingBase.workers.type)'
		)
	})

	it('is the Data panel’s to change: the hall and the workers’ type picked among the units, the extra units by place', async () => {
		const world = await worldOf({ ...orc, editable: 'all' })
		const fields = editableFields(world.registry.module, 'races', world.registry.race('orc'))
		const field = (path: string) => fields.find((each) => each.path === path)
		expect(field('startingBase.hall')).toMatchObject({ kind: 'id', of: 'units', group: 'startingBase' })
		expect(field('startingBase.workers.type')).toMatchObject({ kind: 'id', of: 'units' })
		expect(field('startingBase.workers.count')).toMatchObject({ kind: 'number', group: 'startingBase' })
		expect(field('startingBase.onMine')).toMatchObject({ kind: 'id', of: 'units' })
		expect(field('startingBase.units.0.type')).toMatchObject({ kind: 'id', of: 'units', name: 'type', group: 'startingBase units 1' })
		expect(field('startingBase.units.0.count')).toMatchObject({ kind: 'integer', min: 1, group: 'startingBase units 1' })
		// a race whose start is code shows nothing of it, and the game's own races say nothing of inheriting
		expect(fields.some((each) => each.path.startsWith('inherits'))).toBe(false)
		expect(editableFields(world.registry.module, 'races', world.registry.race('human')).map((each) => each.path)).toEqual(
			expect.arrayContaining(['startingBase.hall', 'startingBase.workers.type', 'startingBase.workers.count'])
		)
		// changed while it runs, as any field
		expect(world.redefine('races', 'orc', { startingBase: { hall: 'keep', workers: { count: 1 } } })).toBe(true)
		expect(world.registry.race('orc').startingBase).toMatchObject({ hall: 'keep', workers: { type: 'peasant', count: 1 }, onMine: 'cursedMine' })
	})

	it('gives a copy made of data a start of its own, and lets it say what it keeps of the original’s code', async () => {
		const heard: string[] = []
		const game = layData(
			{
				...orc,
				editable: 'all',
				races: orc.races!.map((race) => (race.id === 'undead' ? { ...race, onStart: () => void heard.push('undead onStart') } : race))
			},
			{
				races: {
					// a copy of the undead with a hall of its own, and none of their ways: it builds anywhere, gathers at a mine as anyone
					lich: {
						copyOf: 'undead',
						name: 'Lich',
						startingBase: { hall: 'townhall', onMine: 'goldmine', units: [{ type: 'footman', count: 1 }] },
						inherits: { hooks: false, onStart: false }
					},
					// a copy that keeps them
					scourge: { copyOf: 'undead', name: 'Scourge' }
				}
			}
		)
		const world = await createWorldFromMap({ map: mapOf(), rules: game, seed: 1, races: { 1: 'lich', 2: 'scourge' } })
		expect(typesOf(world, 1)).toBe('acolyte acolyte acolyte footman goldmine townhall')
		expect(typesOf(world, 2)).toBe('acolyte acolyte acolyte cursedMine ghoul gravehold')
		expect(heard).toEqual(['undead onStart'])
		// the hooks: the undead's buildings go up on blight alone; the copy without them builds anywhere
		const canPlace = (player: number, x: number, z: number) =>
			world.hooks.run('canPlace', { def: world.registry.unit('crypt'), site: { x, z, hw: 1.5, hd: 1.5 }, player, cancelled: false }).cancelled
		expect([canPlace(1, 40, 16), canPlace(2, 40, 40)]).toEqual([false, true])
		// the two toggles are a copy's fields, and no other race's
		const paths = editableFields(game, 'races', world.registry.race('lich')).map((each) => each.path)
		expect(paths).toEqual(expect.arrayContaining(['inherits.hooks', 'inherits.onStart', 'startingBase.hall']))
		expect(editableFields(game, 'races', world.registry.race('undead')).map((each) => each.path)).not.toContain('inherits.hooks')
		world.dispose()
	})
})
