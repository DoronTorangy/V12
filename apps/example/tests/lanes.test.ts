/**
 * Lanes (features-plan D): the paths of a map with a spawner of each side at their ends, as the rules read them and
 * the editor checks them, and the lanes game made of them (the example's Lanes, `src/games/lanes`: two sides of two)
 */
import { describe, expect, it } from 'vitest'
import {
	checkLanes,
	checkMap,
	createRegistry,
	decodeSave,
	defaultWave,
	encodeSave,
	LANE_SPAWNERS,
	laneMinion,
	lanesOf,
	loadWorld,
	mapLanes,
	type MapThing,
	saveWorld,
	sendWave,
	wavesSent,
	lanesPack,
	createWorld,
	createWorldFromMap,
	type Rules,
	assembleGame,
	type LanesOptions,
	heroStrike,
	type World,
	fighting
} from '@v12-engine/engine'
import { flatTerrain, order } from './helpers'
import { BLUE, core, lanesGame, lanesMap, RED } from '#example/scenes/lanesGame'
import { melee } from '#example/games/melee/index'

const lanes = lanesGame()
/** The engine's waves of the example's lanes game: footmen, riflemen, a catapult now and then */
const MINIONS = { melee: 'footman', ranged: 'rifleman', siege: 'catapult' }
/** A lanes game on its map, started */
const createLanes = (game: Rules) => createWorldFromMap({ rules: game, map: lanesMap(), seed: 1 })

/** A game with lanes of the options' making, on top of the packs it has */
const lanesIn = (game: Rules, options: LanesOptions): Rules => ({ ...game, packs: [...(game.packs ?? []), lanesPack(options)] })

describe('lanes on a map (D1)', () => {
	it('are the paths with a spawner of each side at their ends', () => {
		const map = lanesMap()
		const found = mapLanes(map)
		expect(found.map((lane) => lane.path).sort()).toEqual(['bottom', 'mid', 'top'])
		for (const lane of found) {
			expect(BLUE).toContain(lane.ends[0]?.player)
			expect(RED).toContain(lane.ends[1]?.player)
		}
		expect(checkLanes(map)).toEqual([])
		// the game's own check, among the editor's
		expect(checkMap(map, createRegistry(lanes)).filter((problem) => problem.error)).toEqual([])
	})

	it('are checked: a spawner at each end, of two sides, each spawner on a lane at one of its ends', () => {
		const spawners = (map: ReturnType<typeof lanesMap>) => map.data[LANE_SPAWNERS] as MapThing[]
		const rules = (map: ReturnType<typeof lanesMap>) => checkLanes(map).map((problem) => problem.rule)

		const missing = lanesMap()
		spawners(missing).splice(0, 1)
		expect(rules(missing)).toEqual(['lanes.ends'])
		expect(checkLanes(missing)[0].message).toContain('"top"')

		const sameSide = lanesMap()
		spawners(sameSide)[1].data = { ...spawners(sameSide)[1].data, player: 1 }
		expect(rules(sameSide)).toEqual(['lanes.sides'])

		const astray = lanesMap()
		spawners(astray)[0].x += 20
		expect(rules(astray)).toEqual(['lanes.spawner', 'lanes.ends'])

		const nowhere = lanesMap()
		spawners(nowhere)[0].data = { player: 1 }
		expect(rules(nowhere)).toContain('lanes.spawner')
	})

	it('make a lanes game: a core each, towers along them, a hero each, the lanes read by the rules', async () => {
		const world = await createLanes(lanes)
		const of = (type: string, owners: readonly number[]) =>
			[...world.entities.values()].filter((entity) => entity.def.id === type && owners.includes(entity.owner))
		for (const side of [BLUE, RED]) {
			expect(of('core', side)).toHaveLength(1)
			expect(of('tower', side)).toHaveLength(6)
			expect(of('oathbreaker', side)).toHaveLength(1)
			expect(of('stormcaller', side)).toHaveLength(1)
		}
		expect(
			lanesOf(world)
				.map((lane) => lane.path)
				.sort()
		).toEqual(['bottom', 'mid', 'top'])
		// the paths are walkable from end to end: a lane's points are on the ground
		expect(world.map.path('mid').length).toBeGreaterThan(80)
		for (let i = 0; i < 30 * 5; i++) world.step()
		expect(world.failure).toBeFalsy()
		world.dispose()
	})
})

/** The minions of a side out on the lanes: blue's (1) or red's (2) */
const minionsOf = (world: World, team: number) =>
	[...world.entities.values()].filter((entity) => entity.alive && world.player(entity.owner).team === team && entity.has(laneMinion))
