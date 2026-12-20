/**
 * Heroes, camps and shops are a pack a game opts into (`heroesPack`, `Rules.packs`): with it a hero's type makes a
 * hero that earns levels and stays when it falls, its commands are taken and its numbers are the pack's; without it
 * the game pays nothing for any of it, in its systems, its commands, its hooks, its saves or what its players are told
 */
import {
	composeGame,
	defineHook,
	type ModDef,
	type Rules,
	grantXp,
	hasPack,
	HEROES,
	type HeroesPack,
	heroOf,
	heroState,
	LocalSession,
	saveWorld,
	type UnitTypeDef,
	heroesPack
} from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const knight: UnitTypeDef = { id: 'knight', name: 'Knight', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 3 }, sight: 8 }
const champion: UnitTypeDef = { ...knight, id: 'champion', name: 'Champion', hero: { growth: { stats: { health: 10 } }, learns: [] } }
const plain: Rules = { id: 'pack-test', name: 'Pack', units: [knight, champion], victory: null }
const heroic: Rules = { ...plain, packs: [heroesPack({ maxHeroLevel: 4, xpForLevel: (level) => (level - 1) * 10 })] }

describe('the heroes pack', () => {
	it('makes a hero of a hero’s type, by its own numbers, and keeps it when it falls', async () => {
		const world = await testWorld(heroic)
		const hero = world.spawn('champion', 1, { x: 10, z: 10 })
		expect(heroOf(hero)).toEqual({ level: 1, xp: 0, points: 1 })
		expect(world.settings.heroes).toMatchObject({ maxHeroLevel: 4, maxHeroes: 3 })
		grantXp(world, hero, 1000)
		expect(heroOf(hero)!.level).toBe(4)
		world.kill(hero)
		world.step()
		expect(world.entities.has(hero.id)).toBe(true)
		expect([...world.index.with(heroState, 1)]).toEqual([hero])
		expect(world.registry.command('learn')).toBeDefined()
		expect(world.systems.some((system) => system.name === 'campRespawn')).toBe(true)
		world.dispose()
	})

	it('lets a game have heroes fall for good, and do without one of its commands', async () => {
		const forGood = defineHook({ hook: 'fallenHero', id: 'test.forGood', priority: 1, run: (_world, event) => void (event.stays = false) })
		const world = await testWorld({ ...heroic, hooks: [forGood], withoutCommands: ['sell'] })
		const hero = world.spawn('champion', 1, { x: 10, z: 10 })
		world.kill(hero)
		world.step()
		expect(world.entities.has(hero.id)).toBe(false)
		expect(world.registry.command('sell')).toBeUndefined()
		expect(world.registry.command('buy')).toBeDefined()
		world.dispose()
	})

	it('is changed by a mod, as the rest of a game is', () => {
		const more: ModDef = {
			id: 'more-heroes',
			name: 'More heroes',
			version: '1.0.0',
			apply(game) {
				game.packs.override(HEROES, (pack) => heroesPack({ ...(pack as HeroesPack).options, maxHeroes: 5 }))
			}
		}
		const game = composeGame(heroic, [more])
		expect(hasPack(game, HEROES)).toBe(true)
		expect((game.packs![0] as HeroesPack).options).toMatchObject({ maxHeroes: 5, maxHeroLevel: 4 })
		expect(hasPack(plain, HEROES)).toBe(false)
		expect(() => heroesPack({ maxHero: 1 } as never)).toThrow(/maxHero/)
	})
})

describe('a game without heroes', () => {
	it('makes no hero of a hero’s type, takes none of the commands, runs none of it, and lets the fallen go', async () => {
		const world = await testWorld(plain)
		const unit = world.spawn('champion', 1, { x: 10, z: 10 })
		expect(unit.has(heroState)).toBe(false)
		for (const type of ['buy', 'hire', 'sell', 'learn', 'revive']) expect(world.registry.command(type)).toBeUndefined()
		expect(world.systems.some((system) => system.name === 'campRespawn')).toBe(false)
		expect(world.hooks.has('made')).toBe(false)
		expect(world.hooks.has('fallenHero')).toBe(false)
		world.kill(unit)
		world.step()
		expect(world.entities.has(unit.id)).toBe(false)
		world.dispose()
	})

	it('sends and saves for a hero’s type no more than for a type that is none', async () => {
		const told = async (game: Rules) => {
			const world = await testWorld(game, { seed: 4 })
			world.spawn('champion', 1, { x: 10, z: 10 })
			world.spawn('knight', 2, { x: 14, z: 10 })
			world.step()
			const snapshot = JSON.stringify(new LocalSession(world, 1).snapshot())
			const { hash: _hash, ...save } = saveWorld(world)
			world.dispose()
			return { snapshot, save: JSON.stringify(save) }
		}
		const noHero = { ...plain, units: [knight, { ...champion, hero: undefined }] }
		const [without, none, withPack] = [await told(plain), await told(noHero), await told(heroic)]
		expect(without.snapshot).toBe(none.snapshot)
		expect(without.save).toBe(none.save)
		// the pack's hero is told and kept: what the game without it saves
		expect(withPack.snapshot.length).toBeGreaterThan(without.snapshot.length)
		expect(withPack.save.length).toBeGreaterThan(without.save.length)
	})
})
