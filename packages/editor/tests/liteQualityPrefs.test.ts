/**
 * Part of the lite twin of `quality.dom.test.ts` (the rest: the client's `liteQuality.dom.test.ts`, the editor's
 * `liteParts`): the cap of frames a second kept with the editor's settings, none when nothing or nothing sensible was
 * said. The editor's prefs, read alike for either renderer; the cap is the renderer's `maxFps` on lite.
 */
import { describe, expect, it } from 'vitest'
import { parsePrefs } from '#editor/editor/prefs'

describe('the cap of frames a second, kept (quality.dom.test.ts)', () => {
	it('is kept with the editor’s settings, none when nothing or nothing sensible was said', () => {
		expect(parsePrefs(null).maxFps).toBe(0)
		expect(parsePrefs('{"maxFps":60}').maxFps).toBe(60)
		expect(parsePrefs('{"maxFps":-5}').maxFps).toBe(0)
		expect(parsePrefs('{"maxFps":"a"}').maxFps).toBe(0)
		expect(parsePrefs('{"maxFps":5000}').maxFps).toBe(1000)
	})
})
