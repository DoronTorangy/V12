/**
 * Melee showing what the engine has (RV96), a part at a time, each as a player meets it: a tavern on the island of the
 * Bay and in the middle of a generated map, that hires its heroes to whoever has someone there; a stone wall laid in a
 * line by a peasant, and its gate opened and shut by its owner; the blight on the minimap; a goblin shipyard's
 * transport ship carrying footmen across the water; patrol, on the card and in play; veterancy, earned by kills and
 * shown; the ruins of a fallen building, cleared by workers for their lumber; the battle line, fighters in front
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
	buildLineCommand,
	cargo,
	formationPoints,
	give,
	isGroundChanges,
	saveWorld,
	LocalSession,
	statsOf,
	veterancy,
	createMap,
	createRegistry,
	createWorldFromMap,
	generateMap,
	hire,
	MAP_NEUTRAL,
	WATER_DEEP,
	wallGate,
	wallGateCommand
} from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import type { EntityView } from '@v12-engine/client'
import { bayMap } from '#example/games/melee/bay'
import { battleLine } from '#example/games/melee/formations'
import { PLAYER, ENEMY, order, run, testWorld } from './helpers'

describe('the tavern', () => {
	it('cannot be destroyed, and hires out nothing it was not given', async () => {
		const world = await testWorld()
		const tavern = world.spawn('tavern', MAP_NEUTRAL, { x: 20.5, z: 20.5 })
		expect(tavern.def.invulnerable).toBe(true)
		world.spawn('footman', PLAYER, { x: 22, z: 23 })
		expect(hire(world, tavern, 'footman', PLAYER)).toBeUndefined()
		expect(hire(world, tavern, 'paladin', PLAYER)).toBeUndefined()
	})

	it('stands on the Bay’s island, and in the middle of a map made by the generator', () => {
		const bay = bayMap()
		expect(bay.objects.find((object) => object.type === 'tavern')).toMatchObject({ name: 'the island tavern', owner: MAP_NEUTRAL })
		const made = (seed: number) =>
			generateMap(melee.generator!, { seed, width: 96, depth: 96, players: 2, symmetry: 'half' }, createRegistry(melee)).map
		const tavernOf = (seed: number) => made(seed).objects.find((object) => object.type === 'tavern')
		expect(tavernOf(1)).toMatchObject({ x: 48.5, z: 48.5 })
		// none where the middle is water
		expect(made(3).water[48 * 96 + 48]).not.toBe(0)
		expect(tavernOf(3)).toBeUndefined()
	})
})

describe('the stone wall', () => {
	it('is laid in a line by a peasant once there is a barracks, its pieces joined, and stands in the way', async () => {
		const world = await testWorld()
		const peasant = world.spawn('peasant', PLAYER, { x: 6, z: 6 })
		const line = () =>
			world.issue({
				...buildLineCommand.make({ entities: [peasant.id], unitType: 'stoneWall', from: { x: 10, z: 10 }, to: { x: 14, z: 10 } }),
				player: PLAYER
			})
		const walls = () => [...world.entities.values()].filter((entity) => entity.def.id === 'stoneWall')
		// none goes up before a barracks
		line()
		run(world, 10)
		expect(walls()).toHaveLength(0)
		// what was left of the line, stopped
		world.issue({ type: 'stop', entities: [peasant.id], player: PLAYER })
		world.spawn('barracks', PLAYER, { x: 30, z: 30 })
		line()
		run(world, 60, () => peasant.orders.length === 0)
		const pieces = walls().sort((a, b) => a.pos.x - b.pos.x)
		expect(pieces).toHaveLength(5)
		expect(pieces.map((piece) => piece.look)).toEqual(['end', 'straight', 'straight', 'straight', 'end'])
		// a cell of it is taken: nothing walks through
		expect(world.grid.occupantAt(12, 10)).toBe(pieces[2].id)
	})
})

describe('the stone gate', () => {
	it('sits in the wall, its owner opening and shutting it from its card for everyone', async () => {
		const world = await testWorld()
		const pieces = [10.5, 11.5, 15.5, 16.5].map((x) => world.spawn('stoneWall', PLAYER, { x, z: 10.5 }))
		const gate = world.spawn('stoneGate', PLAYER, { x: 13.5, z: 10.5 })
		expect(gate.look).toBe('shut')
		expect(pieces.map((piece) => piece.look)).toEqual(['end', 'straight', 'straight', 'end'])
		// its button, as its owner's card has it from what the rules told the screen
		const card = (open: boolean, own = true) =>
			meleeView.hud?.cardButtons!({
				primary: { id: gate.id, own, def: gate.def, state: { components: { [wallGate.id]: { open } } } },
				selected: [],
				menu: 'root'
			} as never) ?? []
		const button = card(false).find((one) => one.id === 'gate')!
		expect(button.label).toBe('Open')
		expect(card(false, false).find((one) => one.id === 'gate')).toBeUndefined()
		world.issue({ ...(button.command as ReturnType<typeof wallGateCommand.make>), player: PLAYER })
		run(world, 0.2)
		expect(gate.get(wallGate)).toEqual({ open: true })
		expect(gate.look).toBe('open')
		expect(card(true).find((one) => one.id === 'gate')?.label).toBe('Shut')
		// open, a footman stands in its middle; the enemy cannot shut it
		const middle = world.nav.closestPoint({ x: 13.5, z: 10.5 }, 3)!
		expect(Math.hypot(middle.x - 13.5, middle.z - 10.5)).toBeLessThan(0.05)
		world.issue({ ...wallGateCommand.make({ entity: gate.id, open: false }), player: ENEMY })
		run(world, 0.2)
		expect(gate.get(wallGate)?.open).toBe(true)
	})
})

describe('the blight on the minimap', () => {
	it('tints the cells the Restless has spoiled, a row’s run in one', () => {
		const terrain = { width: 16, depth: 8, cells: { blight: new Uint8Array(16 * 8) } }
		for (const x of [4, 5, 6, 9]) terrain.cells.blight[3 * 16 + x] = 1
		const layer = meleeView.hud?.minimap?.layers?.find((one) => one.id === 'blight')
		expect(layer?.at).toBe('ground')
		const drawn: number[][] = []
		const context = { fillRect: (...rect: number[]) => drawn.push(rect), fillStyle: '' }
		layer!.draw(
			context as never,
			{
				size: 16,
				toMap: (x: number, z: number) => ({ x, y: z }),
				scale: { x: 1, y: 1 },
				client: { cellLayers: { terrain } },
				now: 0
			} as never
		)
		expect(drawn).toEqual([
			[4, 3, 3, 1],
			[9, 3, 1, 1]
		])
	})
})

describe('the goblin shipyard and its transport ship', () => {
	it('hires out a ship that comes out onto the water, takes footmen in from the shore and lets them out across', async () => {
		// a river across the map: x 26..40 deep water, land either side, the player's start on the west bank
		const map = createMap({ width: 64, depth: 48, players: 1, game: melee.id })
		map.players[0].start = { x: 8, z: 24 }
		for (let z = 0; z < 48; z++) for (let x = 26; x < 40; x++) map.water[z * 64 + x] = WATER_DEEP
		const world = await createWorldFromMap({ map, rules: melee, seed: 1 })
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const yard = world.spawn('goblinShipyard', MAP_NEUTRAL, { x: 22.5, z: 24.5 })
		const footmen = [0, 1, 2].map((i) => world.spawn('footman', PLAYER, { x: 21, z: 28 + i * 1.5 }))
		// the supply the hall gives, worked out as the world goes
		run(world, 0.2)
		const boat = hire(world, yard, 'transportShip', PLAYER)!
		expect(boat.owner).toBe(PLAYER)
		expect(world.terrain.water[Math.floor(boat.pos.z) * 64 + Math.floor(boat.pos.x)]).toBe(WATER_DEEP)
		// footmen by the shore, told to it: in they get
		for (const footman of footmen) order(world, [footman], { type: 'board', target: boat.id })
		run(world, 15, () => (boat.get(cargo)?.passengers.length ?? 0) === 3)
		expect(boat.get(cargo)!.passengers).toHaveLength(3)
		// across, and out on the far bank
		order(world, [boat], { type: 'unload', point: { x: 44, z: 24 } })
		run(world, 20, () => boat.get(cargo)!.passengers.length === 0)
		for (const footman of footmen) expect(footman.pos.x).toBeGreaterThan(39.5)
	})

	it('stands on the Bay’s shore, one by each side, mirrored', () => {
		const yards = bayMap().objects.filter((object) => object.type === 'goblinShipyard')
		expect(yards.map((yard) => [yard.x, yard.z])).toEqual([
			[62.5, 54.5],
			[129.5, 54.5],
			[62.5, 137.5],
			[129.5, 137.5]
		])
	})
})

describe('patrol', () => {
	it('is on the card of every unit of melee with an attack, at its place, and goes back and forth in play', async () => {
		const cards = JSON.parse(readFileSync(new URL('./cards/melee.json', import.meta.url), 'utf8')) as Record<
			string,
			{ root?: Record<string, number> }
		>
		for (const def of melee.units.filter((unit) => unit.kind === 'unit' && unit.attacks?.length && !unit.ignored))
			expect(cards[def.id]?.root?.patrol, def.id).toBe(6)
		const world = await testWorld()
		const footman = world.spawn('footman', PLAYER, { x: 10, z: 10 })
		order(world, [footman], { type: 'patrol', point: { x: 20, z: 10 } })
		run(world, 10, () => footman.pos.x > 19)
		expect(footman.pos.x).toBeGreaterThan(19)
		// and back to where it set out from, still patrolling
		run(world, 10, () => footman.pos.x < 11)
		expect(footman.pos.x).toBeLessThan(11)
		expect(footman.orders[0]?.type).toBe('patrol')
	})
})

describe('veterancy', () => {
	it('is earned by a unit’s kills: a rank, more damage, and the rank among its stats on the screen', async () => {
		const world = await testWorld()
		const footman = world.spawn('footman', PLAYER, { x: 10, z: 10 })
		const damage = statsOf(world, footman).attackDamage
		// gnolls brought low, one after another, each killed by the footman
		for (let i = 0; i < 12 && (footman.get(veterancy)?.rank ?? 0) === 0; i++) {
			const gnoll = world.spawn('gnoll', ENEMY, { x: 11, z: 10 })
			gnoll.health = 1
			order(world, [footman], { type: 'attack', target: gnoll.id })
			run(world, 3, () => !gnoll.alive)
		}
		expect(footman.get(veterancy)?.rank).toBe(1)
		expect(statsOf(world, footman).attackDamage).toBeGreaterThan(damage)
		// on the screen: its rank, as the snapshot tells it, among its stats by name
		const told = new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === footman.id)!
		const lines = meleeView.hud?.stats!({ state: told } as unknown as EntityView, [])
		expect(lines).toMatchObject([{ id: 'rank', value: 'Veteran ✦' }])
		// and the word over it as it is reached
		expect(meleeView.hud?.floats?.['core.rankedUp']).toMatchObject({ text: '{name}!' })
	})
})

describe('the ruins of a fallen building', () => {
	it('are left where it stood, of its size, block the way, and are cleared by workers for their lumber', async () => {
		const world = await testWorld()
		const farm = world.spawn('farm', ENEMY, { x: 20, z: 20 })
		const at = { x: farm.pos.x, z: farm.pos.z }
		world.kill(farm)
		run(world, 3)
		const ruins = [...world.entities.values()].find((entity) => entity.def.id === `ruins${Math.max(farm.def.footprint!.w, farm.def.footprint!.d)}`)!
		expect(ruins.pos).toMatchObject(at)
		expect(world.grid.occupantAt(Math.floor(at.x), Math.floor(at.z))).toBe(ruins.id)
		// a peasant clears them, and the lumber is the player's
		world.spawn('townhall', PLAYER, { x: 30, z: 20 })
		const peasant = world.spawn('peasant', PLAYER, { x: 24, z: 20 })
		const lumber = world.player(PLAYER).resources.lumber
		order(world, [peasant], { type: 'harvest', target: ruins.id })
		run(world, 20)
		expect(world.player(PLAYER).resources.lumber).toBeGreaterThan(lumber)
		// a wall's piece leaves none
		const lying = () => [...world.entities.values()].filter((entity) => entity.alive && entity.def.id.startsWith('ruins')).length
		const before = lying()
		const piece = world.spawn('stoneWall', ENEMY, { x: 6.5, z: 6.5 })
		world.kill(piece)
		run(world, 3)
		expect(lying()).toBe(before)
	})

	it('taken away, leave nothing: ruins are no building to leave ruins of their own', async () => {
		const world = await testWorld()
		const farm = world.spawn('farm', ENEMY, { x: 20, z: 20 })
		world.kill(farm)
		run(world, 3)
		const ruins = [...world.entities.values()].find((entity) => entity.alive && entity.def.id.startsWith('ruins'))!
		world.kill(ruins)
		run(world, 3)
		expect([...world.entities.values()].filter((entity) => entity.alive && entity.def.id.startsWith('ruins'))).toHaveLength(0)
	})
})

describe('the battle line', () => {
	it('is one of melee’s formations, and stands an army with its fighters in front and its casters at the back', async () => {
		expect(
			createRegistry(melee)
				.formations.all()
				.map((formation) => formation.id)
		).toContain('battleLine')
		const world = await testWorld()
		const army = [
			...[0, 1, 2].map((i) => world.spawn('priest', PLAYER, { x: 10 + i, z: 30 })),
			...[0, 1, 2].map((i) => world.spawn('rifleman', PLAYER, { x: 10 + i, z: 28 })),
			...[0, 1, 2].map((i) => world.spawn('footman', PLAYER, { x: 10 + i, z: 26 }))
		]
		// marched east, the line across the way: the places it gives, a row of each kind, the fighters' in front
		const points = formationPoints(world, army, { x: 40, z: 28 }, battleLine)
		const east = (id: string) => {
			const of = army.filter((unit) => unit.def.id === id)
			return of.reduce((sum, unit) => sum + points.get(unit.id)!.x, 0) / of.length
		}
		expect(east('footman') - east('rifleman')).toBeGreaterThan(1)
		expect(east('rifleman') - east('priest')).toBeGreaterThan(1)
		// and an order with it sends them there
		world.issue({
			type: 'order',
			player: PLAYER,
			entities: army.map((unit) => unit.id),
			order: { type: 'move', point: { x: 40, z: 28 }, formation: 'battleLine' }
		})
		run(world, 20)
		const footmen = army.filter((unit) => unit.def.id === 'footman')
		const priests = army.filter((unit) => unit.def.id === 'priest')
		expect(Math.min(...footmen.map((unit) => unit.pos.x))).toBeGreaterThan(Math.min(...priests.map((unit) => unit.pos.x)))
	})
})

describe('trading', () => {
	it('lets allies of a Bay played two against two send each other gold and lumber, whole, and nobody else', async () => {
		// the teams a lobby chose (a world on the Bay takes a few seconds to make): 1 and 2 against 3 and 4
		const world = await createWorldFromMap({ map: bayMap(), rules: melee, seed: 1, teams: { 1: 1, 2: 1, 3: 2, 4: 2 } })
		expect(world.settings.economy.tradeTax).toBe(0)
		const purse = (player: number) => ({ ...world.player(player).resources })
		const [one, two] = [purse(1), purse(2)]
		give(world, 1, 2, 'gold', 200)
		give(world, 1, 2, 'lumber', 100)
		expect(purse(1)).toMatchObject({ gold: one.gold - 200, lumber: one.lumber - 100 })
		expect(purse(2)).toMatchObject({ gold: two.gold + 200, lumber: two.lumber + 100 })
		// to the other team: nothing goes
		const three = purse(3)
		give(world, 1, 3, 'gold', 100)
		expect(purse(3)).toEqual(three)
		expect(purse(1).gold).toBe(one.gold - 200)
	}, 30000)
})

describe('its maps', () => {
	// a world on the Bay takes a few seconds to make
	it('ships the Bay: a save of a game on it names the map and keeps only what changed of its ground', async () => {
		const bay = bayMap()
		expect(melee.maps?.map((map) => map.name)).toEqual([bay.name])
		const world = await createWorldFromMap({ map: bay, rules: melee, seed: 1 })
		const ground = saveWorld(world).terrain
		expect(isGroundChanges(ground) && ground.map).toBe(bay.name)
	}, 30000)
})

describe('its title menu', () => {
	it('plays melee on the Bay from Play, the computer at the other starts, not the dev sandbox', async () => {
		const { titleMenu } = await import('#example/scenes/title')
		const { scenes } = await import('#example/scenes/index')
		const { seatComputers } = await import('#example/scenes/seats')
		const play = titleMenu.buttons?.find((button) => button.label === 'Play')
		expect(play && 'scene' in play && play.scene).toEqual({ id: 'bay' })
		expect(scenes.find('bay')?.name).toBe('Melee on the Bay')
		// what the scene does as the game starts: the computer at every start but the player's
		const bay = melee.maps![0]
		const world = await createWorldFromMap({ map: structuredClone(bay), rules: melee, seed: 1 })
		seatComputers(world, { map: bay, player: 1 })
		expect(world.computers.list()).toEqual([2, 3, 4])
	}, 30000)
})
