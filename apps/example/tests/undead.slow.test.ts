/**
 * Melee's second race (features-plan C4): the Restless, chosen in the lobby, starts with its own hall and workers,
 * has its own roster and research, and the computer plays it against the humans
 */
import { healed, messageSent, resourcesDeposited } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	canHarvest,
	canPlaceStructure,
	createMap,
	createWorld,
	createWorldFromMap,
	isAvailable,
	loadWorld,
	raceOf,
	saveWorld,
	type World,
	dist,
	harvesterOf,
	deposit
} from '@v12-engine/engine'
import { seatSettingsOf } from '@v12-engine/engine/server'
import { meleeBrain } from '@v12-engine/engine/ai'
import { brainOf, watchComputer } from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { HALLS } from '#example/games/melee/maps'
import { blighted, BLIGHT_RADIUS } from '#example/games/melee/blight'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER, run } from './helpers'

const owned = (world: World, owner: number) => [...world.entities.values()].filter((entity) => entity.alive && entity.owner === owner)
const count = (world: World, owner: number, type: string) => owned(world, owner).filter((entity) => entity.def.id === type).length

describe('the Restless', () => {
	it('is offered in melee’s lobby beside the humans', () => {
		expect(seatSettingsOf(melee).race).toMatchObject({ options: ['human', 'undead', 'random'], default: 'human' })
	})

	it('starts with a gravehold, a cursed mine, three acolytes and a ghoul, the humans with a town hall and five peasants', async () => {
		const map = createMap({ width: 64, depth: 64 })
		map.players[0].start = { x: 14, z: 32 }
		map.players[1].start = { x: 50, z: 32 }
		map.objects.push({ id: 1, type: 'goldmine', owner: 0, x: 50, z: 20, facing: 0, scale: 1 })
		const world = await createWorldFromMap({ map, rules: melee, seed: 1, races: { 2: 'undead' } })
		const types = (player: number) =>
			owned(world, player)
				.map((entity) => entity.def.id)
				.sort()
		expect(types(1)).toEqual(['peasant', 'peasant', 'peasant', 'peasant', 'peasant', 'townhall'])
		expect(types(2)).toEqual(['acolyte', 'acolyte', 'acolyte', 'cursedMine', 'ghoul', 'gravehold'])
		expect(HALLS.has('gravehold') && HALLS.has('duskCitadel')).toBe(true)
		world.dispose()
	})

	it('haunts the closest mine however far it is', async () => {
		const map = createMap({ width: 96, depth: 64 })
		map.players[0].start = { x: 10, z: 32 }
		map.players[1].start = { x: 20, z: 32 }
		// 40 cells from the Restless' hall: further than the workers' reach
		map.objects.push({ id: 1, type: 'goldmine', owner: 0, x: 60, z: 32, facing: 0, scale: 1 })
		const world = await createWorldFromMap({ map, rules: melee, seed: 1, races: { 2: 'undead' } })
		expect(count(world, ENEMY, 'cursedMine')).toBe(1)
		expect(count(world, PLAYER, 'cursedMine')).toBe(0)
		world.dispose()
	})

	it('makes its own and not the humans’, and the humans not its', async () => {
		const world = await createWorld({
			terrain: flatTerrain(48),
			rules: melee,
			seed: 1,
			players: [
				{ id: PLAYER, name: 'Human', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Undead', team: 2, color: [1, 0, 0], race: 'undead' }
			]
		})
		expect(raceOf(world, ENEMY)).toBe('undead')
		for (const type of ['acolyte', 'ghoul', 'abomination', 'gravelord', 'gravehold', 'crypt']) {
			expect(isAvailable(world, ENEMY, 'unit', type)).toBe(true)
			expect(isAvailable(world, PLAYER, 'unit', type)).toBe(false)
		}
		for (const type of ['peasant', 'footman', 'townhall', 'barracks']) expect(isAvailable(world, ENEMY, 'unit', type)).toBe(false)
		expect(isAvailable(world, ENEMY, 'upgrade', 'unholyArmor')).toBe(true)
		expect(isAvailable(world, ENEMY, 'upgrade', 'plating')).toBe(false)
		// each altar raises its own race's heroes
		expect(isAvailable(world, ENEMY, 'unit', 'rimeWitch')).toBe(true)
		expect(isAvailable(world, PLAYER, 'unit', 'rimeWitch')).toBe(false)
		world.dispose()
	})

	it('is played by the computer against the humans: each builds up its own base and raises its own army', async () => {
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: melee,
			seed: 3,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Human', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Undead', team: 2, color: [1, 0, 0], race: 'undead' }
			]
		})
		world.spawn('gravehold', ENEMY, { x: 70, z: 70 })
		// a mine the hall sees all of, nothing on it yet: haunting it is the computer's first job
		world.spawn('goldmine', NEUTRAL, { x: 80, z: 70 })
		for (let i = 0; i < 5; i++) world.spawn('acolyte', ENEMY, { x: 72 + i * 1.3, z: 75 })
		world.spawn('townhall', PLAYER, { x: 20, z: 20 })
		world.spawn('goldmine', NEUTRAL, { x: 32, z: 20 })
		for (let i = 0; i < 5; i++) world.spawn('peasant', PLAYER, { x: 22 + i * 1.3, z: 25 })
		// lumber for both: a wood behind each base
		for (let i = 0; i < 16; i++) {
			world.spawn('tree', NEUTRAL, { x: 62 + (i % 8) * 1.5, z: 84 + Math.floor(i / 8) * 1.5 })
			world.spawn('tree', NEUTRAL, { x: 14 + (i % 8) * 1.5, z: 8 + Math.floor(i / 8) * 1.5 })
		}
		let lumber = 0
		world.events.on(resourcesDeposited, ({ player, kind, amount }) => player === ENEMY && kind === 'lumber' && (lumber += amount))
		world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		world.computers.seat(PLAYER, { enemyBases: [{ x: 70, z: 70 }], settings: { army: { firstAttack: 10000 } }, brain: meleeBrain })
		// each spends on a hero and on what answers the other first: an army takes a while
		run(world, 480)
		const mine = owned(world, ENEMY)
		// its mine haunted, its lumber brought by ghouls
		expect(count(world, ENEMY, 'cursedMine')).toBe(1)
		expect(lumber).toBeGreaterThan(100)
		// as many as the cursed mine takes at once (`gatherers`, five): more would stand about
		expect(count(world, ENEMY, 'acolyte')).toBeGreaterThanOrEqual(5)
		expect(count(world, ENEMY, 'boneSpire')).toBeGreaterThanOrEqual(1)
		expect(count(world, ENEMY, 'crypt')).toBeGreaterThanOrEqual(1)
		const soldiers = mine.filter((entity) => entity.isUnit && !harvesterOf(entity))
		expect(soldiers.length).toBeGreaterThanOrEqual(4)
		// all of them its own race's, or no race's
		expect(mine.every((entity) => entity.def.race === undefined || entity.def.race === 'undead')).toBe(true)
		// and the humans theirs
		expect(count(world, PLAYER, 'barracks')).toBeGreaterThanOrEqual(1)
		expect(owned(world, PLAYER).filter((entity) => entity.isUnit && !harvesterOf(entity)).length).toBeGreaterThanOrEqual(4)
		expect(owned(world, PLAYER).every((entity) => entity.def.race === undefined || entity.def.race === 'human')).toBe(true)
		world.dispose()
	}, 60_000)
})

