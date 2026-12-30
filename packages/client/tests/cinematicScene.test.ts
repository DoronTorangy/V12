/**
 * A scene that is only a cinematic (cinematic plan D4): no replay, its way out the scene it goes to; the HUD hidden
 * for good, the cinematic played held and skippable; once it is over the scene goes where `then` says, told how it
 * ended (a function given the outcome and the way to other scenes, or a scene), and nowhere when it was left before
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import { type CameraPose, type CinematicHost, CinematicPlayer, readCinematic } from '@v12-engine/client'
import { cinematicScene, isGameScene, playCinematicScene } from '@v12-engine/client/app'
import { createGame, Logger } from '@v12-engine/engine'
import { testGame } from './helpers'
import { sceneRef } from '#client/app/types'

const pose: CameraPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
const def = readCinematic({ id: 'title', name: 'Title', lanes: [], length: 0.5 })

/** A client as far as the scene goes: a director on a host of plain data, the HUD's hides counted */
function client() {
	const holds: string[] = []
	const host = {
		stage: {
			...nullCinematicStage(),
			camera: { pose: () => pose, setPose: () => {}, shake: () => {} },
			where: () => undefined,
			playClip: () => false
		},
		log: new Logger({ level: 'error' }),
		entry: () => undefined,
		hold: () => (holds.push('held'), () => holds.push('let go')),
		lockInput: () => () => {},
		hideHud: () => () => {},
		frame: () => {},
		camera: { pose: () => pose, setPose: () => {}, easeTo: () => {} },
		held: () => false,
		preload: () => Promise.resolve()
	} as CinematicHost
	const fake = { cinematics: new CinematicPlayer(host), hideHud: vi.fn(() => () => {}), disposed: false }
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds; t += 1 / 60) {
			fake.cinematics.frame(1 / 60)
			await Promise.resolve()
		}
		// what follows the end: the director's put-back and the scene's then
		for (let i = 0; i < 10; i++) await Promise.resolve()
	}
	return { fake, holds, run }
}

describe('a cinematic scene', () => {
	it('is a game scene with no replay, named for its cinematic, its way out where it goes', () => {
		const scene = cinematicScene({ id: 'title', game: testGame(), cinematic: def, then: { scene: sceneRef('menu') } })
		expect(isGameScene(scene)).toBe(true)
		expect(scene).toMatchObject({ id: 'title', name: 'Title', replays: false, exit: { label: 'Skip', scene: { id: 'menu' } } })
		expect(cinematicScene({ id: 'x', game: testGame(), cinematic: 'td.intro' }).name).toBe('td.intro')
		// what it shows, for the editor's Project panel to open
		expect(cinematicScene({ id: 'x', game: testGame(), cinematic: 'td.intro' }).shows).toEqual({ cinematic: 'td.intro' })
	})

	it('takes a game whose view is not fetched yet, and fetches it only as the scene is opened', async () => {
		let fetches = 0
		const loaded = testGame()
		const lazy = createGame(loaded.rules).view(async () => {
			fetches++
			return { view: loaded.view }
		})
		const scene = cinematicScene({ id: 'title', game: lazy, map: 'none', cinematic: def })
		expect(scene.name).toBe('Title')
		expect(fetches).toBe(0)
		if (!isGameScene(scene)) throw new Error('not a game scene')
		await scene.warmFiles?.({ args: {}, runtime: {} as never })
		expect(fetches).toBe(1)
	})

	it('hides the HUD, holds the game, and gives the outcome to then with the way to other scenes', async () => {
		const { fake, holds, run } = client()
		const goTo = vi.fn()
		const then = vi.fn()
		const playing = playCinematicScene(fake as never, { cinematic: def, then }, goTo)
		expect(fake.hideHud).toHaveBeenCalledTimes(1)
		expect(playing.options).toMatchObject({ hold: true, skippable: true })
		expect(holds).toEqual(['held'])
		await run(1)
		expect(then).toHaveBeenCalledWith('ended', goTo)
		expect(holds).toEqual(['held', 'let go'])
	})

	it('goes to a scene, with its args, once skipped', async () => {
		const { fake, run } = client()
		const goTo = vi.fn()
		const playing = playCinematicScene(fake as never, { cinematic: def, then: { scene: sceneRef('menu'), args: { after: 'intro' } } }, goTo)
		playing.stop('skipped')
		await run(0)
		expect(goTo).toHaveBeenCalledWith({ id: 'menu' }, { after: 'intro' })
	})

	it('to the list of scenes when it says nowhere; nowhere when the scene was left before it ended', async () => {
		const first = client()
		const goTo = vi.fn()
		playCinematicScene(first.fake as never, { cinematic: def }, goTo)
		await first.run(1)
		expect(goTo).toHaveBeenCalledWith(undefined, undefined)
		const left = client()
		const then = vi.fn()
		const playing = playCinematicScene(left.fake as never, { cinematic: def, then, skippable: false, params: { act: 2 } }, goTo)
		expect(playing.options).toMatchObject({ skippable: false, params: { act: 2 } })
		left.fake.disposed = true
		left.fake.cinematics.stopAll()
		await left.run(0)
		expect(then).not.toHaveBeenCalled()
	})
})
