/**
 * Hidden in a bush (features-plan G2): who stands in a layer of cells that hides is seen by another team only from the
 * same patch of it or from close by, for a moment when it attacks, and by what detects; what the rules, the computer
 * and each player's snapshots see goes by it
 */
import { describe, expect, it } from 'vitest'
import { createWorld, defineCellLayer, type Rules, LocalSession, patchAt, concealmentPack, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** The fixture game with a layer of bushes painted on the ground, and nothing else said of it */
const withBushes = (): Rules => ({
	...fixtureGame(),
	units: [
		...fixtureGame().units,
		{ id: 'flyer', name: 'Flyer', kind: 'unit', radius: 0.6, flying: true, stats: { health: 200, moveSpeed: 5 }, sight: 12 }
	],
	cellLayers: [defineCellLayer({ id: 'bush', name: 'Bushes' })]
})
/** Who stands in the bushes is seen only from the same bush, or from close by */
/** The fixture's bushes, with what is hidden in them as `options` says */
const concealed = (options: Parameters<typeof concealmentPack>[0]): Rules => {
	const bushes = withBushes()
	return { ...bushes, packs: [...bushes.packs!, concealmentPack(options)] }
}
const game = concealed({ layer: 'bush' })

/** A patch of bush: the cells of a rectangle, in cells */
function bush(world: World, x: number, z: number, width: number, depth: number): void {
	world.setCells('bush', { kind: 'rect', x: x + width / 2, z: z + depth / 2, width, depth }, 1)
}

describe('a bush', () => {
	it('hides who stands in it from another team, unless it is close by or in the same bush', async () => {
		const world = await testWorld(game, { size: 64 })
		bush(world, 20, 20, 6, 6)
		const hidden = world.spawn('soldier', ENEMY, { x: 23, z: 23 })
		const watcher = world.spawn('soldier', PLAYER, { x: 30, z: 23 })
		run(world, 0.2)
		// the watcher sees the place: not who is in the bush
		expect(world.fog.isVisible(1, 23, 23)).toBe(true)
		expect(world.isVisibleTo(hidden, 1)).toBe(false)
		// its own team sees it, of course
		expect(world.isVisibleTo(hidden, 2)).toBe(true)
		// close by
		world.place(watcher, { x: 24.8, z: 23 })
		run(world, 0.1)
		expect(world.isVisibleTo(hidden, 1)).toBe(true)
		// in the same bush, across it
		world.place(watcher, { x: 20.5, z: 20.5 })
		world.place(hidden, { x: 25.5, z: 25.5 })
		run(world, 0.1)
		expect(world.isVisibleTo(hidden, 1)).toBe(true)
		// out of it again
		world.place(watcher, { x: 32, z: 23 })
		run(world, 0.1)
		expect(world.isVisibleTo(hidden, 1)).toBe(false)
		// and the watcher in the bush is hidden from the other team in turn: but not from the one in the same bush
		world.place(watcher, { x: 21.5, z: 21.5 })
		run(world, 0.1)
		expect(world.isVisibleTo(watcher, 2)).toBe(true)
	})

	it('of another patch is another bush: who is in one does not see into the other', async () => {
		const world = await testWorld(game, { size: 64 })
		bush(world, 10, 20, 4, 4)
		bush(world, 18, 20, 4, 4)
		expect(patchAt(world, 'bush', 11, 21)).not.toBe(patchAt(world, 'bush', 19, 21))
		const hidden = world.spawn('soldier', ENEMY, { x: 20, z: 22 })
		world.spawn('soldier', PLAYER, { x: 11, z: 22 })
		run(world, 0.2)
		expect(world.isVisibleTo(hidden, 1)).toBe(false)
		// joined: one bush
		bush(world, 14, 21, 4, 1)
		run(world, 0.1)
		expect(patchAt(world, 'bush', 11, 21)).toBe(patchAt(world, 'bush', 19, 21))
		expect(world.isVisibleTo(hidden, 1)).toBe(true)
	})

	it('does not hide what flies, nor buildings', async () => {
		const world = await testWorld(game, { size: 64 })
		bush(world, 20, 20, 8, 8)
		const flyer = world.spawn('flyer', ENEMY, { x: 23, z: 23 })
		const supply = world.spawn('supply', ENEMY, { x: 24, z: 26 })
		world.spawn('soldier', PLAYER, { x: 32, z: 24 })
		run(world, 0.2)
		expect(world.isVisibleTo(flyer, 1)).toBe(true)
		expect(world.isVisibleTo(supply, 1)).toBe(true)
	})

	it('is not attacked into from outside', async () => {
		const world = await testWorld(game, { size: 64 })
		bush(world, 20, 20, 6, 6)
		const hidden = world.spawn('soldier', ENEMY, { x: 24, z: 23 })
		order(world, [hidden], { type: 'hold' })
		// a archer of the player's in reach of it, which would shoot what it saw
		world.spawn('archer', PLAYER, { x: 30, z: 23 })
		run(world, 2)
		expect(hidden.health).toBe(hidden.maxHealth)
	})

	it('gives away who attacks from it, to whom it hit, for a moment', async () => {
		const world = await testWorld(game, { size: 64 })
		bush(world, 20, 20, 6, 6)
		const hidden = world.spawn('archer', ENEMY, { x: 24, z: 23 })
		const watcher = world.spawn('soldier', PLAYER, { x: 31, z: 23 })
		order(world, [watcher], { type: 'hold' })
		expect(world.isVisibleTo(hidden, 1)).toBe(false)
		run(world, 3, () => watcher.health < watcher.maxHealth)
		expect(watcher.health).toBeLessThan(watcher.maxHealth)
		// still in the bush, and seen
		expect(world.terrain.cellAt('bush', hidden.pos.x, hidden.pos.z)).toBe(1)
		expect(world.isVisibleTo(hidden, 1)).toBe(true)
	})

	it('is what a player is told: not in the snapshot of the team outside', async () => {
		const world = await testWorld(game, { size: 64 })
		bush(world, 20, 20, 6, 6)
		const hidden = world.spawn('soldier', ENEMY, { x: 23, z: 23 })
		world.spawn('soldier', PLAYER, { x: 30, z: 23 })
		const session = new LocalSession(world, PLAYER)
		const ids = () =>
			session
				.update(0.2)
				.at(-1)!
				.entities.map((entity) => entity.id)
		world.step()
		expect(ids()).not.toContain(hidden.id)
		world.place(hidden, { x: 30, z: 26 })
		expect(ids()).toContain(hidden.id)
	})

	it('is a game’s to say: what hides, how near sees in, and who sees anyway', async () => {
		const world = await createWorld({
			terrain: flatTerrain(64),
			// the fixture's bushes with this rule
			rules: concealed({
				layer: 'bush',
				reach: 6,
				hides: (_world, entity) => entity.def.id !== 'hero',
				seenBy: (_world, entity) => entity.health < entity.maxHealth / 2
			}),
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		bush(world, 20, 20, 6, 6)
		const soldier = world.spawn('soldier', ENEMY, { x: 21, z: 23 })
		const hero = world.spawn('hero', ENEMY, { x: 21, z: 21 })
		world.spawn('soldier', PLAYER, { x: 31, z: 23 })
		run(world, 0.2)
		expect(world.isVisibleTo(soldier, 1)).toBe(false)
		expect(world.isVisibleTo(hero, 1)).toBe(true)
		soldier.health = soldier.maxHealth / 4
		expect(world.isVisibleTo(soldier, 1)).toBe(true)
		soldier.health = soldier.maxHealth
		// a wider reach
		world.place(soldier, { x: 25.5, z: 23 })
		expect(world.isVisibleTo(soldier, 1)).toBe(true)
	})
})

describe('a hidden unit moving in a bush (`rustle`)', () => {
	/** The fixture's bushes with the rule as given here */
	const worldWith = (rustle: Parameters<typeof concealmentPack>[0]['rustle']) =>
		createWorld({
			terrain: flatTerrain(64),
			rules: concealed({ layer: 'bush', rustle }),
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
	/** The rustles the player is told of while the hidden soldier walks through the bush, and whether it was seen */
	const walk = async (rustle: Parameters<typeof worldWith>[0]) => {
		const world = await worldWith(rustle)
		bush(world, 20, 20, 12, 6)
		const hidden = world.spawn('soldier', ENEMY, { x: 17, z: 23 })
		world.spawn('soldier', PLAYER, { x: 26, z: 31 })
		const session = new LocalSession(world, PLAYER)
		const told: { x: number; z: number; entered?: boolean }[] = []
		let seen = false
		order(world, [hidden], { type: 'move', point: { x: 29, z: 23 } })
		for (let i = 0; i < 40; i++) {
			world.step()
			for (const snapshot of session.update(world.dt)) {
				for (const event of snapshot.events) if (event.type === 'rustle') told.push(event)
				if (snapshot.entities.some((entity) => entity.id === hidden.id && entity.x > 21 && entity.x < 29)) seen = true
			}
		}
		session.dispose()
		return { told, seen }
	}

	it('shakes nothing on the screens that do not see it, unless the game says so', async () => {
		const { told, seen } = await walk(undefined)
		expect(seen).toBe(false)
		expect(told).toEqual([])
	})

	it('is told where it moves, not who: stepping in at once, then every 0.3 s', async () => {
		const { told, seen } = await walk(true)
		expect(seen).toBe(false)
		expect(told[0]).toMatchObject({ entered: true })
		expect(told.length).toBeGreaterThan(3)
		expect(told.length).toBeLessThan(14)
		for (const event of told) {
			expect(event.x).toBeGreaterThan(19.5)
			expect(event).not.toHaveProperty('id')
		}
	})

	it('is the game’s to say, team by team', async () => {
		expect((await walk(() => false)).told).toEqual([])
		expect((await walk((_world, _entity, team) => team === 1)).told.length).toBeGreaterThan(3)
	})
})

describe('hiding in a bush, and the same game twice', () => {
	it('plays out the same whether anyone asks what each side sees between the ticks or not', async () => {
		const play = async (asking: boolean) => {
			const world = await testWorld(game, { size: 64 })
			bush(world, 20, 20, 8, 8)
			for (let i = 0; i < 6; i++) {
				world.spawn('soldier', PLAYER, { x: 16 + i, z: 24 })
				world.spawn('archer', ENEMY, { x: 22 + (i % 3), z: 22 + Math.floor(i / 3) * 2 })
			}
			for (const unit of [...world.entities.values()].filter((entity) => entity.owner === PLAYER))
				order(world, [unit], { type: 'attackMove', point: { x: 40, z: 24 } })
			for (let i = 0; i < 30 * 20; i++) {
				world.step()
				// what a player's snapshot asks of every entity, between two ticks
				if (asking) for (const entity of world.entities.values()) for (const team of [1, 2]) world.isVisibleTo(entity, team)
			}
			return [...world.entities.values()].map((entity) => `${entity.id}:${entity.alive}:${entity.health.toFixed(3)}:${entity.pos.x.toFixed(3)}`).join(',')
		}
		expect(await play(true)).toBe(await play(false))
	})
})