const step = (world: World, seconds: number, until?: () => boolean) => {
	for (let i = 0; i < seconds * world.tickRate; i++) {
		world.step()
		if (until?.()) return
	}
}

describe('the lanes game on melee', () => {
	it('lists the files melee’s rules read: the kinds of pings it lets go come from pings.json', () => {
		const game = lanesGame()
		const registry = createRegistry(game)
		const kinds = registry.settings.talk.pings.kinds
		expect(() => (typeof kinds === 'function' ? kinds(registry) : kinds)).not.toThrow()
		expect(game.files).toEqual(melee.files)
	})
})

describe('waves of minions (D2)', () => {
	it('come out of every spawner the first time 15 seconds in, then every 20, and walk their lane fighting', async () => {
		const world = await createLanes(lanes)
		step(world, 14)
		expect(minionsOf(world, 1)).toHaveLength(0)
		step(world, 1.5)
		// three lanes, five each: three close, two that shoot
		expect(minionsOf(world, 1)).toHaveLength(15)
		expect(minionsOf(world, 2)).toHaveLength(15)
		const top = minionsOf(world, 1).filter((minion) => minion.get(laneMinion)?.lane === 'top')
		expect(top.map((minion) => minion.def.id).sort()).toEqual(['footman', 'footman', 'footman', 'rifleman', 'rifleman'])
		expect(top[0].orders[0]).toMatchObject({ type: 'attackPath', init: { path: 'top' } })
		// the lanes', not the player's army: no supply taken, only the hero's
		expect(world.player(BLUE[0]).supplyUsed).toBe(world.registry.unit('stormcaller').supply ?? 0)
		// on their way along it, away from home
		const start = { ...top[0].pos }
		step(world, 5)
		expect(Math.hypot(top[0].pos.x - start.x, top[0].pos.z - start.z)).toBeGreaterThan(5)
		// along it: the lane's next bend is nearer than it was
		const bend = lanesOf(world).find((lane) => lane.path === 'top')!.points[1]
		expect(Math.hypot(top[0].pos.x - bend.x, top[0].pos.z - bend.z)).toBeLessThan(Math.hypot(start.x - bend.x, start.z - bend.z) - 4)
		// the next wave, 20 seconds on
		const spawner = lanesOf(world)[0].ends[0]!.spawner.id
		expect(wavesSent(world, spawner)).toBe(1)
		step(world, 15)
		expect(wavesSent(world, spawner)).toBe(2)
		world.dispose()
	})

	it('meet in the middle and fight', async () => {
		const world = await createLanes(lanes)
		const hurt = () => [...minionsOf(world, 1), ...minionsOf(world, 2)].some((minion) => minion.health < minion.maxHealth)
		step(world, 15.5)
		let fought = false
		for (let i = 0; i < 60 && !fought; i++) {
			step(world, 1)
			fought = hurt()
		}
		expect(fought).toBe(true)
		world.dispose()
	})

	it('grow with time: more of them, and a siege every third', async () => {
		const world = await createLanes(lanes)
		const lane = lanesOf(world)[0]
		const of = (number: number) => defaultWave(world, { number, lane, from: 0, player: BLUE[0] }, MINIONS)
		expect(of(1)).toHaveLength(5)
		expect(of(3)).toContain('catapult')
		expect(of(9).length).toBeGreaterThan(of(1).length + 2)
		expect(of(24).filter((type) => type === 'catapult')).toHaveLength(3)
		world.dispose()
	})

	it('are kept through a save: how many came, and when the next comes', async () => {
		const world = await createLanes(lanes)
		step(world, 20)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: lanes })
		const spawner = lanesOf(loaded)[1].ends[1]!.spawner.id
		expect(wavesSent(loaded, spawner)).toBe(1)
		expect(minionsOf(loaded, 2).every((minion) => minion.get(laneMinion))).toBe(true)
		step(world, 20)
		step(loaded, 20)
		expect(wavesSent(loaded, spawner)).toBe(2)
		expect(minionsOf(loaded, 2).length).toBe(minionsOf(world, 2).length)
		world.dispose()
		loaded.dispose()
	})

	it('are a game’s to say: its own units, its own times, its own goal, and sent from code', async () => {
		// melee with lanes of its own making, not the example's
		const game = lanesIn(
			{ ...melee, id: 'lanes', units: [...melee.units, core], editor: {} },
			{ firstWave: 5, every: 10, wave: (_world, wave) => Array(wave.number).fill('gryphon'), goal: () => ({ x: 48, z: 48 }), cores: 'core' }
		)
		const world = await createLanes(game)
		step(world, 5.5)
		expect(minionsOf(world, 1).filter((minion) => minion.def.id === 'gryphon').length).toBeGreaterThanOrEqual(3)
		const spawner = lanesOf(world)[0].ends[0]!.spawner.id
		const sent = sendWave(world, spawner, { wave: () => ['peasant', 'peasant'] })
		expect(sent.map((unit) => unit.def.id)).toEqual(['peasant', 'peasant'])
		world.step()
		// with no goal of its own, the engine's: what the other side has nearest the far end, its core
		const goal = sent[0].orders.at(-1)!
		const point = goal.init.point!
		expect(goal.type).toBe('attackMove')
		const redCore = [...world.entities.values()].find((entity) => entity.def.id === 'core' && RED.includes(entity.owner as 3))!
		// by it: where one can stand
		expect(Math.hypot(point.x - redCore.pos.x, point.z - redCore.pos.z)).toBeLessThan(4)
		world.dispose()
	})
})