describe('the Restless plays differently (features-plan C5)', () => {
	/** A human and an undead player, an undead hall at (24, 24), a gold mine beside it and a wood */
	async function restless() {
		const world = await createWorld({
			terrain: flatTerrain(64),
			rules: melee,
			seed: 1,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Human', team: 1, color: [0, 0, 1], resources: { gold: 5000, lumber: 5000 } },
				{ id: ENEMY, name: 'Undead', team: 2, color: [1, 0, 0], race: 'undead', resources: { gold: 5000, lumber: 5000 } }
			]
		})
		const hall = world.spawn('gravehold', ENEMY, { x: 24, z: 24 })
		const mine = world.spawn('goldmine', NEUTRAL, { x: 34, z: 24 })
		for (let i = 0; i < 6; i++) world.spawn('tree', NEUTRAL, { x: 14 + i * 1.5, z: 36 })
		const told: string[] = []
		world.events.on(messageSent, ({ player, message }) => player === ENEMY && told.push(message.key))
		world.step()
		return { world, hall, mine, told }
	}
	const order = (world: World, units: { id: number }[], value: object) =>
		world.issue({ type: 'order', player: ENEMY, entities: units.map((unit) => unit.id), order: value as never })

	it('gathers gold at a cursed mine of its own, round it, and lumber with ghouls', async () => {
		const { world, mine, told } = await restless()
		const acolytes = [0, 1, 2].map((i) => world.spawn('acolyte', ENEMY, { x: 28 + i, z: 28 }))
		const ghoul = world.spawn('ghoul', ENEMY, { x: 20, z: 32 })
		// no cursed mine: no gold. And acolytes gather no lumber
		expect(canHarvest(world, acolytes[0], mine)).toBe(false)
		order(world, [acolytes[0]], { type: 'harvest', target: mine.id })
		world.step()
		expect(told).toContain('needsHauntedMine')
		const tree = [...world.entities.values()].find((entity) => entity.def.id === 'tree')!
		expect(canHarvest(world, acolytes[0], tree)).toBe(false)
		// haunted, by an acolyte who is free at once: it goes up on its own
		order(world, [acolytes[0]], { type: 'build', unitType: 'cursedMine', point: mine.pos })
		run(world, 5, () => mine.get(deposit)!.under !== undefined)
		const haunted = world.get(mine.get(deposit)!.under)!
		run(world, 0.5)
		expect(acolytes[0].currentOrder).toBeUndefined()
		run(world, 31, () => haunted.operational)
		expect(haunted.operational).toBe(true)
		// gathered round it, never inside
		const gold = world.player(ENEMY).resources.gold
		const lumber = world.player(ENEMY).resources.lumber
		order(world, acolytes, { type: 'harvest', target: mine.id })
		order(world, [ghoul], { type: 'harvest', target: tree.id })
		run(world, 30)
		expect(acolytes.some((acolyte) => acolyte.hidden)).toBe(false)
		expect(world.player(ENEMY).resources.gold).toBeGreaterThan(gold + 100)
		expect(world.player(ENEMY).resources.lumber).toBeGreaterThan(lumber)
	})

	it('builds on blight, which spreads from its halls and cursed mines, a little at a time; but those go up anywhere', async () => {
		const { world, hall } = await restless()
		const crypt = world.registry.unit('crypt')
		const nearby = { x: 24, z: 31 }
		expect(blighted(world, nearby.x, nearby.z)).toBe(false)
		expect(canPlaceStructure(world, crypt, nearby, ENEMY)).toBe(false)
		expect(canPlaceStructure(world, world.registry.unit('gravehold'), { x: 50, z: 50 }, ENEMY)).toBe(true)
		// a humans' building is none of blight's business
		expect(canPlaceStructure(world, world.registry.unit('farm'), { x: 50, z: 50 }, PLAYER)).toBe(true)
		run(world, 1.5)
		const early = [...Array(64 * 64).keys()].filter((cell) => world.terrain.cellAt('blight', cell % 64, Math.floor(cell / 64)) > 0).length
		run(world, 12)
		const later = [...Array(64 * 64).keys()].filter((cell) => world.terrain.cellAt('blight', cell % 64, Math.floor(cell / 64)) > 0).length
		expect(early).toBeGreaterThan(0)
		expect(later).toBeGreaterThan(early)
		expect(blighted(world, hall.pos.x + BLIGHT_RADIUS + 1, hall.pos.z)).toBe(true)
		expect(blighted(world, hall.pos.x + BLIGHT_RADIUS + 4, hall.pos.z)).toBe(false)
		expect(canPlaceStructure(world, crypt, nearby, ENEMY)).toBe(true)
		// and a save keeps it, and how far it got
		const loaded = await loadWorld(saveWorld(world), { rules: melee })
		expect(blighted(loaded, nearby.x, nearby.z)).toBe(true)
	})

	it('heals its units on blight, and nobody else’s', async () => {
		const { world } = await restless()
		run(world, 12)
		const ghoul = world.spawn('ghoul', ENEMY, { x: 26, z: 30 })
		// out of each other's way, the footman off the blight
		const footman = world.spawn('footman', PLAYER, { x: 56, z: 56 })
		ghoul.health = footman.health = 100
		run(world, 5)
		expect(ghoul.health).toBeGreaterThan(105)
		expect(footman.health).toBeLessThan(103)
	})

	it('heals on blight through world.heal: the healed event is told and the rate holds', async () => {
		const { world } = await restless()
		run(world, 12)
		const ghoul = world.spawn('ghoul', ENEMY, { x: 26, z: 30 })
		ghoul.health = 100
		const told: number[] = []
		world.events.on(healed, ({ target, amount }) => target === ghoul && told.push(amount))
		run(world, 5)
		expect(told.length).toBeGreaterThan(0)
		expect(told.reduce((a, b) => a + b, 0)).toBeCloseTo(ghoul.health - 100, 5)
	})
})

