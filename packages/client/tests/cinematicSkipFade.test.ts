/** Cinematics: one skipped while its screen lane fades in from black leaves the screen as its end would */
import { nullCinematicStage } from '#client/client/cinematic'
import type { CinematicHost } from '#client/client/cinematics/player'
import { describe, expect, it } from 'vitest'
import { type CinematicPose, CinematicPlayer, DEFAULT_SCREEN, readCinematic, type ScreenState } from '@v12-engine/client'
import { fakeStage } from '#client/api/testing'

const POSE: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
const quiet = { info() {}, warn() {}, error() {}, debug() {} } as never

/** A cinematic played for half a second on a screen of plain data, then skipped: the screen as it was then, and after */
async function skippedAfterHalfASecond(what: Parameters<CinematicPlayer['play']>[0]): Promise<{ then: ScreenState; after: ScreenState }> {
	let screen: ScreenState = { ...DEFAULT_SCREEN }
	const stage = fakeStage({
		...nullCinematicStage(),
		camera: { pose: () => POSE, setPose: () => {}, shake: () => {} },
		screen: {
			get: () => screen,
			set: (state: Partial<ScreenState>) => (screen = { ...screen, ...state }),
			reset: () => (screen = { ...DEFAULT_SCREEN })
		},
		where: () => undefined,
		playClip: () => true,
		say: () => () => {}
	})
	const host: CinematicHost = {
		stage,
		log: quiet,
		entry: () => undefined,
		hold: () => () => {},
		lockInput: () => () => {},
		hideHud: () => () => {},
		frame: () => {},
		camera: { pose: () => POSE, setPose: () => {}, easeTo: () => {} },
		held: () => false,
		preload: async () => {}
	}
	const player = new CinematicPlayer(host)
	const playing = player.play(what)
	for (let i = 0; i < 30; i++) {
		player.frame(1 / 60)
		await Promise.resolve()
	}
	const then = screen
	playing.stop('skipped')
	expect(await playing.done).toBe('skipped')
	return { then, after: screen }
}

describe('a cinematic skipped part way', () => {
	it('leaves the screen as its end would: a fade met half way is not kept', async () => {
		// in from black, as the Hill Moot's opening does, and out to it at the very end
		const def = readCinematic({
			id: 'from-black',
			length: 6,
			lanes: [
				{
					id: 's',
					kind: 'screen',
					items: [
						{ at: 0, for: 6, letterbox: 2.39, in: 0.5, out: 0.5 },
						{ at: 0, for: 1.4, fade: 1, in: 0, out: 1.4 },
						{ at: 5, for: 1, fade: 1, in: 1, out: 0 }
					]
				}
			]
		})
		const { then, after } = await skippedAfterHalfASecond(def)
		expect(then.fade.opacity).toBeGreaterThan(0.4)
		expect(after.fade.opacity).toBe(0)
		expect(after.bars.amount).toBe(0)
	})

	it('leaves no black where a script was skipped inside its own fade', async () => {
		const { then, after } = await skippedAfterHalfASecond(async (cut) => {
			await cut.screen.fade('#000000', 1, 1)
			await cut.screen.fade('#000000', 0, 1)
		})
		expect(then.fade.opacity).toBeGreaterThan(0.2)
		expect(after.fade.opacity).toBe(0)
	})
})
