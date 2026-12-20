/**
 * The client's odds (RV27): a wheel that counts in lines or pages zooms as one that counts in pixels
 */
import { describe, expect, it } from 'vitest'
import { wheelPixels } from '#client/client/RtsCamera'

describe('the wheel', () => {
	it('is read in pixels whatever it counts in', () => {
		expect(wheelPixels({ deltaY: 100, deltaMode: 0 })).toBe(100)
		expect(wheelPixels({ deltaY: 3, deltaMode: 1 })).toBe(48)
		expect(wheelPixels({ deltaY: 1, deltaMode: 2 })).toBe(800)
	})
})
