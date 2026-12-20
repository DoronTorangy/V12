/**
 * The lite twin of `editorPause.dom.test.ts`: the map editor paused under "Play here" (L13) on the renderer of our own:
 * its camera (`lite/camera`' `RtsCamera`) turned off takes no keys and leaves them to the game played over it
 */
import { describe, expect, it } from 'vitest'
import { RtsCamera } from '#client/lite/camera/index'
import { flatTerrain } from './helpers'

function camera() {
	const canvas = document.createElement('canvas')
	document.body.append(canvas)
	const rts = new RtsCamera(canvas, flatTerrain(), {})
	rts.lookAt({ x: 24, z: 24 })
	return { rts, dispose: () => (rts.dispose(), canvas.remove()) }
}

const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }))

describe('a camera turned off (editorPause.dom.test.ts, lite)', () => {
	it('takes no keys, and leaves them to whoever else wants them', () => {
		const { rts, dispose } = camera()
		const before = { ...rts.focus }
		expect(press('ArrowRight')).toBe(false)
		window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }))
		rts.enabled = false
		// not prevented: the page, or a game over it, has the key
		expect(press('ArrowRight')).toBe(true)
		rts.update(1)
		expect(rts.focus).toEqual(before)
		rts.enabled = true
		press('ArrowRight')
		rts.update(1)
		expect(rts.focus).not.toEqual(before)
		dispose()
	})
})
