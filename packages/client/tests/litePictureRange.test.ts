/**
 * Part of the rest of the lite twin of `picture.test.ts` (the look and `LitePicture`: `litePicture`, `liteWorldLooks`):
 * a map's picture out of bounds is a problem of the map's, by the client's own rules (`LOOK_RULES`, which the lite
 * client checks a map by), its day's and its night's alike.
 *
 * Not on lite (gaps, in the check's list): the temporal blend started over where the light jumps; a game's function
 * over the picture (`withPicture`, `adjust`).
 * Obsolete on lite: Babylon's pipeline made, kept for FXAA alone with the GPU's samples off and the samples following
 * (FH5), thrown away by Babylon and made again; the scene's image processing said each time a pipeline is made again,
 * a grade that eases telling the materials nothing, and left as found once the pipeline goes: the renderer has no MSAA
 * (FXAA in its place) and no image-processing configuration its materials listen to; its passes read the settings
 * every frame.
 */
import { checkMap, createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { LOOK_RULES } from '#client/client/maps/lookRules'

describe('a map’s picture (picture.test.ts)', () => {
	it('out of bounds is a problem, by day and by night', () => {
		const problems = (picture: object) => {
			const map = createMap({ width: 16, depth: 16 })
			map.environment = { picture }
			return checkMap(map, createRegistry({ id: 'p', name: 'P', units: [], abilities: [] } as Rules), LOOK_RULES).filter(
				(problem) => problem.rule === 'picture-range'
			)
		}
		expect(problems({ exposure: 20, night: { bloomThreshold: 2 } })).toHaveLength(2)
		expect(problems({ exposure: 1.2, night: { bloomThreshold: 0.8 } })).toHaveLength(0)
	})
})