/** A lanes game on flat ground with nobody on it: for what towers and cores do, alone */
async function bare(game = lanes): Promise<World> {
	return createWorld({
		terrain: flatTerrain(64),
		rules: game,
		seed: 3,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 1, name: 'Blue', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Red', team: 2, color: [1, 0, 0] }
		]
	})
}

describe('towers and cores (D3)', () => {
	it('a lane tower hits minions before a hero, however near the hero is', async () => {
		const world = await bare()
		const tower = world.spawn('tower', 2, { x: 30.5, z: 30.5 })
		const hero = world.spawn('oathbreaker', 1, { x: 33, z: 30.5 })
		const minion = world.spawn('footman', 1, { x: 36, z: 30.5 })
		minion.set(laneMinion, { lane: 'mid', from: 0 })
		order(world, [hero, minion], { type: 'hold' })
		step(world, 3)
		expect(minion.health).toBeLessThan(minion.maxHealth)
		expect(hero.health).toBe(hero.maxHealth)
		expect(tower.get(fighting)?.autoTarget).toBe(minion.id)
		world.dispose()
	})

	it('turns on a hero who hits a hero of its side within its reach, for a while', async () => {
		const world = await bare()
		const tower = world.spawn('tower', 2, { x: 30.5, z: 30.5 })
		const minion = world.spawn('footman', 1, { x: 36, z: 30.5 })
		minion.set(laneMinion, { lane: 'mid', from: 0 })
		const blue = world.spawn('oathbreaker', 1, { x: 34, z: 33 })
		const red = world.spawn('oathbreaker', 2, { x: 37.5, z: 34 })
		order(world, [minion, red, blue], { type: 'hold' })
		step(world, 1)
		expect(tower.get(fighting)?.autoTarget).toBe(minion.id)
		order(world, [blue], { type: 'attack', target: red.id })
		step(world, 2.5)
		expect(blue.get(heroStrike)).toBeDefined()
		expect(tower.get(fighting)?.autoTarget).toBe(blue.id)
		expect(blue.health).toBeLessThan(blue.maxHealth)
		world.dispose()
	})

	it('a side whose core falls has lost, and the other has won', async () => {
		const world = await bare()
		world.spawn('core', 1, { x: 10, z: 10 })
		const red = world.spawn('core', 2, { x: 50, z: 50 })
		step(world, 1)
		expect(world.winner).toBeNull()
		world.kill(red)
		step(world, 1)
		expect(world.winner).toBe(1)
		expect(world.player(2).defeated).toBe(true)
		world.dispose()
	})

	it('are a game’s to say: its towers, its cores, or its own way of winning', async () => {
		const ownCores = lanesIn(
			{ ...melee, id: 'lanes', units: [...melee.units, core], editor: {} },
			{ cores: (_world, entity) => entity.def.id === 'castle', towers: () => false, minions: MINIONS }
		)
		const world = await bare(ownCores)
		const tower = world.spawn('tower', 2, { x: 30.5, z: 30.5 })
		const hero = world.spawn('oathbreaker', 1, { x: 33, z: 30.5 })
		const minion = world.spawn('footman', 1, { x: 35, z: 30.5 })
		minion.set(laneMinion, { lane: 'mid', from: 0 })
		order(world, [hero, minion], { type: 'hold' })
		world.spawn('castle', 1, { x: 10, z: 10 })
		const redCastle = world.spawn('castle', 2, { x: 50, z: 50 })
		// a core of another type is none
		world.spawn('core', 2, { x: 50, z: 10 })
		step(world, 3)
		// no lane towers: the nearest, as anyone picks
		expect(tower.get(fighting)?.autoTarget).toBe(hero.id)
		expect(world.winner).toBeNull()
		world.kill(redCastle)
		step(world, 1)
		expect(world.winner).toBe(1)
		world.dispose()
		expect(assembleGame(lanesIn({ ...melee, id: 'x', victory: null }, { cores: false, minions: MINIONS })).victory).toBeNull()
	})
})

