/**
 * Hiring: a place that hires out units, a tavern's heroes or a dock's boats, to whoever has someone there and pays
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createMap, createWorldFromMap, heroesPack, type Rules, hire, hireCommand, MAP_NEUTRAL, type UnitTypeDef, WATER_DEEP } from '@v12-engine/engine'
import { fixtureGame, run } from '@v12-engine/engine/testing'

const boat: UnitTypeDef = {
	id: 'boat',
	name: 'Boat',
	kind: 'unit',
	radius: 0.9,
	naval: true,
	stats: { health: 300, moveSpeed: 6 },
	sight: 8,
	cost: { gold: 100 }
}
const dock: UnitTypeDef = {
	id: 'dock',
	name: 'Dock',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000 },
	sight: 6,
	hires: ['boat', 'hero']
}
const fixture = fixtureGame()
const game: Rules = { ...fixture, units: [...fixture.units, boat, dock] }

/** A dock by a river (deep water from x 30), and the player's soldier far off */
async function riverside() {
	const map = createMap({ width: 64, depth: 48, players: 1 })
	for (let z = 0; z < 48; z++) for (let x = 30; x < 44; x++) map.water[z * 64 + x] = WATER_DEEP
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	world.player(1).resources.gold = 2000
	const place = world.spawn('dock', MAP_NEUTRAL, { x: 26, z: 24 })
	world.spawn('soldier', 1, { x: 6, z: 6 })
	return { world, place }
}

describe('hiring', () => {
	it('needs someone of the player there, takes what it costs, and makes the unit next to the place, a boat on the water', async () => {
		const { world, place } = await riverside()
		const said: string[] = []
		world.events.on(messageSent, ({ message }) => said.push(message.key))
		expect(hire(world, place, 'boat', 1)).toBeUndefined()
		expect(said).toContain('unitAtShop')

		world.spawn('soldier', 1, { x: 24, z: 24 })
		const gold = world.player(1).resources.gold
		const ship = hire(world, place, 'boat', 1)!
		expect(ship.owner).toBe(1)
		expect(world.player(1).resources.gold).toBe(gold - 100)
		expect(world.terrain.water[Math.floor(ship.pos.z) * 64 + Math.floor(ship.pos.x)]).toBe(WATER_DEEP)
	})

	it('hires a hero once, and only what the place hires out; by command too', async () => {
		const { world, place } = await riverside()
		world.spawn('soldier', 1, { x: 24, z: 24 })
		// seen first: a command names only what the player knows of
		run(world, 0.2)
		world.issue({ ...hireCommand.make({ shop: place.id, unit: 'hero' }), player: 1 })
		run(world, 0.1)
		expect([...world.entities.values()].filter((entity) => entity.def.id === 'hero' && entity.owner === 1)).toHaveLength(1)
		expect(hire(world, place, 'hero', 1)).toBeUndefined()
		expect(hire(world, place, 'soldier', 1)).toBeUndefined()
	})

	it('hires no more heroes than a player may have (HeroSettings.maxHeroes), a tavern of heroes as much as an altar', async () => {
		const scout = { ...fixture.units.find((def) => def.id === 'hero')!, id: 'scout', name: 'Scout' }
		const tavern = { ...dock, id: 'tavern', hires: ['hero', 'scout'] }
		const rules: Rules = { ...game, units: [...game.units, scout, tavern], packs: [heroesPack({ maxHeroes: 1 })] }
		const world = await createWorldFromMap({ map: createMap({ width: 48, depth: 48, players: 1 }), rules, seed: 1 })
		world.player(1).resources.gold = 5000
		const place = world.spawn('tavern', MAP_NEUTRAL, { x: 20, z: 20 })
		world.spawn('soldier', 1, { x: 18, z: 18 })
		const said: string[] = []
		world.events.on(messageSent, ({ message }) => said.push(message.key))
		expect(hire(world, place, 'hero', 1)?.def.id).toBe('hero')
		expect(hire(world, place, 'scout', 1)).toBeUndefined()
		expect(said).toContain('tooManyHeroes')
	})
})
