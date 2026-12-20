/**
 * The cooldown's and the buff's sweep (ED11): dark over a picture, light over a lettered dot, which is dark itself
 */
import { describe, expect, it } from 'vitest'
import { sweepShade } from '#client/client/game/unitHud'

describe('the sweep over an icon', () => {
	it('stays dark over a picture', () => {
		expect(sweepShade('rgba(0, 0, 0, 0.65)', false)).toBe('rgba(0, 0, 0, 0.65)')
	})

	it('is light over a lettered dot, whatever dark it would have been', () => {
		const light = sweepShade('rgba(0, 0, 0, 0.65)', true)
		expect(light).toBe(sweepShade('rgba(0, 0, 0, 0.55)', true))
		expect(light).not.toContain('rgba(0, 0, 0')
	})
})