describe('minions that turn on a hero (D4)', () => {
	/** Red minions on the mid lane, past its middle (nearer blue's end), on their way to blue; a red hero by them */
	async function midLane(game = lanes) {
		const world = await createLanes(game)
		for (const entity of [...world.entities.values()]) if (entity.isUnit) world.kill(entity)
		const lane = lanesOf(world).find((each) => each.path === 'mid')!
		const at = { x: 40, z: 56 }
		const reds = [0, 1, 2].map((i) => {
			const minion = world.spawn('footman', RED[0], { x: at.x + i, z: at.z + 1 })
			minion.set(laneMinion, { lane: 'mid', from: 1 })
			return minion
		})
		world.issue({
			type: 'order',
			player: RED[0],
			entities: reds.map((minion) => minion.id),
			order: { type: 'attackPath', path: 'mid', towards: 'first' }
		})
		const redHero = world.spawn('oathbreaker', RED[0], { x: at.x, z: at.z - 1 })
		const blueHero = world.spawn('oathbreaker', BLUE[0], { x: at.x - 4, z: at.z - 3 })
		order(world, [redHero, blueHero], { type: 'hold' })
		world.step()
		return { world, lane, reds, redHero, blueHero }
	}

	it('turn on a hero who hits a hero of theirs near them, then go back to their lane the way they were going', async () => {
		const { world, reds, redHero, blueHero } = await midLane()
		expect(reds[0].orders[0]).toMatchObject({ type: 'attackPath', init: { towards: 'first' } })
		order(world, [blueHero], { type: 'attack', target: redHero.id })
		step(world, 1.5, () => reds[0].orders[0]?.type === 'attack')
		for (const minion of reds) expect(minion.orders[0]).toMatchObject({ type: 'attack', init: { target: blueHero.id } })
		// the chase is short: back to the lane, on towards blue's end
		order(world, [blueHero], { type: 'move', point: { x: 20, z: 40 } })
		step(world, 4)
		for (const minion of reds) {
			expect(minion.get(laneMinion)?.chase).toBeUndefined()
			expect(minion.orders[0]).toMatchObject({ type: 'attackPath', init: { path: 'mid', towards: 'first' } })
		}
		world.dispose()
	})

	it('keep to their lane in a game that says so', async () => {
		const own = lanesIn({ ...melee, id: 'lanes', units: [...melee.units, core], editor: {} }, { minionAggro: false, cores: 'core', minions: MINIONS })
		const { world, reds, redHero, blueHero } = await midLane(own)
		order(world, [blueHero], { type: 'attack', target: redHero.id })
		step(world, 2)
		expect(reds[0].orders[0]).toMatchObject({ type: 'attackPath' })
		world.dispose()
	})
})

describe('the orders along a path', () => {
	it('go the way they are told, whichever end is nearer', async () => {
		const world = await createLanes(lanes)
		for (const entity of [...world.entities.values()]) if (entity.isUnit) world.kill(entity)
		const mid = lanesOf(world).find((lane) => lane.path === 'mid')!
		const first = mid.points[0]
		// nearer the last end, told to the first
		const walker = world.spawn('footman', 1, { x: 60, z: 36 })
		order(world, [walker], { type: 'followPath', path: 'mid', towards: 'first' })
		const before = Math.hypot(walker.pos.x - first.x, walker.pos.z - first.z)
		step(world, 4)
		expect(Math.hypot(walker.pos.x - first.x, walker.pos.z - first.z)).toBeLessThan(before - 6)
		world.dispose()
	})
})

describe('a lanes game built on melee', () => {
	it('takes none of melee alone: no generator, races, upkeep, saves or blight', () => {
		expect(lanes.generator).toBeUndefined()
		expect(lanes.races).toBeUndefined()
		expect(lanes.upkeep).toBeUndefined()
		expect(lanes.saves).toBeUndefined()
		expect((lanes.cellLayers ?? []).map((layer) => layer.id)).toEqual(['bush'])
		expect((lanes.systems ?? []).map((system) => ('name' in system ? system.name : ''))).toEqual(['lanes.fountain'])
		// and keeps what it plays with
		expect(lanes.units.map((def) => def.id)).toEqual(expect.arrayContaining(['oathbreaker', 'footman', 'core']))
		expect(lanes.items).toBe(melee.items)
	})
})