describe('the Restless played by the computer on the Bay (campaign plan AR2)', () => {
	it('a worker gives up on a site over the cliff of the Bay, and the computer never asks for one', async () => {
		const map = structuredClone(melee.maps![0])
		const world = await createWorldFromMap({ map, rules: melee, seed: 1 })
		const player = map.players[0].id
		world.player(player).resources.gold = 500
		// the farm at (30, 24), west of the cliff that runs from (33, 21) down to (26, 31): the computer's choice in the game
		// that showed this, a worker of the base east of it standing at (34.5, 24) for as long as the game went on
		const worker = owned(world, player).find((entity) => entity.def.id === 'peasant')!
		world.issue({ type: 'order', player, entities: [worker.id], order: { type: 'build', unitType: 'farm', point: { x: 30, z: 24 } } })
		run(world, 30, () => worker.orders[0]?.type !== 'build')
		expect(worker.orders[0]?.type, 'the order given up').not.toBe('build')
		expect(owned(world, player).some((entity) => entity.def.id === 'farm')).toBe(false)
		// the rings round the base, all of them: nothing on the far side of it. A spot is one the worker's path reaches
		world.computers.seat(player, { difficulty: 'normal' })
		run(world, 1)
		const brain = brainOf(world, player)!
		const farm = world.registry.unit('farm')
		for (let ordinal = 0; ordinal < 60; ordinal++) {
			const site = brain.plans.build.site(farm, { near: map.players[0].start!, within: 24, ordinal }, 'nearHome')
			if (!site) continue
			const way = world.nav.findPath({ x: worker.pos.x, z: worker.pos.z }, site)!
			expect(dist(way[way.length - 1], site), `a farm at ${site.x}, ${site.z}`).toBeLessThan(3)
		}
		world.dispose()
	}, 60_000)

	it('stands its buildings on blight, then a second hall with a cursed mine on its mine', async () => {
		// the Bay for two, corner against corner: the humans north-west, the Restless south-east
		const map = structuredClone(melee.maps![0])
		map.players = map.players
			.filter((player) => player.id === 1 || player.id === 4)
			.map((player) => (player.id === 4 ? { ...player, race: 'undead' } : player))
		const world = await createWorldFromMap({ map, rules: melee, seed: 1 })
		const [human, undead] = map.players
		world.computers.seat(human.id, { enemyBases: [undead.start!], difficulty: 'normal' })
		world.computers.seat(undead.id, { enemyBases: [human.start!], difficulty: 'normal' })
		const watch = watchComputer(world, undead.id)
		const buildings = () => owned(world, undead.id).filter((entity) => entity.isStructure)
		const finished = (type?: string) => buildings().filter((entity) => entity.operational && (type === undefined || entity.def.id === type))
		// what it starts with: its hall and the cursed mine on its mine
		run(world, 1)
		const start = new Set(buildings().map((entity) => entity.id))
		expect(start.size).toBe(2)
		run(world, 90, () => finished().some((entity) => !start.has(entity.id)))
		const second = finished().find((entity) => !start.has(entity.id))
		expect(second, 'a building of its own by 90 s').toBeDefined()
		expect(blighted(world, second!.pos.x, second!.pos.z)).toBe(true)
		// another hall by a mine it can walk to, and a cursed mine going up on that mine, by eight minutes
		const halls = () => finished().filter((entity) => HALLS.has(entity.def.id))
		const topped = () => {
			const away = halls().filter((hall) => dist(hall.pos, undead.start!) > 20)
			return buildings().some((entity) => entity.def.id === 'cursedMine' && away.some((hall) => dist(hall.pos, entity.pos) < 16))
		}
		run(world, 480 - world.tick / world.tickRate, () => halls().length >= 2 && topped())
		expect(halls().length, 'a second hall by 8 minutes').toBeGreaterThanOrEqual(2)
		expect(topped(), 'a cursed mine on its mine').toBe(true)
		// what it built is the race's, and nothing of it but the halls and the cursed mines off blight
		for (const entity of finished())
			if (!HALLS.has(entity.def.id) && entity.def.id !== 'cursedMine') expect(blighted(world, entity.pos.x, entity.pos.z)).toBe(true)
		watch.assert()
		watch.stop()
		world.dispose()
	}, 120_000)
})
