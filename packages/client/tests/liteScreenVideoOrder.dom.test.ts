/**
 * The rest of the lite twin of `cinematicVideoPicture.dom.test.ts` (with `liteCinematics`, `liteCinematicVideo`): a video
 * drawn before the blur and the frame, so that a fade, the bars and a tint go over it, and its texture let go of with it.
 *
 * On lite the client's part is what it hands the renderer's stages each frame (`LiteScreenPass` into `ScreenStages`):
 * the videos in their stacking, the blur and the frame (fade, tint, bars) on the same stages, and the video gone from
 * them at its end and with the pass. What the renderer then runs, in what order, and the video's texture kept for as
 * long as it is in the stages' list are `post/screen.ts`'s on the card, which no test of the client's draws: they are
 * read from its source here, as `liteCinematicPicture` reads `picture.ts`'s (its passes in the frame graph's order,
 * `ScreenTail.tasks`; a film whose element the stages no longer list let go of at the frame's start).
 *
 * Obsolete on lite (its entry's): Babylon's `VideoTexture` and post-process for each video, and its size listener.
 */
import { createScreenStages } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCREEN } from '#client/client/screenState'
import { ViewTimers } from '#client/client/viewTimers'
import { LiteScreenPass } from '#client/lite/cinematics/LiteScreenPass'

const SIZE = { width: 800, height: 450, clientWidth: 800, clientHeight: 450 }

function liteScreen() {
	const stages = createScreenStages()
	const pass = new LiteScreenPass({ stages, size: () => SIZE, picture: async () => ({}) as never }, new ViewTimers())
	return { stages, pass }
}
const frame = () => null

describe('a video under the screen’s frame on lite (cinematicVideoPicture.dom.test.ts)', () => {
	it('is handed to the stages with the blur and the frame over it, in the same frame', () => {
		const { stages, pass } = liteScreen()
		pass.video({ id: 'film' } as never, { frame })
		pass.frame()
		// the video alone: no blur, no frame
		expect(stages.videos).toHaveLength(1)
		expect(stages.blur).toBeLessThanOrEqual(0.01)
		expect(stages.frame).toBeUndefined()
		pass.set({
			fade: { color: [0, 0, 0], opacity: 0.5 },
			tint: { color: [1, 0, 0], amount: 0.5 },
			bars: { ...DEFAULT_SCREEN.bars, kind: 'letterbox', amount: 1 }
		})
		pass.frame()
		expect(stages.videos).toHaveLength(1)
		expect(stages.frame).toBeDefined()
		pass.set({ blur: 4 })
		pass.frame()
		expect([stages.videos.length, stages.blur > 0.01, !!stages.frame]).toEqual([1, true, true])
	})

	it('is gone from the stages at its end and with the pass; the renderer lets go of its texture once it is', () => {
		const { stages, pass } = liteScreen()
		const one = pass.video({ id: 'one' } as never, { frame })
		pass.video({ id: 'two' } as never, { frame })
		pass.frame()
		expect(stages.videos).toHaveLength(2)
		one.remove()
		pass.frame()
		expect(stages.videos.map((video) => (video.element as unknown as { id: string }).id)).toEqual(['two'])
		pass.dispose()
		expect(stages.videos).toEqual([])
	})
})
