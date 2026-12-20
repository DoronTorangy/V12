/**
 * Hot reload (64): a new version of a world's game taken while it runs (`reloadGame`), as its files are saved in the
 * dev server: its definitions and the code of what they do, its units taking their types as they are now, what
 * `world.redefine` changed staying over them; and a game's module made the new one in place (`hotRules`)
 */
import { describe, expect, it } from 'vitest'
import {
	gameReloaded,
	type AbilityDef,
	composeGame,
	type ModDef,
	type Rules,
	hotMod,
	hotRules,
	isMadeOf,
	LocalSession,
	onNewGameVersion,
	onNewModVersion,
	recompose,
	reloadGame
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const fixture = fixtureGame()
const SUPPLY_HEALTH = fixture.units.find((def) => def.id === 'supply')!.stats.health

/** The fixture with its supply's health and an ability's cooldown as a newer version has them */
const newer = (health: number): Rules => ({
	...fixture,
	units: fixture.units.map((def) => (def.id === 'supply' ? { ...def, stats: { ...def.stats, health } } : def)),
	abilities: (fixture.abilities ?? []).map((def: AbilityDef) => (def.id === 'heal' ? { ...def, cooldown: 1 } : def))
})

describe('hot reload', () => {
	it('puts a new version of the game into a world while it runs, its units taking it, what was redefined over it', async () => {
		const world = await testWorld(fixture)
		const supply = world.spawn('supply', PLAYER, { x: 20, z: 20 })
		supply.health -= 100
		const heard: string[] = []
		world.events.on(gameReloaded, ({ game }) => heard.push(game))
		reloadGame(world, newer(800))
		expect(world.registry.unit('supply').stats.health).toBe(800)
		expect(world.registry.ability('heal').cooldown).toBe(1)
		// as much lost as before
		expect(supply.maxHealth).toBe(800)
		expect(supply.health).toBe(700)
		expect(heard).toEqual(['fixture'])
		// what was changed while it ran stays over the next version
		world.redefine('units', 'supply', { name: 'Tall Supply' })
		reloadGame(world, newer(900))
		expect(world.registry.unit('supply')).toMatchObject({ name: 'Tall Supply', stats: { health: 900 } })
		// the module given as it was
		expect(fixture.units.find((def) => def.id === 'supply')?.stats.health).toBe(SUPPLY_HEALTH)
		expect(() => reloadGame(world, { ...fixture, id: 'other' })).toThrow(/plays "fixture"/)
	})

	it('runs the new version’s onReload, and says it to the rules and to every screen', async () => {
		const world = await testWorld(fixture)
		const session = new LocalSession(world, PLAYER)
		session.snapshot()
		const reloaded: number[] = []
		reloadGame(world, { ...newer(700), onReload: (at) => void reloaded.push(at.tick) })
		expect(reloaded).toEqual([world.tick])
		// to the screen: what GameView.on hears
		expect(session.snapshot().events).toContainEqual({ type: 'game', event: 'core.gameReloaded', payload: { game: 'fixture' } })
		// one that throws is said, and the rest is taken
		reloadGame(world, {
			...newer(650),
			onReload: () => {
				throw new Error('no')
			}
		})
		expect(world.registry.unit('supply').stats.health).toBe(650)
	})

	it('makes a game played with mods again of its base and mods as they are now', () => {
		const base: Rules = {
			id: 'g',
			name: 'Base',
			units: [{ id: 'knight', name: 'Knight', kind: 'unit', radius: 0.5, sight: 8, stats: { health: 100 } }]
		}
		const tougher: ModDef = {
			id: 'tougher',
			version: '1.0.0',
			apply: (game) => game.units.override('knight', (def) => ({ ...def, stats: { ...def.stats, health: def.stats.health * 2 } }))
		}
		const named: ModDef = { id: 'named', version: '1.0.0', apply: (game) => game.units.override('knight', (def) => ({ ...def, name: 'Sir' })) }
		const played = composeGame(composeGame(base, [tougher]), [named])
		expect(played.id).toBe('g+tougher+named')
		expect(isMadeOf(played, base) && isMadeOf(played, tougher) && isMadeOf(played, named)).toBe(true)
		expect(isMadeOf(base, tougher)).toBe(false)
		// the base and a mod saved: made again of them, the same game by its id, the mods over the new base
		let invalidated = 0
		const hot = { invalidate: () => void invalidated++ }
		const heard: string[] = []
		const stop = onNewModVersion((mod) => heard.push(mod.id))
		hotRules(hot, base, { ...base, units: [{ ...base.units[0], stats: { health: 300 } }] })
		hotMod(hot, tougher, { ...tougher, apply: tougher.apply })
		const again = recompose(played)
		expect(again.id).toBe('g+tougher+named')
		expect(again.units[0]).toMatchObject({ name: 'Sir', stats: { health: 600 } })
		expect(heard).toEqual(['tougher'])
		// another mod by the name, or none: the page loads again
		hotMod(hot, tougher, { ...tougher, id: 'other' })
		expect(invalidated).toBe(1)
		expect(recompose(base)).toBe(base)
		stop()
	})

	it('makes a game’s module the new one in place as it is saved, and tells who listens', () => {
		const current: Rules = { id: 'g', name: 'Old', units: [] }
		let invalidated = 0
		const hot = { invalidate: () => void invalidated++ }
		const told: string[] = []
		const stop = onNewGameVersion((game) => told.push(game.name))
		hotRules(hot, current, { id: 'g', name: 'New', units: [] })
		expect(current.name).toBe('New')
		expect(told).toEqual(['New'])
		// another game, or none: the page loads again
		hotRules(hot, current, { id: 'other', name: 'x', units: [] })
		hotRules(hot, current, undefined)
		expect(invalidated).toBe(2)
		expect(current.name).toBe('New')
		stop()
	})

	it('loads the page again, saying why, for a change to what a running world keeps: its systems, hooks, components, resources', () => {
		const system = (world: unknown) => ({ name: 'tally', phase: 'late' as const, update: () => void world })
		const current: Rules = { id: 'g', name: 'Old', units: [], systems: [system], resources: [{ id: 'gold', name: 'Gold' }] }
		const reasons: (string | undefined)[] = []
		const hot = { invalidate: (message?: string) => void reasons.push(message) }
		const told: string[] = []
		const stop = onNewGameVersion((game) => told.push(game.name))
		// the same code evaluated again (a new function of the same source), and its data the same: taken
		const again = (world: unknown) => ({ name: 'tally', phase: 'late' as const, update: () => void world })
		hotRules(hot, current, { ...current, name: 'New', systems: [again], resources: [{ id: 'gold', name: 'Gold' }] })
		expect(told).toEqual(['New'])
		expect(reasons).toEqual([])
		// a system of other code, a resource more: not taken, and why
		const other = (world: unknown) => ({ name: 'tally', phase: 'late' as const, update: () => void [world] })
		hotRules(hot, current, {
			...current,
			name: 'Newer',
			systems: [other],
			resources: [
				{ id: 'gold', name: 'Gold' },
				{ id: 'wood', name: 'Wood' }
			]
		})
		expect(reasons).toEqual(['g: its systems, resources changed, which a running game does not take'])
		expect(current.name).toBe('New')
		expect(told).toEqual(['New'])
		stop()
	})
})
