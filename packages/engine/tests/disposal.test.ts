/**
 * Worlds are disposed (L5): a world's navigation lives in WebAssembly memory, which nothing collects by itself. Nothing
 * disposed a world, so each mission, each retry and each game of a server kept its navmesh for as long as the process
 * lived. Now whoever owns a world disposes it, and what fails to make one frees what it had built
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Rules, LocalSession, loadWorld, loopback, saveWorld, SessionHost } from '@v12-engine/engine'
import { RecastNavigation } from '#engine/navigation/recast'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1

afterEach(() => vi.restoreAllMocks())

/** The fixture, its sides planning with what each has seen (`paths: 'seen'`) */
const game: Rules = { ...fixtureGame(), paths: 'seen' }

/** The navigations of a world of the tests: the ground's, and one for each of its two sides that play */
const NAVIGATIONS = 3

describe('a world', () => {
	it('is disposed once, however often it is asked', async () => {
		const world = await testWorld(game)
		const freed = vi.spyOn(RecastNavigation.prototype, 'dispose')
		world.dispose()
		world.dispose()
		expect(world.disposed).toBe(true)
		// the ground's, and each side's that plays (the game plans with what a side has seen): each once
		expect(freed).toHaveBeenCalledTimes(NAVIGATIONS)
	})

	it('goes with the session that owns it, and only that one', async () => {
		const owned = await testWorld(game)
		new LocalSession(owned, PLAYER, { ownsWorld: true }).dispose()
		expect(owned.disposed).toBe(true)
		const shared = await testWorld(game)
		new LocalSession(shared, PLAYER).dispose()
		expect(shared.disposed).toBe(false)
		shared.dispose()
	})

	it('goes with the host that owns it, and not with one that only shows it', async () => {
		const owned = await testWorld(game)
		const host = new SessionHost(owned, { ownsWorld: true })
		host.connect(PLAYER, loopback()[1])
		host.dispose()
		expect(owned.disposed).toBe(true)
		const watched = await testWorld(game)
		new SessionHost(watched).dispose()
		expect(watched.disposed).toBe(false)
		watched.dispose()
	})

	it('that could not be loaded leaves no navigation behind', async () => {
		const world = await testWorld(game)
		const save = saveWorld(world)
		world.dispose()
		const freed = vi.spyOn(RecastNavigation.prototype, 'dispose')
		// refused for what it says of itself: nothing was built for it
		await expect(loadWorld({ ...save, format: 99 as never }, { rules: game })).rejects.toThrow(/format 99/)
		expect(freed).toHaveBeenCalledTimes(0)
		// refused halfway through putting it back: the navigation built for it is freed
		await expect(loadWorld({ ...save, units: [987654] }, { rules: game })).rejects.toThrow(/unit 987654/)
		expect(freed).toHaveBeenCalledTimes(NAVIGATIONS)
		await expect(
			loadWorld(save, {
				rules: {
					...game,
					afterLoad: () => {
						throw new Error('the game could not')
					}
				},
				anyVersion: true
			})
		).rejects.toThrow(/could not/)
		expect(freed).toHaveBeenCalledTimes(2 * NAVIGATIONS)
	})
})
