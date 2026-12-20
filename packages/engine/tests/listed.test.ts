/**
 * One way to register what a game defines (L26): its components and events are listed in the game, as its timers and
 * listeners are, where they registered themselves for the whole process when their file was loaded. A world knows who
 * is told which from its own game, and the engine's own from the engine's list; one used without being listed is an
 * error (E15: that melee lists all of its own is the example's `listed.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import {
	composeGame,
	createWorld,
	defineComponent,
	defineEvent,
	type ModDef,
	type Rules,
	LocalSession,
	UnlistedError,
	type World
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const PLAYER = 1

const badge = defineComponent<string>({ id: 'listing.badge', replicate: 'everyone' })
const score = defineComponent<number>({ id: 'listing.score', default: () => 0 })
const cheered = defineEvent<{ by: number }>({ id: 'listing.cheered', replicate: 'everyone' })

const players = [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] }]
const worldOf = (game: Rules, options: { components?: typeof badge[] } = {}) =>
	createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players, ...options })

/** What the player's screen is told of a unit's components, and of the game's own events, after a tick */
function screen(world: World, unit: number) {
	const session = new LocalSession(world, PLAYER)
	world.events.emit(cheered, { by: PLAYER })
	world.step()
	const snapshot = session.snapshot()
	return {
		components: snapshot.entities.find((entity) => entity.id === unit)?.components,
		events: snapshot.events.filter((event) => event.type === 'game').map((event) => event.type === 'game' && event.event)
	}
}

describe('components and events of a game', () => {
	it('listed in it are the world’s to tell', async () => {
		const world = await worldOf({ ...fixtureGame(), id: 'listing', components: [badge, score], events: [cheered] })
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		unit.set(badge, 'gold')
		world.setState(score, world.state(score) + 1)
		expect(screen(world, unit.id)).toEqual({ components: { 'listing.badge': 'gold' }, events: ['listing.cheered'] })
		expect(world.registry.lists('component', 'listing.badge')).toBe(true)
	})

	it('used without being listed are an error, saying what to list', async () => {
		const world = await worldOf({ ...fixtureGame(), id: 'unlisting' })
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		expect(() => unit.set(badge, 'gold')).toThrow(UnlistedError)
		expect(() => world.state(score)).toThrow('The component "listing.score" is used by the game "unlisting" without being listed in it')
		expect(() => world.events.emit(cheered, { by: PLAYER })).toThrow('add it to Rules.events')
		expect(world.registry.component(badge.id)).toBeUndefined()
	})

	it('are the engine’s own, which every world has', async () => {
		const world = await worldOf(fixtureGame())
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		new LocalSession(world, PLAYER)
		run(world, 2)
		expect(world.registry.lists('component', 'core.construction')).toBe(true)
		expect(world.registry.component('core.moving')?.id).toBe('core.moving')
	})

	it('are what an app keeps in its worlds beside the game’s (`CreateWorldOptions.components`)', async () => {
		const world = await worldOf({ ...fixtureGame(), id: 'app', events: [cheered] }, { components: [badge] })
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		unit.set(badge, 'gold')
		expect(screen(world, unit.id).components).toEqual({ 'listing.badge': 'gold' })
	})

	it('are a mod’s to add, as everything else is', async () => {
		const mod: ModDef = {
			id: 'listing-mod',
			version: '1.0.0',
			apply(game) {
				game.components.add(badge)
				game.events.add(cheered)
			}
		}
		const world = await worldOf(composeGame({ ...fixtureGame(), id: 'modded' }, [mod]))
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		unit.set(badge, 'gold')
		expect(screen(world, unit.id).components).toEqual({ 'listing.badge': 'gold' })
	})

	it('throws for one listed twice, another way', async () => {
		const other = { ...badge, replicate: 'owner' as const }
		await expect(worldOf({ ...fixtureGame(), id: 'twice', components: [badge, other] })).rejects.toThrow(
			'The component "listing.badge" is there twice'
		)
	})
})
